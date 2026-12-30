/**
 * Book 全体 export の main 側 operation（loader + conversion + Save dialog + write）。
 *
 * 設計の正本: `docs/book-export-design-2026-07.md`
 *
 * 不変条件:
 * - Book export は **disk 上の chapter Markdown を read-only** に読む。WYSIWYG の dirty /
 *   未保存 editor state は扱わない（active document export とは別経路）。
 * - `.nyoze/books.json` / `notes.json` / chapter Markdown / frontmatter は読むだけで
 *   書き換えない。v3 read-only loader だけを使う。
 * - renderer から projectRoot を受け取らない。active file path から main 側で解決する。
 * - export 先ファイルへの write 以外の project metadata は変更しない。
 * - `trackDocumentPath` は呼ばない（active document export と同様）。
 */

import path from "node:path";
import fs from "node:fs";
import type { IpcMainInvokeEvent } from "electron";
import { getSchema } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";
import { buildExtensions } from "../src/editor-core/extensions/buildExtensions";
import type { BookExportChapterPlan } from "../src/editor-core/export/bookExportAssembly";
import type { BookExportConversionOptions } from "../src/editor-core/export/bookExportConversion";
import {
  exportBookExportChaptersToAozora,
  exportBookExportChaptersToDenden,
  exportBookExportChaptersToLeME,
  exportBookExportChaptersToWebBook,
} from "../src/editor-core/export/bookExportConversion";
import type { AozoraTextExportWarning } from "../src/editor-core/export/aozoraTextExport";
import type { DendenMarkdownExportWarning } from "../src/editor-core/export/dendenMarkdownExport";
import type { LeMEMarkdownExportWarning } from "../src/editor-core/export/lemeMarkdownExport";
import {
  type HtmlDocumentInfo,
  type HtmlExportWarning,
} from "../src/editor-core/export/htmlExportSemantic";
import { resolveTableOfContentsMaxLevel } from "../src/editor-core/export/htmlExportSemantic";
import type { WebBookExportOptions } from "../src/editor-core/export/webBookExport";
import {
  normalizeWebBookPaletteSnapshot,
  type WebBookPaletteSnapshot,
} from "../src/editor-core/export/webBookPaletteSnapshot";
import {
  normalizeWebBookTypographySnapshot,
  type WebBookTypographySnapshot,
} from "../src/editor-core/export/webBookTypographySnapshot";
import {
  normalizeWebBookAutoTcySnapshot,
  type WebBookAutoTcySnapshot,
} from "../src/editor-core/export/webBookAutoTcySnapshot";
import type { ExternalExportOptions } from "../src/editor-core/export/externalExportOptions";
import type { LineBreakPolicy } from "../src/editor-core/types";
import { validatePathArg, isWithinDirectory } from "./ipcSecurity";
import { classifySaveError, type SaveErrorKind } from "./atomicSave";
import { writeAozoraTextExportFile } from "./aozoraTextExportWrite";
import { writeLeMEMarkdownExportFile } from "./lemeMarkdownExportWrite";
import { writeDendenMarkdownExportFile } from "./dendenMarkdownExportWrite";
import { writeHtmlExportFile } from "./htmlExportWrite";
import {
  loadBookExportChaptersForProject,
  type BookExportBookSelector,
  type BookExportBookSummary,
  type BookExportChapterLoadFailure,
  type BookExportChapterLoadWarning,
} from "./bookExportChapterLoader";
import type { ProjectIpcBoundary } from "./projectIpc";
import { resolveProjectRootWithFs } from "./projectStore";
import { createRegistryDiskResolver } from "./bookManifestPathResolver";
import {
  materializeWebBookDataUrls,
  resolveWebBookAssets,
  type ResolvedWebBookAssetRegistry,
  type ResolveWebBookAssetOriginContext,
  type WebBookResolvedLargeImageWarning,
} from "./webBookAssetResolution";
import {
  evaluateWebBookCapacity,
  isSingleHtmlHardCapExceeded,
  type WebBookCapacityReport,
} from "./webBookCapacity";
import { DEFAULT_WEB_BOOK_OUTPUT_PROFILE, materializeWebBookTemplate } from "../src/editor-core/export/webBookAssetPlan";
import type { WebBookAssetFailure } from "../src/editor-core/export/webBookAssetPlan";
import { packageAssetUrlByRefId, webBookPackageWriteErrorMessage, writeWebBookPackage } from "./webBookPackageWrite";
import { parseBookEpubExportOptions, type BookEpubExportOptions } from "./epubExportOptions";
import { parseBookPdfExportOptions, type BookPdfExportOptions } from "./pdfExportOptions";
import type { BookExportChapterInput } from "../src/editor-core/export/bookExportAssembly";
import type { PublicationEpubCoverFailureReason, PublicationEpubWarning } from "./publicationEpubBuild";
import type { EpubInvalidCharacterReport } from "./publicationExportOperation";
import { currentUiMessage } from "../src/ui/i18n/currentUiText";

