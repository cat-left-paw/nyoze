/**
 * PUBLICATION-EXPORT-PV-4a: 設定の対話の選択（`ExternalExportOptionsSelection`）→ 単体の文書の Web Book の設定（純粋）。
 *
 * 編集の窓の書き出し（`useWebBookExport.ts`）と、プレビューの main（Web Book のタブの表示と「出力」。`electron/exportPreviewWebBook.ts`）
 * が、この 1 つの関数を使う（第二の定義を書かない）。main は、作った値を S7a と同じ検査（`parseSingleDocumentWebBookOptions`・
 * `parseWebBookDocumentExportPayload`）に通してから使う。
 */
import type { SingleDocumentWebBookOptions } from '../../editor-core/export/singleDocumentWebBook'
import type { WebBookOutputProfile } from '../../editor-core/export/webBookAssetPlan'
import type { WebBookAutoTcySnapshot } from '../../editor-core/export/webBookAutoTcySnapshot'
import type { WebBookPaletteSnapshot } from '../../editor-core/export/webBookPaletteSnapshot'
import type { WebBookTypographySnapshot } from '../../editor-core/export/webBookTypographySnapshot'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { WritingMode } from '../../settings/types'

/** 題・作品情報の題・表示設定の 3 つの写し（選択から作らない値）。 */
export type SingleDocumentWebBookFieldValues = Pick<
  SingleDocumentWebBookOptions,
  'htmlTitle' | 'documentInfoTitle' | 'authorPaletteSnapshot' | 'typographySnapshot' | 'autoTcySnapshot'
>

export function toSingleDocumentWebBookOptions(
  selection: ExternalExportOptionsSelection,
  fields: SingleDocumentWebBookFieldValues,
): SingleDocumentWebBookOptions {
  return {
    pageBreak: selection.pageBreak,
    pageBreakBeforeHeading: selection.pageBreakBeforeHeading,
    pageBreakBeforeHeadingMaxLevel: selection.pageBreakBeforeHeadingMaxLevel,
    htmlTitle: fields.htmlTitle,
    documentInfoTitle: fields.documentInfoTitle,
    includeDocumentInfo: selection.includeDocumentInfo,
    includeTableOfContents: selection.includeTableOfContents,
    tableOfContentsMaxLevel: selection.tableOfContentsMaxLevel,
    showRoleLabels: selection.showRoleLabels,
    breakAfterDocumentInfo: selection.breakAfterDocumentInfo,
    documentInfoTitlePage: selection.documentInfoTitlePage,
    documentInfoTitlePageWritingMode: selection.documentInfoTitlePageWritingMode,
    documentInfoTitlePageLayout: selection.documentInfoTitlePageLayout,
    authorPaletteSnapshot: fields.authorPaletteSnapshot,
    typographySnapshot: fields.typographySnapshot,
    autoTcySnapshot: fields.autoTcySnapshot,
  }
}

/** PV-4a2: Book の Web Book の書き出しの写しと書字方向（選択から作らない値。プレビューの開く要求の `webBook.fields`）。 */
export type BookWebBookFieldValues = {
  authorPaletteSnapshot: WebBookPaletteSnapshot
  typographySnapshot: WebBookTypographySnapshot
  autoTcySnapshot: WebBookAutoTcySnapshot
  writingMode: WritingMode
}

/** PV-4a2: Book の Web Book の書き出しの 1 回ごとの値（容量の確認の後の送り直しで変わる）。 */
export type BookWebBookExportRun = {
  outputProfile: WebBookOutputProfile | undefined
  capacityWarningsAcknowledged: boolean
}

/**
 * PUBLICATION-EXPORT-PV-4a2: 設定の対話の選択 → Book の Web Book の書き出しの `options`（`dialog:exportBook` の `options` と同じ形。純粋）。
 *
 * 編集の窓の Book の書き出し（`useBookExport.ts` の `format === 'webBook'` の `options`）と同じ key・同じ値。プレビューの main
 * （Book の窓の Web Book のタブの表示と「出力」）が使い、作った値を `parseBookExportIpcPayload` に通してから使う。
 * `useBookExport.ts` の字面との一致は `tests/publication-export-pv4a2.test.ts` が固定する。
 */
export function toBookWebBookExportOptions(
  selection: ExternalExportOptionsSelection,
  fields: BookWebBookFieldValues,
  run: BookWebBookExportRun,
) {
  return {
    boundary: {
      insertPageBreakBetweenChapters: selection.insertPageBreakBetweenChapters,
    },
    export: {
      pageBreak: selection.pageBreak,
      pageBreakBeforeHeading: selection.pageBreakBeforeHeading,
      pageBreakBeforeHeadingMaxLevel: selection.pageBreakBeforeHeadingMaxLevel,
    },
    webBook: {
      includeDocumentInfo: selection.includeBookInfo,
      includeTableOfContents: selection.includeTableOfContents,
      tableOfContentsMaxLevel: selection.tableOfContentsMaxLevel,
      showRoleLabels: selection.showRoleLabels,
      includeChapterInfo: selection.includeChapterInfo,
      breakAfterDocumentInfo: selection.breakAfterDocumentInfo,
      documentInfoTitlePage: selection.documentInfoTitlePage,
      documentInfoTitlePageWritingMode: selection.documentInfoTitlePageWritingMode,
      documentInfoTitlePageLayout: selection.documentInfoTitlePageLayout,
      writingMode: fields.writingMode,
      outputProfile: run.outputProfile,
    },
    authorPaletteSnapshot: fields.authorPaletteSnapshot,
    typographySnapshot: fields.typographySnapshot,
    autoTcySnapshot: fields.autoTcySnapshot,
    capacityWarningsAcknowledged: run.capacityWarningsAcknowledged,
  }
}
