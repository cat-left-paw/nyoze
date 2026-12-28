/**
 * PUBLICATION-EXPORT-S6a-2b: PDF の柱・ノンブルの位置・奇数ページ起こしの紙面の CSS（純粋。設定 → 文字列）。
 * `pagedMediaCss.ts` の `buildPagedMediaCss` が、ここの規則をつなぐ。値はすべて版面のモデル（`PagedLayout`。体裁は
 * `layout.furnitureStyle`）と設定から作る。
 *
 * ページの側: 本文の 1 ページ目はいつも奇数ページ（recto）から始める（扉・目次の後ろに空の要素を足す。作者の判断、
 * 2026-11-20）ので、奇数ページは recto。縦書き（右綴じ）の recto は見開きの左（`:left`）、横書き（左綴じ）は右（`:right`）。
 * 小口（外側）は、左のページでは左、右のページでは右（書字方向に依らない）。
 *
 * 余白の箱（物理の名前。縦書きの本でも同じ）:
 * - ノンブル: 地の中央は `@bottom-center`（`pagedMediaCss.ts` が出し、上下の位置の宣言はここが作る）。地・天の小口寄りは、
 *   `@bottom-left`・`@top-left`（左のページ）と `@bottom-right`・`@top-right`（右のページ）。版面から G（本文の字 ×
 *   `gapBodyChars`）離し（追記 2。余白の上下の真ん中に置く形はやめた）、小口の側は版面の端にそろえる。
 * - 柱（追記 1 の体裁）: 大きさはノンブルと同じ（本文 × 比、下限 6pt）。版面から G 離す。ノンブルと同じ余白に来るときは、
 *   ノンブルの行（版面から G）に並べる:
 *   - ノンブルが小口寄り: 同じ箱に「ノンブル・全角の空白 × `besideGapChars`・柱」（右のページは `direction: rtl` で、
 *     ノンブルが外側）。
 *   - ノンブルが地の中央: 柱は小口寄りの箱で、地の中央のノンブルの取り置きの幅（`PAGED_PAGE_NUMBER_RESERVE_CHARS`）から
 *     柱の字 × `besideGapChars` 離す（箱の幅を決めるので、柱の長さでノンブルが動かない）。
 *   - 天・地の柱を中央に置く形（`runningHeadAlign: 'center'`。見本・PV）: `@top-center`・`@bottom-center`。
 * - 1 行（小口は 1 列）に収まらない柱は、「…」で切る（`text-wrap-mode: nowrap`・`overflow: hidden`・
 *   `text-overflow: ellipsis` と、箱の幅（小口は高さ）。Vivliostyle Core 2.46.0 で効くことを確かめた。追記 1 の報告）。
 *   柱とノンブルを同じ箱に並べる形では、右のページ（`direction: rtl`）で CSS の「…」が柱の始まりの側を切るので、組版の前に
 *   柱の文字列を字の数で切り、終わりに「…」を付ける（追記 2。`combinedRunningHeadMaxChars`・`truncateRunningHeadText`。
 *   控えめな数え方なので、切った柱は必ず箱に収まり、CSS の「…」は安全網として残る）。
 * - 柱の中身は `string-set` と `string()`。書名は各章の包みの始まりで、章の題名は、Book は章の始まりの印（`wb-cN-chapter-root`）
 *   で `books.json` の章の題を、単体の文書は大見出しの要素ごとに、読みを除いた字（PM の `textContent`）を、どれも CSS の
 *   文字列で設定する（`content(text)` はルビの読みも含むので使わない。追記 1）。章の包みの始まりで章の題名を空にしてから
 *   設定するので、大見出しの無い文書の始まりに前の題名は残らない。
 * - 扉・目次（`nyoze-front`）・白紙のページ（`nyoze-blank`）・足した白紙のページ（`:blank`）では、使った箱をすべて消す。
 * - PV-2b-5（作者の判断、2026-12-11）: 章の始まりのページの柱は設定で選ぶ（本の形 `furniture.runningHeadOnChapterStart`、
 *   原稿の形 `manuscriptFurniture.runningHeadOnChapterStart`）。出さない設定でも、柱を消すのは「改ページで始まる見出し」
 *   （Book の章の始まり、単体の文書の `startsPage` の大見出し）のページだけ。ページの途中で始まる大見出しは、別の文字列
 *   （`PAGED_RUNNING_HEAD_CHAPTER_MID_STRING`）に設定し、そのページで最初に始まる見出しを `first` で出す。2 つの文字列の
 *   うち、どのページでも空でないものは高々 1 つ（Vivliostyle Core 2.46.0 の `getRunningRawValue` の決め方:
 *   そのページに設定があれば `first` は最初・`first-except` は空、無ければ前のページまでの最後の設定）。
 *   - 出さない設定: 章の包みで書名を設定し、章の題名（途中の見出しがあるときは途中の見出しも）を空にする（文書の最初の
 *     ページは章の包みの始まりなので、そのページで大見出しが始まっても柱を出さない）。箱は
 *     `string(nyoze-chapter, first-except) string(nyoze-chapter-mid, first)`、書名は `string(nyoze-book, first-except)`。
 *   - 出す設定: 章の包みは書名だけを設定する（章の題名を空にすると、`first` が章の始まりのページで空を拾う）。箱は
 *     `string(nyoze-chapter, first) string(nyoze-chapter-mid, first)`、書名は `string(nyoze-book, first)`。
 *   - 出さない設定の単体の文書では、改ページで始まる大見出し（`startsPage`）で書名も設定し直す（そのページの書名の柱も
 *     `first-except` で消すため。偶数ページの書名の柱が残らないように。作者の判断、2026-12-11）。Book は章ごとの包みが
 *     書名を設定するので、要らない。
 *   - ページの途中で始まる大見出しが 1 つも無いとき（Book のすべてと、改ページで区切った単体の文書）は、途中の見出しの
 *     文字列を使わない。出さない設定の CSS は、Book と大見出しの無い単体の文書で、PV-2b-5 の前と 1 バイトも同じ（単体の
 *     文書の改ページで始まる大見出しの規則だけ、書名の設定が前に付く）。
 */