/**
 * `'epub'`（PUBLICATION-EXPORT-S4b）は `publicationExportOperation.ts` の `runBookEpubExportOperation`、`'pdf'`（S5b）は
 * `publicationPdfExportOperation.ts` の `runBookPdfExportOperation` が書き出す。
 */
export type BookExportFormat = "leme" | "denden" | "aozora" | "webBook" | "epub" | "pdf";

export type BookExportSelector = BookExportBookSelector;

/**
 * `includeBookInfo` / `includeChapterInfo` / `showRoleLabels` は LeME / でんでん /
 * 青空文庫風の Book 全体 export 専用 option（2026-07-09、UI / IPC 接続）。
 * on/off の boolean だけを受け取り、実際の作品情報 (`bookInfo`) は
 * `prepareBookExportContent` が `loaded.book`（Book metadata）から一意に
 * 組み立てる（renderer からは受け取らない。§`mapBookSummaryToHtmlDocumentInfo`）。
 * 章ファイル情報 (`chapterInfos`) も同様に `bookExportConversion.ts` が
 * `loaded.chapters`（v3 body item 由来）から組み立てる。
 *
 * `options.webBook` は Web Book format 専用。`documentInfo` はここでは指定できない
 * （renderer からは渡させず、`prepareBookExportContent` が `loaded.book`
 * — Book metadata — から一意に組み立てる。§ `mapBookSummaryToHtmlDocumentInfo`）。
 * `title` も同様に、renderer から届いた値があっても常に Book title で上書きする。
 */
export type BookExportRequest = {
  selector: BookExportSelector;
  format: BookExportFormat;
  options?: BookExportConversionOptions & {
    includeBookInfo?: boolean;
    includeChapterInfo?: boolean;
    showRoleLabels?: boolean;
    webBook?: WebBookExportOptions;
    authorPaletteSnapshot?: WebBookPaletteSnapshot;
    typographySnapshot?: WebBookTypographySnapshot;
    autoTcySnapshot?: WebBookAutoTcySnapshot;
    /** WB-IMG-3A: UX-only soft capacity ack for this attempt. Never bypasses hard limits. */
    capacityWarningsAcknowledged?: boolean;
    /** `format: 'epub'` のときだけ（必須）。設定と、書字方向・表紙の token。 */
    epub?: BookEpubExportOptions;
    /** `format: 'pdf'` のときだけ（必須。S5b）。設定と、書字方向・表示設定の写し。 */
    pdf?: BookPdfExportOptions;
  };
};

export type BookExportConversionWarning =
  | LeMEMarkdownExportWarning
  | DendenMarkdownExportWarning
  | AozoraTextExportWarning
  | HtmlExportWarning;

export type BookExportPrepareSuccess = {
  kind: "ok";
  book: BookExportBookSummary;
  text: string;
  conversionWarnings: BookExportConversionWarning[];
  chapterLoadWarnings: BookExportChapterLoadWarning[];
  assetRegistry?: ResolvedWebBookAssetRegistry;
};

export type BookExportConversionFailed = {
  kind: "conversion-failed";
  reason: "missing-chapters";
  plan: readonly BookExportChapterPlan[];
  chapterLoadWarnings: BookExportChapterLoadWarning[];
};

/**
 * WB-IMG-1: one or more `nyoze_image` references in the Book failed asset
 * validation (bad scheme, outside allowed root, missing, wrong format, too
 * large, ...). The whole Web Book export aborts before any Save dialog /
 * write — see `docs/web-book-assets-design-2026-07.md` §8.
 */
export type BookExportAssetError = {
  kind: "asset-error";
  failures: readonly WebBookAssetFailure[];
  chapterLoadWarnings: BookExportChapterLoadWarning[];
};

/** WB-IMG-1: materialized single HTML exceeded the 100 MiB hard cap. */
export type BookExportHtmlTooLarge = {
  kind: "html-too-large";
  chapterLoadWarnings: BookExportChapterLoadWarning[];
};

/** WB-IMG-3A: soft capacity warnings require user confirmation before dialog/write. */
export type BookExportNeedsCapacityConfirm = {
  kind: "needs-capacity-confirm";
  capacity: WebBookCapacityReport;
  chapterLoadWarnings: BookExportChapterLoadWarning[];
};

export type BookExportPrepareResult =
  | BookExportPrepareSuccess
  | { kind: "loader-failed"; failure: BookExportChapterLoadFailure }
  | BookExportConversionFailed
  | BookExportAssetError
  | BookExportHtmlTooLarge
  | BookExportNeedsCapacityConfirm;

export type BookExportIpcResult =
  | {
      kind: "saved";
      filePath: string;
      backupWarning?: string;
      conversionWarnings: BookExportConversionWarning[];
      chapterLoadWarnings: BookExportChapterLoadWarning[];
      /** `format: 'epub'` のときだけ。 */
      epubWarnings?: readonly PublicationEpubWarning[];
    }
  | { kind: "canceled" }
  | {
      kind: "write-failed";
      errorKind: SaveErrorKind;
      errorMessage: string;
      backupWarning?: string;
    }
  | { kind: "loader-failed"; failure: BookExportChapterLoadFailure }
  | BookExportConversionFailed
  | BookExportAssetError
  | BookExportHtmlTooLarge
  | BookExportNeedsCapacityConfirm
  | { kind: "validation-failed"; errorMessage: string }
  | { kind: "not-in-project" }
  // `format: 'epub'` だけの失敗（PUBLICATION-EXPORT-S4b）。
  | { kind: "cover-invalid"; reason: PublicationEpubCoverFailureReason }
  | { kind: "cover-unavailable" }
  | { kind: "self-check-failed"; invalidCharacters: readonly EpubInvalidCharacterReport[] }
  | { kind: "internal-error" };

