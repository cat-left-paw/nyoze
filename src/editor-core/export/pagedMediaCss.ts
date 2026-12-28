/**
 * PUBLICATION-EXPORT-S5a: PDF の紙面の CSS（純粋。設定 → 文字列）。設計 §5.7、§15 の第 4 版・第 21 版・第 27 版。
 *
 * `css/nyoze.css` は、本文の CSS（`buildContentCss({ target: 'paged' })`。Web Book・EPUB と共通の正本）の後ろに、
 * ここの紙面の CSS をつないだもの（`buildPrintStylesheet`）。共有の `contentCss.ts` は、`'paged'` のときだけ段落の後の
 * ゼロ幅の空白（BETA-TY-VLB1）を出さない（S6a-1）。Web Book・EPUB の出力は変えない。
 *
 * 紙面の CSS が持つもの: 紙の大きさと余白（ノドと小口）、本文の文字の大きさと行の高さ、段組（S6a-1）、ルビの大きさ
 * （S6a-1）、書字方向、ノンブル、扉・目次の名前付きページと本文の 1 からのページ番号、目次のページ番号、改ページ・
 * 白紙のページ、行の残り、見出しの見た目（表示設定の写し）、色（白地・黒字）、`--wb-*` の変数の定義。
 *
 * S6a-1 から、紙の大きさ・余白・文字の大きさ・行の高さ・段組は、版面のモデル（`pagedLayout.ts` の `PagedLayout`）の
 * 結果だけから作る。ページの領域（`@page` の余白で決まる箱）は、行の方向が版面の長さちょうど＋小さな余裕、行の並ぶ
 * 方向が L 行ぶんの行の箱＋余裕になるように、余白を書く（`pagedCssMargins`）。
 *
 * 書体のファイル（`@font-face`）は出さない（F1 は保留。`printFonts.ts` の `PdfFontPlan`）。
 *
 * S6a-2b: ノンブルの位置（地の中央は今のまま `@bottom-center`）・柱・奇数ページ起こしは `pagedFurnitureCss.ts` が作る規則を
 * つなぐ。既定（地の中央・柱なし・しない）では、S6a-2a までの規則に、扉・目次の後ろの空の要素の規則
 * （`PRINT_FRONT_PAD_CLASS`。その要素は、扉・目次のページ数が奇数のときだけ文書に入る）を足し、ノンブルの大きさを本文 × 0.8
 * （下限 6pt）、位置を版面から本文の字 1.5 字にした（追記 1・2）。
 *
 * PV-1c 追記 2（設計 §15 の第 41 版）: 改ページの直後の見出しの前の空き（1.25em）を無くす（`margin-break: discard` と、章の始まり・
 * 装飾の中の改ページの印の直後の規則。2 段組の章の題は、前の padding を 0 にする）。PDF の書き出しとプレビューの両方が変わる。
 * 本文の CSS（`contentCss.ts`）・EPUB・Web Book は変えない（EPUB の同じ空きは、PV-4b2 で `epubCss.ts` の `epubFileStartHeadingCss` が 0 にした）。
 */
import { buildContentCss } from './contentCss'
import { stripCssComments } from './epubCss'
import { DEFAULT_PAGED_FURNITURE, type PagedFurniture } from './pagedFurniture'
import { DEFAULT_PAGED_TWO_COLUMN, effectivePagedHeadingBreak, type PagedTwoColumnOptions } from './pagedTwoColumn'
import {
  buildPagedFurnitureCss,
  suppressPagedMarginBoxes,
  type PagedFurnitureCss,
  type PagedMarginBoxRoleEntry,
  type PagedFurnitureCssSamples,
  type PagedRunningHeadStrings,
} from './pagedFurnitureCss'
import {
  PRINT_BODY_CLASS,
  PRINT_CHAPTER_CLASS,
  PRINT_CONTENT_SCOPE_CLASS,
  PRINT_FRONT_CLASS,
  PRINT_FRONT_PAD_CLASS,
  PRINT_FRONT_TITLE_CLASS,
} from './printDocument'
import { resolvePrintFontFamilies, type PrintFontFamilies } from './printFonts'
import { isPagedPaperSize, PAGED_PAPER_SIZES, type PagedLayout, type PagedPaperSize } from './pagedLayout'
import { pagedLayoutPagination, type PagedManuscriptFurniture } from './pagedManuscript'
import { pagedPageSizeValue, SHEET_CEIL_GUARD_PT } from './pagedSheet'
import type { PublicationTypesetting } from './publicationTypesetting'
import type { PublicationTypography } from './publicationTypography'
import type { ExportWritingMode } from './singleDocumentExportRequest'

/**
 * 書き出しの画面・設定・IPC の判型。S6a-2a から、版面のモデルの 7 つ（新書・四六判を足した）と同じ（第二の表を
 * 持たない。名前は今までの import 先のために残す）。
 */
export type PdfPaperSize = PagedPaperSize

export const PDF_PAPER_SIZES: readonly PdfPaperSize[] = PAGED_PAPER_SIZES

export function isPdfPaperSize(value: unknown): value is PdfPaperSize {
  return isPagedPaperSize(value)
}

/** 紙の大きさの丸め（S5a。S6a-1 で `pagedSheet.ts` へ移した。今までの import 先のため、ここからも出す）。 */
export { pagedPageSizeValue, pagedSheetOutputPt, resolvePagedSheetPt, SHEET_CEIL_GUARD_PT } from './pagedSheet'

