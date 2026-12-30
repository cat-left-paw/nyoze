/**
 * PUBLICATION-EXPORT-S4b: PDF・EPUB の出力の main の操作（入力の検査 → 組み立て → 保存の dialog → 書き込み）。
 * 呼び出し側（PV-4c から、書き出しのプレビューの窓の「出力」`exportPreviewMain.ts` だけ。編集の窓の IPC
 * `dialog:exportDocumentPublication` は消した）は、ここの関数を呼ぶだけ。単体の文書の要求は、`format` が `'epub'` なら
 * ここで、`'pdf'`（S5b）なら `publicationPdfExportOperation.ts` が書き出す（検査はここの 1 つの関数で、形式ごとに key の
 * 表を選ぶ）。
 *
 * 不変条件:
 * - 入力は「Markdown の文字列＋Book・章の情報＋設定」だけ。編集中のエディタの状態を読まない。
 *   単体の文書は renderer が S1 の部品で作った要求（`validateSingleDocumentExportRequest` で検査する）、
 *   Book は disk の章（今の Book の書き出しと同じ loader。renderer から projectRoot を受け取らない）。
 * - renderer から来た値は未検証の入力として扱う（`security-hardening-spec.md` SEC-1・SEC-2）。決めた key だけを
 *   過不足なく受け、`__proto__` などの key・getter・知らない key・型の違う値は、書き出さずに拒否する。
 * - 読むファイルのパスを renderer から受けない。表紙の画像は token だけを受け、main が自分の dialog で選ばせて
 *   その window の枠に置いた bytes と照合する（`epubCover.ts`）。単体の文書の `documentPath` は、画像の解決の
 *   基準にするだけで、今の Web Book の書き出しと同じ境界（workspace・明示の許可・開いている文書の pin）を通す。
 * - EPUB は、S4a の自己検査に通ったときだけ書く（`buildPublicationEpub` が Buffer を返したときだけ）。
 *   書き込みは、上書きの前の backup と atomic な書き込み（今の書き出しと同じ）。
 * - `.nyoze/books.json`・frontmatter・`notes.json` は読むだけで、書き換えない。
 */
import path from "node:path";
import {
  buildBookExportSource,
  buildSingleDocumentExportSource,
  type ExportSource,
} from "../src/editor-core/export/exportSource";
import type { EpubSelfCheckFailure } from "../src/editor-core/export/epubSelfCheck";
import type { PublicationPackageOptions } from "../src/editor-core/export/publicationPackage";
import type { PublicationTypography } from "../src/editor-core/export/publicationTypography";
import { parsePublicationTypography } from "./publicationTypographyValidation";
import type { EpubBlankPageMode } from "../src/editor-core/export/epubBlankPageMode";
import { applyEpubFonts } from "../src/editor-core/export/epubFonts";
import type { SingleDocumentExportRequest } from "../src/editor-core/export/singleDocumentExportRequest";
import {
  normalizeWebBookAutoTcySnapshot,
  type WebBookAutoTcySnapshot,
} from "../src/editor-core/export/webBookAutoTcySnapshot";
import type { WebBookAssetFailure } from "../src/editor-core/export/webBookAssetPlan";
import type { LineBreakPolicy } from "../src/editor-core/types";
import { atomicWriteFile, classifySaveError, type SaveErrorKind } from "./atomicSave";
import {
  loadBookExportChaptersForProject,
  planLoadedBookExportChapters,
  type BookExportBookSelector,
  type BookExportBookSummary,
  type BookExportChapterLoadFailure,
  type BookExportChapterLoadWarning,
} from "./bookExportChapterLoader";
import type { BookExportChapterInput, BookExportChapterPlan } from "../src/editor-core/export/bookExportAssembly";
import { createBookChapterAssetOriginResolver, resolveBoundedDocumentPath } from "./bookExportOperation";
import {
  parseEpubCoverToken,
  parseEpubExportOptions,
  resolveExportTypesetting,
  type BookEpubExportOptions,
  type EpubExportOptions,
} from "./epubExportOptions";
import type { PublicationTypesetting } from "../src/editor-core/export/publicationTypesetting";
import { validatePathArg } from "./ipcSecurity";
import { parsePdfExportOptions, type PdfExportOptions } from "./pdfExportOptions";
import type { ProjectIpcBoundary } from "./projectIpc";
import { resolveProjectRootWithFs } from "./projectStore";
import {
  resolveDocumentAssetContext,
  suggestPublicationFileName,
  toPublicationPackageOptions,
  type PublicationHtmlOptions,
} from "./publicationExportShared";
import {
  runDocumentPdfExportOperation,
  type PdfExportDeps,
  type PdfExportIpcResult,
} from "./publicationPdfExportOperation";
import {
  buildPublicationEpub,
  type PublicationEpubCoverFailureReason,
  type PublicationEpubWarning,
} from "./publicationEpubBuild";
import {
  readExactRecord,
  validateSingleDocumentExportRequest,
  type SingleDocumentExportRequestRefusal,
} from "./singleDocumentExportRequestValidation";
import type { ResolveWebBookAssetOriginContext } from "./webBookAssetResolution";
import { currentUiMessage } from "../src/ui/i18n/currentUiText";

