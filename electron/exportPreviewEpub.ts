/**
 * PUBLICATION-EXPORT-PV-4b: プレビューの窓の EPUB のタブの中身。
 *
 * - 見せるファイルは、書き出しと同じ関数（`documentEpubBuildParts`・`bookEpubBuildParts` → `buildPublicationEpubFiles`。zip の前の
 *   自己検査まで）が作った一覧そのもの（zip にしない）。**書き出しの EPUB の中のファイルとバイト単位で同じ**（XHTML・CSS・画像。
 *   `tests/publication-export-pv4b.test.ts`）。EPUB の出力の関数は変えない（第二の変換を持たない）。
 * - 中身の view は、PDF・Web Book と同じ session（`nyoze-preview`）・同じ view の設定・同じ守りの `WebContentsView` で、EPUB の
 *   job（種類 `epub`。ファイルは `doc/` の下に置き、`doc/EPUB/xhtml/…` から `../css/nyoze.css`・`../images/…` がそのまま解決する）
 *   を直接読む。XHTML の応答には、表が script を許さない固定の CSP を付ける（`epubPreviewCsp.ts`）。
 * - 表示の単位は spine の 1 ファイルずつ。章の切り替え（左の欄・前・次）は main の `loadURL`（同じ job の登録したファイルだけ）。
 * - 本の中のリンク: 守り（`will-frame-navigate`・`will-navigate` の `preventDefault`）は弱めない。止めた URL（main frame）が同じ job
 *   の spine のファイルを指すときだけ、
 *   章の切り替えと同じ経路で表示する（fragment があればその位置へ。検査した値だけ）。それ以外（job の外・spine の外・外の URL）は
 *   止めるだけ。同じファイルの中の `#id` は Chromium のまま（`will-navigate` が出ない）。
 * - 作り直し（設定の欄・読み直し・表紙）: Web Book と同じ形（世代で古いものを捨てる。設定の欄は 300 ms でまとめる。組んでいる途中の
 *   view は、見せている view のすぐ後ろに見せたまま置く。Chromium は隠した view を描画しない）。同じ href（無ければ同じ章の最初の
 *   ファイル、それも無ければ先頭）を表示し、読んでいた位置を比率で戻す（読む式は読むだけの固定の式）。
 * - 上の帯の文字の大きさ・背景は、表示を試すだけ（保存しない）。中身へ入れる CSS は固定の文字列だけ（`insertCSS`。読み込みのたびに
 *   入れ直す）。
 * - PV-4b2: 表示の種類（`page`・`scroll`）。ページの表示は `exportPreviewEpubPages.ts`（表示だけの CSS で `<body>` をページの箱に
 *   し、段組みで 1 ページずつに分ける）。ページの送り（上の帯・キー）は 1 ページずつで、章の境目は次・前のファイル（前のファイルは
 *   その最後のページ）。今のページは main が持ち（`page`）、送りの式は検査した整数だけで `<body>` の scroll を書く。位置（比率 ＝
 *   ページ ÷（数 − 1））は、作り直し・表示の変更・大きさの変更・種類の切り替えで保つ。キーは、中身の view を押した後も
 *   `before-input-event` で受ける（`deps.onKey`。受けたキーだけ止める）。スクロールの表示は PV-4b のまま。
 * - PV-4b2 追記（作者の確認の後）: ページの表示では、見えている view（`current`）を別の文書へ移さない（移すと、新しい文書を
 *   組んでからページの CSS が入るまでの間に、組む前の白い画面と巻物の形が見える）。別のファイル（と fragment）へ移るときは、裏の
 *   view で読み込み、表示の CSS を入れて着く所へ揃え、その形を描き終えてから（rAF 2 回を待つ固定の式。表示のためだけ）入れ替える
 *   （作り直しの `pending` と同じ置き方: `current` のすぐ後ろ、同じ矩形に見せたまま置く。Chromium は隠した view を描画しない）。位置は入れ替えのときに 1 回だけ知らせ、読み込みの途中は
 *   知らせない（ページの表示の間に `page: null` を知らせない）。組んでいる間に押した送り（次・前）は、裏で組んでいる行き先から
 *   数える（1 ページずつ進む）。ほかの移動（最初・最後・左の欄・前後のファイル・本の中のリンク）は、組んでいる移動を捨てて
 *   新しく始める。同じファイルの中のページの送りは、今までどおり見えている view で動かす。見えている view が keyboard focus を
 *   持っていたら、入れ替えた view へ移す。
 * - PV-4b2 追記（作者の確認の後の直し 2、12/14）: (A) 裏の view は行き先へ文書をまたぐ移動 1 回で着く（新しい view は最初の読み込みを
 *   `path#fragment` で行う。使い回す view が行き先と同じファイルにあって fragment があるときは使い回さない。Electron 45 は同じ
 *   文書の中の `loadURL` を ERR_FAILED で返すことがあり、見出しへの移動が捨てられていた）。(B)(C) 上の帯は本全体のページの番号
 *   だけ（`bookPage`）。数える専用の隠した view で本全体のページと見出しのページを数える（`exportPreviewEpubCount.ts`）。(D) 左の欄の
 *   印は今いる見出し（ページの表示は今のページまでに始まった見出し、スクロールの表示は画面の読み始めの側から 4 分の 1 の所までに
 *   始まった見出し。`resolveEpubCurrentHeading`）。
 *
 * Electron の実物は import しない（main が渡す）。
 */
import type { WebContentsView } from "electron";
import { randomUUID } from "node:crypto";
import type { BookExportChapterInput } from "../src/editor-core/export/bookExportAssembly";
import type { EpubFile, EpubNavigationOutline } from "../src/editor-core/export/epubPackage";
import {
  capExportPreviewEpubText,
  EXPORT_PREVIEW_EPUB_MAX_HEADINGS,
  type ExportPreviewContentBounds,
  type ExportPreviewEpubDisplay,
  type ExportPreviewEpubErrorKind,
  type ExportPreviewEpubHeading,
  type ExportPreviewEpubItem,
  type ExportPreviewEpubLocation,
  type ExportPreviewEpubPagePosition,
  type ExportPreviewPageAction,
} from "../src/ui/export-preview/exportPreviewProtocol";
import { epubPagePositionRatio, resolveEpubPageStep } from "../src/ui/export-preview/exportPreviewEpubPageModel";
import {
  checkEpubAroundColor,
  checkEpubPreviewFragment,
  epubBookPagePosition,
  EPUB_FRAME_PAINTED_SCRIPT,
  epubMovePageScript,
  epubPageBox,
  epubPageDisplayCss,
  epubPageResult,
  epubScrollHeadingResult,
  epubScrollHeadingScript,
  resolveEpubCurrentHeading,
  type EpubPageBox,
  type EpubPageTarget,
} from "./exportPreviewEpubPages";
import { createEpubPageCounter, type EpubCountCounters } from "./exportPreviewEpubCount";
import type { ParsedBookExportIpcPayload } from "./bookExportOperation";
import type { BookExportBookSummary } from "./bookExportChapterLoader";
import type { ExportPreviewEnvironment, ExportPreviewEpubViewHandle } from "./exportPreviewEnvironment";
import { parsePdfPrintUrl, PDF_PRINT_DOCUMENT_PREFIX, type PdfPrintFile, type PdfPrintFiles } from "./pdfPrintWindow";
import type { ProjectIpcBoundary } from "./projectIpc";
import {
  buildPublicationEpubFiles,
  type PublicationEpubCoverFailureReason,
  type PublicationEpubWarning,
} from "./publicationEpubBuild";
import {
  bookEpubBuildParts,
  documentEpubBuildParts,
  type BookEpubExportRequest,
  type DocumentPublicationExportPayload,
} from "./publicationExportOperation";
import { resolveDocumentAssetContext } from "./publicationExportShared";

// ─── 組み立て（書き出しと同じ関数） ──────────────────────────────────────────────────

/** 組み立ての入力（単体の文書は書き出しの検査を通した要求、Book は開いた・読み直した時点の章の写しと書き出しの要求）。 */
export type ExportPreviewEpubBuildInput =
  | { kind: "document"; payload: DocumentPublicationExportPayload }
  | {
      kind: "book";
      projectRoot: string;
      book: BookExportBookSummary;
      /** `keepFrontmatter` で読んだ形のまま（書き出しと同じ。本文だけにしない）。 */
      chapters: readonly BookExportChapterInput[];
      request: BookEpubExportRequest;
    };