/**
 * 名前付きページ。扉・目次（ノンブルなし。ページ番号を進めない）と、白紙のページ（ノンブルなし。番号は数える）。
 *
 * **本文のページには名前を付けない**（既定の `@page`）。Vivliostyle Core 2.46.0 は、目次の `target-counter()` の
 * 行き先（見出し・章の始まり）があるページを組み終えるたびに目次のページを組み直し、その後で「いま組み終えたページの
 * 名前」をページの種類の状態へ書き戻すことがある（`epub.ts` の `shouldSyncStylerCurrentPageType`）。本文のページに
 * 名前があると、見出しのあるページの直後の白紙のページが本文のページとして組まれ、白紙にノンブルが出る。名前の無い
 * ページでは、この書き戻しが起きない（`tests/e2e/publication-pdf.spec.ts` が、見出しの直後の白紙で固定する）。
 */
export const PAGED_FRONT_PAGE_NAME = 'nyoze-front'
export const PAGED_BLANK_PAGE_NAME = 'nyoze-blank'

/**
 * ルビの掛け方（PDF だけの設定。S5b、設計 §15 の第 24 版）。
 * - `'auto'`（既定。「ルビの読みを前後の字にかける」）: Chromium の既定のまま。紙面の CSS は何も足さない（S5a までと
 *   バイト単位で同じ）。自然に見えるが、ルビの多い行では、行末が少し手前で終わることがある（Chromium 156 の不具合。
 *   `docs/publication-export-textspacing1-2026-11.md` §2.3）。
 * - `'none'`（「かけない」）: `ruby { ruby-overhang: none; }` を 1 行足す。行末がそろう。読みの長いルビの親文字の
 *   前後が少し空く。
 * EPUB には出さない（リーダーに任せる）。`PublicationTypesetting` にも入れない（EPUB へ届く型にしない）。
 */
export type PdfRubyOverhang = 'auto' | 'none'

export const PDF_RUBY_OVERHANG_VALUES: readonly PdfRubyOverhang[] = ['auto', 'none']

export const DEFAULT_PDF_RUBY_OVERHANG: PdfRubyOverhang = 'auto'

export function isPdfRubyOverhang(value: unknown): value is PdfRubyOverhang {
  return typeof value === 'string' && (PDF_RUBY_OVERHANG_VALUES as readonly string[]).includes(value)
}

export type PagedMediaCssOptions = {
  /** 版面（`pagedLayout.ts` の `resolvePagedLayout` の結果）。紙の大きさ・余白・文字・行・段組・ルビの大きさ。 */
  layout: PagedLayout
  /** 本の書字方向（`book.writingMode ?? 要求の書字方向`。EPUB と同じ規則で、呼び出し側が決める）。 */
  writingMode: ExportWritingMode
  /** ノンブルを出すか。 */
  pageNumbers: boolean
  /** S6a-2b: ノンブルの位置・柱・奇数ページ起こし。省くと既定（地の中央・柱なし・しない）。 */
  furniture?: PagedFurniture
  /** S6a-2b: 柱の書名（Book は本の題名、単体の文書は文書の題名）。柱を出すときに使う。 */
  bookTitle?: string
  /** S6a-2b 追記 1: 柱の章の題名の元（Book は章の題、単体の文書は大見出しの読みを除いた字）。 */
  runningHeadStrings?: PagedRunningHeadStrings
  /** S6a-2b: 見本のためだけ（試験の入口・見本の道具からだけ選ぶ）。 */
  furnitureSamples?: PagedFurnitureCssSamples
  /**
   * PV-2b-1: 原稿の形の柱・ノンブル。版面が原稿の形（`layout.manuscript`）のときだけ使う（省くと既定: 地の中央・柱なし）。
   * 印刷の形は版面（`pagedLayoutPrintForm(layout)`）で決まる。
   */
  manuscriptFurniture?: PagedManuscriptFurniture
  /** 表示設定の写し（書体、見出しの揃え・余白・倍率・区切り線）。 */
  typography: PublicationTypography
  /** 書き出しの組版の設定（ぶら下げ・禁則の強さ）。本文の CSS（`'paged'`）へ渡す。省くと既定。 */
  typesetting?: PublicationTypesetting
  /** ルビの掛け方（PDF だけ）。省くと既定（`'auto'`。紙面の CSS に何も足さない）。 */
  rubyOverhang?: PdfRubyOverhang
  /**
   * LAYOUT1: 2 段組のときだけ効く設定（章の題の置き方・見出しの前の区切り）。省くと既定（段抜き・改ページ）。1 段組の版面
   * では、どの値でも何も出さない。
   */
  twoColumn?: PagedTwoColumnOptions
  /**
   * LAYOUT1: 簡易表紙を縦書きで組むか（`documentInfoTitlePageWritingMode: 'vertical-rl'` の簡易表紙がある）。本文が横書きの
   * とき、簡易表紙の中の自動の縦中横を効かせる規則を足す（本文が縦書きなら、もともと効く）。省くと `false`。
   */
  verticalTitlePage?: boolean
}

const SCOPE = '.' + PRINT_CONTENT_SCOPE_CLASS
const HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const
/** 本文の CSS の見出しの規則と同じ selector（同じ詳細度で、後ろに置いて上書きする）。 */
const HEADING_EXCLUSIONS = ':not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title)'
const BODY_HEADINGS = HEADING_TAGS.map((tag) => SCOPE + ' ' + tag + HEADING_EXCLUSIONS).join(',\n')