function parseAutoTcySnapshot(raw: unknown): WebBookAutoTcySnapshot | null {
  try {
    return normalizeWebBookAutoTcySnapshot(raw);
  } catch {
    return null;
  }
}

// ─── 単体の文書の要求 ─────────────────────────────────────────────────────────────

/** 単体の文書の出力の形式（`'pdf'` は S5b で足した）。 */
export type DocumentPublicationExportFormat = "epub" | "pdf";

export type DocumentPublicationExportPayload = {
  format: "epub";
  /** S1 の要求（`buildSingleDocumentExportRequest`）。 */
  request: SingleDocumentExportRequest;
  /** 画像の解決の基準にする、今の文書のパス（無題なら `null`）。main が境界の中かを確かめる。 */
  documentPath: string | null;
  options: EpubExportOptions;
  typography: PublicationTypography;
  autoTcySnapshot: WebBookAutoTcySnapshot;
  /** 表紙の token（プレビューの窓の `exportPreview:chooseEpubCover` が返した値。表紙なしは `null`）。 */
  coverToken: string | null;
};

/** 単体の文書を PDF で書き出す要求（S5b）。表紙は無い。設定は `parsePdfExportOptions` で検査する。 */
export type DocumentPdfExportPayload = {
  format: "pdf";
  request: SingleDocumentExportRequest;
  documentPath: string | null;
  options: PdfExportOptions;
  typography: PublicationTypography;
  autoTcySnapshot: WebBookAutoTcySnapshot;
};

/** EPUB の要求の key（過不足なく）。 */
export const DOCUMENT_PUBLICATION_EXPORT_PAYLOAD_KEYS = [
  "format",
  "request",
  "documentPath",
  "options",
  "autoTcySnapshot",
  "typography",
  "coverToken",
] as const satisfies readonly (keyof DocumentPublicationExportPayload)[];

/** PDF の要求の key（過不足なく。`coverToken` は無い）。 */
export const DOCUMENT_PDF_EXPORT_PAYLOAD_KEYS = [
  "format",
  "request",
  "documentPath",
  "options",
  "autoTcySnapshot",
  "typography",
] as const satisfies readonly (keyof DocumentPdfExportPayload)[];

export type DocumentPublicationExportPayloadRefusal =
  | "not-plain-object"
  | "forbidden-key"
  | "missing-key"
  | "unknown-key"
  | "accessor-property"
  | "invalid-format"
  | `invalid-request:${SingleDocumentExportRequestRefusal}`
  | "invalid-document-path"
  | "invalid-options"
  | "invalid-auto-tcy-snapshot"
  | "invalid-typography"
  | "invalid-cover-token";

export type DocumentPublicationExportPayloadValidation =
  | { ok: true; payload: DocumentPublicationExportPayload | DocumentPdfExportPayload }
  | { ok: false; reason: DocumentPublicationExportPayloadRefusal };

/**
 * 要求の `format` を、getter を呼ばずに覗く（key の表を選ぶため。検査そのものは `readExactRecord` が行う）。
 * plain object の data property の `format` が `'pdf'` のときだけ `'pdf'`、それ以外は `'epub'`（EPUB の表で検査し、
 * 形の違う値は今までどおりの理由で落ちる）。
 */
