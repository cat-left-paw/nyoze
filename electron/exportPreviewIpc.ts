/**
 * PUBLICATION-EXPORT-PV-1a・PV-1b: PDF のプレビューの IPC の検査（純粋。Electron の実物に依存しない）。
 *
 * - 開く要求（編集の窓 → main）: PV-1b から、PDF の設定の代わりに設定の欄の値（`selection`）を受け、main が書き出しと
 *   同じ関数（`pdfExportSelection.ts`）で PDF の設定を作って、書き出しと同じ関数（`parseDocumentPublicationExportPayload`・
 *   `parseBookPdfExportOptions`）で検査する（第二の定義を書かない）。外側は知らない key を拒否する厳密な検査
 *   （`readExactRecord`）。単体の文書は、開いたときのタブ（tab id と `documentInstanceId`）も受ける。
 * - 操作の要求（プレビューの窓 → main）: 種類ごとに key を過不足なく読む。設定の欄の値は `parseExportPreviewSelection`。
 * - 編集の窓の答え（編集の窓 → main）: id と答えを過不足なく読む。答えは、頼んだ種類ごとの検査を通す。
 * - 送り元の検査: 開く要求と編集の窓の答えは編集の窓の main frame から、操作の要求はプレビューの窓の main frame からだけ
 *   受ける（`isMainFrameOf`。main が窓の `webContents` を渡す）。
 * - PV-1c: 開く要求のテーマの写し（`uiTheme`）は、`null` か、対応表の key を過不足なく持つ値だけ受け（知らない key を拒否）、
 *   色の構文はページビューアと同じ部品（`validateExportPreviewUiTheme`）で検査する。壊れた値の要求は開かない。
 * - PV-2b-2: 開く要求の自分のプリセットの一覧（`pdfPresets`）と、編集の窓の保存・消すの答えの一覧は、形を厳密に読み
 *   （密な配列・知らない key・getter を拒否）、さらに設定の読み込みと同じ正規化（`normalizePdfPresets`）で変わらないものだけ
 *   受ける（第二の検査を書かない）。操作の要求の名前は名前の規則（`checkPdfPresetName`）を通り、前後の空白を除いた形のときだけ。
 * - PV-4a: 開く要求・読み直しの答えの Web Book を作る値は、S7a の書き出しと同じ検査（`parseSingleDocumentWebBookFields`）と
 *   path の検査（`validatePathArg`）を通す。Web Book の設定の欄の値は `parseExportPreviewSelection`。「出力」の引数は過不足なく。
 * - PV-4a2: Book を開く要求の Web Book を作る値（3 つの写しと書字方向）は、Book の書き出しと同じ検査（`parseBookWebBookSnapshots`）を
 *   通す（第二の検査を書かない）。`webBook` の key は必ずある（`null` か、正しい値）。Book の PDF の値の検査は変えていない。
 */
import {
  normalizeWebBookAutoTcySnapshot,
  type WebBookAutoTcySnapshot,
} from "../src/editor-core/export/webBookAutoTcySnapshot";
import type { LineBreakPolicy } from "../src/editor-core/types";
import type { ExternalExportOptionsSelection } from "../src/settings/externalExportOptionsDefaults";
import {
  checkPdfPresetName,
  isPdfPresetId,
  normalizePdfPresets,
  PDF_PRESET_KEYS,
  PDF_PRESET_MAX_COUNT,
  samePdfSelectionValue,
  type PdfPreset,
  type PdfPresetAddRefusal,
} from "../src/settings/pdfPresets";
import {
  EXPORT_PREVIEW_UI_THEME_FIELDS,
  validateExportPreviewUiTheme,
  type ExportPreviewUiTheme,
} from "../src/ui/export-preview/exportPreviewUiTheme";
import {
  EXPORT_PREVIEW_EPUB_FONT_SCALES,
  EXPORT_PREVIEW_EPUB_MAX_HEADINGS,
  EXPORT_PREVIEW_PAGE_TARGETS,
  type ExportPreviewCommand,
  type ExportPreviewContentBounds,
  type ExportPreviewEpubDisplay,
  type ExportPreviewPageTarget,
  type ExportPreviewPresetAnswer,
  type ExportPreviewReloadAnswer,
  type ExportPreviewSaveAnswer,
  type ExportPreviewOutlineTarget,
  type ExportPreviewSourceTab,
  type ExportPreviewTooltipRequest,
  type ExportPreviewWebBookExportArgs,
  type ExportPreviewBookWebBookFields,
  type ExportPreviewWebBookFields,
} from "../src/ui/export-preview/exportPreviewProtocol";
import { toBookPdfExportOptions, toDocumentPdfExportOptions } from "../src/ui/utils/pdfExportSelection";
import { toBookEpubOptions, toEpubOptions } from "../src/ui/utils/epubExportSelection";
import { parseBookEpubExportOptions, parseEpubExportOptions } from "./epubExportOptions";
import { parseExportPreviewSelection } from "./exportPreviewSettings";
import { validatePathArg } from "./ipcSecurity";
import { parseBookPdfExportOptions, type BookPdfExportOptions } from "./pdfExportOptions";
import {
  parseDocumentPublicationExportPayload,
  type DocumentPdfExportPayload,
  type DocumentPublicationExportPayloadRefusal,
} from "./publicationExportOperation";
import { readExactRecord, validateSingleDocumentExportRequest } from "./singleDocumentExportRequestValidation";
import { parseSingleDocumentWebBookFields } from "./singleDocumentWebBookExportPayload";
import { parseBookWebBookSnapshots } from "./bookExportOperation";