/**
 * PV-1c 追記 2: 見出しの前の空き（1.25em）を 0 にする、見えない印の要素。
 *
 * 見出しの前の空きは、CSS の決まりで、強制の改ページの直後でも残る（自然にページが変わった所は、Vivliostyle が詰める）。
 * Core 2.46 の `margin-break: discard`（`BODY_HEADINGS` の規則）は、自分か、自分が先頭の子である親に、改ページの指定が
 * あるときの前の空きを捨てる。ただし、見えない印の要素（高さのない `div`）が前にあると、Core は見出しを「箱の先頭」と
 * 見ないので、次の 2 つの直後の見出しは、この規則で前の空きを 0 にする。
 * - 章の始まりの印 `.nyoze-chapter-root`（章はいつも新しいページから始まる）。
 * - 装飾の中の改ページの印 `div.nyoze-break-before-page[aria-hidden="true"]`（`serializeNestedPageBreak`）。**`.nyoze-break-before-page`
 *   だけで書かない**: 文書の直下の改ページは、次の block の class へ合流する（`<p class="nyoze-break-before-page">` など）ので、
 *   その段落の次の見出しは、ページの先頭ではない。
 */
const HEADING_PAGE_START_MARKS = [
  SCOPE + ' .nyoze-chapter-root',
  SCOPE + ' div.nyoze-break-before-page[aria-hidden="true"]',
] as const
const HEADINGS_AFTER_PAGE_START_MARK = HEADING_PAGE_START_MARKS
  .flatMap((mark) => HEADING_TAGS.map((tag) => mark + ' + ' + tag + HEADING_EXCLUSIONS))
  .join(',\n')

/**
 * 行の方向の余裕（pt）。ページの領域の行の方向の長さを、版面の長さ（C × N × f ＋ (C − 1) × 2f）よりこれだけ長くする。
 * 丸め（Chromium の LayoutUnit・Vivliostyle の px）で最後の字が次の行へ送られないため（theme-bunko の 1px、S5a の
 * `PAGE_AREA_GUARD_PT` と同じ目的）。1 字ぶんより十分小さいので、N ＋ 1 字は入らない。2 段組では、段ごとに半分ずつ。
 * 両端揃えの行の末尾は、版面の端よりこの分だけ外に出る（字送りに等しく配られる）。
 */
export const PAGE_LINE_GUARD_PT = 0.2

/**
 * 行の並ぶ方向の余裕（行送りに対する比）。ページの領域を、L 行ぶんの行の箱（L × (f ＋ g)）よりこれだけ長くする。
 * 行の箱の高さの丸めが L 行で積もっても、最後の行が次のページへ送られないため。1 行ぶんより小さいので、L ＋ 1 行は
 * 入らない。版面の外側（行の並ぶ方向の終わりの側）に空きとして残るだけで、行の位置は変わらない。
 */
export const PAGE_BLOCK_GUARD_LINES = 0.25

/** 紙の本文の領域からはみ出して次のページへ送られないように、扉の group・画像を領域より少し小さくする。 */
const PAGE_AREA_GUARD_PT = 1

/** CSS の余白（pt）。`:left`・`:right` のページで、左右の余白が入れ替わる。 */
export type PagedCssMargins = {
  top: number
  bottom: number
  /** 左のページ（`:left`）の左右の余白。 */
  leftPage: { left: number; right: number }
  /** 右のページ（`:right`）の左右の余白。 */
  rightPage: { left: number; right: number }
}

/**
 * 版面の余白から、CSS の余白を作る。
 *
 * - 行の箱には、字の前後に半分ずつの行間（g / 2）がある。最初の行の字が版面の端に来るように、行の並ぶ方向の始まりの
 *   側の余白を g / 2 小さくする。終わりの側も g / 2 と余裕（`PAGE_BLOCK_GUARD_LINES`）だけ小さくする。
 * - 行の方向は、始まりの側の余白はそのままで、終わりの側の余白を余裕（`PAGE_LINE_GUARD_PT`）だけ小さくする。
 * - Vivliostyle が組む紙の箱は、紙の整数の pt より `SHEET_CEIL_GUARD_PT` だけ右と下で短い。その分、右と下の余白を
 *   小さくして、ページの領域の大きさを保つ。
 * - 縦書き（右綴じ）: 行の方向は上から下（天が始まり）、行の並ぶ方向は右から左（右が始まり）。
 * - 横書き（左綴じ）: 行の方向は左から右（左が始まり）、行の並ぶ方向は上から下（天が始まり）。
 * - 見開きの中央が綴じ目。左のページは右の余白がノド、右のページは左の余白がノド。
 */
export function pagedCssMargins(layout: PagedLayout): PagedCssMargins {
  const { head, foot, gutter, fore } = layout.margins
  const halfGap = layout.lineGapPt / 2
  const blockGuard = (layout.fontSizePt + layout.lineGapPt) * PAGE_BLOCK_GUARD_LINES
  if (layout.writingMode === 'vertical-rl') {
    // 右が行の並ぶ方向の始まり、左が終わり。
    const start = (margin: number): number => margin - halfGap - SHEET_CEIL_GUARD_PT
    const end = (margin: number): number => margin - halfGap - blockGuard
    return {
      top: head,
      bottom: foot - PAGE_LINE_GUARD_PT - SHEET_CEIL_GUARD_PT,
      leftPage: { left: end(fore), right: start(gutter) },
      rightPage: { left: end(gutter), right: start(fore) },
    }
  }
  // 左が行の始まり、右が行の終わり。
  const lineEnd = (margin: number): number => margin - PAGE_LINE_GUARD_PT - SHEET_CEIL_GUARD_PT
  return {
    top: head - halfGap,
    bottom: foot - halfGap - blockGuard - SHEET_CEIL_GUARD_PT,
    leftPage: { left: fore, right: lineEnd(gutter) },
    rightPage: { left: gutter, right: lineEnd(fore) },
  }
}

