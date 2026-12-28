/**
 * PUBLICATION-EXPORT-S5b・PV-1b: 設定の対話の選択（`ExternalExportOptionsSelection`）→ main へ送る PDF の設定（純粋）。
 *
 * 編集の窓の書き出し（`usePublicationPdfExport.ts`）・プレビューを開く入口（`useExportPreviewLauncher.ts`）・プレビューの
 * main（設定の欄を変えたとき。`electron/exportPreviewSettings.ts`）が、この 1 つの関数を使う（第二の定義を書かない）。
 * main は、変えた後の値を書き出しと同じ `parsePdfExportOptions`・`parseBookPdfExportOptions` で検査してから使う。
 */
import type { BookPdfExportOptions, PdfExportOptions } from '../../../electron/pdfExportOptions'
import type { PublicationTypography } from '../../editor-core/export/publicationTypography'
import type { ExportWritingMode } from '../../editor-core/export/singleDocumentExportRequest'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import { pdfFurnitureFromSelection, pdfFurnitureStyleOptionsFromSelection } from './pdfFurnitureSelection'

/** 設定の対話の選択 → main へ送る PDF の設定（単体の文書と Book で共通の項目）。 */
export function toPdfExportOptions(selection: ExternalExportOptionsSelection, includeDocumentInfo: boolean): PdfExportOptions {
  return {
    pageBreak: selection.pageBreak,
    pageBreakBeforeHeading: selection.pageBreakBeforeHeading,
    pageBreakBeforeHeadingMaxLevel: selection.pageBreakBeforeHeadingMaxLevel,
    includeDocumentInfo,
    includeTableOfContents: selection.includeTableOfContents,
    tableOfContentsMaxLevel: selection.tableOfContentsMaxLevel,
    showRoleLabels: selection.showRoleLabels,
    breakAfterDocumentInfo: selection.breakAfterDocumentInfo,
    documentInfoTitlePage: selection.documentInfoTitlePage,
    documentInfoTitlePageWritingMode: selection.documentInfoTitlePageWritingMode,
    documentInfoTitlePageLayout: selection.documentInfoTitlePageLayout,
    hangingPunctuation: selection.publicationHangingPunctuation,
    lineBreak: selection.publicationLineBreak,
    paperSize: selection.pdfPaperSize,
    orientation: selection.pdfOrientation,
    composition: selection.pdfComposition === 'default' ? 'default' : { ...selection.pdfComposition },
    fontSize: selection.pdfFontSize,
    rubySize: selection.pdfRubySize,
    pageNumbers: selection.pdfPageNumbers,
    rubyOverhang: selection.pdfRubyOverhang,
    ...pdfFurnitureFromSelection(selection),
    ...pdfFurnitureStyleOptionsFromSelection(selection),
    twoColumnChapterTitle: selection.pdfTwoColumnChapterTitle,
    twoColumnHeadingBreak: selection.pdfTwoColumnHeadingBreak,
    // PV-2b-1: 印刷の形と原稿の形の 6 つ（本の形でも送る。main は 6 つとも必須で検査する。PV-2b-5 で 7 つ）。
    printForm: selection.pdfPrintForm,
    manuscriptLineSpacing: selection.pdfManuscriptLineSpacing,
    manuscriptMargins: selection.pdfManuscriptMargins,
    manuscriptPageNumberPosition: selection.pdfManuscriptPageNumberPosition,
    manuscriptRunningHeadPosition: selection.pdfManuscriptRunningHeadPosition,
    manuscriptRunningHeadContent: selection.pdfManuscriptRunningHeadContent,
    // PV-2b-5: 原稿の形の章の始まりのページの柱（本の形の値は `pdfFurnitureFromSelection` の中）。
    manuscriptRunningHeadOnChapterStart: selection.pdfManuscriptRunningHeadOnChapterStart,
  }
}

/** 単体の文書の PDF の設定（文書情報は `includeDocumentInfo`）。 */
export function toDocumentPdfExportOptions(selection: ExternalExportOptionsSelection): PdfExportOptions {
  return toPdfExportOptions(selection, selection.includeDocumentInfo)
}

/**
 * Book の PDF の設定（作品情報は `includeBookInfo`、章の情報、表示設定の写し、画面の表示の書字方向）。main は、本
 * （books.json v3）に書字方向が決めてあれば、そちらを先に使う。
 */
export function toBookPdfExportOptions(
  selection: ExternalExportOptionsSelection,
  extra: { typography: PublicationTypography; writingMode: ExportWritingMode },
): BookPdfExportOptions {
  return {
    ...toPdfExportOptions(selection, selection.includeBookInfo),
    includeChapterInfo: selection.includeChapterInfo,
    typography: extra.typography,
    writingMode: extra.writingMode,
  }
}