export function peekDocumentPublicationExportFormat(raw: unknown): DocumentPublicationExportFormat {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return "epub";
  const prototype = Object.getPrototypeOf(raw);
  if (prototype !== Object.prototype && prototype !== null) return "epub";
  const descriptor = Object.getOwnPropertyDescriptor(raw, "format");
  return descriptor && "value" in descriptor && descriptor.value === "pdf" ? "pdf" : "epub";
}

/** IPC で受けた `unknown` を検査する。通った値は、新しく作った object で返す。 */
export function parseDocumentPublicationExportPayload(raw: unknown): DocumentPublicationExportPayloadValidation {
  const format = peekDocumentPublicationExportFormat(raw);
  const record = readExactRecord(raw, format === "pdf" ? DOCUMENT_PDF_EXPORT_PAYLOAD_KEYS : DOCUMENT_PUBLICATION_EXPORT_PAYLOAD_KEYS);
  if (!record.ok) return { ok: false, reason: record.reason };
  const values = record.values;

  if (values.format !== format) return { ok: false, reason: "invalid-format" };

  const request = validateSingleDocumentExportRequest(values.request);
  if (!request.ok) return { ok: false, reason: `invalid-request:${request.reason}` };

  let documentPath: string | null = null;
  if (values.documentPath !== null) {
    const validated = typeof values.documentPath === "string" ? validatePathArg(values.documentPath) : null;
    if (!validated) return { ok: false, reason: "invalid-document-path" };
    documentPath = validated;
  }

  const autoTcySnapshot = parseAutoTcySnapshot(values.autoTcySnapshot);
  const typography = parsePublicationTypography(values.typography);

  if (format === "pdf") {
    const pdfOptions = parsePdfExportOptions(values.options, false);
    if (!pdfOptions) return { ok: false, reason: "invalid-options" };
    if (!autoTcySnapshot) return { ok: false, reason: "invalid-auto-tcy-snapshot" };
    if (!typography) return { ok: false, reason: "invalid-typography" };
    return {
      ok: true,
      payload: { format: "pdf", request: request.request, documentPath, options: pdfOptions, autoTcySnapshot, typography },
    };
  }

  const options = parseEpubExportOptions(values.options, false);
  if (!options) return { ok: false, reason: "invalid-options" };
  if (!autoTcySnapshot) return { ok: false, reason: "invalid-auto-tcy-snapshot" };
  if (!typography) return { ok: false, reason: "invalid-typography" };

  const coverToken = parseEpubCoverToken(values.coverToken);
  if (coverToken === undefined) return { ok: false, reason: "invalid-cover-token" };

  return {
    ok: true,
    payload: { format: "epub", request: request.request, documentPath, options, autoTcySnapshot, typography, coverToken },
  };
}

// ─── 結果 ────────────────────────────────────────────────────────────────────────

/** XML 1.0 で使えない文字が見つかった場所（利用者に見せる。どの値も表示できる形）。 */
export type EpubInvalidCharacterReport = {
  /** 扉・目次・章。それ以外（題名・著者など、本の情報から来た文字）は `'metadata'`。 */
  place: "front-title" | "front-toc" | "chapter" | "metadata";
  chapterNumber?: number;
  /** 節の題名。 */
  sectionTitle: string | null;
  /** `U+0001` の形。 */
  label: string;
  /** 前後の数文字。 */
  context: string;
};

/** 組み立てと保存の結果（単体・Book で共通）。 */
export type EpubExportOutcome =
  | { kind: "saved"; filePath: string; backupWarning?: string; warnings: readonly PublicationEpubWarning[] }
  | { kind: "canceled" }
  | { kind: "write-failed"; errorKind: SaveErrorKind; errorMessage: string; backupWarning?: string }
  | { kind: "missing-chapters"; missingChapterIds: readonly string[] }
  | { kind: "asset-error"; failures: readonly WebBookAssetFailure[] }
  | { kind: "cover-invalid"; reason: PublicationEpubCoverFailureReason }
  /** 表紙の token が、その window の枠と一致しない（別の window・選び直す前・作り話の token）。 */
  | { kind: "cover-unavailable" }
  /**
   * 自己検査で落ちた。利用者に見せるのは XML 1.0 で使えない文字だけ（`invalidCharacters`）。空なら、
   * 内部の不整合（`internal-error` と同じ見せ方）。
   */
  | { kind: "self-check-failed"; invalidCharacters: readonly EpubInvalidCharacterReport[] }
  | { kind: "internal-error" };

