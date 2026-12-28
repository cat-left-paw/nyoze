/**
 * PUBLICATION-EXPORT-S4a: main で 1 つの EPUB を組み立てる関数。dialog・保存・IPC は持たない（S4b がつなぐ）。
 *
 * 流れ: schema → `buildPublicationPackage`（章の欠けは失敗）→ `resolveWebBookAssets`（画像の失敗は失敗。今の
 * Web Book の書き出しと同じ検査・同じ境界）→ 表紙の検査 → `buildEpubPackage` → 自己検査（落ちたら失敗）→ zip。
 *
 * PUBLICATION-EXPORT-PV-4b: 2 段に分けた。ファイルの一覧を作る段（`buildPublicationEpubFiles`。zip の前の自己検査まで）と、
 * zip にする段（`archivePublicationEpubFiles`）。`buildPublicationEpub` は 2 つを順に呼ぶだけで、書き出しの EPUB はバイト単位で
 * 分ける前と同じ（`tests/publication-export-pv4b-epub-split.test.ts` の比較元）。プレビューの窓の EPUB のタブは、一覧を作る段の
 * 結果（zip にしない）をそのまま見せる（第二の変換を持たない）。
 *
 * - 入力は「Markdown の文字列＋Book・章の情報＋設定」（`ExportSource`）だけで、編集中のエディタの状態を読まない。
 * - EPUB の Buffer は、自己検査（XML 1.0 で使えない文字の検査を含む）に通ったときだけ返す。落ちたら Buffer を返さず、
 *   型のある失敗を返す。原稿の文字を黙って消す・置き換えることはしない。
 * - 時刻と UUID の生成は外から受け取る（試験で固定できる）。
 * - 同期の計算（変換・画像の読み込み・一覧の組み立て・自己検査）の間で event loop へ譲る（設計 §5.11。main を
 *   長く塞がない）。
 */
import { getSchema } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";
import { buildExtensions } from "../src/editor-core/extensions/buildExtensions";
import type { ExportSource } from "../src/editor-core/export/exportSource";
import {
  buildEpubPackage,
  type EpubCoverImage,
  type EpubFile,
  type EpubImage,
  type EpubNavigationOutline,
  type EpubWarning,
} from "../src/editor-core/export/epubPackage";
import { checkEpubFiles, type EpubSelfCheckFailure } from "../src/editor-core/export/epubSelfCheck";
import type { HtmlExportWarning } from "../src/editor-core/export/htmlExportSemantic";
import {
  buildPublicationPackage,
  publicationHasCenterTitlePage,
  publicationHasVerticalTitlePage,
  type PublicationPackageOptions,
} from "../src/editor-core/export/publicationPackage";
import type { WebBookAssetFailure } from "../src/editor-core/export/webBookAssetPlan";
import type { PublicationTypesetting } from "../src/editor-core/export/publicationTypesetting";
import type { PublicationTypography } from "../src/editor-core/export/publicationTypography";
import type { EpubBlankPageMode } from "../src/editor-core/export/epubBlankPageMode";
import { resolveEpubLabels } from "../src/editor-core/export/epubLabels";
import { exceedsImagePixelLimit, parseImageDimensions, type ImageDimensions } from "../src/editor-core/io/imageDimensions";
import { sniffImageFormat } from "../src/editor-core/io/imageFormatSniff";
import { buildEpubArchive } from "./epubArchive";
import { resolveEpubIdentifier } from "./epubIdentifier";
import {
  MAX_WEB_BOOK_IMAGE_BYTES,
  resolveWebBookAssets,
  type ResolveWebBookAssetOriginContext,
  type WebBookResolvedLargeImageWarning,
} from "./webBookAssetResolution";

export const EPUB_DEFAULT_LANGUAGE = "ja";

export type PublicationEpubCoverFailureReason =
  /** PNG・JPEG ではない（中身で判定する。拡張子は見ない）。 */
  | "unsupported-format"
  /** 画像の検査の上限（25MB）を超えている。 */
  | "too-large"
  /** 画像の大きさを読めない。 */
  | "unreadable-header"
  /** 画素数の上限を超えている。 */
  | "pixel-limit-exceeded";

export type PublicationEpubWarning =
  | { source: "epub"; warning: EpubWarning }
  | { source: "html"; warning: HtmlExportWarning }
  | { source: "image"; warning: WebBookResolvedLargeImageWarning }
  /** 言語の指定が BCP 47 の形でなかったので、既定の言語で出した。 */
  | { source: "metadata"; code: "invalid-language"; fallback: string };

export type PublicationEpubBuildPhase = "package" | "assets" | "files" | "self-check" | "archive";