// ─── 送り元 ──────────────────────────────────────────────────────────────────────────

/** IPC の事象の、送り元の窓と frame（`Electron.IpcMainInvokeEvent` の必要な部分）。 */
export type ExportPreviewIpcSender = { sender: { id: number; mainFrame: unknown }; senderFrame: unknown };

/** 要求が、`webContentsId` の窓の main frame から来たか（subframe・ほかの窓は受けない）。 */
export function isMainFrameOf(event: ExportPreviewIpcSender, webContentsId: number | null): boolean {
  return webContentsId !== null && event.sender.id === webContentsId && event.senderFrame === event.sender.mainFrame;
}

// ─── 開く要求 ────────────────────────────────────────────────────────────────────────

export type ExportPreviewDocumentPayloadValidation =
  | { ok: true; payload: DocumentPdfExportPayload }
  | { ok: false; reason: DocumentPublicationExportPayloadRefusal };

/** 単体の文書の PDF の要求（PDF の書き出しの要求と同じ形。`format` は `'pdf'` だけ）。 */
export function parseExportPreviewDocumentPayload(raw: unknown): ExportPreviewDocumentPayloadValidation {
  const parsed = parseDocumentPublicationExportPayload(raw);
  if (!parsed.ok) return parsed;
  if (parsed.payload.format !== "pdf") return { ok: false, reason: "invalid-format" };
  return { ok: true, payload: parsed.payload };
}

const MAX_TAB_ID_LENGTH = 512;

function parseSourceTab(raw: unknown): ExportPreviewSourceTab | null {
  const record = readExactRecord(raw, ["tabId", "documentInstanceId"]);
  if (!record.ok) return null;
  const { tabId, documentInstanceId } = record.values;
  const ok = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= MAX_TAB_ID_LENGTH;
  return ok(tabId) && ok(documentInstanceId) ? { tabId, documentInstanceId } : null;
}

/**
 * PV-1c: 開く要求のテーマの写し。`null` はそのまま（窓の UI は mist の色）。値は対応表の key を過不足なく持ち（知らない key・
 * `__proto__`・getter を拒否）、色の構文がページビューアと同じ許可リストを通るときだけ。壊れていれば `undefined`。
 */
export function parseExportPreviewUiTheme(raw: unknown): ExportPreviewUiTheme | null | undefined {
  if (raw === null) return null;
  const record = readExactRecord(raw, EXPORT_PREVIEW_UI_THEME_FIELDS);
  if (!record.ok) return undefined;
  return validateExportPreviewUiTheme(record.values) ?? undefined;
}

// ─── PV-2b-2: 自分のプリセットの一覧 ───────────────────────────────────────────────────

/** 密な配列（穴・getter・余分な key なし）の要素。形が違えば `null`。 */
function readDenseArray(value: unknown, maxLength: number): unknown[] | null {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return null;
  if (value.length > maxLength) return null;
  if (Reflect.ownKeys(value).length !== value.length + 1) return null; // index の key と `length`
  const out: unknown[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (!descriptor || !("value" in descriptor)) return null;
    out.push(descriptor.value);
  }
  return out;
}

/** 組の値の形（`'default'` か、3 つの数の key を過不足なく持つ object）。値の範囲は正規化が見る。 */
function hasExactCompositionShape(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return true;
  return readExactRecord(value, ["columns", "charsPerLine", "linesPerColumn"]).ok;
}

/**
 * 自分のプリセットの一覧を検査する（開く要求・編集の窓の答え）。密な配列で 20 個まで、項目は `id`・`name`・`values` を、
 * `values` は 26 個の key を過不足なく持ち、設定の読み込みと同じ正規化で 1 つも変わらない一覧だけ受ける。通った一覧は
 * 正規化した新しい値で返す。
 */
export function parseExportPreviewPdfPresets(raw: unknown): PdfPreset[] | null {
  const items = readDenseArray(raw, PDF_PRESET_MAX_COUNT);
  if (!items) return null;
  const records: { id: unknown; name: unknown; values: Record<string, unknown> }[] = [];
  for (const item of items) {
    const record = readExactRecord(item, ["id", "name", "values"]);
    if (!record.ok) return null;
    const values = readExactRecord(record.values.values, PDF_PRESET_KEYS);
    if (!values.ok || !hasExactCompositionShape(values.values.pdfComposition)) return null;
    records.push({ id: record.values.id, name: record.values.name, values: values.values });
  }
  const normalized = normalizePdfPresets(items);
  if (normalized.length !== records.length) return null;
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const preset = normalized[index];
    if (record.id !== preset.id || record.name !== preset.name) return null;
    for (const key of PDF_PRESET_KEYS) {
      if (!samePdfSelectionValue(record.values[key], preset.values[key])) return null;
    }
  }
  return normalized;
}