/**
 * Vivliostyle が組むページの領域の大きさ（pt）。紙の箱（整数の pt − `SHEET_CEIL_GUARD_PT`）から CSS の余白を引いたもの。
 * 行の方向は版面の長さ＋`PAGE_LINE_GUARD_PT`、行の並ぶ方向は L 行ぶんの行の箱＋余裕。
 */
export function pagedContentAreaPt(layout: PagedLayout): { widthPt: number; heightPt: number } {
  const margins = pagedCssMargins(layout)
  return {
    widthPt: layout.sheetWidthPt - SHEET_CEIL_GUARD_PT - margins.leftPage.left - margins.leftPage.right,
    heightPt: layout.sheetHeightPt - SHEET_CEIL_GUARD_PT - margins.top - margins.bottom,
  }
}

/** CSS の長さ（pt）。小数は 4 桁まで（後ろの 0 は除く）。 */
export function formatPagedPt(pt: number): string {
  return Number(pt.toFixed(4)).toString() + 'pt'
}

/**
 * 2 段組のとき、段抜きにする章の始まりの題。章の情報（Book の「章の情報」）があればそれ、無ければ章の先頭の大見出し。
 * どちらも章の始まり（改ページの直後）にあるので、ページの浮動にしても本文の順は入れ替わらない。章の途中の大見出しは
 * 段の中のまま（浮かせると、同じページの前の本文が題の後ろへ回るため）。
 */
const CHAPTER_START_INFO = SCOPE + ' .' + PRINT_CHAPTER_CLASS + ' > .nyoze-chapter-root + .nyoze-chapter-info'
// 本文の見出しの規則（`BODY_HEADINGS`・本文の CSS）より詳細度を高くする（余白を 0 にするため）。
const CHAPTER_START_HEADING = SCOPE + ' .' + PRINT_CHAPTER_CLASS + ' > .nyoze-chapter-root + h1' + HEADING_EXCLUSIONS

/**
 * 章の情報の後ろの空き（em）。本文の CSS の `.nyoze-chapter-info { margin-block-end: 5.7em; }`（WB-R7。約 3 行）と
 * 同じ値。段抜きにするときは、浮かせる要素の余白を 0 にして、この空きを padding で取る（余白だけで空きを取ると、
 * Vivliostyle が下段（横書きは右段）の本文を題から外さず、本文が題に重なる。padding と余白の両方があると、空きが
 * 1 段組の 2 倍になる）。1 段組では、章の題（`.nyoze-chapter-title`）の後ろの余白が章の情報の余白と相殺されるので、
 * 段抜きでは章の情報の最後の子の後ろの余白も 0 にする（padding の中では相殺されない）。
 *
 * PV-1c 追記 2: 章の始まりの題の**前**の空きは、ページの先頭では要らないので、段抜きの題の前の padding は 0 にする
 * （以前は、1 段組の見出しの前の空き 1.25em と同じ値を padding で取っていた）。後ろの空き（題から本文まで）は変えない。
 */
export const PAGED_CHAPTER_INFO_SPACE_AFTER_EM = 5.7

const TITLE_PAGE = SCOPE + ' .nyoze-document-info--title-page'

/**
 * LAYOUT1: 2 段組の扉を 1 段で組む（方式 2。段階 0 の報告）。Vivliostyle の段はルートか body の `column-count` からだけ
 * 作られ、扉のページだけ段の数を変えられない（`@page` の `column-count` も `column-span` も効かない）ので、扉の節
 * （`front-title`）の**中の**要素をページの浮動で版面いっぱいに置く。扉の節と扉・目次の包みは流れの中に残る（名前付き
 * ページ `nyoze-front` が外れず、ノンブル・柱・ページ番号は今のまま）。目次の節は 2 段のまま（作者の決定）。
 * - 簡易表紙: 題と著者の group を浮かせる。中央の配置の大きさは版面（下の規則。1 段組と同じ）。ふつうの配置は、扉の
 *   書字方向が本文と同じときだけ行の方向を版面いっぱいにする（違うときは縮める。1 段組と同じく、本文の行の並ぶ方向の
 *   始まりに寄る）。
 * - 簡易表紙なし: 文書情報の節を浮かせる（章の情報の段抜きと同じ形。後ろの空きは padding。直後で改ページするときは 0）。
 */
const FRONT_TITLE = SCOPE + ' .' + PRINT_FRONT_TITLE_CLASS
const FRONT_TITLE_PAGE = FRONT_TITLE + ' .nyoze-document-info--title-page'
const FRONT_DOCUMENT_INFO = FRONT_TITLE + ' > .nyoze-document-info:not(.nyoze-document-info--title-page)'
const FRONT_DOCUMENT_INFO_BREAK_AFTER =
  FRONT_TITLE + ' > .nyoze-document-info.nyoze-break-after-page:not(.nyoze-document-info--title-page)'

function buildOneColumnFrontTitleRules(writingMode: ExportWritingMode, lineLength: string): string[] {
  return [
    FRONT_TITLE_PAGE + ' .nyoze-document-info-group {',
    '  float-reference: page;',
    '  float: block-start;',
    '  box-sizing: border-box;',
    '  margin: 0;',
    '}',
    FRONT_TITLE_PAGE + '[data-nyoze-title-page-layout="normal"][data-nyoze-title-page-writing-mode="inherit"] .nyoze-document-info-group,\n' +
      FRONT_TITLE_PAGE + '[data-nyoze-title-page-layout="normal"][data-nyoze-title-page-writing-mode="' + writingMode +
      '"] .nyoze-document-info-group {',
    '  inline-size: ' + lineLength + ';',
    '}',
    FRONT_DOCUMENT_INFO + ' {',
    '  float-reference: page;',
    '  float: block-start;',
    '  inline-size: ' + lineLength + ';',
    '  box-sizing: border-box;',
    '  margin: 0;',
    '  padding-block-start: 0;',
    '  padding-block-end: ' + PAGED_CHAPTER_INFO_SPACE_AFTER_EM + 'em;',
    '}',
    FRONT_DOCUMENT_INFO_BREAK_AFTER + ' {',
    '  padding-block-end: 0;',
    '}',
    FRONT_DOCUMENT_INFO + ' > :last-child {',
    '  margin-block-end: 0;',
    '}',
  ]
}

