/**
 * PUBLICATION-EXPORT-PV-4b: 設定の対話の選択（`ExternalExportOptionsSelection`）→ EPUB の書き出しの設定（純粋）。
 *
 * 編集の窓の書き出し（`usePublicationExport.ts`）と、プレビューの main（EPUB のタブの表示と「出力」）が、この関数を使う
 * （第二の定義を書かない）。main は、作った値を書き出しと同じ検査（`parseDocumentPublicationExportPayload`・
 * `parseBookExportIpcPayload`）に通してから使う。
 */
import type { BookEpubExportOptions, EpubExportOptions } from '../../../electron/epubExportOptions'
import type { PublicationTypography } from '../../editor-core/export/publicationTypography'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'

/** 設定の対話の選択 → main へ送る EPUB の設定（単体の文書と Book で共通の項目）。 */
export function toEpubOptions(selection: ExternalExportOptionsSelection, includeDocumentInfo: boolean): EpubExportOptions {
  return {
    pageBreak: selection.pageBreak,
    blankPageMode: selection.epubBlankPageMode,
    hangingPunctuation: selection.publicationHangingPunctuation,
    lineBreak: selection.publicationLineBreak,
    bodyFont: selection.epubBodyFont,
    headingFont: selection.epubHeadingFont,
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
  }
}

/**
 * 設定の対話の選択 → Book の EPUB の設定（`dialog:exportBook` の `options.epub`。純粋）。書字方向は画面の表示の値（main は、本に
 * 書字方向が決めてあれば、そちらを先に使う）。
 */
export function toBookEpubOptions(
  selection: ExternalExportOptionsSelection,
  values: { typography: PublicationTypography; writingMode: 'vertical-rl' | 'horizontal-tb'; coverToken: string | null },
): BookEpubExportOptions {
  return {
    ...toEpubOptions(selection, selection.includeBookInfo),
    includeChapterInfo: selection.includeChapterInfo,
    typography: values.typography,
    // 画面の表示の書字方向。main は、本（books.json v3）に書字方向が決めてあれば、そちらを先に使う。
    writingMode: values.writingMode,
    coverToken: values.coverToken,
  }
}