export type EpubExportDeps = {
  createBackupBeforeOverwrite: (filePath: string) => Promise<void>;
  showSaveDialog: (opts: Electron.SaveDialogOptions) => Promise<{ canceled: boolean; filePath?: string }>;
  /** その window の表紙の枠（`epubCover.ts` の `store.resolve(windowId, token)`）。 */
  resolveCover: (token: string) => Uint8Array | null;
  /** 既定は `atomicWriteFile`。 */
  writeFile?: (filePath: string, bytes: Uint8Array) => Promise<void>;
  /** 既定は今の時刻。 */
  now?: () => Date;
  /** 既定は `crypto.randomUUID`。 */
  randomUuid?: () => string;
};

function summarizeInvalidCharacters(failures: readonly EpubSelfCheckFailure[]): EpubInvalidCharacterReport[] {
  const reports: EpubInvalidCharacterReport[] = [];
  for (const failure of failures) {
    if (failure.check !== "xml-character") continue;
    const origin = failure.origin;
    reports.push(origin.kind === "section"
      ? {
          place: origin.role,
          ...(origin.chapterNumber !== undefined ? { chapterNumber: origin.chapterNumber } : {}),
          sectionTitle: failure.sectionTitle,
          label: failure.label,
          context: failure.context,
        }
      : { place: "metadata", sectionTitle: null, label: failure.label, context: failure.context });
  }
  return reports;
}

function epubSaveDialogOptions(defaultPath: string): Electron.SaveDialogOptions {
  return {
    defaultPath,
    filters: [
      { name: "EPUB", extensions: ["epub"] },
      { name: "All Files", extensions: ["*"] },
    ],
  };
}

/** 題名から、保存の dialog の既定の名前を作る。 */
export function suggestEpubFileName(title: string): string {
  return suggestPublicationFileName(title, "epub");
}

/**
 * PUBLICATION-EXPORT-PV-4b: EPUB の組み立ての入力のうち、表紙・時刻・UUID を除いた部分（書き出しとプレビューが同じ関数で作る。
 * `documentEpubBuildParts`・`bookEpubBuildParts`）。プレビューは、これに表紙の bytes を足して `buildPublicationEpubFiles` を呼ぶ。
 */
export type EpubBuildParts = {
  source: ExportSource;
  options: PublicationPackageOptions;
  blankPageMode?: EpubBlankPageMode;
  typography: PublicationTypography;
  /** 組版の設定（ぶら下げ・禁則の強さ。S5b）。既定の設定では、EPUB の CSS は S5a までと同じ。 */
  typesetting: PublicationTypesetting;
  resolveAssetOrigin: ResolveWebBookAssetOriginContext;
};

type EpubExportInput = EpubBuildParts & {
  coverToken: string | null;
  /** 保存の dialog の既定（フォルダつき、または名前だけ）。 */
  defaultPath: string;
};

/** PV-4b: 単体の文書の EPUB の組み立ての入力（検査を通した要求から。書き出しとプレビューで同じ）。 */
export function documentEpubBuildParts(
  payload: DocumentPublicationExportPayload,
  resolveAssetOrigin: ResolveWebBookAssetOriginContext,
): EpubBuildParts {
  const { blankPageMode, hangingPunctuation, lineBreak, bodyFont, headingFont, ...epubOptions } = payload.options;
  return {
    source: buildSingleDocumentExportSource(payload.request),
    options: toPackageOptions(epubOptions, payload.autoTcySnapshot),
    blankPageMode,
    typesetting: resolveExportTypesetting({ hangingPunctuation, lineBreak }),
    typography: applyEpubFonts(payload.typography, { bodyFont, headingFont }),
    resolveAssetOrigin,
  };
}