// ─── PV-4a: Web Book のタブ ─────────────────────────────────────────────────────────────

/** Web Book を作る値の key（過不足なく）。 */
export const EXPORT_PREVIEW_WEB_BOOK_FIELD_KEYS = [
  "htmlTitle", "documentInfoTitle", "authorPaletteSnapshot", "typographySnapshot", "autoTcySnapshot", "suggestedPath",
] as const;

/**
 * Web Book を作る値（開く要求・読み直しの答え）。題などと 3 つの写しは S7a の書き出しと同じ検査、保存の dialog の初めの場所は
 * S7a と同じ path の検査。形が違えば `null`。
 */
export function parseExportPreviewWebBookFields(raw: unknown): ExportPreviewWebBookFields | null {
  const record = readExactRecord(raw, EXPORT_PREVIEW_WEB_BOOK_FIELD_KEYS);
  if (!record.ok) return null;
  const { suggestedPath: rawSuggestedPath, ...rest } = record.values;
  const fields = parseSingleDocumentWebBookFields(rest);
  if (!fields) return null;
  const suggestedPath = rawSuggestedPath === null ? null : validatePathArg(rawSuggestedPath);
  if (rawSuggestedPath !== null && !suggestedPath) return null;
  return { ...fields, suggestedPath };
}

/** 開く要求の Web Book のタブ（`null`、または設定の欄の初期値と、作る値）。形が違えば `undefined`。 */
function parseExportPreviewWebBookOpen(raw: unknown): { selection: ExternalExportOptionsSelection; fields: ExportPreviewWebBookFields } | null | undefined {
  if (raw === null) return null;
  const record = readExactRecord(raw, ["selection", "fields"]);
  if (!record.ok) return undefined;
  const selection = parseExportPreviewSelection(record.values.selection);
  const fields = parseExportPreviewWebBookFields(record.values.fields);
  return selection && fields ? { selection, fields } : undefined;
}

/** PV-4a2: Book の Web Book を作る値の key（過不足なく）。 */
export const EXPORT_PREVIEW_BOOK_WEB_BOOK_FIELD_KEYS = ["authorPaletteSnapshot", "typographySnapshot", "autoTcySnapshot", "writingMode"] as const;

/** PV-4a2: Book の Web Book を作る値。3 つの写しは Book の書き出しと同じ検査。形が違えば `null`。 */
export function parseExportPreviewBookWebBookFields(raw: unknown): ExportPreviewBookWebBookFields | null {
  const record = readExactRecord(raw, EXPORT_PREVIEW_BOOK_WEB_BOOK_FIELD_KEYS);
  if (!record.ok) return null;
  const { writingMode, ...rest } = record.values;
  if (writingMode !== "vertical-rl" && writingMode !== "horizontal-tb") return null;
  const snapshots = parseBookWebBookSnapshots(rest);
  if (!snapshots) return null;
  return { ...snapshots, writingMode };
}

/** PV-4a2: Book を開く要求の Web Book のタブ（`null`、または設定の欄の初期値と、作る値）。形が違えば `undefined`。 */
function parseExportPreviewBookWebBookOpen(raw: unknown): ExportPreviewBookWebBookOpen | null | undefined {
  if (raw === null) return null;
  const record = readExactRecord(raw, ["selection", "fields"]);
  if (!record.ok) return undefined;
  const selection = parseExportPreviewSelection(record.values.selection);
  const fields = parseExportPreviewBookWebBookFields(record.values.fields);
  return selection && fields ? { selection, fields } : undefined;
}

/** 「出力」の引数（Web Book のタブだけ）。PDF のタブは引数なし（`undefined`）。形が違えば `null`。 */
export function parseExportPreviewWebBookExportArgs(raw: unknown): ExportPreviewWebBookExportArgs | null {
  const record = readExactRecord(raw, ["outputProfile", "capacityWarningsAcknowledged"]);
  if (!record.ok) return null;
  const { outputProfile, capacityWarningsAcknowledged } = record.values;
  if (outputProfile !== null && outputProfile !== "singleHtml" && outputProfile !== "package") return null;
  if (typeof capacityWarningsAcknowledged !== "boolean") return null;
  return { outputProfile, capacityWarningsAcknowledged };
}

/**
 * PV-4b: EPUB のタブの値（`null` か `{ selection }`）。選択から書き出しと同じ関数で EPUB の設定を作り、書き出しと同じ検査
 * （`parseEpubExportOptions`）に通す。形が違えば `undefined`。
 */
function parseExportPreviewEpubOpen(raw: unknown): { selection: ExternalExportOptionsSelection } | null | undefined {
  if (raw === null) return null;
  const record = readExactRecord(raw, ["selection"]);
  if (!record.ok) return undefined;
  const selection = parseExportPreviewSelection(record.values.selection);
  if (!selection || !parseEpubExportOptions(toEpubOptions(selection, selection.includeDocumentInfo), false)) return undefined;
  return { selection };
}