export type BookExportOperationDeps = {
  createBackupBeforeOverwrite: (filePath: string) => Promise<void>;
  showSaveDialog: (
    opts: Electron.SaveDialogOptions,
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  showOpenDialog?: (opts: Electron.OpenDialogOptions) => Promise<{ canceled: boolean; filePaths: string[] }>;
};

export type ParsedBookExportIpcPayload = {
  filePath: string;
  request: BookExportRequest;
};

let cachedBookExportSchema: Schema | null = null;

function getBookExportSchema(): Schema {
  if (!cachedBookExportSchema) {
    cachedBookExportSchema = getSchema(buildExtensions());
  }
  return cachedBookExportSchema;
}

/** Book 名をファイル名に使えるよう最小限サニタイズする。 */
export function sanitizeBookExportNameSegment(bookName: string): string {
  return bookName
    .trim()
    .replace(/[/\\:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
}

const FORMAT_FALLBACK_BASENAME: Record<BookExportFormat, string> = {
  leme: "nyoze-book-export-leme.md",
  denden: "nyoze-book-export-denden.md",
  aozora: "nyoze-book-export-aozora.txt",
  webBook: "nyoze-book-export-web-book.html",
  epub: "nyoze-book-export.epub",
  pdf: "nyoze-book-export.pdf",
};

const FORMAT_SUFFIX: Record<BookExportFormat, string> = {
  aozora: "-aozora.txt",
  denden: "-denden.md",
  leme: "-leme.md",
  webBook: "-web-book.html",
  epub: ".epub",
  pdf: ".pdf",
};

/**
 * Book 名ベースの Save dialog 既定 path。parentDir があればその配下に置く。
 */
export function suggestBookExportDefaultPath(
  bookName: string,
  format: BookExportFormat,
  parentDir?: string | null,
): string {
  const sanitized = sanitizeBookExportNameSegment(bookName);
  const suffix = FORMAT_SUFFIX[format];
  const filename =
    sanitized.length > 0 ? `${sanitized}${suffix}` : FORMAT_FALLBACK_BASENAME[format];
  if (!parentDir) return filename;
  return path.join(parentDir, filename);
}

export function resolveBoundedDocumentPath(
  boundary: ProjectIpcBoundary,
  rawPath: unknown,
): string | null {
  const validPath = validatePathArg(rawPath);
  if (!validPath) return null;
  let realPath: string;
  try {
    realPath = fs.realpathSync.native(path.resolve(validPath));
  } catch {
    return null;
  }
  const workspaceRoot = boundary.getWorkspaceRoot();
  if (workspaceRoot && isWithinDirectory(realPath, workspaceRoot)) return realPath;
  if (boundary.isAllowedDocumentPath(realPath)) return realPath;
  return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBookExportSelector(raw: unknown): BookExportSelector | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.bookId === "string" && raw.bookId.length > 0) {
    return { bookId: raw.bookId };
  }
  if (typeof raw.bookName === "string" && raw.bookName.length > 0) {
    return { bookName: raw.bookName };
  }
  return null;
}

function parseBookExportFormat(raw: unknown): BookExportFormat | null {
  if (raw === "leme" || raw === "denden" || raw === "aozora" || raw === "webBook" || raw === "epub" || raw === "pdf") return raw;
  return null;
}

function parseExternalExportOptions(raw: unknown): ExternalExportOptions | undefined {
  if (!isPlainObject(raw)) return undefined;
  const options: ExternalExportOptions = {};
  if (typeof raw.autoTcy === "boolean") options.autoTcy = raw.autoTcy;
  if (typeof raw.tcyMinDigits === "number") options.tcyMinDigits = raw.tcyMinDigits;
  if (typeof raw.tcyMaxDigits === "number") options.tcyMaxDigits = raw.tcyMaxDigits;
  if (typeof raw.tcyNumbersOnly === "boolean") options.tcyNumbersOnly = raw.tcyNumbersOnly;
  if (typeof raw.headingAlignment === "boolean") options.headingAlignment = raw.headingAlignment;
  if (typeof raw.pageBreakBeforeHeading === "boolean") {
    options.pageBreakBeforeHeading = raw.pageBreakBeforeHeading;
  }
  if (typeof raw.pageBreakBeforeHeadingMaxLevel === "number") {
    options.pageBreakBeforeHeadingMaxLevel = raw.pageBreakBeforeHeadingMaxLevel;
  }
  if (typeof raw.pageBreak === "boolean") options.pageBreak = raw.pageBreak;
  return options;
}

function parseBookExportBoundaryOptions(
  raw: unknown,
): BookExportConversionOptions["boundary"] | undefined {
  if (!isPlainObject(raw)) return undefined;
  const boundary: NonNullable<BookExportConversionOptions["boundary"]> = {};
  if (typeof raw.insertPageBreakBetweenChapters === "boolean") {
    boundary.insertPageBreakBetweenChapters = raw.insertPageBreakBetweenChapters;
  }
  if (typeof raw.pageBreakEnabled === "boolean") {
    boundary.pageBreakEnabled = raw.pageBreakEnabled;
  }
  return boundary;
}

function parseLineBreakPolicy(raw: unknown): LineBreakPolicy | undefined {
  if (raw === "obsidian-paragraph" || raw === "commonmark-strict") return raw;
  return undefined;
}

/** Web Book 固有の純粋semantic option。Reader session stateやraw CSSは受け取らない。 */
function parseWebBookExportOptions(raw: unknown): WebBookExportOptions | undefined {
  if (!isPlainObject(raw)) return undefined;
  const options: WebBookExportOptions = {};
  if (typeof raw.includeDocumentInfo === "boolean") {
    options.includeDocumentInfo = raw.includeDocumentInfo;
  }
  if (typeof raw.includeTableOfContents === "boolean") {
    options.includeTableOfContents = raw.includeTableOfContents;
  }
  if (raw.tableOfContentsMaxLevel !== undefined) {
    options.tableOfContentsMaxLevel = resolveTableOfContentsMaxLevel(
      typeof raw.tableOfContentsMaxLevel === "number"
        ? raw.tableOfContentsMaxLevel
        : undefined,
    );
  }
  if (typeof raw.showRoleLabels === "boolean") {
    options.showRoleLabels = raw.showRoleLabels;
  }
  if (typeof raw.includeChapterInfo === "boolean") {
    options.includeChapterInfo = raw.includeChapterInfo;
  }
  if (typeof raw.breakAfterDocumentInfo === "boolean") {
    options.breakAfterDocumentInfo = raw.breakAfterDocumentInfo;
  }
  // WB-R9: 簡易表紙 option。boolean / 列挙値だけを厳密に受理し、それ以外
  // （文字列 boolean、未知の書字方向・レイアウト、raw CSS、旧 temporary の
  // documentInfoTitlePagePlacement 等）は黙って落とす（既定値で export される）。
  // Book info だけに適用され、chapterInfo へは semantic serializer が構造的に
  // 適用しない。
  if (typeof raw.documentInfoTitlePage === "boolean") {
    options.documentInfoTitlePage = raw.documentInfoTitlePage;
  }
  if (
    raw.documentInfoTitlePageWritingMode === "inherit" ||
    raw.documentInfoTitlePageWritingMode === "vertical-rl" ||
    raw.documentInfoTitlePageWritingMode === "horizontal-tb"
  ) {
    options.documentInfoTitlePageWritingMode = raw.documentInfoTitlePageWritingMode;
  }
  if (
    raw.documentInfoTitlePageLayout === "normal" ||
    raw.documentInfoTitlePageLayout === "center"
  ) {
    options.documentInfoTitlePageLayout = raw.documentInfoTitlePageLayout;
  }
  if (raw.writingMode === "vertical-rl" || raw.writingMode === "horizontal-tb") {
    options.writingMode = raw.writingMode;
  }
  if (raw.outputProfile === "package" || raw.outputProfile === "singleHtml") {
    options.outputProfile = raw.outputProfile;
  }
  return Object.keys(options).length > 0 ? options : undefined;
}

function parseWebBookPaletteSnapshot(raw: unknown): WebBookPaletteSnapshot | null {
  try {
    return normalizeWebBookPaletteSnapshot(raw)
  } catch {
    return null
  }
}

function parseWebBookTypographySnapshot(raw: unknown): WebBookTypographySnapshot | null {
  try {
    return normalizeWebBookTypographySnapshot(raw)
  } catch {
    return null
  }
}

function parseWebBookAutoTcySnapshot(raw: unknown): WebBookAutoTcySnapshot | null {
  try {
    return normalizeWebBookAutoTcySnapshot(raw)
  } catch {
    return null
  }
}

/** Book の Web Book の 3 つの写し（表示設定の色・見出しの組・縦中横）。 */
export type BookWebBookSnapshots = {
  authorPaletteSnapshot: WebBookPaletteSnapshot;
  typographySnapshot: WebBookTypographySnapshot;
  autoTcySnapshot: WebBookAutoTcySnapshot;
};

/**
 * Book の Web Book の 3 つの写しを検査する（`parseBookExportIpcPayload` の Web Book の検査そのもの。1 つでも違えば `null`）。
 * PUBLICATION-EXPORT-PV-4a2: プレビューの Book を開く要求の Web Book の値も、この関数で検査する（第二の検査を書かない）。
 */
export function parseBookWebBookSnapshots(raw: {
  authorPaletteSnapshot?: unknown;
  typographySnapshot?: unknown;
  autoTcySnapshot?: unknown;
}): BookWebBookSnapshots | null {
  const authorPaletteSnapshot = parseWebBookPaletteSnapshot(raw.authorPaletteSnapshot);
  if (!authorPaletteSnapshot) return null;
  const typographySnapshot = parseWebBookTypographySnapshot(raw.typographySnapshot);
  if (!typographySnapshot) return null;
  const autoTcySnapshot = parseWebBookAutoTcySnapshot(raw.autoTcySnapshot);
  if (!autoTcySnapshot) return null;
  return { authorPaletteSnapshot, typographySnapshot, autoTcySnapshot };
}

/**
 * LeME / でんでん / 青空文庫風の Book 全体 export 専用 option。on/off の boolean
 * だけを受け取り、`bookInfo` / `chapterInfos` 本体は受け取らない
 * （`BookExportRequest` の doc comment参照）。
 */
function parseBookExportMetadataOptions(raw: unknown): {
  includeBookInfo?: boolean;
  includeChapterInfo?: boolean;
  showRoleLabels?: boolean;
} | undefined {
  if (!isPlainObject(raw)) return undefined;
  const options: {
    includeBookInfo?: boolean;
    includeChapterInfo?: boolean;
    showRoleLabels?: boolean;
  } = {};
  if (typeof raw.includeBookInfo === "boolean") options.includeBookInfo = raw.includeBookInfo;
  if (typeof raw.includeChapterInfo === "boolean") options.includeChapterInfo = raw.includeChapterInfo;
  if (typeof raw.showRoleLabels === "boolean") options.showRoleLabels = raw.showRoleLabels;
  return Object.keys(options).length > 0 ? options : undefined;
}

function parseBookExportConversionOptions(
  raw: unknown,
  format: BookExportFormat,
): BookExportRequest["options"] {
  if (!isPlainObject(raw)) return undefined;
  const options: NonNullable<BookExportRequest["options"]> = {};
  const boundary = parseBookExportBoundaryOptions(raw.boundary);
  const exportOptions = parseExternalExportOptions(raw.export);
  const lineBreakPolicy = parseLineBreakPolicy(raw.lineBreakPolicy);
  const webBook = parseWebBookExportOptions(raw.webBook);
  const metadata = parseBookExportMetadataOptions(raw);
  if (boundary) options.boundary = boundary;
  if (exportOptions) options.export = exportOptions;
  if (lineBreakPolicy) options.lineBreakPolicy = lineBreakPolicy;
  if (webBook) options.webBook = webBook;
  if (raw.capacityWarningsAcknowledged === true) {
    options.capacityWarningsAcknowledged = true;
  }
  if (format === "webBook") {
    const snapshots = parseBookWebBookSnapshots(raw);
    if (!snapshots) return undefined;
    options.authorPaletteSnapshot = snapshots.authorPaletteSnapshot;
    options.typographySnapshot = snapshots.typographySnapshot;
    options.autoTcySnapshot = snapshots.autoTcySnapshot;
  }
  if (format === "epub") {
    // EPUB: 設定（`epub`）・自動の縦中横の写し・アプリの既定の改行の方式は必須。知らない key・型の違う値は
    // 拒否する（黙って落とさない。方式の送り忘れを `obsidian-paragraph` で埋めない。D16）。
    if (!lineBreakPolicy) return undefined;
    const epub = parseBookEpubExportOptions(raw.epub);
    if (!epub) return undefined;
    options.epub = epub;
    const autoTcySnapshot = parseWebBookAutoTcySnapshot(raw.autoTcySnapshot);
    if (!autoTcySnapshot) return undefined;
    options.autoTcySnapshot = autoTcySnapshot;
  }
  if (format === "pdf") {
    // PDF（S5b）: EPUB と同じく、設定（`pdf`）・自動の縦中横の写し・アプリの既定の改行の方式は必須。知らない key・
    // 型の違う値は拒否する（`parseBookPdfExportOptions`。黙って落とさない）。
    if (!lineBreakPolicy) return undefined;
    const pdf = parseBookPdfExportOptions(raw.pdf);
    if (!pdf) return undefined;
    options.pdf = pdf;
    const autoTcySnapshot = parseWebBookAutoTcySnapshot(raw.autoTcySnapshot);
    if (!autoTcySnapshot) return undefined;
    options.autoTcySnapshot = autoTcySnapshot;
  }
  if (metadata) Object.assign(options, metadata);
  return Object.keys(options).length > 0 ? options : undefined;
}

export function parseBookExportIpcPayload(raw: unknown): ParsedBookExportIpcPayload | null {
  if (!isPlainObject(raw)) return null;
  const filePath = validatePathArg(raw.filePath);
  if (!filePath) return null;
  const selector = parseBookExportSelector(raw.selector);
  const format = parseBookExportFormat(raw.format);
  if (!selector || !format) return null;
  const options = parseBookExportConversionOptions(raw.options, format);
  if (
    format === "webBook" &&
    (!options?.authorPaletteSnapshot || !options?.typographySnapshot || !options?.autoTcySnapshot)
  ) {
    return null;
  }
  if (format === "epub" && (!options?.epub || !options.autoTcySnapshot || !options.lineBreakPolicy)) return null;
  if (format === "pdf" && (!options?.pdf || !options.autoTcySnapshot || !options.lineBreakPolicy)) return null;
  return {
    filePath,
    request: { selector, format, options },
  };
}

function saveDialogOptionsForFormat(
  format: BookExportFormat,
  defaultPath?: string,
): Electron.SaveDialogOptions {
  if (format === "aozora") {
    return {
      defaultPath,
      filters: [
        { name: "Text", extensions: ["txt"] },
        { name: "All Files", extensions: ["*"] },
      ],
    };
  }
  if (format === "pdf") {
    return {
      defaultPath,
      filters: [
        { name: "PDF", extensions: ["pdf"] },
        { name: "All Files", extensions: ["*"] },
      ],
    };
  }
  if (format === "epub") {
    return {
      defaultPath,
      filters: [
        { name: "EPUB", extensions: ["epub"] },
        { name: "All Files", extensions: ["*"] },
      ],
    };
  }
  if (format === "webBook") {
    return {
      defaultPath,
      filters: [
        { name: "HTML", extensions: ["html"] },
        { name: "All Files", extensions: ["*"] },
      ],
    };
  }
  return {
    defaultPath,
    filters: [
      { name: "Markdown", extensions: ["md"] },
      { name: "All Files", extensions: ["*"] },
    ],
  };
}

/**
 * `.nyoze/books.json` v3 の Book metadata（`BookExportBookSummary`）から
 * HTML export の文書情報表示用 `HtmlDocumentInfo` を組み立てる。
 * frontmatter は読まない（単独文書 HTML export とは別の入力経路）。
 *
 * - `title`: Book title（`book.name`）。
 * - `author`: `book.authors`（配列）を `、` で連結する。0 件なら `undefined`。
 * - `translator`: v3 registry に Book 単位の translator 相当 field が無いため、
 *   無理に作らず常に `undefined`（chapter body item 単位の `translators` は
 *   ここでは参照しない）。
 */
export function mapBookSummaryToHtmlDocumentInfo(book: BookExportBookSummary): HtmlDocumentInfo {
  return {
    title: book.name,
    author: book.authors.length > 0 ? book.authors.join("、") : undefined,
    translator: undefined,
  };
}

/**
 * Book の章の画像の解決の文脈（WB-IMG-1）。各章のファイルのフォルダを基準に、project root を範囲にする。
 * renderer からは何も受け取らず、読み込み済みの章の一覧から main が決める。画像の origin の `chapterId` は、
 * 章の 0 始まりの番号の文字列。Web Book と EPUB（`publicationExportOperation.ts`）が同じ関数を使う。
 */
export function createBookChapterAssetOriginResolver(
  projectRoot: string,
  chapters: readonly Pick<BookExportChapterInput, "path" | "title">[],
): ResolveWebBookAssetOriginContext {
  const diskResolver = createRegistryDiskResolver(projectRoot);
  const chapterBaseDirs = new Map<string, string | null>();
  return (origin) => {
    if (origin.kind !== "book-chapter") return null;
    const idx = Number(origin.chapterId);
    if (!Number.isInteger(idx) || idx < 0 || idx >= chapters.length) return null;
    let baseDir = chapterBaseDirs.get(origin.chapterId);
    if (baseDir === undefined) {
      try {
        const absolutePath = diskResolver.resolveAbsolutePath(chapters[idx].path);
        baseDir = fs.realpathSync(path.dirname(absolutePath));
      } catch {
        baseDir = null;
      }
      chapterBaseDirs.set(origin.chapterId, baseDir);
    }
    if (baseDir === null) return null;
    return {
      baseDir,
      allowedRoot: projectRoot,
      originLabel: chapters[idx].title || `第${idx + 1}章`,
    };
  };
}

/** PV-4a2: `prepareBookWebBookFromChapters` の結果（読み込みの失敗は呼び出し側が先に扱う）。 */
export type BookWebBookPrepareResult = Exclude<BookExportPrepareResult, { kind: "loader-failed" }>;

/**
 * 読み込み済みの章から Book の Web Book を作る（loader の後の conversion から容量の確認まで。Save dialog / write は行わない）。
 *
 * PUBLICATION-EXPORT-PV-4a2: 書き出し（`prepareBookExportContent` の webBook の枝）と、プレビューの窓の Book の Web Book のタブ
 * （`exportPreviewWebBook.ts`）が、この 1 つの関数を使う（同じ順序・同じ値）。`chapters` は既定の読み込みと同じ本文だけの形
 * （frontmatter を除いた形。`keepFrontmatter` で読んだ章は `toBookExportBodyChapters` で直してから渡す）。
 */
export function prepareBookWebBookFromChapters(
  projectRoot: string,
  book: BookExportBookSummary,
  chapters: readonly BookExportChapterInput[],
  chapterLoadWarnings: BookExportChapterLoadWarning[],
  request: Pick<BookExportRequest, "options">,
): BookWebBookPrepareResult {
  const schema = getBookExportSchema();
  const webBookOptions: WebBookExportOptions = {
    ...request.options?.webBook,
    title: book.name,
    language: book.language,
  };
  const converted = exportBookExportChaptersToWebBook(chapters, schema, {
    ...request.options,
    webBook: webBookOptions,
    bookInfo: mapBookSummaryToHtmlDocumentInfo(book),
  });
  if (converted.kind !== "ok") {
    return {
      kind: "conversion-failed",
      reason: "missing-chapters",
      plan: converted.plan,
      chapterLoadWarnings,
    };
  }

  // WB-IMG-1: each chapter's own real file parent is the asset resolution
  // base dir; the Project root (already resolved by the caller) is the
  // containment boundary. renderer never supplies these — main derives
  // them from the already-loaded, read-only chapter list.
  let registry: ResolvedWebBookAssetRegistry = { assetByRefId: new Map(), assets: [] };
  let largeImageWarnings: readonly WebBookResolvedLargeImageWarning[] = [];
  if (converted.result.assetRequests.length > 0) {
    const resolveOrigin = createBookChapterAssetOriginResolver(projectRoot, chapters);

    const resolved = resolveWebBookAssets(converted.result.assetRequests, resolveOrigin);
    if (!resolved.ok) {
      return {
        kind: "asset-error",
        failures: resolved.failures,
        chapterLoadWarnings,
      };
    }
    registry = resolved.registry;
    largeImageWarnings = resolved.largeImageWarnings;
  }

  const outputProfile = request.options?.webBook?.outputProfile ?? DEFAULT_WEB_BOOK_OUTPUT_PROFILE;
  const html = materializeWebBookTemplate(
    converted.result.template,
    outputProfile === "package" ? packageAssetUrlByRefId(registry) : materializeWebBookDataUrls(registry),
  );
  const htmlByteLength = Buffer.byteLength(html, "utf8");
  if (isSingleHtmlHardCapExceeded(outputProfile, htmlByteLength)) {
    return { kind: "html-too-large", chapterLoadWarnings };
  }

  const capacity = evaluateWebBookCapacity({
    profile: outputProfile,
    htmlByteLength,
    registry,
    largeImages: largeImageWarnings,
  });
  if (capacity.needsSoftConfirm && request.options?.capacityWarningsAcknowledged !== true) {
    return {
      kind: "needs-capacity-confirm",
      capacity,
      chapterLoadWarnings,
    };
  }

  return {
    kind: "ok",
    book,
    text: html,
    conversionWarnings: converted.result.warnings,
    chapterLoadWarnings,
    assetRegistry: registry,
  };
}

/**
 * loader + conversion まで。Save dialog / write は行わない。
 * missing chapter や loader failure では部分 export しない。
 */
export async function prepareBookExportContent(
  projectRoot: string,
  request: BookExportRequest,
): Promise<BookExportPrepareResult> {
  const loaded = await loadBookExportChaptersForProject(projectRoot, request.selector);
  if (loaded.kind !== "ok") {
    return { kind: "loader-failed", failure: loaded };
  }

  const schema = getBookExportSchema();
  const chapters = loaded.chapters;

  switch (request.format) {
    case "leme": {
      const converted = exportBookExportChaptersToLeME(chapters, schema, {
        ...request.options,
        bookInfo: mapBookSummaryToHtmlDocumentInfo(loaded.book),
      });
      if (converted.kind !== "ok") {
        return {
          kind: "conversion-failed",
          reason: "missing-chapters",
          plan: converted.plan,
          chapterLoadWarnings: loaded.warnings,
        };
      }
      return {
        kind: "ok",
        book: loaded.book,
        text: converted.result.text,
        conversionWarnings: converted.result.warnings,
        chapterLoadWarnings: loaded.warnings,
      };
    }
    case "denden": {
      const converted = exportBookExportChaptersToDenden(chapters, schema, {
        ...request.options,
        bookInfo: mapBookSummaryToHtmlDocumentInfo(loaded.book),
      });
      if (converted.kind !== "ok") {
        return {
          kind: "conversion-failed",
          reason: "missing-chapters",
          plan: converted.plan,
          chapterLoadWarnings: loaded.warnings,
        };
      }
      return {
        kind: "ok",
        book: loaded.book,
        text: converted.result.text,
        conversionWarnings: converted.result.warnings,
        chapterLoadWarnings: loaded.warnings,
      };
    }
    case "aozora": {
      const converted = exportBookExportChaptersToAozora(chapters, schema, {
        ...request.options,
        bookInfo: mapBookSummaryToHtmlDocumentInfo(loaded.book),
      });
      if (converted.kind !== "ok") {
        return {
          kind: "conversion-failed",
          reason: "missing-chapters",
          plan: converted.plan,
          chapterLoadWarnings: loaded.warnings,
        };
      }
      return {
        kind: "ok",
        book: loaded.book,
        text: converted.result.text,
        conversionWarnings: converted.result.warnings,
        chapterLoadWarnings: loaded.warnings,
      };
    }
    case "webBook":
      return prepareBookWebBookFromChapters(projectRoot, loaded.book, chapters, loaded.warnings, request);
    case "epub":
      // EPUB は文字列ではなく bytes を書くので、この経路を通らない（`runBookEpubExportOperation`）。
      throw new Error("prepareBookExportContent: EPUB is exported by publicationExportOperation");
    case "pdf":
      // PDF も bytes を書くので、この経路を通らない（`runBookPdfExportOperation`）。
      throw new Error("prepareBookExportContent: PDF is exported by publicationPdfExportOperation");
  }
}

export async function writeBookExportContent(
  format: BookExportFormat,
  filePath: string,
  text: string,
): Promise<void> {
  switch (format) {
    case "leme":
      await writeLeMEMarkdownExportFile(filePath, text);
      return;
    case "denden":
      await writeDendenMarkdownExportFile(filePath, text);
      return;
    case "aozora":
      await writeAozoraTextExportFile(filePath, text);
      return;
    case "webBook":
      await writeHtmlExportFile(filePath, text);
      return;
    case "epub":
      throw new Error("writeBookExportContent: EPUB is exported by publicationExportOperation");
    case "pdf":
      throw new Error("writeBookExportContent: PDF is exported by publicationPdfExportOperation");
  }
}

export async function runBookExportOperation(
  deps: BookExportOperationDeps,
  boundary: ProjectIpcBoundary,
  _event: IpcMainInvokeEvent,
  rawFilePath: unknown,
  request: BookExportRequest,
): Promise<BookExportIpcResult> {
  if (request.format === "epub" || request.format === "pdf") {
    // `dialog:exportBook` の handler が `runBookEpubExportOperation`・`runBookPdfExportOperation` へ分ける。ここへは来ない。
    return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidBookRequest") };
  }
  const realPath = resolveBoundedDocumentPath(boundary, rawFilePath);
  if (!realPath) {
    return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidSourcePath") };
  }

  const resolved = resolveProjectRootWithFs(realPath, boundary.getWorkspaceRoot());
  if (!resolved) {
    return { kind: "not-in-project" };
  }

  const prepared = await prepareBookExportContent(resolved.projectRoot, request);
  if (prepared.kind === "loader-failed") {
    return { kind: "loader-failed", failure: prepared.failure };
  }
  if (prepared.kind === "conversion-failed") {
    return {
      kind: "conversion-failed",
      reason: prepared.reason,
      plan: prepared.plan,
      chapterLoadWarnings: prepared.chapterLoadWarnings,
    };
  }
  if (prepared.kind === "asset-error") {
    return {
      kind: "asset-error",
      failures: prepared.failures,
      chapterLoadWarnings: prepared.chapterLoadWarnings,
    };
  }
  if (prepared.kind === "html-too-large") {
    return { kind: "html-too-large", chapterLoadWarnings: prepared.chapterLoadWarnings };
  }
  if (prepared.kind === "needs-capacity-confirm") {
    return {
      kind: "needs-capacity-confirm",
      capacity: prepared.capacity,
      chapterLoadWarnings: prepared.chapterLoadWarnings,
    };
  }

  const parentDir = path.dirname(realPath);
  const suggestedPath = suggestBookExportDefaultPath(
    prepared.book.name,
    request.format,
    parentDir,
  );
  if (request.format === "webBook" && request.options?.webBook?.outputProfile === "package") {
    if (!deps.showOpenDialog) return { kind: "write-failed", errorKind: "write-failed", errorMessage: currentUiMessage("exportError.webBookPackageFailed") };
    const directoryResult = await deps.showOpenDialog({
      defaultPath: suggestedPath.replace(/\.html$/i, ""),
      properties: ["openDirectory", "createDirectory"],
    });
    if (directoryResult.canceled || directoryResult.filePaths.length !== 1) return { kind: "canceled" };
    try {
      await writeWebBookPackage(
        directoryResult.filePaths[0],
        prepared.text,
        prepared.assetRegistry ?? { assetByRefId: new Map(), assets: [] },
      );
      return {
        kind: "saved", filePath: directoryResult.filePaths[0],
        conversionWarnings: prepared.conversionWarnings, chapterLoadWarnings: prepared.chapterLoadWarnings,
      };
    } catch (error) {
      return { kind: "write-failed", errorKind: "write-failed", errorMessage: webBookPackageWriteErrorMessage(error) };
    }
  }
  const dialogResult = await deps.showSaveDialog(
    saveDialogOptionsForFormat(request.format, suggestedPath),
  );
  if (dialogResult.canceled || !dialogResult.filePath) {
    return { kind: "canceled" };
  }

  let backupWarning: string | undefined;
  try {
    await deps.createBackupBeforeOverwrite(dialogResult.filePath);
  } catch (error) {
    backupWarning =
      `pre-save backup failed: ${error instanceof Error ? error.message : String(error)}`;
    console.warn("[Nyoze]", backupWarning);
  }

  try {
    await writeBookExportContent(request.format, dialogResult.filePath, prepared.text);
    return {
      kind: "saved",
      filePath: dialogResult.filePath,
      backupWarning,
      conversionWarnings: prepared.conversionWarnings,
      chapterLoadWarnings: prepared.chapterLoadWarnings,
    };
  } catch (error) {
    const { errorKind, errorMessage } = classifySaveError(error);
    return { kind: "write-failed", errorKind, errorMessage, backupWarning };
  }
}