/**
 * PV-4b: Book の EPUB の組み立ての入力（`keepFrontmatter` で読んだ章をそのまま渡す。書き出しとプレビューで同じ）。
 * 書字方向は、本（books.json v3）に決めてあれば本の値、無ければ要求の書字方向（画面の表示）。
 */
export function bookEpubBuildParts(input: {
  projectRoot: string;
  book: BookExportBookSummary;
  chapters: readonly BookExportChapterInput[];
  options: BookEpubExportRequest["options"];
}): EpubBuildParts & { coverToken: string | null } {
  const { epub, autoTcySnapshot } = input.options;
  const { writingMode, coverToken, blankPageMode, typography, hangingPunctuation, lineBreak, bodyFont, headingFont, ...epubOptions } = epub;
  const source = buildBookExportSource({
    book: input.book,
    chapters: input.chapters,
    // 本（books.json v3）に書字方向が決めてあれば、そちらを使う。無ければ要求の書字方向（画面の表示）。
    // Book のページビューアと同じ規則（`bookPageViewerOperation.ts`）。EPUB は配る物なので、本の決めを先にする。
    writingMode: input.book.writingMode ?? writingMode,
    fallbackLineBreakPolicy: input.options.lineBreakPolicy,
    enableRuby: true,
  });
  return {
    source,
    options: toPackageOptions(epubOptions, autoTcySnapshot, input.options.boundary),
    blankPageMode,
    typesetting: resolveExportTypesetting({ hangingPunctuation, lineBreak }),
    coverToken,
    typography: applyEpubFonts(typography, { bodyFont, headingFont }),
    resolveAssetOrigin: createBookChapterAssetOriginResolver(input.projectRoot, input.chapters),
  };
}

/** 組み立て（失敗なら dialog を出さない）→ 保存の dialog → backup → atomic な書き込み。 */
export async function buildAndSaveEpub(deps: EpubExportDeps, input: EpubExportInput): Promise<EpubExportOutcome> {
  let cover: { bytes: Uint8Array } | null = null;
  if (input.coverToken !== null) {
    const bytes = deps.resolveCover(input.coverToken);
    if (!bytes) return { kind: "cover-unavailable" };
    cover = { bytes };
  }

  const built = await buildPublicationEpub({
    source: input.source,
    options: input.options,
    blankPageMode: input.blankPageMode,
    typography: input.typography,
    typesetting: input.typesetting,
    cover,
    resolveAssetOrigin: input.resolveAssetOrigin,
    now: deps.now ?? (() => new Date()),
    randomUuid: deps.randomUuid ?? (() => globalThis.crypto.randomUUID()),
  });
  switch (built.kind) {
    case "ok":
      break;
    case "missing-chapters":
      return { kind: "missing-chapters", missingChapterIds: built.missingChapterIds };
    case "asset-validation-failed":
      return { kind: "asset-error", failures: built.failures };
    case "cover-invalid":
      return { kind: "cover-invalid", reason: built.reason };
    case "self-check-failed":
      return { kind: "self-check-failed", invalidCharacters: summarizeInvalidCharacters(built.failures) };
    case "archive-failed":
    case "internal-error":
      return { kind: "internal-error" };
  }

  const dialogResult = await deps.showSaveDialog(epubSaveDialogOptions(input.defaultPath));
  if (dialogResult.canceled || !dialogResult.filePath) return { kind: "canceled" };

  let backupWarning: string | undefined;
  try {
    await deps.createBackupBeforeOverwrite(dialogResult.filePath);
  } catch (error) {
    backupWarning = `pre-save backup failed: ${error instanceof Error ? error.message : String(error)}`;
    console.warn("[Nyoze]", backupWarning);
  }

  try {
    await (deps.writeFile ?? atomicWriteFile)(dialogResult.filePath, built.buffer);
    return { kind: "saved", filePath: dialogResult.filePath, backupWarning, warnings: built.warnings };
  } catch (error) {
    const { errorKind, errorMessage } = classifySaveError(error);
    return { kind: "write-failed", errorKind, errorMessage, backupWarning };
  }
}

function toPackageOptions(
  options: PublicationHtmlOptions,
  autoTcy: WebBookAutoTcySnapshot,
  boundary?: PublicationPackageOptions["boundary"],
): PublicationPackageOptions {
  return toPublicationPackageOptions(options, autoTcy, boundary);
}