import type { PagedFurniture, PagedRunningHeadContent } from './pagedFurniture'
import { hasRunningHead } from './pagedFurniture'
import { effectivePagedRunningHeadAlign } from './pagedFurnitureStyleChoice'
import {
  DEFAULT_PAGED_MANUSCRIPT_FURNITURE,
  effectivePagedManuscriptRunningHeadPosition,
  pagedManuscriptPosition,
  type PagedManuscriptFurniture,
} from './pagedManuscript'
import { PAGED_PAGE_NUMBER_RESERVE_CHARS, type PagedLayout } from './pagedLayout'
import { countGraphemeSteps, graphemeStepLengthForward } from '../io/graphemeStep'
import type { PagedCssMargins } from './pagedMediaCss'
import { SHEET_CEIL_GUARD_PT } from './pagedSheet'
import { escapeCssString } from './printFonts'
import { PRINT_CHAPTER_CLASS, PRINT_CONTENT_SCOPE_CLASS } from './printDocument'
import { formatWebBookChapterRootId } from './htmlExportSemantic'
import type { PublicationPackage } from './publicationPackage'
import type { ExportWritingMode } from './singleDocumentExportRequest'

/** 余白の箱の名前（使うものだけ）。 */
export type PagedMarginBox = '@top-left' | '@top-center' | '@top-right' | '@bottom-left' | '@bottom-center' | '@bottom-right' | '@left-top' | '@right-top'

/** 見開きの左右のページ。 */
export type PagedPageSide = 'left' | 'right'

/** 柱の文字列の名前。 */
export const PAGED_RUNNING_HEAD_BOOK_STRING = 'nyoze-book'
export const PAGED_RUNNING_HEAD_CHAPTER_STRING = 'nyoze-chapter'
/** PV-2b-5: ページの途中で始まる大見出しの題名（単体の文書で、そういう見出しがあるときだけ使う）。 */
export const PAGED_RUNNING_HEAD_CHAPTER_MID_STRING = 'nyoze-chapter-mid'

/**
 * 見本のためだけ（作者が見本で決める）。試験の入口・見本の道具からだけ選ぶ（IPC・設定には無い）。
 * - `verticalTopRunningHead`: 縦書きの本で、天の柱を縦書きの字にする。既定は横書きの字。
 *
 * PV-2b-5: 章の始まりのページの柱は設定になった（`PagedFurniture.runningHeadOnChapterStart`）ので、見本の切り替えは消した。
 */
export type PagedFurnitureCssSamples = {
  verticalTopRunningHead?: boolean
}

/**
 * S6a-2b 追記 1: 柱の章の題名の元。Book は章ごとの章の題（`books.json`。章の始まりの印の id）、単体の文書は大見出しごとの
 * 読みを除いた字（大見出しの id）。PV-2b-5: 単体の文書の大見出しは、改ページで始まる見出しか（`startsPage`。出力パッケージの
 * `levelOneHeadings` の旗）を持つ。Book の章の始まりは、すべて改ページで始まる見出し。
 */
export type PagedRunningHeadStrings =
  | { kind: 'book'; chapters: readonly { rootId: string; title: string }[] }
  | { kind: 'document'; headings: readonly { id: string; text: string; startsPage: boolean }[] }

/** PV-2b-5: ページの途中で始まる大見出しがあるか（単体の文書で、`startsPage` でない大見出しが 1 つでもあるとき）。 */
export function hasMidRunningHeadStrings(strings: PagedRunningHeadStrings | undefined): boolean {
  return strings?.kind === 'document' && strings.headings.some((heading) => !heading.startsPage)
}

