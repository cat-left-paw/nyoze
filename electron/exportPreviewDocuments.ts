/**
 * PUBLICATION-EXPORT-PV-1a・PV-1b: プレビューで組む文書の準備の入力（書き出しと同じ `preparePublicationPdf` に渡す）。
 * プレビューのための第二の変換は作らない（設計 §0 の 2）。
 *
 * - 単体の文書・Book の全体: 書き出し（`publicationPdfExportOperation.ts`）と同じ入力（同じ `pdfSettings`・
 *   `toPublicationPackageOptions`・画像の解決の境界）。
 * - Book の章ごとの文書（PV-1d の P-e。設計 §15）: 同じ Book の情報で、章 1 つだけの入力を作る（PV0 の試作の
 *   `prepareChapterDocs` の考え方）。扉・目次は出さない（`includeDocumentInfo`・`includeTableOfContents` を false）。
 *   ほかの設定（章の情報・改ページ・柱・ノンブル・奇数ページ起こし・版面）は書き出しと同じ。
 * - PV-1d: Book は章ごとの文書を並べ、Core の `startPage` で章の開始ページを渡す（`exportPreviewBookLayout.ts`）。紙面の CSS の
 *   後ろに `@page :first { counter-reset }` を足す形はやめた。
 *
 * 入力は「Markdown の文字列＋Book・章の情報＋設定」だけ（単体の文書は編集の窓が開いた時点の写し、Book は disk の章）。
 * `.nyoze/books.json`・frontmatter・`notes.json` は読むだけ。
 *
 * PV-2b-2: 400 字詰めの換算（`countPreviewManuscriptSheets`）も同じ元から数える（単体の文書は要求の `ExportSource`、Book は
 * 準備と同じ引数の `ExportSource`。数え方は原稿用紙換算のコマンドと同じ `countExportSourceManuscriptSheets`）。
 */
import { buildBookExportSource, buildSingleDocumentExportSource, type ExportSource } from "../src/editor-core/export/exportSource";
import type { BookExportChapterInput } from "../src/editor-core/export/bookExportAssembly";
import type { BookExportBookSummary } from "./bookExportChapterLoader";
import { createBookChapterAssetOriginResolver } from "./bookExportOperation";
import type { ExternalExportOptionsSelection } from "../src/settings/externalExportOptionsDefaults";
import type { ExportPreviewSourceTab } from "../src/ui/export-preview/exportPreviewProtocol";
import type { ExportPreviewBookPayload, ExportPreviewBookWebBookOpen } from "./exportPreviewIpc";
import { countExportSourceManuscriptSheets } from "./manuscriptCountOperation";
import type { DocumentPdfExportPayload } from "./publicationExportOperation";
import { toPublicationPackageOptions } from "./publicationExportShared";
import type { PublicationPdfPrepareInput } from "./publicationPdfBuild";
import { pdfSettings } from "./publicationPdfExportOperation";
import type { ResolveWebBookAssetOriginContext } from "./webBookAssetResolution";

/** 単体の文書のプレビューの元（main が検査した要求と、画像の解決の文脈）。 */
export type ExportPreviewDocumentSource = {
  kind: "document";
  /** 書き出しと同じ形の要求（`options` は設定の欄の値から書き出しと同じ関数で作り、同じ関数で検査した値）。 */
  payload: DocumentPdfExportPayload;
  resolveAssetOrigin: ResolveWebBookAssetOriginContext;
  /** 画像の基準が無かった（無題の文書・境界の外）。 */
  sourceDocumentUnavailable: () => boolean;
  /** PV-1b: 設定の欄の値（`payload.options` の元）。 */
  selection: ExternalExportOptionsSelection;
  /** PV-1b: 開いたときのタブ（読み直しの対象）。 */
  sourceTab: ExportPreviewSourceTab;
  /** PV-1b: 開いた編集の窓の webContents の id（読み直し・既定として保存を頼む相手）。 */
  openerId: number;
};

/** Book のプレビューの元（disk から読んだ章と、検査した要求）。 */
export type ExportPreviewBookSource = {
  kind: "book";
  projectRoot: string;
  book: BookExportBookSummary;
  chapters: readonly BookExportChapterInput[];
  options: ExportPreviewBookPayload["options"];
  /** PV-1b: 開いたときの今の文書のパス（書き出しで、main が Book と書庫を解決する基準。書き出しと同じ）。 */
  filePath: string;
  bookId: string;
  /** PV-1b: 設定の欄の値（`options.pdf` の元）。 */
  selection: ExternalExportOptionsSelection;
  /** PV-1b: 開いた編集の窓の webContents の id（既定として保存を頼む相手。未保存の注意）。 */
  openerId: number;
  /**
   * PV-4a2: Web Book のタブの値（開いたときのまま。読み直しは章だけを disk から読み直す）。作れなかったときは `null`
   * （Web Book のタブは押せない）。
   */
  webBook: ExportPreviewBookWebBookOpen | null;
  /** PV-4b: EPUB のタブの値（開いたときの `book.epub` の枠。作れなければ `null`・省略）。 */
  epub?: { selection: ExternalExportOptionsSelection } | null;
};