export type ExportPreviewEpubBuild =
  | {
      kind: "ok";
      files: readonly EpubFile[];
      warnings: readonly PublicationEpubWarning[];
      /** PV-4b2 追記: nav の項目とファイルの先頭の見出し（書き出しと同じ組み立てがメモリーで渡す。無ければ見出しを出さない）。 */
      outline?: EpubNavigationOutline;
    }
  | { kind: "error"; error: Exclude<ExportPreviewEpubErrorKind, "render-failed">; coverReason: PublicationEpubCoverFailureReason | null };

/**
 * 見せるファイルを作る（書き出しと同じ入力の関数と、書き出しと同じ一覧を作る段）。表紙は bytes で受ける（token は main の
 * controller だけが持つ）。失敗は書き出しと同じ種類に写す。
 */
export async function buildExportPreviewEpub(
  boundary: ProjectIpcBoundary,
  input: ExportPreviewEpubBuildInput,
  cover: Uint8Array | null,
): Promise<ExportPreviewEpubBuild> {
  let sourceDocumentUnavailable = (): boolean => false;
  let parts: ReturnType<typeof documentEpubBuildParts>;
  if (input.kind === "document") {
    const assets = resolveDocumentAssetContext(boundary, input.payload.documentPath);
    sourceDocumentUnavailable = assets.sourceDocumentUnavailable;
    parts = documentEpubBuildParts(input.payload, assets.resolveAssetOrigin);
  } else {
    // 表紙は bytes で渡す（token は書き出しの要求のためのもの。プレビューは controller が引いた bytes を使う）。
    const { coverToken, ...bookParts } = bookEpubBuildParts({
      projectRoot: input.projectRoot,
      book: input.book,
      chapters: input.chapters,
      options: input.request.options,
    });
    void coverToken;
    parts = bookParts;
  }
  const built = await buildPublicationEpubFiles({
    ...parts,
    cover: cover ? { bytes: cover } : null,
    // 時刻と識別子は package.opf だけに入る（見せるファイルには入らない）。
    now: () => new Date(),
    randomUuid: () => randomUUID(),
  });
  const failed = (error: Exclude<ExportPreviewEpubErrorKind, "render-failed">): ExportPreviewEpubBuild =>
    ({ kind: "error", error, coverReason: null });
  switch (built.kind) {
    case "ok":
      return { kind: "ok", files: built.files, warnings: built.warnings, outline: built.outline };
    case "missing-chapters":
      return failed("missing-chapters");
    case "asset-validation-failed":
      // 無題の文書・境界の外の文書では、画像の基準が無い（書き出しと同じ種類の失敗）。
      return failed(sourceDocumentUnavailable() ? "source-document-unavailable" : "asset-error");
    case "cover-invalid":
      return { kind: "error", error: "cover-invalid", coverReason: built.reason };
    case "self-check-failed":
      // 利用者に見せるのは、EPUB に書けない文字だけ（書き出しと同じ）。ほかの自己検査の失敗は内部の誤り。
      return failed(built.failures.some((failure) => failure.check === "xml-character") ? "invalid-characters" : "internal-error");
    default:
      return failed("internal-error");
  }
}

/** Book の書き出しの検査（`parseBookExportIpcPayload`）を通した要求 → Book の EPUB の書き出しの要求（`main.ts` の EPUB の枝と同じ形）。 */
export function toBookEpubExportRequest(parsed: ParsedBookExportIpcPayload): BookEpubExportRequest | null {
  const options = parsed.request.options;
  if (parsed.request.format !== "epub" || !options?.epub || !options.autoTcySnapshot || !options.lineBreakPolicy) return null;
  return {
    selector: parsed.request.selector,
    options: { epub: options.epub, autoTcySnapshot: options.autoTcySnapshot, boundary: options.boundary, lineBreakPolicy: options.lineBreakPolicy },
  };
}

// ─── 見せるファイルと章の一覧（純粋） ─────────────────────────────────────────────────

/** job に置くファイルの由来（本文・表紙のページ・CSS・画像）。mimetype・container・package.opf・nav.xhtml は置かない。 */
const SHOWN_ORIGINS = new Set<EpubFile["origin"]["kind"]>(["cover-page", "section", "stylesheet", "image", "cover-image"]);