function titlePageGroupSelector(layoutWritingMode: 'inherit' | ExportWritingMode): string {
  return TITLE_PAGE + '[data-nyoze-title-page-layout="center"][data-nyoze-title-page-writing-mode="' +
    layoutWritingMode + '"] .nyoze-document-info-group'
}

/** S6a-2b: 柱・ノンブル（小口寄り）の規則。 */
function buildFurnitureCss(options: PagedMediaCssOptions, fonts: PrintFontFamilies): PagedFurnitureCss {
  return buildPagedFurnitureCss({
    layout: options.layout,
    cssMargins: pagedCssMargins(options.layout),
    writingMode: options.writingMode,
    pageNumbers: options.pageNumbers,
    furniture: options.furniture ?? DEFAULT_PAGED_FURNITURE,
    bookTitle: options.bookTitle ?? '',
    runningHeadStrings: options.runningHeadStrings,
    fontFamily: fonts.body,
    samples: options.furnitureSamples,
    ...(options.manuscriptFurniture ? { manuscriptFurniture: options.manuscriptFurniture } : {}),
  })
}

/**
 * PV-1c: 紙面の余白の箱と、その箱に置いたもの（柱・ノンブル）。`buildPagedMediaCss` と同じ計画（`buildPagedFurnitureCss`）
 * から作る（プレビューで、押した箱が柱かノンブルかを見分けるため。書名・章の題名・書体は箱の選び方に効かないので渡さない）。
 */
export function pagedMarginBoxRoles(
  options: Pick<PagedMediaCssOptions, 'layout' | 'writingMode' | 'pageNumbers' | 'furniture' | 'furnitureSamples' | 'manuscriptFurniture'>,
): PagedMarginBoxRoleEntry[] {
  return buildPagedFurnitureCss({
    layout: options.layout,
    cssMargins: pagedCssMargins(options.layout),
    writingMode: options.writingMode,
    pageNumbers: options.pageNumbers,
    furniture: options.furniture ?? DEFAULT_PAGED_FURNITURE,
    bookTitle: '',
    fontFamily: 'serif',
    samples: options.furnitureSamples,
    ...(options.manuscriptFurniture ? { manuscriptFurniture: options.manuscriptFurniture } : {}),
  }).boxRoles
}

/**
 * PV-2b-1: 奇数ページ起こしの効く値（原稿の形では出さない。設定の値は保つ）。判定は `pagedLayoutPagination` の 1 つ。
 */
function effectiveOddPageStart(options: Pick<PagedMediaCssOptions, 'layout' | 'furniture'>): boolean {
  return pagedLayoutPagination(options.layout, options.furniture?.oddPageStart ?? false).oddPageStart
}