export type PublicationEpubBuildInput = {
  source: ExportSource;
  /** 出力の設定（S3 の `PublicationPackageOptions`）。 */
  options: PublicationPackageOptions;
  blankPageMode?: EpubBlankPageMode;
  typography?: PublicationTypography;
  /** 書き出しの組版の設定（ぶら下げ・禁則の強さ）。省くと既定。設定の画面・IPC は S5b。 */
  typesetting?: PublicationTypesetting;
  /** 表紙の画像の中身（選んだときだけ。PNG・JPEG）。ファイルを読むのは呼び出し側。 */
  cover?: { bytes: Uint8Array } | null;
  /**
   * 画像の解決の文脈（今の Web Book の書き出しと同じ境界）。単体の文書は `active-document` を今の文書のフォルダへ、
   * Book は `book-chapter` を章のフォルダと project の範囲へ対応づける。
   */
  resolveAssetOrigin: ResolveWebBookAssetOriginContext;
  /** `dcterms:modified` と zip の日時にする時刻。 */
  now: () => Date;
  /** 単体の文書の識別子にする UUID（v4）。 */
  randomUuid: () => string;
  /** 省くと、この module の schema（`getSchema(buildExtensions())` を 1 回だけ作る）。 */
  schema?: Schema;
  /** 診断用（設計 §5.11）。各段の同期の時間（ms）。 */
  onPhase?: (phase: PublicationEpubBuildPhase, elapsedMs: number) => void;
};

export type PublicationEpubBuildResult =
  | { kind: "ok"; buffer: Buffer; warnings: readonly PublicationEpubWarning[] }
  | { kind: "missing-chapters"; missingChapterIds: readonly string[] }
  | { kind: "asset-validation-failed"; failures: readonly WebBookAssetFailure[] }
  | { kind: "cover-invalid"; reason: PublicationEpubCoverFailureReason }
  | { kind: "self-check-failed"; failures: readonly EpubSelfCheckFailure[] }
  | { kind: "archive-failed" }
  /** 組み立ての途中の、起きるはずのない不整合（例外）。例外を IPC の外へ出さないための結果。 */
  | { kind: "internal-error" };

/**
 * PV-4b: ファイルの一覧を作る段の結果。`ok` は、自己検査に通ったファイルの一覧（zip の中と同じ並び・同じ中身）と、zip の日時に
 * する時刻と、警告（`buildPublicationEpub` の `ok` と同じ並び）。失敗は `buildPublicationEpub` と同じ種類（zip の失敗を除く）。
 */
export type PublicationEpubFilesResult =
  | {
      kind: "ok";
      files: readonly EpubFile[];
      modified: Date;
      warnings: readonly PublicationEpubWarning[];
      /** PV-4b2 追記: プレビューのための nav の項目（メモリーだけ。zip へは入れない）。 */
      outline: EpubNavigationOutline;
    }
  | Exclude<PublicationEpubBuildResult, { kind: "ok" } | { kind: "archive-failed" }>;

let cachedSchema: Schema | null = null;

/** main の出力の schema（`bookExportOperation.ts` と同じ作り方）。1 回だけ作る。 */
export function getPublicationEpubSchema(): Schema {
  if (!cachedSchema) cachedSchema = getSchema(buildExtensions());
  return cachedSchema;
}

/** 表紙の画像を検査する（本文の画像と同じ検査のうち、形式を PNG・JPEG に絞ったもの）。 */
export function validateEpubCoverImage(
  bytes: Uint8Array,
): { ok: true; cover: EpubCoverImage; dimensions: ImageDimensions } | { ok: false; reason: PublicationEpubCoverFailureReason } {
  if (bytes.byteLength > MAX_WEB_BOOK_IMAGE_BYTES) return { ok: false, reason: "too-large" };
  const sniffed = sniffImageFormat(bytes);
  if (!sniffed || (sniffed.mediaType !== "image/png" && sniffed.mediaType !== "image/jpeg")) {
    return { ok: false, reason: "unsupported-format" };
  }
  const dimensions = parseImageDimensions(bytes, sniffed);
  if (!dimensions) return { ok: false, reason: "unreadable-header" };
  if (exceedsImagePixelLimit(dimensions)) return { ok: false, reason: "pixel-limit-exceeded" };
  return {
    ok: true,
    dimensions,
    cover: {
      mediaType: sniffed.mediaType,
      extension: sniffed.mediaType === "image/png" ? "png" : "jpg",
      bytes,
    },
  };
}