// ─── 単体の文書 ────────────────────────────────────────────────────────────────

export type DocumentPublicationExportErrorKind =
  | "validation"
  | "canceled"
  | SaveErrorKind
  | "source-document-unavailable"
  | "asset-error"
  | "cover-invalid"
  | "cover-unavailable"
  | "self-check-failed"
  | "internal-error";

export type DocumentPublicationExportIpcResult =
  | { saved: true; filePath: string; backupWarning?: string; warnings: readonly PublicationEpubWarning[] }
  | {
      saved: false;
      errorKind: DocumentPublicationExportErrorKind;
      errorMessage?: string;
      backupWarning?: string;
      /** `validation` のとき、検査で落ちた理由（開発・試験用。利用者には見せない）。 */
      validationReason?: DocumentPublicationExportPayloadRefusal;
      assetFailures?: readonly WebBookAssetFailure[];
      coverReason?: PublicationEpubCoverFailureReason;
      invalidCharacters?: readonly EpubInvalidCharacterReport[];
    };

/**
 * 単体の文書を書き出す。EPUB はここで、PDF（`format: 'pdf'`）は `runDocumentPdfExportOperation` で書き出す。
 * 結果は要求の形式の形（EPUB は `{ saved }`、PDF は `{ kind }`）。PDF の deps が無ければ、PDF は内部の誤り。
 */
export async function runDocumentPublicationExportOperation(
  deps: EpubExportDeps,
  boundary: ProjectIpcBoundary,
  rawPayload: unknown,
  pdfDeps?: PdfExportDeps,
): Promise<DocumentPublicationExportIpcResult | PdfExportIpcResult> {
  const parsed = parseDocumentPublicationExportPayload(rawPayload);
  if (!parsed.ok) {
    if (peekDocumentPublicationExportFormat(rawPayload) === "pdf") {
      return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidRequest"), validationReason: parsed.reason };
    }
    return {
      saved: false,
      errorKind: "validation",
      errorMessage: currentUiMessage("exportError.invalidRequest"),
      validationReason: parsed.reason,
    };
  }
  if (parsed.payload.format === "pdf") {
    if (!pdfDeps) return { kind: "internal-error" };
    return runDocumentPdfExportOperation(pdfDeps, boundary, parsed.payload);
  }
  return runDocumentEpubExport(deps, boundary, parsed.payload);
}

async function runDocumentEpubExport(
  deps: EpubExportDeps,
  boundary: ProjectIpcBoundary,
  payload: DocumentPublicationExportPayload,
): Promise<DocumentPublicationExportIpcResult> {
  // 画像の解決の境界は、今の Web Book の単体の書き出しと同じ（`resolveWebBookDocumentExportContent`）。
  const assets = resolveDocumentAssetContext(boundary, payload.documentPath);
  const realPath = assets.realPath;
  const resolveAssetOrigin = assets.resolveAssetOrigin;

  const fileName = suggestEpubFileName(payload.request.title);
  const outcome = await buildAndSaveEpub(deps, {
    ...documentEpubBuildParts(payload, resolveAssetOrigin),
    coverToken: payload.coverToken,
    defaultPath: realPath ? path.join(path.dirname(realPath), fileName) : fileName,
  });

  switch (outcome.kind) {
    case "saved":
      return { saved: true, filePath: outcome.filePath, backupWarning: outcome.backupWarning, warnings: outcome.warnings };
    case "canceled":
      return { saved: false, errorKind: "canceled" };
    case "write-failed":
      return { saved: false, errorKind: outcome.errorKind, errorMessage: outcome.errorMessage, backupWarning: outcome.backupWarning };
    case "asset-error":
      // 無題の文書・境界の外の文書では、画像の基準が無い（今の Web Book と同じ種類の失敗）。
      return assets.sourceDocumentUnavailable()
        ? { saved: false, errorKind: "source-document-unavailable" }
        : { saved: false, errorKind: "asset-error", assetFailures: outcome.failures };
    case "cover-invalid":
      return { saved: false, errorKind: "cover-invalid", coverReason: outcome.reason };
    case "cover-unavailable":
      return { saved: false, errorKind: "cover-unavailable" };
    case "self-check-failed":
      return { saved: false, errorKind: "self-check-failed", invalidCharacters: outcome.invalidCharacters };
    case "missing-chapters":
    case "internal-error":
      return { saved: false, errorKind: "internal-error" };
  }
}