/** PV-4b: Book の EPUB のタブの値。Book の EPUB の書き出しと同じ検査（`parseBookEpubExportOptions`）に通す。 */
function parseExportPreviewBookEpubOpen(
  raw: unknown,
  values: { typography: Parameters<typeof toBookEpubOptions>[1]["typography"]; writingMode: "vertical-rl" | "horizontal-tb" },
): { selection: ExternalExportOptionsSelection } | null | undefined {
  if (raw === null) return null;
  const record = readExactRecord(raw, ["selection"]);
  if (!record.ok) return undefined;
  const selection = parseExportPreviewSelection(record.values.selection);
  if (!selection || !parseBookEpubExportOptions(toBookEpubOptions(selection, { ...values, coverToken: null }))) return undefined;
  return { selection };
}

/** 単体の文書のプレビューを開く要求の key（過不足なく）。 */
export const EXPORT_PREVIEW_DOCUMENT_OPEN_KEYS = [
  "format", "request", "documentPath", "autoTcySnapshot", "typography", "selection", "sourceTab", "uiTheme", "pdfPresets", "webBook",
  "epub",
] as const;

export type ExportPreviewDocumentOpenValidation =
  | {
      ok: true;
      payload: DocumentPdfExportPayload;
      selection: ExternalExportOptionsSelection;
      sourceTab: ExportPreviewSourceTab;
      uiTheme: ExportPreviewUiTheme | null;
      pdfPresets: PdfPreset[];
      /** PV-4a: Web Book のタブ（作れなければ `null`）。 */
      webBook: { selection: ExternalExportOptionsSelection; fields: ExportPreviewWebBookFields } | null;
      /** PV-4b: EPUB のタブ（作れなければ `null`）。 */
      epub: { selection: ExternalExportOptionsSelection } | null;
    }
  | {
      ok: false;
      reason:
        | DocumentPublicationExportPayloadRefusal
        | "invalid-selection" | "invalid-source-tab" | "invalid-ui-theme" | "invalid-pdf-presets" | "invalid-web-book"
        | "invalid-epub";
    };

/**
 * 単体の文書のプレビューを開く要求。設定の欄の値から書き出しと同じ関数で PDF の設定を作り、PDF の書き出しの要求と同じ
 * 関数で検査する。
 */
export function parseExportPreviewDocumentOpenPayload(raw: unknown): ExportPreviewDocumentOpenValidation {
  const record = readExactRecord(raw, EXPORT_PREVIEW_DOCUMENT_OPEN_KEYS);
  if (!record.ok) return { ok: false, reason: record.reason };
  const {
    selection: rawSelection, sourceTab: rawSourceTab, uiTheme: rawUiTheme, pdfPresets: rawPdfPresets, webBook: rawWebBook,
    epub: rawEpub, ...rest
  } = record.values;
  const selection = parseExportPreviewSelection(rawSelection);
  if (!selection) return { ok: false, reason: "invalid-selection" };
  const sourceTab = parseSourceTab(rawSourceTab);
  if (!sourceTab) return { ok: false, reason: "invalid-source-tab" };
  const uiTheme = parseExportPreviewUiTheme(rawUiTheme);
  if (uiTheme === undefined) return { ok: false, reason: "invalid-ui-theme" };
  const pdfPresets = parseExportPreviewPdfPresets(rawPdfPresets);
  if (!pdfPresets) return { ok: false, reason: "invalid-pdf-presets" };
  const webBook = parseExportPreviewWebBookOpen(rawWebBook);
  if (webBook === undefined) return { ok: false, reason: "invalid-web-book" };
  const epub = parseExportPreviewEpubOpen(rawEpub);
  if (epub === undefined) return { ok: false, reason: "invalid-epub" };
  const parsed = parseExportPreviewDocumentPayload({ ...rest, options: toDocumentPdfExportOptions(selection) });
  if (!parsed.ok) return parsed;
  return { ok: true, payload: parsed.payload, selection, sourceTab, uiTheme, pdfPresets, webBook, epub };
}

export type ExportPreviewBookPayload = {
  /** 今の文書のパス（main が Book と書庫を解決する基準。書き出しと同じ）。 */
  filePath: string;
  bookId: string;
  options: {
    pdf: BookPdfExportOptions;
    autoTcySnapshot: WebBookAutoTcySnapshot;
    /** 章の frontmatter で改行の方式が決まらないときの方式（アプリの既定。書き出しと同じく必須）。 */
    lineBreakPolicy: LineBreakPolicy;
    insertPageBreakBetweenChapters: boolean;
  };
  /** PV-1b: 設定の欄の値（`options.pdf`・`insertPageBreakBetweenChapters` の元）。 */
  selection: ExternalExportOptionsSelection;
  /** PV-1c: 編集の窓のテーマの写し（無ければ `null`）。 */
  uiTheme: ExportPreviewUiTheme | null;
  /** PV-2b-2: 自分のプリセット（編集の窓の今の一覧）。 */
  pdfPresets: PdfPreset[];
  /** PV-4a2: Web Book のタブ（作れなければ `null`）。 */
  webBook: ExportPreviewBookWebBookOpen | null;
  /** PV-4b: EPUB のタブ（作れなければ `null`）。 */
  epub: { selection: ExternalExportOptionsSelection } | null;
};