/**
 * 出力パッケージから、柱の章の題名の元を作る。Book の章の題は `books.json` v3 で空にならない（題が無ければファイルの名前。
 * `bookManifestV3ItemTitle`）が、空のときはその章の最初の大見出しの字にする。
 */
export function buildPagedRunningHeadStrings(publication: Pick<PublicationPackage, 'sections' | 'levelOneHeadings'>, kind: 'book' | 'document'): PagedRunningHeadStrings {
  if (kind === 'document') {
    return { kind, headings: publication.levelOneHeadings.map(({ id, text, startsPage }) => ({ id, text, startsPage })) }
  }
  const chapters: { rootId: string; title: string }[] = []
  for (const section of publication.sections) {
    if (section.role !== 'chapter' || section.chapterNumber === undefined) continue
    const number = section.chapterNumber
    const title = section.title.trim() || publication.levelOneHeadings.find((heading) => heading.chapterNumber === number)?.text || ''
    chapters.push({ rootId: formatWebBookChapterRootId(number), title })
  }
  return { kind, chapters }
}

export type PagedFurnitureCssInput = {
  layout: PagedLayout
  /** CSS の余白（`pagedMediaCss.ts` の `pagedCssMargins(layout)`）。 */
  cssMargins: PagedCssMargins
  writingMode: ExportWritingMode
  pageNumbers: boolean
  furniture: PagedFurniture
  /** 書名（Book は本の題名、単体の文書は文書の題名）。 */
  bookTitle: string
  /** 柱の章の題名の元（省くと、章の題名は空）。 */
  runningHeadStrings?: PagedRunningHeadStrings
  /** 余白の箱の書体（本文の書体）。 */
  fontFamily: string
  samples?: PagedFurnitureCssSamples
  /**
   * PV-2b-1: 原稿の形の柱・ノンブル（版面が原稿の形のとき（`layout.manuscript`）だけ使う。省くと既定）。本の形では読まない。
   */
  manuscriptFurniture?: PagedManuscriptFurniture
}

/** 奇数ページ（recto）の側。 */
export function pagedRectoSide(writingMode: ExportWritingMode): PagedPageSide {
  return writingMode === 'vertical-rl' ? 'left' : 'right'
}

/** そのページの柱の中身（奇数ページは recto の側）。 */
export function pagedRunningHeadContentOf(side: PagedPageSide, writingMode: ExportWritingMode, furniture: PagedFurniture): PagedRunningHeadContent {
  return side === pagedRectoSide(writingMode) ? furniture.runningHeadOdd : furniture.runningHeadEven
}

/**
 * 版面の端から、CSS のページの領域の端までの距離（pt。外向きが正）。余白の箱は、ページの領域の端から始まるので、
 * 版面の端にそろえるには、この分を padding にする。
 */
export function pagedAreaOutsets(layout: PagedLayout, css: PagedCssMargins): {
  top: number
  bottom: number
  left: Record<PagedPageSide, number>
  right: Record<PagedPageSide, number>
} {
  const { head, foot, gutter, fore } = layout.margins
  return {
    top: head - css.top,
    bottom: foot - SHEET_CEIL_GUARD_PT - css.bottom,
    // 左のページは左が小口・右がノド、右のページは左がノド・右が小口。
    left: { left: fore - css.leftPage.left, right: gutter - css.rightPage.left },
    right: { left: gutter - SHEET_CEIL_GUARD_PT - css.leftPage.right, right: fore - SHEET_CEIL_GUARD_PT - css.rightPage.right },
  }
}

function pt(value: number): string {
  return Number(Math.max(0, value).toFixed(4)).toString() + 'pt'
}

/**
 * S6a-2b 追記 2: 柱とノンブルを同じ箱に並べる形で、ノンブルの幅として取っておく字の数（柱の字の数）。ページ数は組版の前に
 * 分からないので、4 桁（9999 ページ）までを、数字 1 つを柱の字 1 字（和文の書体の数字は半角より広いことがあるので、多めに
 * 全角）と見なして取る。
 */
export const PAGED_COMBINED_PAGE_NUMBER_CHARS = 4

/**
 * S6a-2b 追記 2: 柱とノンブルを同じ箱に並べる形の、柱の字の数の上限（「…」を含む）。控えめに数える:
 * 1 字を柱の字 1 字（s）、ノンブルを `PAGED_COMBINED_PAGE_NUMBER_CHARS` 字、並べたときの間を `besideGapChars` 字と見なし、
 * 箱の中身の幅（領域の幅から小口・ノドの側の padding を引いた幅。左右のページの小さいほう）に入る字の数。切った柱は必ず
 * 箱に収まるので、CSS の「…」（右のページでは柱の始まりの側を切る）は働かない。
 */