function buildPageRules(options: PagedMediaCssOptions, fonts: PrintFontFamilies, furnitureCss: PagedFurnitureCss): string[] {
  const { layout } = options
  const margins = pagedCssMargins(layout)
  // 扉・目次・白紙のページ（足した白紙を含む）で消す箱。既定は `@bottom-center` だけ（S5a のまま）。
  const suppressed = suppressPagedMarginBoxes(furnitureCss.usedBoxes)
  // 地の中央のノンブルを出すかは、柱・ノンブルの計画（`centerPageNumberDeclarations` が空でない）で決める。本の形は
  // 「ノンブルを出して地の中央」と同じ条件。PV-2b-1: 原稿の形は原稿の形のノンブルの位置で決まる（本の形の値を読まない）。
  const pageNumber = furnitureCss.centerPageNumberDeclarations.length > 0 ? [
    '  @bottom-center {',
    '    content: counter(page);',
    // 余白の箱にも本文と同じ書体を明示する（しないと PC の既定の書体になり、Type3 が増える。設計 §15 の第 4 版）。
    '    font-family: ' + fonts.body + ';',
    '    font-size: ' + formatPagedPt(layout.pageNumberFontSizePt) + ';',
    '    color: #000;',
    // 縦書きの本でも、余白の箱は横書きにする（しないと、ノンブルが紙の端で切れる）。
    '    writing-mode: horizontal-tb;',
    // 版面から G（本文の字 1.5 字）の位置（S6a-2b 追記 2。宣言は `pagedFurnitureCss.ts` が作る）。
    ...furnitureCss.centerPageNumberDeclarations.map((declaration) => '    ' + declaration),
    '  }',
  ] : []
  // PV-2b-1: 原稿の形（片面）は、左右の余白・柱・ノンブルの箱を `@page` に 1 回だけ書く（`:left`・`:right` の規則を
  // 出さない。置き方 A で、左右のページの余白は同じ値）。
  const sheetRules = furnitureCss.pageBoxLines !== undefined ? [
    '@page {',
    '  size: ' + pagedPageSizeValue(layout.sheetWidthPt, layout.sheetHeightPt) + ';',
    '  margin-top: ' + formatPagedPt(margins.top) + ';',
    '  margin-bottom: ' + formatPagedPt(margins.bottom) + ';',
    '  margin-left: ' + formatPagedPt(margins.leftPage.left) + ';',
    '  margin-right: ' + formatPagedPt(margins.leftPage.right) + ';',
    ...pageNumber,
    ...furnitureCss.pageBoxLines,
    '}',
  ] : [
    '@page {',
    '  size: ' + pagedPageSizeValue(layout.sheetWidthPt, layout.sheetHeightPt) + ';',
    '  margin-top: ' + formatPagedPt(margins.top) + ';',
    '  margin-bottom: ' + formatPagedPt(margins.bottom) + ';',
    ...pageNumber,
    '}',
    // 見開きの中央が綴じ目。左のページは右の余白がノド、右のページは左の余白がノド。
    '@page :left {',
    '  margin-left: ' + formatPagedPt(margins.leftPage.left) + ';',
    '  margin-right: ' + formatPagedPt(margins.leftPage.right) + ';',
    '}',
    '@page :right {',
    '  margin-left: ' + formatPagedPt(margins.rightPage.left) + ';',
    '  margin-right: ' + formatPagedPt(margins.rightPage.right) + ';',
    '}',
    // S6a-2b: ノンブルの小口寄りと柱（左右のページで、小口の側の箱）。
    ...furnitureCss.pageRules,
  ]
  return [
    ...sheetRules,
    // 扉・目次のページでは、ページ番号を進めない（0 のまま）。本文の最初のページが 1 になる。ノンブルを出さない
    // 設定でも、目次のページ番号（`target-counter`）のために要る。ノンブル・柱を出さない。
    '@page ' + PAGED_FRONT_PAGE_NAME + ' {',
    '  counter-increment: page 0;',
    ...suppressed,
    '}',
    // 白紙のページにはノンブル・柱を出さない（ページ番号は数える）。
    ...(suppressed.length > 0 ? [
      '@page ' + PAGED_BLANK_PAGE_NAME + ' {',
      ...suppressed,
      '}',
    ] : []),
    // S6a-2b: 奇数ページ起こしで足した白紙のページ（`:blank`）にも出さない（ページ番号は数える）。
    ...(effectiveOddPageStart(options) && suppressed.length > 0 ? [
      '@page :blank {',
      ...suppressed,
      '}',
    ] : []),
  ]
}