/** PV-4a2: Book の Web Book のタブの値（設定の欄の初期値（`book.webBook` の枠）と、作る値）。 */
export type ExportPreviewBookWebBookOpen = { selection: ExternalExportOptionsSelection; fields: ExportPreviewBookWebBookFields };

export const EXPORT_PREVIEW_BOOK_PAYLOAD_KEYS = ["filePath", "bookId", "selection", "uiTheme", "pdfPresets", "options", "webBook", "epub"] as const;
export const EXPORT_PREVIEW_BOOK_OPTION_KEYS = ["autoTcySnapshot", "lineBreakPolicy", "typography", "writingMode"] as const;
const MAX_BOOK_ID_LENGTH = 512;

export type ExportPreviewBookPayloadRefusal =
  | "not-plain-object" | "forbidden-key" | "missing-key" | "unknown-key" | "accessor-property"
  | "invalid-file-path" | "invalid-book-id" | "invalid-selection" | "invalid-options" | "invalid-pdf-options"
  | "invalid-auto-tcy-snapshot" | "invalid-line-break-policy" | "invalid-ui-theme" | "invalid-pdf-presets" | "invalid-web-book"
  | "invalid-epub";

export type ExportPreviewBookPayloadValidation =
  | { ok: true; payload: ExportPreviewBookPayload }
  | { ok: false; reason: ExportPreviewBookPayloadRefusal };

/** Book のプレビューを開く要求。PDF の設定は、設定の欄の値から書き出しと同じ関数で作り、同じ関数で検査する。 */
export function parseExportPreviewBookPayload(raw: unknown): ExportPreviewBookPayloadValidation {
  const record = readExactRecord(raw, EXPORT_PREVIEW_BOOK_PAYLOAD_KEYS);
  if (!record.ok) return { ok: false, reason: record.reason };
  const filePath = validatePathArg(record.values.filePath);
  if (!filePath) return { ok: false, reason: "invalid-file-path" };
  const bookId = record.values.bookId;
  if (typeof bookId !== "string" || bookId.length === 0 || bookId.length > MAX_BOOK_ID_LENGTH) {
    return { ok: false, reason: "invalid-book-id" };
  }
  const selection = parseExportPreviewSelection(record.values.selection);
  if (!selection) return { ok: false, reason: "invalid-selection" };
  const uiTheme = parseExportPreviewUiTheme(record.values.uiTheme);
  if (uiTheme === undefined) return { ok: false, reason: "invalid-ui-theme" };
  const pdfPresets = parseExportPreviewPdfPresets(record.values.pdfPresets);
  if (!pdfPresets) return { ok: false, reason: "invalid-pdf-presets" };
  const options = readExactRecord(record.values.options, EXPORT_PREVIEW_BOOK_OPTION_KEYS);
  if (!options.ok) return { ok: false, reason: "invalid-options" };
  const { writingMode, typography } = options.values;
  if (writingMode !== "vertical-rl" && writingMode !== "horizontal-tb") return { ok: false, reason: "invalid-pdf-options" };
  const pdf = parseBookPdfExportOptions(toBookPdfExportOptions(selection, {
    typography: typography as Parameters<typeof toBookPdfExportOptions>[1]["typography"],
    writingMode,
  }));
  if (!pdf) return { ok: false, reason: "invalid-pdf-options" };
  let autoTcySnapshot: WebBookAutoTcySnapshot;
  try {
    autoTcySnapshot = normalizeWebBookAutoTcySnapshot(options.values.autoTcySnapshot);
  } catch {
    return { ok: false, reason: "invalid-auto-tcy-snapshot" };
  }
  const lineBreakPolicy = options.values.lineBreakPolicy;
  if (lineBreakPolicy !== "obsidian-paragraph" && lineBreakPolicy !== "commonmark-strict") {
    return { ok: false, reason: "invalid-line-break-policy" };
  }
  const webBook = parseExportPreviewBookWebBookOpen(record.values.webBook);
  if (webBook === undefined) return { ok: false, reason: "invalid-web-book" };
  const epub = parseExportPreviewBookEpubOpen(record.values.epub, {
    typography: typography as Parameters<typeof toBookEpubOptions>[1]["typography"],
    writingMode,
  });
  if (epub === undefined) return { ok: false, reason: "invalid-epub" };
  return {
    ok: true,
    payload: {
      filePath,
      bookId,
      selection,
      uiTheme,
      pdfPresets,
      options: { pdf, autoTcySnapshot, lineBreakPolicy, insertPageBreakBetweenChapters: selection.insertPageBreakBetweenChapters },
      webBook,
      epub,
    },
  };
}