const CONTENT_TYPES: Record<string, string> = {
  xhtml: "application/xhtml+xml",
  css: "text/css; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

/** EPUB の中の path → job の path（`doc/` の下。中の相対の参照がそのまま解決する）。 */
export function epubPreviewPath(epubPath: string): string {
  return PDF_PRINT_DOCUMENT_PREFIX + epubPath;
}

export type EpubPreviewPlan = {
  /** job に置くファイル（中身は zip の中と同じ bytes）。 */
  files: PdfPrintFiles;
  /** 表示の単位（spine の順の job の path）。 */
  spine: readonly string[];
  /** 左の欄の章の一覧。 */
  items: readonly ExportPreviewEpubItem[];
  /** spine の各ファイルの項目の番号。 */
  itemOfFile: readonly number[];
  /** PV-4b2 追記: 左の欄の見出し（nav と同じ並び。上限まで）と、その行き先（spine の番号と、検査した fragment）。 */
  headings: readonly EpubPreviewHeading[];
  /**
   * PV-4b2 追記: spine の各ファイルの、ページの数を数え終える前（そのファイルの見出しのページが分かる前）の今の印の見出し
   * （`ExportPreviewEpubLocation` の `heading`）。作者の確認の後の直し 2: 上の帯の名前は無くした。
   */
  marks: readonly (number | null)[];
};

export type EpubPreviewHeading = ExportPreviewEpubHeading & { file: number; fragment: string | null };

function itemKindOf(origin: EpubFile["origin"]): ExportPreviewEpubItem["kind"] | null {
  if (origin.kind === "cover-page") return "cover";
  if (origin.kind !== "section") return null;
  return origin.role === "front-title" ? "title" : origin.role === "front-toc" ? "toc" : "chapter";
}

/** 一覧を作る段の結果 → job のファイル・spine・章の一覧（純粋）。PV-4b2 追記: 左の欄の見出しと、数え終える前の今の印。 */
export function planEpubPreview(
  files: readonly EpubFile[],
  outline: EpubNavigationOutline = { toc: [], startHeadings: [] },
): EpubPreviewPlan {
  const jobFiles = new Map<string, PdfPrintFile>();
  const spine: string[] = [];
  const items: ExportPreviewEpubItem[] = [];
  const itemOfFile: number[] = [];
  for (const file of files) {
    if (!SHOWN_ORIGINS.has(file.origin.kind)) continue;
    const extension = file.path.slice(file.path.lastIndexOf(".") + 1).toLowerCase();
    const contentType = CONTENT_TYPES[extension];
    if (!contentType) continue;
    const path = epubPreviewPath(file.path);
    jobFiles.set(path, {
      bytes: typeof file.data === "string" ? Buffer.from(file.data, "utf8") : file.data,
      contentType,
    });
    const kind = itemKindOf(file.origin);
    if (!kind) continue;
    const chapterNumber = file.origin.kind === "section" && kind === "chapter" ? file.origin.chapterNumber ?? null : null;
    const title = file.origin.kind === "section" ? file.origin.title : "";
    const last = items[items.length - 1];
    // 改ページで分けた章（同じ章の番号の続くファイル）は 1 つの項目にまとめる。
    if (last && kind === "chapter" && last.kind === "chapter" && last.chapterNumber === chapterNumber && itemOfFile[spine.length - 1] === items.length - 1) {
      items[items.length - 1] = { ...last, fileCount: last.fileCount + 1 };
    } else {
      items.push({ kind, chapterNumber, title, firstFile: spine.length, fileCount: 1 });
    }
    itemOfFile.push(items.length - 1);
    spine.push(path);
  }
  const { headings, marks } = planEpubPreviewHeadings(spine, items, itemOfFile, outline);
  return { files: jobFiles, spine, items, itemOfFile, headings, marks };
}

/**
 * PV-4b2 追記: 左の欄の見出しと、spine の各ファイルの数え終える前の今の印（純粋）。
 *
 * - 見出し: nav の目次の項目のうち、章の始まりの印（章そのもの。左の欄では項目の行）を除いたもの。並びは nav と同じ。段は、章の
 *   始まりの印があれば 1 つ浅くする（章の下の 1 段目が 1）。数と字の長さに上限を付ける。
 * - 数え終える前の今の印（章の項目のファイルだけ。表紙・扉・目次は `null`）: (1) そのファイルの先頭の見出し（`startHeadings`）が
 *   左の欄にあればその番号（欄の上限の外なら `null`）、(2) 先頭の見出しが無ければ、同じ項目の中で、このファイルより前のファイルに
 *   ある目次の見出しのうち最後のもの（欄の上限の外なら `null`）、(3) それも無ければ `null`（印は項目に付ける）。
 * - 作者の確認の後の直し 2: 今のページ（ページの表示）・スクロールの位置（スクロールの表示）が分かれば、印は今いる見出し
 *   （`resolveEpubCurrentHeading`）。上の帯の名前は無くした。
 */
export function planEpubPreviewHeadings(
  spine: readonly string[],
  items: readonly ExportPreviewEpubItem[],
  itemOfFile: readonly number[],
  outline: EpubNavigationOutline,
): Pick<EpubPreviewPlan, "headings" | "marks"> {
  const fileOfPath = new Map<string, number>();
  spine.forEach((path, index) => fileOfPath.set(path, index));
  const shallower = outline.toc.some((entry) => entry.chapterRoot) ? 1 : 0;
  // nav の見出しのすべて（印の (2) は上限を超えた見出しも見る）と、左の欄に出す番号（上限の中だけ）。
  const all: { file: number; item: number; id: string; index: number | null }[] = [];
  const headings: EpubPreviewHeading[] = [];
  for (const entry of outline.toc) {
    if (entry.chapterRoot) continue;
    const file = fileOfPath.get(epubPreviewPath(entry.path));
    if (file === undefined) continue;
    const item = itemOfFile[file];
    if (items[item]?.kind !== "chapter") continue;
    const text = capExportPreviewEpubText(entry.text);
    let index: number | null = null;
    if (headings.length < EXPORT_PREVIEW_EPUB_MAX_HEADINGS) {
      index = headings.length;
      headings.push({
        item,
        text,
        level: Math.min(6, Math.max(1, entry.level - shallower)),
        file,
        fragment: checkEpubPreviewFragment(entry.fragment),
      });
    }
    all.push({ file, item, id: entry.id, index });
  }
  const startOfFile = new Map<number, { id: string; text: string }>();
  for (const start of outline.startHeadings) {
    const file = fileOfPath.get(epubPreviewPath(start.path));
    if (file !== undefined && !startOfFile.has(file) && start.text.trim().length > 0) startOfFile.set(file, start);
  }
  const marks = spine.map((_path, file): number | null => {
    const item = itemOfFile[file];
    if (items[item]?.kind !== "chapter") return null;
    const start = startOfFile.get(file);
    if (start) return all.find((heading) => heading.file === file && heading.id === start.id)?.index ?? null;
    let before: (typeof all)[number] | null = null;
    for (const heading of all) if (heading.item === item && heading.file < file) before = heading;
    return before?.index ?? null;
  });
  return { headings, marks };
}

/** 項目の同一性（作り直しの前後で「同じ章」を探す）。 */
function itemKey(item: ExportPreviewEpubItem): string {
  return item.kind + ":" + (item.chapterNumber ?? "");
}

/**
 * 作り直した後に見せるファイル（同じ href、無ければ同じ章の最初のファイル、それも無ければ先頭）と、位置を戻すか（同じ href のとき
 * だけ）。
 */
export function resolveEpubRestartFile(
  plan: Pick<EpubPreviewPlan, "spine" | "items">,
  previous: { path: string; item: ExportPreviewEpubItem | null } | null,
): { file: number; samePath: boolean } {
  if (!previous) return { file: 0, samePath: false };
  const same = plan.spine.indexOf(previous.path);
  if (same >= 0) return { file: same, samePath: true };
  if (previous.item) {
    const key = itemKey(previous.item);
    const item = plan.items.find((candidate) => itemKey(candidate) === key);
    if (item) return { file: item.firstFile, samePath: false };
  }
  return { file: 0, samePath: false };
}

export type EpubPreviewLinkDecision = { kind: "show"; path: string; fragment: string | null } | { kind: "ignore" };

/**
 * 止めた移動の URL を分ける（純粋）。同じ job の spine のファイルだけ表示する。fragment は形を検査し、形が違えば落とす（ファイルは
 * 見せる）。job の外・spine の外（CSS・画像・知らない path）・外の URL・形の違う URL は止めるだけ。
 */
export function classifyEpubPreviewLink(url: string, jobId: string, spine: ReadonlySet<string>): EpubPreviewLinkDecision {
  const parsed = parsePdfPrintUrl(url);
  if (!parsed || parsed.jobId !== jobId || !spine.has(parsed.filePath)) return { kind: "ignore" };
  const hash = url.indexOf("#");
  const raw = hash >= 0 ? url.slice(hash + 1) : "";
  return { kind: "show", path: parsed.filePath, fragment: checkEpubPreviewFragment(raw) };
}

// ─── 表示（固定の CSS と、読むだけの固定の式） ─────────────────────────────────────────────

/** 上の帯の表示 → 中身へ入れる CSS（固定の文字列。値は 5 段の数と白・黒だけ）。 */
export function epubPreviewDisplayCss(display: ExportPreviewEpubDisplay): string {
  const lines = ["html { font-size: " + String(display.fontScale) + "% !important; }"];
  if (display.background === "black") {
    // 背景を黒・本文を白に。リンクは黒の上で読める色。見出し・ルビは本文の色を継ぐ（EPUB の CSS は色を持たない）。
    // ハイライト（`mark`）は UA の色のまま（黄の上の黒）。
    lines.push(
      "html, body { background-color: #000000 !important; color: #f2f2f2 !important; }",
      "a:link, a:visited { color: #9fc0ff !important; }",
    );
  } else {
    lines.push("html, body { background-color: #ffffff !important; color: #000000 !important; }");
  }
  return lines.join("\n");
}

export function epubPreviewBackgroundColor(display: ExportPreviewEpubDisplay): string {
  return display.background === "black" ? "#000000" : "#ffffff";
}

/** 読んでいた位置（比率。先頭 0・最後 1）を読む式（読むだけ。縦書きは横の scroll）。 */
export const EPUB_READ_POSITION_SCRIPT = `(() => {
  const el = document.scrollingElement;
  if (!el) return null;
  const vertical = String(getComputedStyle(document.documentElement).writingMode || '').indexOf('vertical') === 0;
  const max = vertical ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
  if (!(max > 0)) return 0;
  const at = vertical ? Math.abs(el.scrollLeft) : el.scrollTop;
  return Math.min(1, Math.max(0, at / max));
})()`;

/** 比率の位置へ戻す式（固定の式。値は検査した比率だけ）。縦書き（右から左）は `scrollLeft` を負の向きに。 */
export function epubRestorePositionScript(ratio: number): string {
  const value = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  return `(async () => {
  const el = document.scrollingElement;
  if (!el) return false;
  void el.scrollWidth;
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
  const vertical = String(getComputedStyle(document.documentElement).writingMode || '').indexOf('vertical') === 0;
  const ratio = ${JSON.stringify(value)};
  if (vertical) el.scrollLeft = -Math.round(ratio * Math.max(0, el.scrollWidth - el.clientWidth));
  else el.scrollTop = Math.round(ratio * Math.max(0, el.scrollHeight - el.clientHeight));
  return true;
})()`;
}

/** 読んだ値 → 比率（読めなければ `null`）。 */
export function epubPositionRatio(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null;
}

// ─── 中身の view（作り直し・章の切り替え・表示） ─────────────────────────────────────────

export type ExportPreviewEpubStatus = {
  phase: "idle" | "building" | "ready" | "error";
  error: ExportPreviewEpubErrorKind | null;
  coverInvalidReason: PublicationEpubCoverFailureReason | null;
  items: readonly ExportPreviewEpubItem[];
  /** PV-4b2 追記: 左の欄の見出し。 */
  headings: readonly ExportPreviewEpubHeading[];
  /**
   * PV-4b2: `page` はページの表示の今のページ（スクロールの表示・数える前は `null`）。追記: 今の印の見出し。直し 2: 本全体の
   * ページの番号（`bookPage`）。
   */
  location: ExportPreviewEpubLocation | null;
};

/** PV-4b2: 中身の view の `before-input-event` の値（Electron の `Input` の使う部分）。 */
export type ExportPreviewEpubKeyInput = { type: string; key: string; shift: boolean; control: boolean; alt: boolean; meta: boolean };

export type ExportPreviewEpubPaneDeps<Input> = {
  environment: Pick<ExportPreviewEnvironment, "openEpubView">;
  host: {
    /** view を付ける。`below` があれば、そのすぐ後ろ（見せている view の後ろ）に置く。 */
    attach: (view: WebContentsView, below: WebContentsView | null) => void;
    detach: (view: WebContentsView) => void;
    bounds: () => ExportPreviewContentBounds;
  };
  /** 今の入力。作れなければ `null`。 */
  input: () => Input | null;
  build: (input: Input) => Promise<ExportPreviewEpubBuild>;
  onStatus: (status: ExportPreviewEpubStatus) => void;
  /** 見せている view が keyboard focus を得た。 */
  onFocus: (webContentsId: number) => void;
  /** 見えていない view が keyboard focus を得た。 */
  onStrayFocus: () => void;
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  debounceMs: number;
  display: ExportPreviewEpubDisplay;
  /** PV-4b2: ページの表示の中央の背景（PDF のタブと同じ色。`#rrggbb`）。 */
  around: () => string;
  /** PV-4b2: 見せている view で押したキー（操作に変えたら `true`。`preventDefault` する）。 */
  onKey?: (input: ExportPreviewEpubKeyInput) => boolean;
};

export type ExportPreviewEpubPane = {
  ensure: () => void;
  schedule: () => void;
  /** すぐ作り直す（`first` なら先頭のファイル。表紙を選んだとき、表紙のページを見せる）。 */
  rebuild: (startAt?: "first") => void;
  setVisible: (visible: boolean) => void;
  setBounds: (bounds: ExportPreviewContentBounds) => void;
  started: () => boolean;
  webContentsId: () => number | null;
  focus: () => void;
  /** spine の番号のファイルへ（fragment は検査した値）。見せていなければ `false`。 */
  goToFile: (file: number, fragment?: string | null) => boolean;
  goToItem: (item: number) => boolean;
  /** PV-4b2 追記: 左の欄の見出しへ（`headings` の番号）。 */
  goToHeading: (heading: number) => boolean;
  step: (direction: "previous" | "next") => boolean;
  /** PV-4b2: ページの表示のページの送り（スクロールの表示・端・数える前は `false`）。 */
  page: (action: ExportPreviewPageAction) => boolean;
  setDisplay: (display: ExportPreviewEpubDisplay) => void;
  /** 試験・診断: 見せているファイル・spine・今の path・作り直しの回数・ページの表示の数え。 */
  snapshot: () => {
    files: PdfPrintFiles | null;
    spine: readonly string[];
    path: string | null;
    jobId: string | null;
    builds: number;
    counters: ExportPreviewEpubPaneCounters;
  };
  handle: () => ExportPreviewEpubViewHandle | null;
  dispose: () => void;
};

/**
 * PV-4b2 追記: 試験・診断の数え（試験の入口だけが読む）。`crossings` は裏の view で始めた移動の数、`visiblePageNavigations` は
 * ページの表示の間に見えている view が別の文書へ移った（main frame の文書の確定。fragment だけの移動は数えない）数、
 * `pageNullReports` はページの表示の間に `page: null` の位置を知らせた数。
 */
export type ExportPreviewEpubPaneCounters = {
  crossings: number;
  visiblePageNavigations: number;
  pageNullReports: number;
  /** 直し 2: 裏の view を新しく開いた移動のうち、使い回せる view が行き先と同じファイルにあって使わなかった数。 */
  spareSkips: number;
  /** 直し 2: スクロールの表示の今いる見出しを読んだ回数。 */
  scrollHeadingReads: number;
} & EpubCountCounters;

type Shown = {
  handle: ExportPreviewEpubViewHandle;
  plan: EpubPreviewPlan;
  spineSet: ReadonlySet<string>;
  file: number;
  cssKey: string | null;
  /** 表示の CSS を入れる順（1 つずつ。前に入れたものを外してから次へ）。 */
  cssChain: Promise<void>;
  /** 文書の版（`dom-ready` ごとに 1 つ進む。前の文書へ入れた CSS の key を、新しい文書で外そうとしない）。 */
  docVersion: number;
  /** PV-4b2: ページの表示の今のページ（main が持つ。数える前・スクロールの表示は `null`）。 */
  page: ExportPreviewEpubPagePosition | null;
  /** PV-4b2: ページを動かす式の版（後から始めたものだけが答えを置く）。 */
  moveVersion: number;
  /** PV-4b2: ファイルの切り替えの版（読み込みの後に着く所を決めるのは、最後の切り替えだけ）。 */
  navigationVersion: number;
  /** 直し 2: 最後に入れた表示の CSS の数える鍵（`page` を読んだ CSS の鍵を `pageKey` に写す）。 */
  cssCountKey: string | null;
  /** 直し 2: `page` を読んだときの数える鍵（数えた表と同じ鍵のときだけ、本全体の番号と見出しのページを使う）。 */
  pageKey: string | null;
  /** 直し 2: スクロールの表示の、今のファイルの中で始まっている見出しのうち最後のもの（ファイルの見出しの並びの番号。-1 は無し。読む前は `null`）。 */
  scrollFound: number | null;
  /** 直し 2: スクロールの表示の今いる見出しを読んでいる間（同時に 1 つ）と、読んでいる間に来た入力。 */
  scrollReading: boolean;
  scrollAgain: boolean;
};

/** PV-4b2 追記: ページの表示の、裏の view でのファイルの移動。 */
type Crossing = {
  /** 裏の view（`current` のすぐ後ろ、同じ矩形に見せたまま置く）。 */
  back: Shown;
  /** 始めたときの作り直しの世代（作り直しが始まったら入れ替えない）。 */
  generation: number;
  /** 行き先のファイルの中の着く所。 */
  target: EpubPageTarget;
  fragment: string | null;
  /** 組んでいる間に押した送り（次 +1・前 −1）。着いた所から数える。 */
  offset: number;
  /**
   * 前の移動で入れ替えた view を使い回したか（`navigate` で読む。文書をまたぐ移動 1 回）。新しい view は、最初の読み込み（`load`）を
   * 行き先の `path#fragment` で行う（直し 2: 読み込みの後に同じ文書の中の `navigate` をしない。Electron 45 はそれを ERR_FAILED で返す）。
   */
  reused: boolean;
};

/** 直し 2: 数える鍵の組み（plan）の番号（同じ plan のあいだ同じ）。 */
const planSerials = new WeakMap<EpubPreviewPlan, number>();
let nextPlanSerial = 1;
function planSerial(plan: EpubPreviewPlan): number {
  let serial = planSerials.get(plan);
  if (serial === undefined) {
    serial = nextPlanSerial;
    nextPlanSerial += 1;
    planSerials.set(plan, serial);
  }
  return serial;
}

/** 直し 2: 数える鍵（組み・文字の大きさ・ページの箱。背景は入れない）。 */
export function epubCountKey(plan: EpubPreviewPlan, fontScale: number, box: EpubPageBox): string {
  return [planSerial(plan), fontScale, box.left, box.top, box.width, box.height, box.margin].join(",");
}

/** 直し 2: スクロールの表示で、今いる見出しを読み直す中身の view の入力（webContents の `input-event` の種類）。 */
const SCROLL_HEADING_INPUTS = new Set(["mouseWheel", "mouseUp", "keyUp", "gestureScrollEnd", "gestureFlingStart"]);


export function createExportPreviewEpubPane<Input>(deps: ExportPreviewEpubPaneDeps<Input>): ExportPreviewEpubPane {
  let current: Shown | null = null;
  let pending: Shown | null = null;
  /** PV-4b2 追記: ページの表示の、裏の view での移動（1 つだけ。新しい移動が古いものを捨てる）。 */
  let crossing: Crossing | null = null;
  /**
   * PV-4b2 追記: 前の移動で入れ替えた view（隠して窓に付けたまま。次の移動の裏の view に使い回す。2 つの view を交互に使う）。
   * 作り直し（別の組み）では使わない。
   */
  let spare: Shown | null = null;
  const counters: Pick<ExportPreviewEpubPaneCounters, "crossings" | "visiblePageNavigations" | "pageNullReports" | "spareSkips" | "scrollHeadingReads"> = {
    crossings: 0, visiblePageNavigations: 0, pageNullReports: 0, spareSkips: 0, scrollHeadingReads: 0,
  };
  let generation = 0;
  let builds = 0;
  let visible = false;
  let started = false;
  let disposed = false;
  let timer: unknown = null;
  let display = deps.display;
  let displayVersion = 0;
  /** PV-4b2: 最後に受けた中央の大きさのページの箱（変わったときだけ入れ直す）。 */
  let boxKey = "";
  let status: ExportPreviewEpubStatus = { phase: "idle", error: null, coverInvalidReason: null, items: [], headings: [], location: null };

  const paged = (): boolean => display.kind === "page";
  const report = (next: Partial<ExportPreviewEpubStatus>): void => {
    status = { ...status, ...next };
    if (paged() && status.location !== null && status.location.page === null) counters.pageNullReports += 1;
    deps.onStatus(status);
  };
  /**
   * 直し 2: 数えた表のうち、今の表示の鍵で数え、この view の今のページも同じ鍵で読んだもので、このファイルの数があるもの（無ければ
   * `null`。文字の大きさ・ページの箱を変えた直後から、数え直して読み直すまでは `null`）。
   */
  const countedFor = (shown: Shown) => {
    const table = counter.table();
    const key = countKeyOf(shown.plan);
    if (!table || table.plan !== shown.plan || key === null || table.key !== key || shown.pageKey !== key) return null;
    return table.counts[shown.file] === null ? null : table;
  };
  /**
   * 直し 2: 今の印の見出し。ページの表示は、今のページまでに始まった見出し（今のファイルの見出しのページが分かってから）。スクロール
   * の表示は、画面の読み始めの側から 4 分の 1 の所までに始まった見出し（読んでから）。分かる前は、ファイルの先頭の見出し（無ければ
   * 前のファイルの最後の見出し）。
   */
  const headingOf = (shown: Shown): number | null => {
    const plan = shown.plan;
    const fallback = plan.marks[shown.file] ?? null;
    if (paged()) {
      const page = shown.page;
      const table = page ? countedFor(shown) : null;
      if (!page || !table) return fallback;
      // 今のファイルの見出しのページを、まだ数えていない（見えている view の数だけが先に入った）。
      if (plan.headings.some((heading, index) => heading.file === shown.file && table.headingPages[index] === null)) return fallback;
      return resolveEpubCurrentHeading(plan.headings, plan.itemOfFile, shown.file, (index) => {
        const at = table.headingPages[index];
        return at !== null && at >= 0 && at <= page.index;
      });
    }
    const found = shown.scrollFound;
    if (found === null) return fallback;
    const own = plan.headings.map((heading, index) => (heading.file === shown.file ? index : -1)).filter((index) => index >= 0);
    return resolveEpubCurrentHeading(plan.headings, plan.itemOfFile, shown.file, (index) => {
      const at = own.indexOf(index);
      return at >= 0 && at <= found;
    });
  };
  /** 直し 2: 数える鍵が変わったら、番号を消した位置をすぐ知らせる（ページの表示で、今のページがあるときだけ）。 */
  const reportRecount = (): void => {
    const shown = current;
    if (!paged() || !isLive(shown) || shown.page === null || status.location?.bookPage === null) return;
    report({ location: locationOf(shown) });
  };
  /** 直し 2: 本全体の今のページと全部の数（ページの表示で、同じ鍵の表を数え終えたときだけ）。 */
  const bookPageOf = (shown: Shown): ExportPreviewEpubPagePosition | null => {
    const page = shown.page;
    const table = page ? countedFor(shown) : null;
    return page && table?.complete ? epubBookPagePosition(table.counts, shown.file, page.index) : null;
  };
  const locationOf = (shown: Shown | null): ExportPreviewEpubStatus["location"] =>
    shown
      ? {
          file: shown.file,
          fileCount: shown.plan.spine.length,
          item: shown.plan.itemOfFile[shown.file] ?? 0,
          page: paged() ? shown.page : null,
          heading: headingOf(shown),
          bookPage: paged() ? bookPageOf(shown) : null,
        }
      : null;
  const stopTimer = (): void => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
  };
  const isLive = (shown: Shown | null): shown is Shown =>
    shown !== null && !shown.handle.isDisposed() && !shown.handle.webContents.isDestroyed();
  const disposeShown = (shown: Shown | null): void => {
    if (!shown) return;
    try {
      deps.host.detach(shown.handle.view);
    } catch {
      // 窓が先に壊れたとき。
    }
    shown.handle.dispose();
  };
  const place = (shown: Shown, show: boolean): void => {
    shown.handle.view.setBounds(deps.host.bounds());
    shown.handle.view.setVisible(show);
  };
  /** PV-4b2 追記: 裏の view での移動を捨てる（途中の view は使い回さない）。 */
  const cancelCrossing = (): void => {
    const mine = crossing;
    if (!mine) return;
    crossing = null;
    disposeShown(mine.back);
  };
  const dropSpare = (): void => {
    const old = spare;
    spare = null;
    disposeShown(old);
  };
  /** 組み直しの前後で「同じ所」を探すための、今のファイル（path と項目）。 */
  const spotOf = (shown: Shown | null): { path: string; item: ExportPreviewEpubItem | null } | null =>
    isLive(shown) ? { path: shown.plan.spine[shown.file], item: shown.plan.items[shown.plan.itemOfFile[shown.file]] ?? null } : null;
  /** 裏で組んでいる移動の行き先（無ければ `null`）。 */
  const crossingSpot = (): { path: string; item: ExportPreviewEpubItem | null } | null =>
    crossing && isLive(crossing.back) ? spotOf(crossing.back) : null;
  /** view の背景（ページの表示は中央の色、スクロールの表示は白・黒）。 */
  const viewBackground = (): string => (paged() ? checkEpubAroundColor(deps.around()) : epubPreviewBackgroundColor(display));
  /** 今の表示の CSS（スクロールの表示は PV-4b の CSS そのまま。ページの表示は今の中央の大きさの箱）。 */
  const displayCss = (): string =>
    paged() ? epubPageDisplayCss(display, epubPageBox(deps.host.bounds()), checkEpubAroundColor(deps.around())) : epubPreviewDisplayCss(display);
  /** 直し 2: 今の表示の数える鍵（ページの表示だけ。スクロールの表示は `null`）。 */
  const countKeyOf = (plan: EpubPreviewPlan): string | null =>
    paged() ? epubCountKey(plan, display.fontScale, epubPageBox(deps.host.bounds())) : null;

  /**
   * 直し 2: 本全体のページを数える（表示のためだけ。`exportPreviewEpubCount.ts`）。数える view は隠したまま、見せている view の
   * 後ろに付ける。今のファイルを先に数える。1 つ数えるたびと数え終えたときに位置を知らせ直す（ページの表示で、今のページが
   * 分からない間は知らせない）。
   */
  const counter = createEpubPageCounter<EpubPreviewPlan>({
    open: (plan, file) => deps.environment.openEpubView(plan.files, plan.spine[file]),
    host: {
      attach: (view) => deps.host.attach(view, isLive(current) ? current.handle.view : null),
      detach: (view) => deps.host.detach(view),
      bounds: () => deps.host.bounds(),
    },
    job: () => {
      const shown = current;
      if (disposed || !paged() || !isLive(shown)) return null;
      const key = countKeyOf(shown.plan);
      return key === null ? null : { key, plan: shown.plan, css: displayCss(), firstFile: wantedFile(shown) };
    },
    onProgress: () => {
      const shown = current;
      if (disposed || !isLive(shown) || (paged() && shown.page === null)) return;
      // レビューの直し: 数え始める前に見えている view が読んだ数は表に入っていない（表は数え始めに作る）。数えた後にも照らし、
      // 違えば見えている view の数を正とする（違った回数を数える）。
      if (shown.page && shown.pageKey !== null) counter.noteVisibleCount(shown.pageKey, shown.file, shown.page.count);
      report({ location: locationOf(shown) });
    },
    setTimeout: deps.setTimeout,
    clearTimeout: deps.clearTimeout,
    now: () => performance.now(),
  });

  /**
   * 表示の CSS を入れ直す（前に入れたものは外す）。読み込みのたびと、表示・大きさを変えたときに呼ぶ。1 つずつ順に行い、入れる
   * CSS は行う時点の表示から作る。
   */
  const applyDisplay = (shown: Shown): Promise<void> => {
    const run = async (): Promise<void> => {
      if (!isLive(shown)) return;
      const web = shown.handle.webContents;
      const doc = shown.docVersion;
      try {
        // 直し 2: 入れる CSS と、その数える鍵は同じ時点の表示から作る。
        const countKey = countKeyOf(shown.plan);
        const key = await web.insertCSS(displayCss());
        if (!isLive(shown)) return;
        if (doc !== shown.docVersion) {
          // 入れている間に文書が替わった（新しい文書は自分の dom-ready で入れる）。
          void web.removeInsertedCSS(key).catch(() => undefined);
          return;
        }
        const previous = shown.cssKey;
        shown.cssKey = key;
        shown.cssCountKey = countKey;
        if (previous) await web.removeInsertedCSS(previous);
      } catch {
        // 読み込みの途中で文書が替わった（次の dom-ready で入れ直す）。
      }
    };
    const next = shown.cssChain.then(run, run);
    shown.cssChain = next;
    return next;
  };

  /** PV-4b2: ページを動かす（表示の CSS が入ってから。答えは最後に始めたものだけを置く）。 */
  const settle = async (shown: Shown, target: EpubPageTarget): Promise<void> => {
    shown.moveVersion += 1;
    const version = shown.moveVersion;
    await shown.cssChain;
    if (!isLive(shown) || version !== shown.moveVersion || !paged()) return;
    let result: ExportPreviewEpubPagePosition | null = null;
    try {
      result = epubPageResult(await shown.handle.evaluate(epubMovePageScript(target)));
    } catch {
      result = null;
    }
    if (!isLive(shown) || version !== shown.moveVersion || !paged()) return;
    shown.page = result;
    // 直し 2: 読んだ CSS の数える鍵。数えた数と違えば、見えている view の数を正とする（違った回数を数える）。
    shown.pageKey = shown.cssCountKey;
    if (result && shown.pageKey !== null) counter.noteVisibleCount(shown.pageKey, shown.file, result.count);
    if (current === shown) report({ location: locationOf(shown) });
  };

  /**
   * 直し 2: スクロールの表示の今いる見出しを読む（見えている view だけ。同時に 1 つ。読んでいる間に入力が来たら、読み終えた後に
   * もう 1 回）。式はスクロールが止まるのを rAF で待つ（表示のためだけ）。変わったときだけ位置を知らせる。
   */
  const readScrollHeading = (shown: Shown): void => {
    if (!isLive(shown) || current !== shown || paged() || disposed) return;
    if (shown.scrollReading) {
      shown.scrollAgain = true;
      return;
    }
    shown.scrollReading = true;
    void (async () => {
      try {
        for (;;) {
          shown.scrollAgain = false;
          const navigation = shown.navigationVersion;
          const own = shown.plan.headings.filter((heading) => heading.file === shown.file);
          counters.scrollHeadingReads += 1;
          let found: number | null = null;
          try {
            found = epubScrollHeadingResult(await shown.handle.evaluate(epubScrollHeadingScript(own.map((heading) => heading.fragment))), own.length);
          } catch {
            found = null;
          }
          const valid = isLive(shown) && current === shown && !paged() && !disposed;
          if (valid && found !== null && navigation === shown.navigationVersion && found !== shown.scrollFound) {
            shown.scrollFound = found;
            report({ location: locationOf(shown) });
          }
          if (!valid || !shown.scrollAgain) break;
        }
      } finally {
        shown.scrollReading = false;
      }
    })();
  };

  /** PV-4b2: 今の位置（比率）。ページの表示は main の持つページから、スクロールの表示は読む式で。 */
  const readRatio = async (shown: Shown, kind: ExportPreviewEpubDisplay["kind"]): Promise<number | null> => {
    if (kind === "page") return shown.page ? epubPagePositionRatio(shown.page) : null;
    try {
      return epubPositionRatio(await shown.handle.evaluate(EPUB_READ_POSITION_SCRIPT));
    } catch {
      return null;
    }
  };

  /** view を開く（直し 2: fragment があれば、最初の読み込みを `path#fragment` で行う。値は検査した fragment だけ）。 */
  const open = (plan: EpubPreviewPlan, file: number, fragment: string | null = null): Shown => {
    const handle = deps.environment.openEpubView(plan.files, plan.spine[file], fragment);
    const shown: Shown = {
      handle, plan, spineSet: new Set(plan.spine), file, cssKey: null, cssChain: Promise.resolve(), docVersion: 0,
      page: null, moveVersion: 0, navigationVersion: 0,
      cssCountKey: null, pageKey: null, scrollFound: null, scrollReading: false, scrollAgain: false,
    };
    handle.view.setBackgroundColor(viewBackground());
    // 新しい文書ごとに表示の CSS を入れる（前の文書に入れたものは、文書と一緒に消えている）。
    handle.webContents.on("dom-ready", () => {
      shown.docVersion += 1;
      shown.cssKey = null;
      void applyDisplay(shown);
    });
    handle.webContents.on("focus", () => {
      if (handle.isDisposed()) return;
      if (current === shown && visible) deps.onFocus(handle.webContents.id);
      else deps.onStrayFocus();
    });
    // PV-4b2: 中身の view を押した後のキー（見せている view だけ。受けたキーだけ止める）。
    handle.webContents.on("before-input-event", (event, input) => {
      if (handle.isDisposed() || current !== shown || !visible || !deps.onKey) return;
      if (deps.onKey({ type: input.type, key: input.key, shift: input.shift, control: input.control, alt: input.alt, meta: input.meta })) {
        event.preventDefault();
      }
    });
    // PV-4b2 追記: ページの表示の間に、見えている view が別の文書へ移った数（試験の数え。`did-navigate` は main frame の文書の
    // 確定だけで、fragment だけの移動では出ない）。
    handle.webContents.on("did-navigate", () => {
      if (handle.isDisposed() || current !== shown || !visible || !paged()) return;
      counters.visiblePageNavigations += 1;
    });
    // PV-4b2: 同じファイルの中の `#id`（Chromium のまま動く）。ページの表示では、その位置を含むページへ揃える。直し 2: スクロールの
    // 表示では、今いる見出しを読み直す。
    handle.webContents.on("did-navigate-in-page", (_event, _url, isMainFrame) => {
      if (handle.isDisposed() || current !== shown || isMainFrame !== true) return;
      if (paged()) void settle(shown, { kind: "fragment" });
      else readScrollHeading(shown);
    });
    // 直し 2: スクロールの表示で、中身の view への入力（ホイール・押して離す・キーを離す）の後に、今いる見出しを読み直す。
    handle.webContents.on("input-event", (_event, input) => {
      if (handle.isDisposed() || current !== shown || !visible || paged()) return;
      if (SCROLL_HEADING_INPUTS.has(String((input as { type?: unknown }).type))) readScrollHeading(shown);
    });
    // 本の中のリンク（守りが止めた移動）。同じ job の spine のファイルだけ、章の切り替えと同じ経路で見せる。
    handle.onNavigationRequest((url) => {
      if (current !== shown || disposed) return;
      const decision = classifyEpubPreviewLink(url, handle.jobId, shown.spineSet);
      if (decision.kind !== "show") return;
      const index = shown.plan.spine.indexOf(decision.path);
      if (index >= 0) moveTo(index, decision.fragment, decision.fragment ? { kind: "fragment" } : { kind: "index", index: 0 });
    });
    return shown;
  };

  /**
   * 見えている view のままファイルへ移る（スクロールの表示。PV-4b のまま）。PV-4b2: 読み込みの途中でページの表示へ切り替えた
   * ときは、読み込みの後に着く所（`landing`。無ければ fragment の位置か最初のページ）へ揃える。
   */
  const go = (shown: Shown, file: number, fragment: string | null, landing: EpubPageTarget | null = null, retried = false): boolean => {
    if (!isLive(shown) || file < 0 || file >= shown.plan.spine.length) return false;
    shown.file = file;
    shown.page = null;
    shown.scrollFound = null;
    shown.navigationVersion += 1;
    const navigation = shown.navigationVersion;
    if (current === shown) report({ location: locationOf(shown) });
    const target: EpubPageTarget = landing ?? (fragment ? { kind: "fragment" } : { kind: "index", index: 0 });
    void shown.handle.navigate(shown.plan.spine[file], fragment).then(
      () => {
        if (navigation !== shown.navigationVersion) return;
        // 直し 2: スクロールの表示は、着いた所の今いる見出しを読む。
        if (!paged()) {
          readScrollHeading(shown);
          return;
        }
        return settle(shown, target);
      },
      () => {
        // 次の切り替えで止めた読み込み（ERR_ABORTED）。PV-4b2: 止められたのが最後の切り替えのまま（後に切り替えていない）なら、
        // 前の読み込みが後から確定して、見えているファイルと今のファイルが食い違っている。同じファイルをもう 1 回だけ読む。
        if (navigation !== shown.navigationVersion || !isLive(shown) || disposed) return;
        if (!retried) {
          go(shown, file, fragment, landing, true);
          return;
        }
        // 直し 2: スクロールの表示の同じファイルの中の見出しへの移動（同じ文書の中の `loadURL`）は、Electron 45 が移った後に
        // ERR_FAILED で返すことがある。着いた所の今いる見出しを読む（`did-navigate-in-page` でも読む。同時に 1 つ）。
        if (!paged()) readScrollHeading(shown);
      },
    );
    return true;
  };

  /** 同じファイルの中でページを動かす（着く所が分かれば先に置く。続けて押しても 1 ページずつ進む）。 */
  const turnTo = (shown: Shown, target: EpubPageTarget): void => {
    if (shown.page && (target.kind === "index" || target.kind === "last")) {
      const last = shown.page.count - 1;
      const index = target.kind === "last" ? last : Math.min(last, Math.max(0, target.index));
      shown.page = { index, count: shown.page.count };
      report({ location: locationOf(shown) });
    }
    void settle(shown, target);
  };

  /**
   * PV-4b2 追記: ファイル（と fragment）へ移る。スクロールの表示は見えている view のまま（PV-4b）。ページの表示は、同じファイルで
   * fragment が無ければ見えている view のページを動かし、それ以外は裏の view で組んでから入れ替える。
   */
  const moveTo = (file: number, fragment: string | null, target: EpubPageTarget): boolean => {
    const shown = current;
    if (!isLive(shown) || disposed || file < 0 || file >= shown.plan.spine.length) return false;
    if (!paged()) {
      cancelCrossing();
      return go(shown, file, fragment);
    }
    if (file === shown.file && fragment === null) {
      cancelCrossing();
      turnTo(shown, target);
      return true;
    }
    return cross(shown, file, fragment, target);
  };

  const cross = (from: Shown, file: number, fragment: string | null, target: EpubPageTarget): boolean => {
    cancelCrossing();
    // 前の移動で入れ替えた view があれば使い回す（新しい view を作るより速い）。無ければ新しく作る。直し 2: 使い回す view が
    // 行き先と同じファイルを表示していて fragment があるときは使い回さない（同じ文書の中の `loadURL` になり、Electron 45 は
    // それを ERR_FAILED で返す）。新しい view を、行き先の `path#fragment` で開く（文書をまたぐ移動 1 回）。
    const sameDocument = isLive(spare) && spare.plan === from.plan && fragment !== null && spare.file === file;
    if (sameDocument) counters.spareSkips += 1;
    const reusable = isLive(spare) && spare.plan === from.plan && !sameDocument ? spare : null;
    if (spare && !reusable) dropSpare();
    spare = null;
    let back: Shown;
    if (reusable) {
      back = reusable;
      back.file = file;
      back.page = null;
      back.handle.view.setBackgroundColor(viewBackground());
      // 隠している間に変えた表示（文字の大きさ・背景・中央の大きさ）を入れ直す（同じ文書の中の移動では dom-ready が来ない）。
      void applyDisplay(back);
    } else {
      try {
        back = open(from.plan, file, fragment);
      } catch {
        return false;
      }
      // view を作る間に別の移動が始まっていたら（試験の inspector の割り込みなど）、それを捨てる（裏の view を残さない）。
      cancelCrossing();
    }
    const mine: Crossing = { back, generation, target, fragment, offset: 0, reused: reusable !== null };
    crossing = mine;
    counters.crossings += 1;
    // 見えている view のすぐ後ろ、同じ矩形に見せたまま置く（見えるのは今の view。隠すと描画されない）。
    place(back, visible);
    deps.host.attach(back.handle.view, from.handle.view);
    void runCrossing(mine);
    return true;
  };

  /** 裏の view: 読み込む（fragment があればその位置へ）→ 着く所へ揃える → 組んでいる間に押した送り → 入れ替える。 */
  const runCrossing = async (mine: Crossing): Promise<void> => {
    const back = mine.back;
    const live = (): boolean => crossing === mine && mine.generation === generation && !disposed && isLive(back);
    const path = back.plan.spine[back.file];
    try {
      if (mine.reused) {
        // 使い回す view は、前の文書から移る（見えていない裏の view）。止められたら 1 回だけ読み直す（`go` と同じ考え）。
        try {
          await back.handle.navigate(path, mine.fragment);
        } catch {
          if (!live()) return;
          await back.handle.navigate(path, mine.fragment);
        }
      } else {
        // 新しい view は、開いたときの `path#fragment` を読む（文書をまたぐ移動 1 回。その後に同じ文書の中の移動をしない）。
        await back.handle.load();
      }
      if (!live()) return;
      if (paged()) await settle(back, mine.target);
      for (;;) {
        while (live() && paged() && back.page && mine.offset !== 0) {
          const step = resolveEpubPageStep(
            { file: back.file, fileCount: back.plan.spine.length, page: back.page },
            mine.offset > 0 ? "next" : "previous",
          );
          if (step.kind === "none") {
            mine.offset = 0;
            break;
          }
          const remaining = mine.offset - Math.sign(mine.offset);
          if (step.kind === "file") {
            // さらに次・前のファイル: 残りの送りを持って、そのファイルを裏で組む（見えている view は動かさない）。
            const from = current;
            if (!isLive(from)) return;
            if (cross(from, step.file, null, step.landing === "last" ? { kind: "last" } : { kind: "index", index: 0 }) && crossing) {
              crossing.offset = remaining;
            }
            return;
          }
          mine.offset = remaining;
          back.page = { index: step.index, count: back.page.count };
          await settle(back, { kind: "index", index: step.index });
        }
        if (!live()) return;
        // PV-4b2 追記（レビュー）: 入れ替える前に、裏の view が新しい形（表示の CSS と着く所の scroll）を描き終えるのを待つ（待たずに
        // 前へ出すと、最後に描いた古い frame が 1 frame 見える）。見せたまま置いているので rAF が来る（タブ・窓が隠れている間は来ず、
        // 見せたら来る）。表示のためだけの待ちで、世代・新しい移動では上の `live()` で捨てる。失敗は下の catch（組めなかった）。
        await back.handle.evaluate(EPUB_FRAME_PAINTED_SCRIPT);
        if (!live()) return;
        // 待つ間に押した送りは、着いた所から続けて数え、もう一度描き終えるのを待つ。
        if (!(paged() && back.page && mine.offset !== 0)) break;
      }
    } catch {
      if (crossing !== mine) return;
      crossing = null;
      disposeShown(back);
      return;
    }
    if (!live()) return;
    crossing = null;
    const old = current;
    const focused = isLive(old) && visible && old.handle.webContents.isFocused();
    current = back;
    // いちばん前へ出す（前の view と、後ろで組み直している途中の view の前。見えるのは入れ替えた view）。
    deps.host.attach(back.handle.view, null);
    place(back, visible);
    if (focused) back.handle.webContents.focus();
    // 前の view は隠して残し、次の移動で使い回す（同じ組みのときだけ）。
    if (isLive(old) && old.plan === back.plan) {
      dropSpare();
      old.handle.view.setVisible(false);
      spare = old;
    } else {
      disposeShown(old);
    }
    report({ location: locationOf(back) });
  };

  /** 今の移動の行き先のファイル（裏で組んでいる移動があれば、その行き先）。 */
  const wantedFile = (shown: Shown): number => (crossing && isLive(crossing.back) ? crossing.back.file : shown.file);

  const load = async (startAt: "first" | null = null): Promise<void> => {
    if (disposed) return;
    stopTimer();
    generation += 1;
    const mine = generation;
    disposeShown(pending);
    pending = null;
    // 直し 2: 今の組みの数えは捨てる（新しい組みを見せた後に数え直す）。
    counter.cancel();
    const input = deps.input();
    if (!input) {
      disposeShown(current);
      current = null;
      dropSpare();
      report({ phase: "error", error: "render-failed", coverInvalidReason: null, items: [], headings: [], location: null });
      return;
    }
    report({ phase: "building", error: null, coverInvalidReason: null });
    // 前の view の今のファイルと、読んでいた位置（比率）。PV-4b2 追記: 裏で組んでいた移動は捨て、その行き先を見せる（位置は
    // 戻さない）。
    const before = current;
    const startPath = isLive(before) ? before.plan.spine[before.file] : null;
    const intended = crossingSpot();
    cancelCrossing();
    let ratio: number | null = null;
    if (isLive(before) && intended === null) {
      ratio = await readRatio(before, display.kind);
      if (mine !== generation || disposed) return;
    }
    let built: ExportPreviewEpubBuild;
    try {
      built = await deps.build(input);
    } catch {
      built = { kind: "error", error: "internal-error", coverReason: null };
    }
    if (mine !== generation || disposed) return;
    if (built.kind !== "ok") {
      // 見せられないときは、前の表示も外す（窓の UI の知らせが中身の view に隠れないように）。
      disposeShown(current);
      current = null;
      dropSpare();
      report({ phase: "error", error: built.error, coverInvalidReason: built.coverReason, items: [], headings: [], location: null });
      return;
    }
    const plan = planEpubPreview(built.files, built.outline);
    if (plan.spine.length === 0) {
      disposeShown(current);
      current = null;
      dropSpare();
      report({ phase: "error", error: "render-failed", coverInvalidReason: null, items: [], headings: [], location: null });
      return;
    }
    // 組んでいる間に章を切り替えていたら、その章を見せる（位置は戻さない）。裏で組んでいる移動があれば、その行き先。
    const flight = crossingSpot();
    cancelCrossing();
    const nowPath = isLive(current) ? current.plan.spine[current.file] : null;
    const moved = flight !== null || current !== before || nowPath !== startPath;
    const previous = flight ?? (moved ? spotOf(current) : intended ?? spotOf(before));
    const restart = resolveEpubRestartFile(plan, startAt === null ? previous : null);
    const restoreRatio = restart.samePath && !moved && intended === null ? ratio : null;
    let shown: Shown;
    try {
      shown = open(plan, restart.file);
    } catch {
      disposeShown(current);
      current = null;
      dropSpare();
      report({ phase: "error", error: "render-failed", coverInvalidReason: null, items: [], headings: [], location: null });
      return;
    }
    builds += 1;
    pending = shown;
    // 見せている間は見せたまま、前の view の後ろで組む（隠すと描画されない）。
    place(shown, visible);
    deps.host.attach(shown.handle.view, isLive(current) ? current.handle.view : null);
    try {
      await shown.handle.load();
      if (paged()) {
        // PV-4b2: ページの表示は、同じファイルなら読んでいた位置（比率）のページ、そうでなければ最初のページ。
        await settle(shown, restoreRatio !== null ? { kind: "ratio", ratio: restoreRatio } : { kind: "index", index: 0 });
      } else if (restoreRatio !== null && restoreRatio > 0) {
        await shown.handle.evaluate(epubRestorePositionScript(restoreRatio));
      }
    } catch {
      if (mine !== generation || disposed) return;
      disposeShown(shown);
      pending = null;
      report({ phase: "error", error: "render-failed", coverInvalidReason: null, items: [], headings: [], location: null });
      return;
    }
    if (mine !== generation || disposed || pending !== shown) return;
    pending = null;
    const old = current;
    current = shown;
    place(shown, visible);
    disposeShown(old);
    // 前の組みの view は使い回さない。
    dropSpare();
    report({ phase: "ready", error: null, coverInvalidReason: null, items: plan.items, headings: plan.headings.map(({ item, text, level }) => ({ item, text, level })), location: locationOf(shown) });
    // 直し 2: 新しい組みのページを数える（ページの表示）。スクロールの表示は今いる見出しを読む。
    counter.request();
    if (!paged()) readScrollHeading(shown);
  };

  /** PV-4b2: 今の位置（比率）を保って、表示の CSS を入れ直す（表示の変更・大きさの変更・種類の切り替え）。 */
  const reapply = (shown: Shown, before: ExportPreviewEpubDisplay["kind"]): void => {
    displayVersion += 1;
    const version = displayVersion;
    void (async () => {
      const ratio = await readRatio(shown, before);
      if (version !== displayVersion || !isLive(shown)) return;
      await applyDisplay(shown);
      if (version !== displayVersion || !isLive(shown)) return;
      if (paged()) {
        await settle(shown, { kind: "ratio", ratio: ratio ?? 0 });
        return;
      }
      if (before === "page") {
        shown.page = null;
        shown.scrollFound = null;
        if (current === shown) report({ location: locationOf(shown) });
      }
      if (ratio !== null && ratio > 0) {
        try {
          await shown.handle.evaluate(epubRestorePositionScript(ratio));
        } catch {
          // 読み込みの途中。
        }
      }
      // 直し 2: 戻した位置の今いる見出しを読む。
      if (version === displayVersion) readScrollHeading(shown);
    })();
  };

  return {
    ensure() {
      if (started || disposed) return;
      started = true;
      void load();
    },
    schedule() {
      if (!started || disposed) return;
      stopTimer();
      // 途中の作り直しは捨てる（まとめた後に新しく始める）。
      generation += 1;
      disposeShown(pending);
      pending = null;
      if (status.phase !== "building") report({ phase: "building", error: null, coverInvalidReason: null });
      timer = deps.setTimeout(() => {
        timer = null;
        void load();
      }, deps.debounceMs);
    },
    rebuild(startAt) {
      if (!started || disposed) return;
      void load(startAt ?? null);
    },
    setVisible(next) {
      visible = next;
      if (isLive(current)) current.handle.view.setVisible(next);
      // 組んでいる途中の view も一緒に（見せている間だけ描画される。前の view の後ろなので、見えるのは前の view）。
      if (isLive(pending)) pending.handle.view.setVisible(next);
      if (crossing && isLive(crossing.back)) crossing.back.handle.view.setVisible(next);
    },
    setBounds(next) {
      const back = crossing && isLive(crossing.back) ? crossing.back : null;
      if (isLive(current)) current.handle.view.setBounds(next);
      if (isLive(pending)) pending.handle.view.setBounds(next);
      if (back) back.handle.view.setBounds(next);
      // PV-4b2: ページの表示は、ページの箱が変わったときだけ CSS を入れ直し、読んでいた位置（比率）のページへ揃える。
      const box = epubPageBox(next);
      const key = [box.left, box.top, box.width, box.height, box.margin].join(",");
      if (key === boxKey) return;
      boxKey = key;
      if (!paged()) return;
      // 直し 2: ページの箱が変わった（数える鍵が変わる）。続けて変わる間は、数え始めるのを待つ。数え直す間は番号を出さない。
      counter.request();
      reportRecount();
      if (isLive(pending)) void applyDisplay(pending);
      if (back) void applyDisplay(back);
      if (isLive(current)) reapply(current, "page");
    },
    started: () => started,
    webContentsId: () => (isLive(current) ? current.handle.webContents.id : null),
    focus() {
      if (isLive(current) && visible) current.handle.webContents.focus();
    },
    goToFile(file, fragment = null) {
      return moveTo(file, fragment, fragment ? { kind: "fragment" } : { kind: "index", index: 0 });
    },
    goToItem(item) {
      if (!isLive(current)) return false;
      const target = current.plan.items[item];
      return target ? moveTo(target.firstFile, null, { kind: "index", index: 0 }) : false;
    },
    goToHeading(index) {
      if (!isLive(current)) return false;
      const heading = current.plan.headings[index];
      if (!heading) return false;
      return moveTo(heading.file, heading.fragment, heading.fragment ? { kind: "fragment" } : { kind: "index", index: 0 });
    },
    step(direction) {
      if (!isLive(current)) return false;
      return moveTo(wantedFile(current) + (direction === "next" ? 1 : -1), null, { kind: "index", index: 0 });
    },
    page(action) {
      const shown = current;
      if (!isLive(shown) || !paged()) return false;
      if (crossing && isLive(crossing.back)) {
        // 裏で組んでいる間: 次・前は行き先から数え、最初・最後は本の端へ（組んでいる移動は捨てる）。
        if (action === "next" || action === "previous") {
          crossing.offset += action === "next" ? 1 : -1;
          return true;
        }
        if (action === "first") return moveTo(0, null, { kind: "index", index: 0 });
        if (action === "last") return moveTo(shown.plan.spine.length - 1, null, { kind: "last" });
        return false;
      }
      if (!shown.page) return false;
      const step = resolveEpubPageStep({ file: shown.file, fileCount: shown.plan.spine.length, page: shown.page }, action);
      if (step.kind === "none") return false;
      if (step.kind === "file") return moveTo(step.file, null, step.landing === "last" ? { kind: "last" } : { kind: "index", index: 0 });
      // 同じファイルの中: 着く所を先に置き（続けて押しても 1 ページずつ進む）、式で動かす。
      return moveTo(shown.file, null, { kind: "index", index: step.index });
    },
    setDisplay(next) {
      if (next.kind === display.kind && next.fontScale === display.fontScale && next.background === display.background) return;
      const before = display.kind;
      display = next;
      // 直し 2: 文字の大きさ・種類が変われば数え直す（スクロールの表示では数えない。背景だけなら同じ鍵）。数え直す間は番号を出さない。
      counter.request();
      reportRecount();
      const back = crossing && isLive(crossing.back) ? crossing.back : null;
      for (const shown of [current, pending, back]) {
        if (!isLive(shown)) continue;
        shown.handle.view.setBackgroundColor(viewBackground());
      }
      if (isLive(pending)) void applyDisplay(pending);
      if (back) void applyDisplay(back);
      const shown = current;
      if (!isLive(shown)) {
        displayVersion += 1;
        return;
      }
      // 文字の大きさ・背景・種類を変えても、読んでいた位置（比率）を保つ。
      reapply(shown, before);
    },
    snapshot: () => ({
      files: isLive(current) ? current.plan.files : null,
      spine: isLive(current) ? current.plan.spine : [],
      path: isLive(current) ? current.plan.spine[current.file] : null,
      jobId: isLive(current) ? current.handle.jobId : null,
      builds,
      counters: { ...counters, ...counter.counters() },
    }),
    handle: () => (isLive(current) ? current.handle : null),
    dispose() {
      if (disposed) return;
      disposed = true;
      stopTimer();
      generation += 1;
      cancelCrossing();
      counter.dispose();
      dropSpare();
      disposeShown(pending);
      pending = null;
      disposeShown(current);
      current = null;
    },
  };
}
