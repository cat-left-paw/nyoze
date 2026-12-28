/**
 * PUBLICATION-EXPORT-LAYOUT1: 2 段組のときだけ出す 2 つの設定の、選択の側の規則（純粋）。プレビューの右の欄と書き出しの
 * 対話が同じ関数を使う（出し分け・無効の規則を 2 か所に書かない）。
 *
 * - 段の数は、書き出しと同じ版面の計算（`resolvePagedLayout` の結果。`usePdfLayoutForm` の `preview`）から読む。紙に収まら
 *   ないときも、計算した組の段の数を使う（収まらない間に項目が出たり消えたりしない）。
 * - 「見出しの前」（改ページ・改段）は、「見出しの前で改ページ」が効くとき（原稿の改ページを使い、見出しの前で改ページ
 *   する）だけ選べる。
 */
import type { PagedLayoutResult } from '../../editor-core/export/pagedLayout'
import type { ExportWritingMode } from '../../editor-core/export/singleDocumentExportRequest'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { UiTextKey } from '../i18n/uiText'

/** 版面の計算の結果の段の数（計算できなければ `null`）。 */
export function pdfLayoutColumns(preview: PagedLayoutResult | null): 1 | 2 | null {
  if (!preview) return null
  if (preview.kind === 'ok') return preview.layout.composition.columns
  if (preview.kind === 'layout-does-not-fit') return preview.composition.columns
  return null
}

/** 2 段組の項目を出すか。 */
export function isPdfTwoColumnLayout(preview: PagedLayoutResult | null): boolean {
  return pdfLayoutColumns(preview) === 2
}

/** 「見出しの前」（改ページ・改段）を選べるか（「見出しの前で改ページ」が効くとき）。 */
export function isPdfTwoColumnHeadingBreakEnabled(
  selection: Pick<ExternalExportOptionsSelection, 'pageBreak' | 'pageBreakBeforeHeading'>,
): boolean {
  return selection.pageBreak && selection.pageBreakBeforeHeading
}

/** 章の題の置き方の選択肢（横書きは「左段だけ」）。 */
export function pdfTwoColumnChapterTitleOptions(
  writingMode: ExportWritingMode,
): readonly (readonly [ExternalExportOptionsSelection['pdfTwoColumnChapterTitle'], UiTextKey])[] {
  return [
    ['span', 'export.pdfOptionsTwoColumnChapterTitleSpan'],
    ['first-column', writingMode === 'vertical-rl'
      ? 'export.pdfOptionsTwoColumnChapterTitleFirstColumnVertical'
      : 'export.pdfOptionsTwoColumnChapterTitleFirstColumnHorizontal'],
  ]
}

/** 見出しの前の区切りの選択肢。 */
export const PDF_TWO_COLUMN_HEADING_BREAK_OPTIONS: readonly (readonly [ExternalExportOptionsSelection['pdfTwoColumnHeadingBreak'], UiTextKey])[] = [
  ['page', 'export.pdfOptionsTwoColumnHeadingBreakPage'],
  ['column', 'export.pdfOptionsTwoColumnHeadingBreakColumn'],
]