// ─── 操作の要求 ──────────────────────────────────────────────────────────────────────

const MAX_TOC_ID_LENGTH = 1024;
/** 章の番号の上限（`books.json` の章の数より大きい値は、controller が範囲で断る）。 */
const MAX_CHAPTER_INDEX = 100_000;

/**
 * PV-1d: Book のアウトラインの移動先を検査する（扉・目次、または章の番号と見出しの id（無ければ章の最初のページ））。
 * 知らない key・getter は受けない。章の番号の範囲は controller が今の章の数で断る。
 */
function parseOutlineTarget(raw: unknown): ExportPreviewOutlineTarget | null {
  const front = readExactRecord(raw, ["kind"]);
  if (front.ok) return front.values.kind === "front" ? { kind: "front" } : null;
  const chapter = readExactRecord(raw, ["kind", "index", "headingId"]);
  if (!chapter.ok || chapter.values.kind !== "chapter") return null;
  const { index, headingId } = chapter.values;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index > MAX_CHAPTER_INDEX) return null;
  if (headingId === null) return { kind: "chapter", index, headingId: null };
  return typeof headingId === "string" && headingId.length > 0 && headingId.length <= MAX_TOC_ID_LENGTH
    ? { kind: "chapter", index, headingId }
    : null;
}

/** PV-4b: 上の帯の表示（文字の大きさは 5 段のどれか、背景は白・黒）。PV-4b2: 種類（ページ・スクロール）。形が違えば `null`。 */
function parseExportPreviewEpubDisplay(raw: unknown): ExportPreviewEpubDisplay | null {
  const record = readExactRecord(raw, ["kind", "fontScale", "background"]);
  if (!record.ok) return null;
  const { kind, fontScale, background } = record.values;
  const scale = EXPORT_PREVIEW_EPUB_FONT_SCALES.find((value) => value === fontScale);
  if (kind !== "page" && kind !== "scroll") return null;
  if (scale === undefined || (background !== "white" && background !== "black")) return null;
  return { kind, fontScale: scale, background };
}

/** 操作の要求を検査する。形が違えば `null`。通った値は新しく作った object で返す。 */
export function parseExportPreviewCommand(raw: unknown): ExportPreviewCommand | null {
  const bare = readExactRecord(raw, ["kind"]);
  if (bare.ok) {
    switch (bare.values.kind) {
      case "close":
        return { kind: "close" };
      case "reload":
        return { kind: "reload" };
      case "save-default":
        return { kind: "save-default" };
      case "epub-cover-clear":
        return { kind: "epub-cover-clear" };
      default:
        return null;
    }
  }
  const record = readExactRecord(raw, ["kind", ...commandValueKeys(raw)]);
  if (!record.ok) return null;
  const values = record.values;
  switch (values.kind) {
    case "page":
      return values.action === "first" || values.action === "previous" || values.action === "next" || values.action === "last"
        ? { kind: "page", action: values.action }
        : null;
    case "toc":
      return typeof values.id === "string" && values.id.length > 0 && values.id.length <= MAX_TOC_ID_LENGTH
        ? { kind: "toc", id: values.id }
        : null;
    case "outline": {
      const target = parseOutlineTarget(values.target);
      return target ? { kind: "outline", target } : null;
    }
    case "count":
      return values.action === "start" || values.action === "cancel" ? { kind: "count", action: values.action } : null;
    case "view-mode":
      return values.mode === "single" || values.mode === "spread" ? { kind: "view-mode", mode: values.mode } : null;
    case "zoom":
      return values.action === "fit" || values.action === "in" || values.action === "out"
        ? { kind: "zoom", action: values.action }
        : null;
    case "settings": {
      const selection = parseExportPreviewSelection(values.selection);
      return selection ? { kind: "settings", selection } : null;
    }
    case "content-hidden":
      return typeof values.hidden === "boolean" ? { kind: "content-hidden", hidden: values.hidden } : null;
    case "page-target": {
      const target = values.target;
      if (target === null) return { kind: "page-target", target: null };
      return typeof target === "string" && (EXPORT_PREVIEW_PAGE_TARGETS as readonly string[]).includes(target)
        ? { kind: "page-target", target: target as ExportPreviewPageTarget }
        : null;
    }
    case "save-preset": {
      // 名前は規則を通り、前後の空白を除いた形のときだけ（窓の UI が除いてから送る）。
      const checked = checkPdfPresetName(values.name);
      const selection = parseExportPreviewSelection(values.selection);
      return checked.ok && checked.name === values.name && selection ? { kind: "save-preset", name: checked.name, selection } : null;
    }
    case "delete-preset":
      return isPdfPresetId(values.id) ? { kind: "delete-preset", id: values.id } : null;
    case "format":
      return values.format === "pdf" || values.format === "webBook" || values.format === "epub"
        ? { kind: "format", format: values.format }
        : null;
    case "webbook-settings": {
      const selection = parseExportPreviewSelection(values.selection);
      return selection ? { kind: "webbook-settings", selection } : null;
    }
    // PV-4b: EPUB のタブ。
    case "epub-settings": {
      const selection = parseExportPreviewSelection(values.selection);
      return selection ? { kind: "epub-settings", selection } : null;
    }
    case "epub-item":
      return typeof values.index === "number" && Number.isInteger(values.index) && values.index >= 0 && values.index <= MAX_CHAPTER_INDEX
        ? { kind: "epub-item", index: values.index }
        : null;
    // PV-4b2 追記: 左の欄の見出し（番号は見出しの数の上限の中の整数だけ）。
    case "epub-heading":
      return typeof values.index === "number" && Number.isInteger(values.index) && values.index >= 0 &&
        values.index < EXPORT_PREVIEW_EPUB_MAX_HEADINGS
        ? { kind: "epub-heading", index: values.index }
        : null;
    case "epub-step":
      return values.direction === "previous" || values.direction === "next" ? { kind: "epub-step", direction: values.direction } : null;
    case "epub-display": {
      const display = parseExportPreviewEpubDisplay(values.display);
      return display ? { kind: "epub-display", display } : null;
    }
    // PV-4b2: ページの表示のページの送り。
    case "epub-page":
      return values.action === "first" || values.action === "previous" || values.action === "next" || values.action === "last"
        ? { kind: "epub-page", action: values.action }
        : null;
    default:
      return null;
  }
}