/** 紙面の CSS。本文の CSS の後ろに置く。 */
export function buildPagedMediaCss(options: PagedMediaCssOptions): string {
  const { typography, layout } = options
  const fonts = resolvePrintFontFamilies(typography)
  const vertical = options.writingMode === 'vertical-rl'
  const headingAlign = vertical ? typography.headingAlignVertical : typography.headingAlignHorizontal
  const area = pagedContentAreaPt(layout)
  const areaWidthPt = area.widthPt - PAGE_AREA_GUARD_PT
  const areaHeightPt = area.heightPt - PAGE_AREA_GUARD_PT
  /** 1 つの段の、行の方向の長さ（版面の長さ＋段の余裕。2 段組では段ごとに余裕の半分）から守りの分を引いたもの。 */
  const columnAreaPt = layout.columnLengthPt + PAGE_LINE_GUARD_PT / layout.composition.columns - PAGE_AREA_GUARD_PT
  /** 1 つの段の箱の幅・高さ（1 段組では本文の領域と同じ。2 段組では、行の方向だけ 1 段の長さ）。 */
  const columnBoxWidthPt = layout.composition.columns === 2 && !vertical ? columnAreaPt : areaWidthPt
  const columnBoxHeightPt = layout.composition.columns === 2 && vertical ? columnAreaPt : areaHeightPt
  /** 本文の 1 行の高さ（pt）。 */
  const lineBoxPt = layout.fontSizePt + layout.lineGapPt
  // 扉の「中央」の配置は、group 自身の実効の書字方向で決める（Web Book・EPUB と同じ規則。`inherit` は本の書字方向）。
  const furnitureCss = buildFurnitureCss(options, fonts)
  const twoColumn = options.twoColumn ?? DEFAULT_PAGED_TWO_COLUMN
  const verticalGroups = [titlePageGroupSelector('vertical-rl'), ...(vertical ? [titlePageGroupSelector('inherit')] : [])]
  const horizontalGroups = [titlePageGroupSelector('horizontal-tb'), ...(vertical ? [] : [titlePageGroupSelector('inherit')])]
  return [
    ...buildPageRules(options, fonts, furnitureCss),
    // 本文の CSS（`'paged'`）が参照する変数。色は白地・黒字に固定、書体は表示設定、見出しは表示設定の写し。
    ':root {',
    '  --wb-fg: #000;',
    '  --wb-bg: #fff;',
    '  --wb-heading: #000;',
    '  --wb-accent: #000;',
    '  --wb-font-family: ' + fonts.body + ';',
    '  --wb-font-family-mincho: ' + fonts.mincho + ';',
    '  --wb-font-family-gothic: ' + fonts.gothic + ';',
    '  --wb-heading-margin-after: ' + typography.headingMarginAfter + 'em;',
    '  --wb-heading-font-scale: ' + typography.headingFontScale / 100 + ';',
    ...HEADING_TAGS.map((tag) => '  --wb-heading-divider-' + tag + ': ' + (typography.headingDividerLevels[tag] ? 1 : 0) + ';'),
    '}',
    ':root {',
    '  writing-mode: ' + options.writingMode + ';',
    '  font-size: ' + formatPagedPt(layout.fontSizePt) + ';',
    '  line-height: ' + layout.lineHeight + ';',
    '  background: #fff;',
    // 本文は両端揃え（縦書き・横書きとも。エディタと同じ 3 行）。句読点・括弧が続いて字の幅が詰まった行も、
    // 行末がそろう。見出し・目次・題名・寄せの装飾などは、本文の CSS が `text-align` を明示している。
    '  text-align: justify;',
    '  text-align-last: auto;',
    '  text-justify: inter-character;',
    // 行の残り（本文 1、見出し 2。ページビューアと同じ）。
    '  orphans: 1;',
    '  widows: 1;',
    '}',
    'body {',
    '  margin: 0;',
    '}',
    // 名前付きページ。扉・目次だけに付ける（本文は名前なし。理由は `PAGED_FRONT_PAGE_NAME` の説明）。
    SCOPE + ' .' + PRINT_FRONT_CLASS + ' {',
    '  page: ' + PAGED_FRONT_PAGE_NAME + ';',
    '}',
    // 本文は、扉・目次の次のページから始める（ページの名前が変わるので改ページになるが、明示もする）。
    SCOPE + ' .' + PRINT_FRONT_CLASS + ' + .' + PRINT_BODY_CLASS + ' {',
    '  break-before: page;',
    '}',
    // S6a-2b: 扉・目次のページ数が奇数のとき、扉・目次の後ろに足す空の要素。次の偶数ページ（verso）に置き、本文の
    // 1 ページ目を奇数ページ（recto）にする。扉・目次の包みの中なので、扉・目次の種類のページ（ノンブル・柱なし、
    // ページ番号を進めない）になる。
    SCOPE + ' .' + PRINT_FRONT_PAD_CLASS + ' {',
    '  break-before: verso;',
    '}',
    // 改ページ: 章の始まり（奇数ページ起こしでは、次の奇数ページ）、改ページの印、白紙のページ。
    SCOPE + ' .' + PRINT_CHAPTER_CLASS + ' + .' + PRINT_CHAPTER_CLASS + ' {',
    '  break-before: ' + (effectiveOddPageStart(options) ? 'recto' : 'page') + ';',
    '}',
    SCOPE + ' .nyoze-break-before-page {',
    '  break-before: page;',
    '}',
    SCOPE + ' .nyoze-break-after-page {',
    '  break-after: page;',
    '}',
    // 白紙のページ: 文書の直下でも、装飾の中でも、1 つにつき実際の白紙の 1 ページになる（`:::blank-page-N` は N 個）。
    SCOPE + ' .nyoze-blank-page {',
    '  page: ' + PAGED_BLANK_PAGE_NAME + ';',
    '  break-before: page;',
    '  break-after: page;',
    '}',
    // 見出し: 書体・揃え（表示設定）、行の残り、直後で改ページしない。
    BODY_HEADINGS + ' {',
    '  font-family: ' + fonts.heading + ';',
    '  text-align: ' + headingAlign + ';',
    // 共有の規則の `margin: 1.25em 0 0`（物理の上）は、縦書きでは行の始まりの側に効き、見出しが下にずれる。
    // 縦書きは、行の前の側（右）と後の側（左）に置き直す。
    ...(vertical ? ['  margin: 0 1.25em 0 ' + typography.headingMarginAfter + 'em;'] : []),
    '  border-block-end-color: #a8a8a8;',
    '  orphans: 2;',
    '  widows: 2;',
    '  break-after: avoid;',
    // PV-1c 追記 2: 改ページの直後（自分か、先頭の子である親に改ページの指定がある）では、前の空きを捨てる。
    '  margin-break: discard;',
    '}',
    // 章の始まりの印・装飾の中の改ページの印の直後の見出しは、前の側（縦書きは右、横書きは上）の空きを 0 にする（理由は
    // `HEADING_PAGE_START_MARKS`）。上の `margin` の規則より詳細度が高い（`!important` は使わない）。物理の方向で書く
    // （縦書きの `margin` が物理の shorthand なので、論理の `margin-block-start` に頼らない）。
    HEADINGS_AFTER_PAGE_START_MARK + ' {',
    '  ' + (vertical ? 'margin-right' : 'margin-top') + ': 0;',
    '}',
    // リンクは本文と同じ色。本文の中のリンクは下線を残し、目次のリンクは下線なし。
    SCOPE + ' a {',
    '  text-decoration: underline;',
    '}',
    SCOPE + ' .nyoze-toc a {',
    '  text-decoration: none;',
    '}',
    // 目次のページ番号（その見出しのあるページのノンブル）。縦書きでは、数字を縦中横にする。
    SCOPE + ' .nyoze-toc a::after {',
    '  content: target-counter(attr(href url), page);',
    '  margin-inline-start: 1em;',
    ...(vertical ? ['  text-combine-upright: all;'] : []),
    '}',
    // 自動の縦中横は、縦書きのときだけ効かせる。
    ...(vertical ? [
      SCOPE + ' .nyoze-auto-tcy {',
      '  text-combine-upright: all;',
      '}',
    ] : []),
    // LAYOUT1: 本文が横書きで簡易表紙が縦書きのときは、簡易表紙の中の自動の縦中横だけを効かせる。
    ...(!vertical && options.verticalTitlePage === true ? [
      TITLE_PAGE + '[data-nyoze-title-page-writing-mode="vertical-rl"] .nyoze-auto-tcy {',
      '  text-combine-upright: all;',
      '}',
    ] : []),
    // 画像は、紙の本文の領域に収める（縦横の比は保つ）。行の進む向きは、画像を置く行の 1 行ぶんを空ける
    // （画像は段落の中の行に置かれるので、領域いっぱいの画像は、行の高さの分だけページからはみ出す）。
    SCOPE + ' img {',
    // 2 段組では、行の方向は 1 つの段の長さまで。
    '  max-width: ' + (vertical ? areaWidthPt - lineBoxPt : columnBoxWidthPt).toFixed(2) + 'pt;',
    '  max-height: ' + (vertical ? columnBoxHeightPt : areaHeightPt - lineBoxPt).toFixed(2) + 'pt;',
    '}',
    // 扉の「中央」の配置: group を、紙の本文の領域いっぱいの大きさにして、その中で中央に置く。
    // LAYOUT1: 2 段組でも扉は 1 段（`buildOneColumnFrontTitleRules`）なので、版面いっぱい（1 段組と同じ大きさ）。
    TITLE_PAGE + '[data-nyoze-title-page-layout="center"] .nyoze-document-info-group {',
    '  width: ' + areaWidthPt.toFixed(2) + 'pt;',
    '  height: ' + areaHeightPt.toFixed(2) + 'pt;',
    '}',
    horizontalGroups.join(',\n') + ' {',
    '  display: flex;',
    '  flex-direction: column;',
    '  justify-content: center;',
    '  align-items: center;',
    '}',
    verticalGroups.join(',\n') + ' {',
    '  display: flex;',
    '  flex-direction: row;',
    '  justify-content: space-between;',
    '  align-items: center;',
    '}',
    // ルビの大きさ（PDF 専用。D7）。本文の CSS の 0.55em（Web Book・EPUB と共通）を、紙面の CSS だけで上書きする。
    SCOPE + ' rt {',
    '  font-size: ' + layout.rubySize + 'em;',
    '}',
    // 2 段組（D6）。ページの段（Vivliostyle の段）にする。縦書きは上段・下段、横書きは左段・右段。Vivliostyle の段は
    // ルートか body の `column-count` からだけ作られ、文書の全体にかかるので、目次も 2 段になる（2026-11-20 の作者の
    // 判断。本文の包みだけを Chromium の段組にすると、章の題を段抜きにできない）。扉は 1 段（LAYOUT1。下の規則）。
    ...(layout.composition.columns === 2 ? [
      'body {',
      '  column-count: 2;',
      '  column-gap: ' + formatPagedPt(layout.columnGapPt) + ';',
      '  column-fill: auto;',
      '}',
      // LAYOUT1: 扉を 1 段で組む（決まった動き。`buildOneColumnFrontTitleRules`）。
      ...buildOneColumnFrontTitleRules(options.writingMode, formatPagedPt(layout.lineLengthPt + PAGE_LINE_GUARD_PT)),
      // LAYOUT1: 「見出しの前で改ページ」で区切る所を改段にする（設定「改段」。印は `htmlExportSemantic.ts` が付ける）。
      ...(effectivePagedHeadingBreak(2, twoColumn) === 'column' ? [
        SCOPE + ' .nyoze-break-before-column {',
        '  break-before: column;',
        '}',
      ] : []),
    ] : []),
    // 章の始まりの題は段抜き（両方の段にまたがる。2 段組・設定「段抜き」のとき）。Vivliostyle は `column-span: all` が
    // 効かないので、ページの浮動でページの行の並ぶ方向の始まりに置き、行の方向の長さを版面いっぱいにする。余白は 0 に
    // し、空きは章の情報が padding、大見出しが margin（線の外側）で取る。扉・目次の節はページの浮動にしない（名前付きページが外れ、ノンブルとページ番号が崩れる）。
    // 設定「上段だけ」（横書きは「左段だけ」）では出さない（題は段の中。前後の空きは 1 段組の題と同じ）。
    ...(layout.composition.columns === 2 && twoColumn.chapterTitle === 'span' ? [
      CHAPTER_START_INFO + ',\n' + CHAPTER_START_HEADING + ' {',
      '  float-reference: page;',
      '  float: block-start;',
      '  inline-size: ' + formatPagedPt(layout.lineLengthPt + PAGE_LINE_GUARD_PT) + ';',
      '  box-sizing: border-box;',
      '  margin: 0;',
      '}',
      CHAPTER_START_INFO + ' {',
      '  padding-block-start: 0;',
      '  padding-block-end: ' + PAGED_CHAPTER_INFO_SPACE_AFTER_EM + 'em;',
      '}',
      CHAPTER_START_INFO + ' > :last-child {',
      '  margin-block-end: 0;',
      '}',
      // 後ろの空きは margin で取る（PV-2 の追記。padding だと、見出しの区切り線（border-block-end）が題と空きの間ではなく
      // 空きの後ろ（本文の側）に出る。1 段組・上段だけの見出しは、線の外側に空きがある）。前は 0 のまま。
      CHAPTER_START_HEADING + ' {',
      '  padding-block-start: 0;',
      '  margin-block-end: ' + typography.headingMarginAfter + 'em;',
      '}',
    ] : []),
    // S6a-2b: 柱の文字列（柱を出すときだけ）。
    ...furnitureCss.contentRules,
    // ルビの掛け方「かけない」のときだけ、最後に 1 行足す（「かける」は何も足さない）。
    ...(options.rubyOverhang === 'none' ? [SCOPE + ' ruby { ruby-overhang: none; }'] : []),
  ].join('\n') + '\n'
}

/** `css/nyoze.css`: 本文の CSS（`'paged'`）＋ 紙面の CSS。 */
export function buildPrintStylesheet(options: PagedMediaCssOptions): string {
  const content = stripCssComments(buildContentCss({
    scope: SCOPE,
    target: 'paged',
    writingMode: options.writingMode,
    typesetting: options.typesetting,
  }))
  return content + '\n' + buildPagedMediaCss(options)
}