export function combinedRunningHeadMaxChars(layout: PagedLayout, css: PagedCssMargins): number {
  const outsets = pagedAreaOutsets(layout, css)
  const size = layout.runningHeadFontSizePt
  const areaWidth = layout.sheetWidthPt - SHEET_CEIL_GUARD_PT - css.leftPage.left - css.leftPage.right
  // 左のページの中身は左の縁（小口）と右の縁（ノド）、右のページは左の縁（ノド）と右の縁（小口）の外側を除いた幅。
  // `outsets.left` / `outsets.right` は「ページの左の縁・右の縁」で、中の key がページ（PV-2 で取り違えを直した）。
  const contentWidth = Math.min(areaWidth - outsets.left.left - outsets.right.left, areaWidth - outsets.right.right - outsets.left.right)
  const available = contentWidth - (PAGED_COMBINED_PAGE_NUMBER_CHARS + layout.furnitureStyle.besideGapChars) * size
  return Math.max(0, Math.floor(available / size + 1e-9))
}

/**
 * S6a-2b 追記 2: 柱の文字列を、字の数で切って終わりに「…」を付ける（`maxChars` は「…」を含む字の数）。字の数え方は
 * `io/graphemeStep.ts` の 1 歩（コードポイント 1 つ＋続く異体字セレクタ。サロゲートペアと異体字セレクタの途中で切らない）。
 * 収まるときはそのまま返す。
 */
export function truncateRunningHeadText(text: string, maxChars: number): string {
  if (countGraphemeSteps(text) <= maxChars) return text
  if (maxChars <= 0) return ''
  let end = 0
  for (let kept = 0; kept < maxChars - 1 && end < text.length; kept += 1) end += graphemeStepLengthForward(text, end)
  return text.slice(0, end) + '\u2026'
}

/** PV-1c: 余白の箱に置いたもの（プレビューで、押した箱が柱かノンブルかを見分ける。CSS には効かない）。 */
export type PagedMarginBoxRole = 'running-head' | 'page-number'

/** PV-1c: 箱と、その箱に置いたもの（左右のページごと。地の中央のノンブルは左右とも `@bottom-center`）。 */
export type PagedMarginBoxRoleEntry = { side: PagedPageSide; box: PagedMarginBox; roles: readonly PagedMarginBoxRole[] }

type BoxPlan = {
  box: PagedMarginBox
  content: string
  declarations: string[]
  /** PV-1c: この箱に置いたもの（CSS には出さない）。 */
  roles: readonly PagedMarginBoxRole[]
}

/** 柱・ノンブルの CSS。 */
export type PagedFurnitureCss = {
  /** `@page :left { … }`・`@page :right { … }`（ノンブルの小口寄りと柱）。 */
  pageRules: string[]
  /** 地の中央のノンブル（`pagedMediaCss.ts` の `@page` の `@bottom-center`）に足す宣言（版面から G の位置）。 */
  centerPageNumberDeclarations: string[]
  /** 本文の要素の規則（`string-set`）。 */
  contentRules: string[]
  /** 使った余白の箱（`@bottom-center` を含む）。 */
  usedBoxes: PagedMarginBox[]
  /**
   * PV-1c: 左右のページごとの、箱と置いたもの（`pageRules` と地の中央のノンブルと同じ計画から作る。CSS の文字列には
   * 効かない）。並びは左のページ → 右のページ、計画の順。地の中央のノンブルは、左右とも先頭。
   */
  boxRoles: PagedMarginBoxRoleEntry[]
  /**
   * PV-2b-1: 原稿の形（片面）だけ。`@page` の中に 1 回だけ書く余白の箱の行（どのページも同じ位置。`pageRules` は空）。本の形
   * では持たない。
   */
  pageBoxLines?: string[]
}

/** 1 行（小口は 1 列）に収まらない柱を「…」で切る宣言。 */
const TRUNCATE = ['text-wrap-mode: nowrap;', 'overflow: hidden;', 'text-overflow: ellipsis;', 'box-sizing: border-box;']

