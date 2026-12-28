/**
 * PUBLICATION-EXPORT-LAYOUT1: 2 段組のときだけ効く PDF の 2 つの設定（純粋）。
 *
 * - 章の始まりの題の置き方（`chapterTitle`）: `'span'`（段抜き。今の動き・既定）と `'first-column'`（上段だけ。横書きは
 *   左段だけ）。対象は紙面の CSS が段抜きにしている題（`pagedMediaCss.ts` の `CHAPTER_START_INFO`・`CHAPTER_START_HEADING`）。
 * - 見出しの前の区切り（`headingBreak`）: `'page'`（改ページ。今の動き・既定）と `'column'`（改段）。対象は「見出しの前で
 *   改ページ」の設定で区切る所だけ（`pageBreakRenderModel.ts` の `applyPageStartRules` の `autoHeadingBreak`）。原稿の改ページ・
 *   白紙・章の始まり・扉と目次の後は改ページのまま。
 *
 * 1 段組の間は、どちらの値でも紙面の CSS・XHTML を変えない（値は設定に残す）。検査の関数はここだけ（設定の正規化・main の
 * 検査・紙面の CSS が同じ関数を使う。第二の定義を書かない）。
 */

export type PagedTwoColumnChapterTitle = 'span' | 'first-column'
export type PagedTwoColumnHeadingBreak = 'page' | 'column'

export type PagedTwoColumnOptions = {
  chapterTitle: PagedTwoColumnChapterTitle
  headingBreak: PagedTwoColumnHeadingBreak
}

export const DEFAULT_PAGED_TWO_COLUMN: Readonly<PagedTwoColumnOptions> = Object.freeze({
  chapterTitle: 'span',
  headingBreak: 'page',
})

export const PAGED_TWO_COLUMN_CHAPTER_TITLES: readonly PagedTwoColumnChapterTitle[] = ['span', 'first-column']
export const PAGED_TWO_COLUMN_HEADING_BREAKS: readonly PagedTwoColumnHeadingBreak[] = ['page', 'column']

export function isPagedTwoColumnChapterTitle(value: unknown): value is PagedTwoColumnChapterTitle {
  return value === 'span' || value === 'first-column'
}

export function isPagedTwoColumnHeadingBreak(value: unknown): value is PagedTwoColumnHeadingBreak {
  return value === 'page' || value === 'column'
}

/**
 * 実際に効く「見出しの前の区切り」。2 段組で `'column'` のときだけ `'column'`（1 段組では改段が無いので、XHTML を変えない
 * ために `'page'` へ倒す）。
 */
export function effectivePagedHeadingBreak(
  columns: number,
  twoColumn: Pick<PagedTwoColumnOptions, 'headingBreak'> | undefined,
): PagedTwoColumnHeadingBreak {
  return columns === 2 && twoColumn?.headingBreak === 'column' ? 'column' : 'page'
}