/** 種類ごとの、`kind` のほかの key（種類を getter を呼ばずに覗く。知らない種類は空で、下の検査で落ちる）。 */
function commandValueKeys(raw: unknown): string[] {
  if (typeof raw !== "object" || raw === null) return [];
  const descriptor = Object.getOwnPropertyDescriptor(raw, "kind");
  const kind = descriptor && "value" in descriptor ? descriptor.value : undefined;
  switch (kind) {
    case "page":
    case "zoom":
    case "epub-page":
      return ["action"];
    case "toc":
      return ["id"];
    case "outline":
      return ["target"];
    case "count":
      return ["action"];
    case "view-mode":
      return ["mode"];
    case "settings":
      return ["selection"];
    case "content-hidden":
      return ["hidden"];
    case "page-target":
      return ["target"];
    case "save-preset":
      return ["name", "selection"];
    case "delete-preset":
      return ["id"];
    case "format":
      return ["format"];
    case "webbook-settings":
    case "epub-settings":
      return ["selection"];
    case "epub-item":
    case "epub-heading":
      return ["index"];
    case "epub-step":
      return ["direction"];
    case "epub-display":
      return ["display"];
    default:
      return [];
  }
}

/** 中身を置く矩形の上限（CSS px）。 */
const MAX_BOUNDS = 100_000;

/** 中身を置く矩形を検査する（整数・0 以上・上限まで）。形が違えば `null`。 */
export function parseExportPreviewContentBounds(raw: unknown): ExportPreviewContentBounds | null {
  const record = readExactRecord(raw, ["x", "y", "width", "height"]);
  if (!record.ok) return null;
  const read = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_BOUNDS ? value : null;
  const x = read(record.values.x);
  const y = read(record.values.y);
  const width = read(record.values.width);
  const height = read(record.values.height);
  if (x === null || y === null || width === null || height === null) return null;
  return { x, y, width, height };
}

// ─── PV-1c 追記 1: 上の帯のチップ ───────────────────────────────────────────────────────

/** チップの文字の長さの上限（ボタンの名前・対象の名前。長い名前は main が受けない）。 */
export const EXPORT_PREVIEW_TOOLTIP_MAX_TEXT_LENGTH = 200;
/** 吹き出しの大きさの上限（CSS px）。 */
export const EXPORT_PREVIEW_TOOLTIP_MAX_SIZE = { width: 480, height: 80 } as const;

// 制御文字（改行・タブを含む）は受けない（1 行のチップ）。
// eslint-disable-next-line no-control-regex
const TOOLTIP_CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/**
 * チップの要求を検査する（プレビューの窓の main frame から来たものだけを呼び出し側が渡す）。形が違えば `null`。
 * - 文字: 1 字以上・上限まで・制御文字なし。
 * - 矩形・大きさ: 有限の数。ボタンの矩形は窓の中（端の 1px の丸めは許す）、大きさは 0 より大きく上限まで。
 * - 向き（PV-1d 追記 9）: `below`（上の帯のボタン）か `above`（下の帯のボタン）。
 */