export type ExportPreviewSource = ExportPreviewDocumentSource | ExportPreviewBookSource;

/** 準備の入力（単体の文書）。書き出しの `runDocumentPdfExportOperation` と同じ。 */
export function buildDocumentPreviewPrepareInput(source: ExportPreviewDocumentSource): PublicationPdfPrepareInput {
  const { payload } = source;
  const settings = pdfSettings(payload.options);
  return {
    source: buildSingleDocumentExportSource(payload.request),
    options: toPublicationPackageOptions(settings.html, payload.autoTcySnapshot),
    layout: settings.layout,
    pageNumbers: settings.pageNumbers,
    furniture: settings.furniture,
    furnitureStyle: settings.furnitureStyle,
    manuscriptFurniture: settings.manuscriptFurniture,
    typography: payload.typography,
    typesetting: settings.typesetting,
    rubyOverhang: settings.rubyOverhang,
    twoColumn: settings.twoColumn,
    resolveAssetOrigin: source.resolveAssetOrigin,
  };
}

/**
 * 準備の入力（Book）。`chapterIndex` が `null` なら全体（書き出しの `runBookPdfExportOperation` と同じ）、番号なら
 * その章だけ（扉・目次なし）。
 */
export function buildBookPreviewPrepareInput(
  source: ExportPreviewBookSource,
  chapterIndex: number | null,
): PublicationPdfPrepareInput {
  const { writingMode, typography, ...pdfOptions } = source.options.pdf;
  const settings = pdfSettings(pdfOptions);
  const chapters = chapterIndex === null ? source.chapters : [source.chapters[chapterIndex]];
  if (chapters.some((chapter) => chapter === undefined)) throw new Error("exportPreviewDocuments: chapter out of range");
  const html = chapterIndex === null
    ? settings.html
    : { ...settings.html, includeDocumentInfo: false, includeTableOfContents: false };
  return {
    source: bookPreviewExportSource(source, chapters, writingMode),
    options: toPublicationPackageOptions(html, source.options.autoTcySnapshot, {
      insertPageBreakBetweenChapters: source.options.insertPageBreakBetweenChapters,
    }),
    layout: settings.layout,
    pageNumbers: settings.pageNumbers,
    furniture: settings.furniture,
    furnitureStyle: settings.furnitureStyle,
    manuscriptFurniture: settings.manuscriptFurniture,
    typography,
    typesetting: settings.typesetting,
    rubyOverhang: settings.rubyOverhang,
    twoColumn: settings.twoColumn,
    resolveAssetOrigin: createBookChapterAssetOriginResolver(source.projectRoot, chapters),
  };
}

/** Book の `ExportSource`（準備と 400 字詰めの換算が同じ引数で作る）。 */
function bookPreviewExportSource(
  source: ExportPreviewBookSource,
  chapters: readonly BookExportChapterInput[],
  writingMode: ExportPreviewBookSource["options"]["pdf"]["writingMode"],
): ExportSource {
  return buildBookExportSource({
    book: source.book,
    chapters,
    // 本（books.json v3）に書字方向が決めてあれば、そちらを使う（書き出しと同じ規則）。
    writingMode: source.book.writingMode ?? writingMode,
    fallbackLineBreakPolicy: source.options.lineBreakPolicy,
    enableRuby: true,
  });
}

/**
 * PV-2b-2: 400 字詰めの換算（開いたとき・読み直したときに 1 回）。数えられない（Book の読めない章・例外）ときは `null`。
 * `rubyAsText` は、ルビ表示がオフの単体の文書（ルビの読みと《》も字として数えた。Book は常にルビを読む）。
 */
export function countPreviewManuscriptSheets(source: ExportPreviewSource): { sheets: number; rubyAsText: boolean } | null {
  try {
    const exportSource = source.kind === "document"
      ? buildSingleDocumentExportSource(source.payload.request)
      : bookPreviewExportSource(source, source.chapters, source.options.pdf.writingMode);
    const result = countExportSourceManuscriptSheets(exportSource);
    if (result.kind !== "ok") return null;
    return { sheets: result.total.sheets, rubyAsText: source.kind === "document" && source.payload.request.enableRuby === false };
  } catch {
    return null;
  }
}

/**
 * PV-1d: Book の扉・目次を出す設定か（書き出しと同じ `pdfSettings` の値。文書情報か目次のどちらかを出すとき）。出す設定でも、
 * 全体の準備で扉・目次ができなければ（`frontVariants` が無い）出さない。
 */
export function bookPreviewIncludesFront(source: ExportPreviewBookSource): boolean {
  // `pdfSettings` は版面などの値を除いた残りを `html` にするので、この 2 つは設定の値そのもの。
  return source.options.pdf.includeDocumentInfo === true || source.options.pdf.includeTableOfContents === true;
}