/** 柱・ノンブル（小口寄り）の箱の計画と、柱の文字列の規則を作る。 */
export function buildPagedFurnitureCss(input: PagedFurnitureCssInput): PagedFurnitureCss {
  const { layout, writingMode, furniture, samples } = input
  const style = layout.furnitureStyle
  const css = input.cssMargins
  const outsets = pagedAreaOutsets(layout, css)
  const vertical = writingMode === 'vertical-rl'
  const runningHead = hasRunningHead(furniture)
  const size = layout.runningHeadFontSizePt
  const gap = style.gapBodyChars * layout.fontSizePt
  const besideGap = style.besideGapChars * size
  const spaces = style.besideGapChars > 0 ? ' "' + '\\3000'.repeat(style.besideGapChars) + '" ' : ' '
  const reserve = PAGED_PAGE_NUMBER_RESERVE_CHARS * size
  /** ページの領域の幅（左右のページで同じ）。 */
  const areaWidth = layout.sheetWidthPt - SHEET_CEIL_GUARD_PT - css.leftPage.left - css.leftPage.right
  /** 版面の上下の長さ（小口の柱の列の長さ）。 */
  const textBlockHeight = vertical ? layout.lineLengthPt : layout.blockLengthPt
  // PV-2b-5: ページの途中で始まる大見出しがあるときだけ、途中の見出しの文字列を使う（無ければ PV-2b-5 の前と同じ規則）。
  const mid = hasMidRunningHeadStrings(input.runningHeadStrings)
  /** 箱の中身。`onChapterStart` は章の始まりのページにも柱を出す設定（出すなら `first`、出さないなら `first-except`）。 */
  const stringOf = (content: PagedRunningHeadContent, onChapterStart: boolean): string | null => {
    if (content === 'none') return null
    const position = onChapterStart ? 'first' : 'first-except'
    if (content === 'book-title') return 'string(' + PAGED_RUNNING_HEAD_BOOK_STRING + ', ' + position + ')'
    const chapter = 'string(' + PAGED_RUNNING_HEAD_CHAPTER_STRING + ', ' + position + ')'
    return mid ? chapter + ' string(' + PAGED_RUNNING_HEAD_CHAPTER_MID_STRING + ', first)' : chapter
  }
  const text = [
    'font-family: ' + input.fontFamily + ';',
    'font-size: ' + pt(size) + ';',
    'color: #000;',
  ]
  const outer = (side: PagedPageSide): number => (side === 'left' ? outsets.left.left : outsets.right.right)
  // ノド（内側）の縁: 左のページは右の縁（`outsets.right.left`）、右のページは左の縁（`outsets.left.right`）。
  const inner = (side: PagedPageSide): number => (side === 'left' ? outsets.right.left : outsets.left.right)
  /** 小口の側にそろえ、ノドの側は `innerPadding`（上下の箱）。 */
  const alignOuter = (side: PagedPageSide, innerPadding: number): string[] => side === 'left'
    ? ['text-align: left;', 'padding-left: ' + pt(outer(side)) + ';', 'padding-right: ' + pt(innerPadding) + ';']
    : ['text-align: right;', 'padding-right: ' + pt(outer(side)) + ';', 'padding-left: ' + pt(innerPadding) + ';']
  /** 上下の位置: 版面から G（天は下へ、地は上へそろえる）。ノンブル・柱・同じ行に並べた柱で同じ。 */
  const place = (margin: 'top' | 'bottom'): string[] => margin === 'top'
    ? ['line-height: 1;', 'vertical-align: bottom;', 'padding-bottom: ' + pt(gap - outsets.top) + ';']
    : ['line-height: 1;', 'vertical-align: top;', 'padding-top: ' + pt(gap - outsets.bottom) + ';']
  /**
   * 柱の文字列の規則（書名と章の題名。`fit` で字の数を切る）。PV-2b-5: 改ページで始まる見出し（Book の章の始まりの印を含む）は
   * 章の題名の文字列に、ページの途中で始まる大見出しは途中の見出しの文字列に設定し、もう一方を空にする（途中の見出しが無い
   * ときは、章の題名の文字列だけ）。
   */
  const contentRulesFor = (runningHeadOn: boolean, fit: (value: string) => string, onChapterStart: boolean): string[] => {
    const scope = '.' + PRINT_CONTENT_SCOPE_CLASS
    const strings = input.runningHeadStrings
    const bookValue = escapeCssString(fit(input.bookTitle))
    /** `resetBook`: 出さない設定の単体の文書の、改ページで始まる大見出し（書名も設定し直し、そのページの書名の柱を消す）。 */
    const titleRule = (id: string, title: string, startsPage: boolean, resetBook: boolean): string => {
      const value = escapeCssString(fit(title))
      const chapter = !mid ? PAGED_RUNNING_HEAD_CHAPTER_STRING + ' ' + value
        : startsPage ? PAGED_RUNNING_HEAD_CHAPTER_STRING + ' ' + value + ', ' + PAGED_RUNNING_HEAD_CHAPTER_MID_STRING + ' ""'
          : PAGED_RUNNING_HEAD_CHAPTER_STRING + ' "", ' + PAGED_RUNNING_HEAD_CHAPTER_MID_STRING + ' ' + value
      const declarations = resetBook ? PAGED_RUNNING_HEAD_BOOK_STRING + ' ' + bookValue + ', ' + chapter : chapter
      return scope + ' [id=' + escapeCssString(id) + '] { string-set: ' + declarations + '; }'
    }
    const titleRules = !strings ? []
      : strings.kind === 'book'
        ? strings.chapters.map(({ rootId, title }) => titleRule(rootId, title, true, false))
        : strings.headings.map(({ id, text: value, startsPage }) => titleRule(id, value, startsPage, startsPage && !onChapterStart))
    // 章の包みの始まり: 出さない設定では、書名を設定し、章の題名を空にする（章の始まりのページを `first-except` で知るため。
    // 大見出しの無い文書の始まりに、題名を残さないため）。途中の見出しがあるときは、途中の見出しの文字列も空にする（文書の
    // 最初のページは章の包みの始まりなので、そのページで大見出しが始まっても柱を出さない。依頼文 B の 5）。出す設定では、
    // 書名だけを設定する（章の題名を空にすると、`first` が章の始まりのページで空を拾う）。
    const wrapper = PAGED_RUNNING_HEAD_BOOK_STRING + ' ' + bookValue +
      (onChapterStart ? '' : ', ' + PAGED_RUNNING_HEAD_CHAPTER_STRING + ' ""' + (mid ? ', ' + PAGED_RUNNING_HEAD_CHAPTER_MID_STRING + ' ""' : '')) + ';'
    return runningHeadOn ? [
      scope + ' .' + PRINT_CHAPTER_CLASS + ' {',
      '  string-set: ' + wrapper,
      '}',
      // 章の題名（Book は章の始まりの印で章の題、単体の文書は大見出しごとに読みを除いた字）。
      ...titleRules,
    ] : []
  }

  // 片面は、どのページも同じ箱を使う。左・右は書字方向によらず紙の左・右。
  if (layout.manuscript !== undefined) {
    const manuscript = input.manuscriptFurniture ?? DEFAULT_PAGED_MANUSCRIPT_FURNITURE
    const number = input.pageNumbers ? pagedManuscriptPosition(manuscript.pageNumberPosition) : null
    const headPosition = pagedManuscriptPosition(effectivePagedManuscriptRunningHeadPosition(manuscript, input.pageNumbers))
    const head = headPosition === null ? null : stringOf(manuscript.runningHeadContent, manuscript.runningHeadOnChapterStart)
    const centerNumber = number?.margin === 'bottom' && number.column === 'center'
    const single: BoxPlan[] = []
    if (number && !centerNumber) {
      single.push({
        box: `@${number.margin}-${number.column}`,
        content: 'counter(page)',
        roles: ['page-number'],
        declarations: [...text, 'writing-mode: horizontal-tb;', ...place(number.margin),
          ...(number.column === 'center' ? [] : alignOuter(number.column, 0))],
      })
    }
    if (head !== null && headPosition !== null) {
      const { margin, column } = headPosition
      const beside = number?.margin === margin ? number.column : null
      const bodyWidth = layout.sheetWidthPt - layout.margins.fore - layout.margins.gutter
      // 中央の箱では従来どおり両側に空きを取る。端の箱は版面の縁を起点に、ノンブルの箱の手前まで使う。
      const aligned = column === 'center'
        ? [
          'text-align: center;', 'width: ' + pt(areaWidth - (beside ? 2 * (reserve + besideGap) : 0)) + ';',
          'padding-left: ' + pt(outer('left')) + ';', 'padding-right: ' + pt(outer('right')) + ';',
        ]
        : [
          ...alignOuter(column, 0),
          'width: ' + pt(outer(column) + (beside === 'center' ? (bodyWidth - reserve) / 2 - besideGap
            : beside ? bodyWidth - reserve - besideGap : bodyWidth)) + ';',
        ]
      single.push({
        box: `@${margin}-${column}`,
        content: head,
        roles: ['running-head'],
        declarations: [...text, 'writing-mode: horizontal-tb;', ...aligned, ...place(margin), ...TRUNCATE],
      })
    }
    const pageBoxLines: string[] = []
    for (const plan of single) {
      pageBoxLines.push('  ' + plan.box + ' {', '    content: ' + plan.content + ';', ...plan.declarations.map((declaration) => '    ' + declaration), '  }')
    }
    const usedBoxes = new Set<PagedMarginBox>(centerNumber ? ['@bottom-center'] : [])
    for (const plan of single) usedBoxes.add(plan.box)
    const boxRoles: PagedMarginBoxRoleEntry[] = []
    for (const side of ['left', 'right'] as const) {
      if (centerNumber) boxRoles.push({ side, box: '@bottom-center', roles: ['page-number'] })
      for (const plan of single) boxRoles.push({ side, box: plan.box, roles: plan.roles })
    }
    return {
      pageRules: [],
      centerPageNumberDeclarations: centerNumber ? place('bottom') : [],
      contentRules: contentRulesFor(head !== null, (value) => value, manuscript.runningHeadOnChapterStart),
      usedBoxes: [...usedBoxes],
      boxRoles,
      pageBoxLines,
    }
  }

  const pageNumberBox = (side: PagedPageSide): PagedMarginBox | null => {
    if (!input.pageNumbers || furniture.pageNumberPosition === 'bottom-center') return null
    const top = furniture.pageNumberPosition === 'top-fore-edge'
    return side === 'left' ? (top ? '@top-left' : '@bottom-left') : (top ? '@top-right' : '@bottom-right')
  }
  const numberMargin: 'top' | 'bottom' | null = !input.pageNumbers ? null : furniture.pageNumberPosition === 'top-fore-edge' ? 'top' : 'bottom'
  const headMargin: 'top' | 'bottom' | null = !runningHead ? null
    : furniture.runningHeadPosition === 'top' ? 'top' : furniture.runningHeadPosition === 'bottom' ? 'bottom' : null
  const centerNumberBeside = headMargin === 'bottom' && input.pageNumbers && furniture.pageNumberPosition === 'bottom-center'
  // 中央の柱と地の中央のノンブルが同じ余白に来るときは、柱を小口寄りにする（同じ箱に重ねない）。
  const headAlign = effectivePagedRunningHeadAlign(furniture, input.pageNumbers, style.runningHeadAlign)

  const plans: Record<PagedPageSide, BoxPlan[]> = { left: [], right: [] }
  for (const side of ['left', 'right'] as const) {
    const numberBox = pageNumberBox(side)
    const head = runningHead ? stringOf(pagedRunningHeadContentOf(side, writingMode, furniture), furniture.runningHeadOnChapterStart) : null
    const sameMargin = headMargin !== null && headMargin === numberMargin && numberBox !== null
    if (head && headMargin !== null && headAlign === 'outer' && sameMargin && numberBox) {
      // 同じ余白・同じ箱: ノンブルを小口の側、柱をその内側に並べる（右のページは rtl でノンブルが外側）。右のページでは、
      // 柱の前後に LEFT-TO-RIGHT MARK（U+200E。字を描かず、PDF の字にも入らない）を置く。置かないと、rtl の行の中で、柱の
      // 終わりの「？」「。」「…」などの向きの無い字が柱の左（始まりの側）へ回る（追記 2 で見つけた。追記 1 からの不具合）。
      plans[side].push({
        box: numberBox,
        content: 'counter(page)' + spaces + (side === 'right' ? '"\\200E" ' + head + ' "\\200E"' : head),
        roles: ['page-number', 'running-head'],
        declarations: [
          ...text, 'writing-mode: horizontal-tb;', ...(side === 'right' ? ['direction: rtl;'] : []),
          ...place(headMargin), ...alignOuter(side, inner(side)), 'width: ' + pt(areaWidth) + ';', ...TRUNCATE,
        ],
      })
      continue
    }
    if (numberBox && numberMargin) {
      plans[side].push({
        box: numberBox,
        content: 'counter(page)',
        roles: ['page-number'],
        declarations: [...text, 'writing-mode: horizontal-tb;', ...place(numberMargin), ...alignOuter(side, 0)],
      })
    }
    if (!head) continue
    if (furniture.runningHeadPosition === 'fore-edge') {
      // 小口の余白に縦書きの字で、版面の天にそろえ、版面から G 外。Vivliostyle は左右の余白の箱の中身を横に中央へ置くので、
      // 箱の中身の幅を柱の字 1 字ぶんにする。高さは版面の上下の長さまでで、収まらなければ「…」。
      const boxWidth = side === 'left' ? css.leftPage.left : css.rightPage.right
      const innerPadding = Math.max(0, gap - outer(side))
      const outerPadding = Math.max(0, boxWidth - innerPadding - size)
      const toward = side === 'left'
        ? ['writing-mode: vertical-rl;', 'padding-right: ' + pt(innerPadding) + ';', 'padding-left: ' + pt(outerPadding) + ';']
        : ['writing-mode: vertical-lr;', 'padding-left: ' + pt(innerPadding) + ';', 'padding-right: ' + pt(outerPadding) + ';']
      plans[side].push({
        box: side === 'left' ? '@left-top' : '@right-top',
        content: head,
        roles: ['running-head'],
        declarations: [...text, ...toward, 'line-height: 1;', 'vertical-align: top;', 'text-align: start;',
          'padding-top: ' + pt(outsets.top) + ';', 'height: ' + pt(outsets.top + textBlockHeight) + ';', ...TRUNCATE],
      })
      continue
    }
    if (headMargin === null) continue
    const verticalText = headMargin === 'top' && vertical && samples?.verticalTopRunningHead === true
    if (verticalText) {
      // 見本だけ: 縦書きの字（左のページは左から、右のページは右から字の列を置く）。
      plans[side].push({
        box: side === 'left' ? '@top-left' : '@top-right',
        content: head,
        roles: ['running-head'],
        declarations: [...text, side === 'left' ? 'writing-mode: vertical-lr;' : 'writing-mode: vertical-rl;',
          ...place('top'), ...alignOuter(side, 0)],
      })
      continue
    }
    if (headAlign === 'center') {
      // 中央: 箱の中身（左右の padding の内側）の中心を版面の中央にそろえる。小口寄りのノンブルが同じ余白にあれば、左右とも
      // （ノンブルの取り置きの幅＋間）を空ける（ノンブルは版面の小口の側の縁にそろうので、柱は重ならない）。取り置きは箱の幅から
      // 引く（中央の箱は領域の中央に置かれるので、中身の中心は変わらない）。箱の幅を領域いっぱいにして padding で引くと、両側の箱に
      // 幅が残らず、右の箱（小口が右のページのノンブル）が版面の縁から外へ押し出される（FURNITURE-FIT1。原稿の形と同じ形）。
      const box: PagedMarginBox = headMargin === 'top' ? '@top-center' : '@bottom-center'
      const beside = sameMargin ? reserve + besideGap : 0
      const declarations = ['text-align: center;', 'width: ' + pt(areaWidth - 2 * beside) + ';',
        'padding-left: ' + pt(side === 'left' ? outer(side) : inner(side)) + ';',
        'padding-right: ' + pt(side === 'left' ? inner(side) : outer(side)) + ';', ...place(headMargin)]
      plans[side].push({ box, content: head, roles: ['running-head'], declarations: [...text, 'writing-mode: horizontal-tb;', ...declarations, ...TRUNCATE] })
      continue
    }
    const box: PagedMarginBox = side === 'left' ? (headMargin === 'top' ? '@top-left' : '@bottom-left') : (headMargin === 'top' ? '@top-right' : '@bottom-right')
    if (centerNumberBeside) {
      // 地の中央のノンブルの行に並べる: 箱の幅を、ノンブルの取り置きの幅の外まで（ノドの側に間）。
      plans[side].push({
        box,
        content: head,
        roles: ['running-head'],
        declarations: [...text, 'writing-mode: horizontal-tb;', ...place('bottom'), ...alignOuter(side, besideGap),
          'width: ' + pt((areaWidth - reserve) / 2) + ';', ...TRUNCATE],
      })
      continue
    }
    // 柱だけの余白: 版面から G。幅は版面の幅まで。
    plans[side].push({
      box,
      content: head,
      roles: ['running-head'],
      declarations: [...text, 'writing-mode: horizontal-tb;', ...place(headMargin), ...alignOuter(side, inner(side)),
        'width: ' + pt(areaWidth) + ';', ...TRUNCATE],
    })
  }

  const pageRules: string[] = []
  for (const side of ['left', 'right'] as const) {
    if (plans[side].length === 0) continue
    pageRules.push('@page :' + side + ' {')
    for (const plan of plans[side]) {
      pageRules.push('  ' + plan.box + ' {')
      pageRules.push('    content: ' + plan.content + ';')
      for (const declaration of plan.declarations) pageRules.push('    ' + declaration)
      pageRules.push('  }')
    }
    pageRules.push('}')
  }

  const usedBoxes = new Set<PagedMarginBox>()
  if (input.pageNumbers && furniture.pageNumberPosition === 'bottom-center') usedBoxes.add('@bottom-center')
  for (const side of ['left', 'right'] as const) for (const plan of plans[side]) usedBoxes.add(plan.box)

  // 地の中央のノンブルも、版面から G（追記 2）。
  const centerPageNumberDeclarations = input.pageNumbers && furniture.pageNumberPosition === 'bottom-center' ? place('bottom') : []

  // 柱とノンブルを同じ箱に並べる形では、柱の文字列を字の数で切る（追記 2）。この形は左右のページで同じ（同じ余白・同じ
  // 小口寄りのノンブル）なので、書名・章の題名のどの文字列も、この形の箱にだけ出る。
  const combined = headMargin !== null && headAlign === 'outer' && headMargin === numberMargin && pageNumberBox('left') !== null
  const maxChars = combined ? combinedRunningHeadMaxChars(layout, css) : null
  const fit = (value: string): string => (maxChars === null ? value : truncateRunningHeadText(value, maxChars))

  const contentRules = contentRulesFor(runningHead, fit, furniture.runningHeadOnChapterStart)

  // PV-1c: 箱と置いたもの（同じ計画から。地の中央のノンブルは `pagedMediaCss.ts` が `@bottom-center` に出す）。
  const boxRoles: PagedMarginBoxRoleEntry[] = []
  for (const side of ['left', 'right'] as const) {
    if (input.pageNumbers && furniture.pageNumberPosition === 'bottom-center') boxRoles.push({ side, box: '@bottom-center', roles: ['page-number'] })
    for (const plan of plans[side]) boxRoles.push({ side, box: plan.box, roles: plan.roles })
  }

  return { pageRules, centerPageNumberDeclarations, contentRules, usedBoxes: [...usedBoxes], boxRoles }
}

/** 名前付きページ・`:blank` の中で、使った箱を消す宣言（並びは決まった順）。 */
export function suppressPagedMarginBoxes(boxes: readonly PagedMarginBox[]): string[] {
  const order: readonly PagedMarginBox[] = ['@bottom-center', '@top-left', '@top-center', '@top-right', '@bottom-left', '@bottom-right', '@left-top', '@right-top']
  return order.filter((box) => boxes.includes(box)).map((box) => '  ' + box + ' { content: none; }')
}