/** BCP 47 の形（語の並びだけを見る軽い検査）なら、そのまま返す。違えば `null`。 */
export function normalizeEpubLanguage(language: string): string | null {
  const trimmed = language.trim();
  return /^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/.test(trimmed) ? trimmed : null;
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** 1 つの EPUB を組み立てる。例外は投げない（起きるはずのない不整合は `internal-error`）。 */
export async function buildPublicationEpub(input: PublicationEpubBuildInput): Promise<PublicationEpubBuildResult> {
  try {
    const built = await buildPublicationEpubFilesUnguarded(input);
    if (built.kind !== "ok") return built;
    return await archivePublicationEpubFiles(built, input.onPhase);
  } catch (error) {
    console.warn("[Nyoze] EPUB build failed unexpectedly:", error instanceof Error ? error.message : String(error));
    return { kind: "internal-error" };
  }
}

/**
 * PV-4b: ファイルの一覧を作る段（組み立て〜自己検査）。例外は投げない（`internal-error`）。自己検査に落ちたものは返さない
 * （`self-check-failed`。書き出しと同じ）。
 */
export async function buildPublicationEpubFiles(input: PublicationEpubBuildInput): Promise<PublicationEpubFilesResult> {
  try {
    return await buildPublicationEpubFilesUnguarded(input);
  } catch (error) {
    console.warn("[Nyoze] EPUB build failed unexpectedly:", error instanceof Error ? error.message : String(error));
    return { kind: "internal-error" };
  }
}

/** PV-4b: zip にする段（一覧を作る段の `ok` を受ける）。zip の失敗は `archive-failed`。 */
export async function archivePublicationEpubFiles(
  built: Extract<PublicationEpubFilesResult, { kind: "ok" }>,
  onPhase?: PublicationEpubBuildInput["onPhase"],
): Promise<PublicationEpubBuildResult> {
  let buffer: Buffer;
  const archiveStart = performance.now();
  try {
    buffer = await buildEpubArchive(built.files, built.modified);
  } catch {
    return { kind: "archive-failed" };
  } finally {
    onPhase?.("archive", performance.now() - archiveStart);
  }
  return { kind: "ok", buffer, warnings: built.warnings };
}

async function buildPublicationEpubFilesUnguarded(input: PublicationEpubBuildInput): Promise<PublicationEpubFilesResult> {
  const timed = <T>(phase: PublicationEpubBuildPhase, run: () => T): T => {
    const start = performance.now();
    try {
      return run();
    } finally {
      input.onPhase?.(phase, performance.now() - start);
    }
  };
  const warnings: PublicationEpubWarning[] = [];

  // EPUB の中に書く文言は、本の言語（`dc:language`）で決める。
  const normalizedLanguage = normalizeEpubLanguage(input.source.metadata.language);
  if (normalizedLanguage === null) {
    warnings.push({ source: "metadata", code: "invalid-language", fallback: EPUB_DEFAULT_LANGUAGE });
  }
  const language = normalizedLanguage ?? EPUB_DEFAULT_LANGUAGE;
  const labels = resolveEpubLabels(language);

  const packaged = timed("package", () =>
    buildPublicationPackage(input.schema ?? getPublicationEpubSchema(), input.source, {
      ...input.options,
      labels: { tableOfContentsTitle: labels.contents, untitledChapterTitle: labels.untitledChapter },
    }));
  if (packaged.kind !== "ok") return packaged;
  const publication = packaged.package;
  await yieldToEventLoop();

  const resolved = timed("assets", () => resolveWebBookAssets(publication.assetRequests, input.resolveAssetOrigin));
  if (!resolved.ok) return { kind: "asset-validation-failed", failures: resolved.failures };
  let cover: EpubCoverImage | null = null;
  if (input.cover) {
    const validated = validateEpubCoverImage(input.cover.bytes);
    if (!validated.ok) return { kind: "cover-invalid", reason: validated.reason };
    cover = validated.cover;
  }
  await yieldToEventLoop();

  const modified = input.now();
  const imagesByRefId = new Map<string, EpubImage>();
  for (const [refId, asset] of resolved.registry.assetByRefId) {
    imagesByRefId.set(refId, {
      sha256: asset.sha256,
      extension: asset.extension,
      mediaType: asset.mediaType,
      bytes: asset.bytes,
    });
  }
  const epub = timed("files", () => buildEpubPackage({
    package: publication,
    blankPageMode: input.blankPageMode,
    typography: input.typography,
    typesetting: input.typesetting,
    verticalTitlePage: publicationHasVerticalTitlePage(input.options),
    centerTitlePage: publicationHasCenterTitlePage(input.options),
    imagesByRefId,
    cover,
    identifier: resolveEpubIdentifier(publication.metadata.stableId, input.randomUuid),
    modified,
    language,
    labels,
  }));
  await yieldToEventLoop();

  const failures = timed("self-check", () => checkEpubFiles(epub.files));
  if (failures.length > 0) return { kind: "self-check-failed", failures };
  await yieldToEventLoop();

  for (const warning of epub.warnings) warnings.push({ source: "epub", warning });
  for (const warning of publication.warnings) warnings.push({ source: "html", warning });
  for (const warning of resolved.largeImageWarnings) warnings.push({ source: "image", warning });
  return { kind: "ok", files: epub.files, modified, warnings, outline: epub.outline };
}