// ─── Book ────────────────────────────────────────────────────────────────────────

export type BookEpubExportRequest = {
  selector: BookExportBookSelector;
  options: {
    epub: BookEpubExportOptions;
    autoTcySnapshot: WebBookAutoTcySnapshot;
    boundary?: PublicationPackageOptions["boundary"];
    /**
     * 章の frontmatter で改行の方式が決まらないときの方式（アプリの既定の方式。エディタでその章を新しいタブに
     * 開いたときと同じ読み方にする。D16）。必須（renderer の送り忘れを、main が既定で埋めない）。
     */
    lineBreakPolicy: LineBreakPolicy;
  };
};

export type BookEpubExportIpcResult =
  | {
      kind: "saved";
      filePath: string;
      backupWarning?: string;
      conversionWarnings: [];
      chapterLoadWarnings: BookExportChapterLoadWarning[];
      epubWarnings: readonly PublicationEpubWarning[];
    }
  | { kind: "canceled" }
  | { kind: "write-failed"; errorKind: SaveErrorKind; errorMessage: string; backupWarning?: string }
  | { kind: "loader-failed"; failure: BookExportChapterLoadFailure }
  | {
      kind: "conversion-failed";
      reason: "missing-chapters";
      plan: readonly BookExportChapterPlan[];
      chapterLoadWarnings: BookExportChapterLoadWarning[];
    }
  | { kind: "asset-error"; failures: readonly WebBookAssetFailure[]; chapterLoadWarnings: BookExportChapterLoadWarning[] }
  | { kind: "cover-invalid"; reason: PublicationEpubCoverFailureReason }
  | { kind: "cover-unavailable" }
  | { kind: "self-check-failed"; invalidCharacters: readonly EpubInvalidCharacterReport[] }
  | { kind: "internal-error" }
  | { kind: "validation-failed"; errorMessage: string }
  | { kind: "not-in-project" };

/**
 * Book を EPUB で書き出す。章は disk から読む（今の Book の書き出しと同じ loader。未保存の内容は扱わない）。
 * projectRoot は renderer から受け取らず、今の文書のパスから main が解決する。
 */
export async function runBookEpubExportOperation(
  deps: EpubExportDeps,
  boundary: ProjectIpcBoundary,
  rawFilePath: unknown,
  request: BookEpubExportRequest,
): Promise<BookEpubExportIpcResult> {
  const realPath = resolveBoundedDocumentPath(boundary, rawFilePath);
  if (!realPath) return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidSourcePath") };
  const project = resolveProjectRootWithFs(realPath, boundary.getWorkspaceRoot());
  if (!project) return { kind: "not-in-project" };

  // 章の frontmatter を、改行の方式と Markdown options を決めるためだけに読む（設計 §2.7）。
  const loaded = await loadBookExportChaptersForProject(project.projectRoot, request.selector, { keepFrontmatter: true });
  if (loaded.kind !== "ok") return { kind: "loader-failed", failure: loaded };

  const outcome = await buildAndSaveEpub(deps, {
    ...bookEpubBuildParts({ projectRoot: project.projectRoot, book: loaded.book, chapters: loaded.chapters, options: request.options }),
    defaultPath: path.join(path.dirname(realPath), suggestEpubFileName(loaded.book.name)),
  });

  switch (outcome.kind) {
    case "saved":
      return {
        kind: "saved",
        filePath: outcome.filePath,
        backupWarning: outcome.backupWarning,
        conversionWarnings: [],
        chapterLoadWarnings: loaded.warnings,
        epubWarnings: outcome.warnings,
      };
    case "missing-chapters":
      return {
        kind: "conversion-failed",
        reason: "missing-chapters",
        plan: planLoadedBookExportChapters(loaded),
        chapterLoadWarnings: loaded.warnings,
      };
    case "asset-error":
      return { kind: "asset-error", failures: outcome.failures, chapterLoadWarnings: loaded.warnings };
    default:
      return outcome;
  }
}