export function parseExportPreviewTooltipRequest(raw: unknown, windowSize: { width: number; height: number }): ExportPreviewTooltipRequest | null {
  const bare = readExactRecord(raw, ["kind"]);
  if (bare.ok) return bare.values.kind === "hide" ? { kind: "hide" } : null;
  const record = readExactRecord(raw, ["kind", "text", "anchor", "size", "align", "side"]);
  if (!record.ok || record.values.kind !== "show") return null;
  const { text, align, side } = record.values;
  if (typeof text !== "string" || text.length === 0 || text.length > EXPORT_PREVIEW_TOOLTIP_MAX_TEXT_LENGTH || TOOLTIP_CONTROL_CHARACTERS.test(text)) return null;
  if (align !== "center" && align !== "end") return null;
  if (side !== "below" && side !== "above") return null;
  const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  const anchor = readExactRecord(record.values.anchor, ["x", "y", "width", "height"]);
  if (!anchor.ok) return null;
  const { x, y, width, height } = anchor.values;
  if (!finite(x) || !finite(y) || !finite(width) || !finite(height)) return null;
  if (x < -1 || y < -1 || width <= 0 || height <= 0 || x + width > windowSize.width + 1 || y + height > windowSize.height + 1) return null;
  const size = readExactRecord(record.values.size, ["width", "height"]);
  if (!size.ok) return null;
  const { width: sizeWidth, height: sizeHeight } = size.values;
  if (!finite(sizeWidth) || !finite(sizeHeight) || sizeWidth <= 0 || sizeHeight <= 0) return null;
  if (sizeWidth > Math.min(EXPORT_PREVIEW_TOOLTIP_MAX_SIZE.width, windowSize.width) || sizeHeight > EXPORT_PREVIEW_TOOLTIP_MAX_SIZE.height) return null;
  return { kind: "show", text, anchor: { x, y, width, height }, size: { width: sizeWidth, height: sizeHeight }, align, side };
}

// ─── PV-1b: 編集の窓の答え・知らせ ────────────────────────────────────────────────────

const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** 頼みの id の形（小文字の UUID）。 */
export function isExportPreviewRequestId(value: unknown): value is string {
  return typeof value === "string" && REQUEST_ID_PATTERN.test(value);
}

/** 答えの外側（id と答え）。答えの中は、頼んだ種類ごとに下の関数で検査する。 */
export function readExportPreviewEditorResponse(raw: unknown): { requestId: string; answer: unknown } | null {
  const record = readExactRecord(raw, ["requestId", "answer"]);
  if (!record.ok || !isExportPreviewRequestId(record.values.requestId)) return null;
  return { requestId: record.values.requestId, answer: record.values.answer };
}

/** 読み直しの答え。 */
export function parseExportPreviewReloadAnswer(raw: unknown): ExportPreviewReloadAnswer | null {
  const bare = readExactRecord(raw, ["kind"]);
  if (bare.ok) {
    const kind = bare.values.kind;
    return kind === "source-closed" || kind === "not-active" || kind === "blocked" || kind === "failed" ? { kind } : null;
  }
  const record = readExactRecord(raw, ["kind", "request", "documentPath", "webBook"]);
  if (!record.ok || record.values.kind !== "ok") return null;
  const request = validateSingleDocumentExportRequest(record.values.request);
  if (!request.ok) return null;
  let documentPath: string | null = null;
  if (record.values.documentPath !== null) {
    const validated = typeof record.values.documentPath === "string" ? validatePathArg(record.values.documentPath) : null;
    if (!validated) return null;
    documentPath = validated;
  }
  // PV-4a: Web Book を作る値（作れなければ `null`）。開く要求と同じ検査。
  let webBook: ExportPreviewWebBookFields | null = null;
  if (record.values.webBook !== null) {
    webBook = parseExportPreviewWebBookFields(record.values.webBook);
    if (!webBook) return null;
  }
  return { kind: "ok", request: request.request, documentPath, webBook };
}

/** 既定として保存の答え。 */
export function parseExportPreviewSaveAnswer(raw: unknown): ExportPreviewSaveAnswer | null {
  const record = readExactRecord(raw, ["kind"]);
  if (!record.ok) return null;
  return record.values.kind === "saved" ? { kind: "saved" } : record.values.kind === "failed" ? { kind: "failed" } : null;
}

const PRESET_REFUSALS: readonly PdfPresetAddRefusal[] = [
  "limit", "invalid-name", "empty-name", "name-too-long", "duplicate-name", "invalid-id",
];

/** PV-2b-2: 自分のプリセットの保存・消すの答え（一覧は開く要求と同じ検査）。 */
export function parseExportPreviewPresetAnswer(raw: unknown): ExportPreviewPresetAnswer | null {
  const bare = readExactRecord(raw, ["kind"]);
  if (bare.ok) return bare.values.kind === "failed" ? { kind: "failed" } : null;
  const list = readExactRecord(raw, ["kind", "presets"]);
  if (list.ok) {
    if (list.values.kind !== "presets") return null;
    const presets = parseExportPreviewPdfPresets(list.values.presets);
    return presets ? { kind: "presets", presets } : null;
  }
  const rejected = readExactRecord(raw, ["kind", "reason"]);
  if (!rejected.ok || rejected.values.kind !== "rejected") return null;
  const reason = rejected.values.reason;
  return typeof reason === "string" && (PRESET_REFUSALS as readonly string[]).includes(reason)
    ? { kind: "rejected", reason: reason as PdfPresetAddRefusal }
    : null;
}

/** 開いたときのタブが閉じられた・置き換わった、の知らせ（タブの id と `documentInstanceId`）。 */
export function parseExportPreviewSourceClosed(raw: unknown): ExportPreviewSourceTab | null {
  return parseSourceTab(raw);
}
