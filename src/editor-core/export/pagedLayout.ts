/**
 * PUBLICATION-EXPORT-S6a-1: PDF の版面のモデル（純粋）。設計 §15 の第 27 版（D1〜D12）、提案
 * `.local-notes/publication-export-s6a-settings/proposal.md` の §1〜§3・§11.3。
 *
 * 版面は「判型・用紙の向き・書字方向・段数・1 行の字数・1 段の行数・文字の大きさ・ルビの大きさ」で決め、行間・段間・
 * 余白は計算で決める（余白の欄は作らない。D1）。紙面の CSS（`pagedMediaCss.ts`）は、ここの結果だけを使う。
 *
 * - 行間 g = k × f。k = max(0.75, ルビの大きさ)（D2。行間がルビの大きさ以上なら、Chromium はルビのある行の行送りを
 *   広げない）。見本のために、1 行の字数が 35 字を超えるとき k = max(0.875, ルビの大きさ) にする形も持つ
 *   （`leading: 'wide-over-35'`。試験の入口・見本の道具からだけ選ぶ）。
 * - 段間は 2 字（2f）。
 * - 版面: 行の方向の長さ = C × N × f ＋ (C − 1) × 2f、行の並ぶ方向の長さ = L × f ＋ (L − 1) × g。
 * - 文字の大きさの「自動」（D11）: 版面が紙の充填率（0.8）に収まる最大の大きさを、0.25pt 単位で切り下げる。
 *   f = min(字数の方向の長さ × 充填率 ÷ (C × N ＋ (C − 1) × 2), 行数の方向の長さ × 充填率 ÷ (L ＋ (L − 1) × k))。
 *   字数の方向は、縦書きでは紙の高さ、横書きでは紙の幅。紙の長さは S5a の丸めの後の pt（`resolvePagedSheetPt`）。
 * - 余白: 紙から版面を引いた残りを、天:地 = 1:1、ノド:小口 = 3:4（置き方 B。D1）で配る。縦書きは、行の方向の残りが
 *   天地、行の並ぶ方向の残りがノドと小口。横書きは逆。置き方 A（1:1）・C（2:3）は見本のためだけに選ぶ。
 * - 4 方向の余白のどれかが 8mm 未満、またはノンブル・柱を置く余白が足りないときは、組まずに型のある失敗を返す
 *   （黙って縮めない）。ノンブル・柱を置く余白は、置く場所（ノンブル: 地か天、柱: 天・地・小口）の余白で判定する
 *   （S6a-2b。`pagedFurniture.ts`）。
 * - 横長の既定の組（S6a-2b）: 同じ判型・書字方向の縦長の既定の組の自動の文字の大きさ f0 のまま、紙の充填率に収まる
 *   最大の字数・行数にする（`landscapeDefaultPagedComposition`）。
 * - 印刷の形（PV-2b-1。プレビューの設計 §16 の 1〜3・9）: 本（見開き。既定・今のまま）と原稿（片面）。原稿の形は、置き方 A
 *   （左右の余白が同じ）、行間「標準・広め」（広めは k = max(1.25, ルビの大きさ)）、余白「標準・狭め」（狭めは、文字の大きさが
 *   自動のとき、四方の余白を 12mm 以上に保つ最大の大きさ）、既定の組は 1 段（`manuscriptDefaultPagedComposition`）。
 *   印刷の形を省いた要求は、今と同じ結果（`PagedLayout` の object まで同じ。原稿の形だけ `manuscript` を持つ）。
 *
 * 出典の扱い（D12）: 判型と字数・行数から文字の大きさを求める考え方は、Vivlio（AGPL）と theme-bunko（CC0）を参考に
 * したが、コードは写していない（ここの式は提案 §11.3 のとおり自前で書いた）。`NOTICE` には足さない。
 */
import { hasRunningHead, type PagedFurniture } from './pagedFurniture'
import { resolvePagedSheetPt } from './pagedSheet'
import type { ExportWritingMode } from './singleDocumentExportRequest'

// ─── 判型・向き・段組 ───────────────────────────────────────────────────────────────────

/** 判型（D4。新書・四六判を足した 7 つ）。書き出しの画面・設定・IPC の判型（`pagedMediaCss.ts` の `PdfPaperSize`）も同じ 7 つ（S6a-2a）。 */
export type PagedPaperSize = 'A6' | 'shinsho' | 'B6' | 'shiroku' | 'A5' | 'B5' | 'A4'

export const PAGED_PAPER_SIZES: readonly PagedPaperSize[] = ['A6', 'shinsho', 'B6', 'shiroku', 'A5', 'B5', 'A4']

export function isPagedPaperSize(value: unknown): value is PagedPaperSize {
  return typeof value === 'string' && (PAGED_PAPER_SIZES as readonly string[]).includes(value)
}

/** 判型の公称の幅と高さ（mm。縦長）。B6・B5 は JIS。新書は 103×182、四六判は 127×188。 */
export const PAGED_PAPER_DIMENSIONS_MM: Readonly<Record<PagedPaperSize, { widthMm: number; heightMm: number }>> = {
  A6: { widthMm: 105, heightMm: 148 },
  shinsho: { widthMm: 103, heightMm: 182 },
  B6: { widthMm: 128, heightMm: 182 },
  shiroku: { widthMm: 127, heightMm: 188 },
  A5: { widthMm: 148, heightMm: 210 },
  B5: { widthMm: 182, heightMm: 257 },
  A4: { widthMm: 210, heightMm: 297 },
}

/** 用紙の向き（D5）。横長は幅と高さを入れ替える。 */
export type PagedOrientation = 'portrait' | 'landscape'

export const PAGED_ORIENTATIONS: readonly PagedOrientation[] = ['portrait', 'landscape']

export function isPagedOrientation(value: unknown): value is PagedOrientation {
  return value === 'portrait' || value === 'landscape'
}

/** 段数（D6。3 段以上は作らない）。 */
export type PagedColumns = 1 | 2

/** 字数・行数・段数の組（2 段組の字数・行数は 1 段あたり）。 */
export type PagedComposition = {
  columns: PagedColumns
  /** 1 行の字数 N（1 段あたり）。 */
  charsPerLine: number
  /** 1 段の行数 L。 */
  linesPerColumn: number
}

/** ルビの大きさ（本文に対する比。PDF 専用。D7）。 */
export type PdfRubySize = 0.5 | 0.6 | 0.7

export const PDF_RUBY_SIZES: readonly PdfRubySize[] = [0.5, 0.6, 0.7]

export const DEFAULT_PDF_RUBY_SIZE: PdfRubySize = 0.5

export function isPdfRubySize(value: unknown): value is PdfRubySize {
  return typeof value === 'number' && (PDF_RUBY_SIZES as readonly number[]).includes(value)
}

/**
 * 余白の置き方（D1）。天:地はどれも 1:1。ノド:小口は、A = 1:1（中央）、B = 3:4（既定）、C = 2:3。
 * A・C は、作者が見本で決めるためだけに、試験の入口・見本の道具から選ぶ。
 */
export type PagedMarginPlacement = 'A' | 'B' | 'C'

export const PAGED_MARGIN_PLACEMENTS: readonly PagedMarginPlacement[] = ['A', 'B', 'C']

export const DEFAULT_PAGED_MARGIN_PLACEMENT: PagedMarginPlacement = 'B'

/** 置き方ごとの比（天:地、ノド:小口）。 */
export const PAGED_MARGIN_RATIOS: Readonly<Record<PagedMarginPlacement, { head: number; foot: number; gutter: number; fore: number }>> = {
  A: { head: 1, foot: 1, gutter: 1, fore: 1 },
  B: { head: 1, foot: 1, gutter: 3, fore: 4 },
  C: { head: 1, foot: 1, gutter: 2, fore: 3 },
}

/**
 * 行間の決め方（D2）。`'standard'` は k = max(0.75, r)。`'wide-over-35'` は、1 行の字数が 35 字を超えるとき
 * k = max(0.875, r)（作者が見本で決めるためだけに、試験の入口・見本の道具から選ぶ）。
 */
export type PagedLeadingRule = 'standard' | 'wide-over-35'

export const PAGED_LEADING_RULES: readonly PagedLeadingRule[] = ['standard', 'wide-over-35']

export const DEFAULT_PAGED_LEADING_RULE: PagedLeadingRule = 'standard'

/**
 * PV-2b-1: 印刷の形。`'book'`（本。見開きで綴じる形。既定・今のまま）と `'manuscript'`（原稿。片面に印刷して重ねる形。
 * 左右の余白が同じ、ノンブル・柱はどのページも同じ位置）。
 */
export type PagedPrintForm = 'book' | 'manuscript'

export const PAGED_PRINT_FORMS: readonly PagedPrintForm[] = ['book', 'manuscript']

export const DEFAULT_PAGED_PRINT_FORM: PagedPrintForm = 'book'

export function isPagedPrintForm(value: unknown): value is PagedPrintForm {
  return value === 'book' || value === 'manuscript'
}

/** PV-2b-1: 原稿の形の行間。`'wide'`（広め）は書き込みのための空きを取る（k = max(`PAGED_MANUSCRIPT_WIDE_LEADING`, r)）。 */
export type PagedManuscriptLineSpacing = 'standard' | 'wide'

export const PAGED_MANUSCRIPT_LINE_SPACINGS: readonly PagedManuscriptLineSpacing[] = ['standard', 'wide']

export const DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING: PagedManuscriptLineSpacing = 'standard'

export function isPagedManuscriptLineSpacing(value: unknown): value is PagedManuscriptLineSpacing {
  return value === 'standard' || value === 'wide'
}

/**
 * PV-2b-1: 原稿の形の余白。`'narrow'`（狭め）は、文字の大きさが自動のときだけ効き、四方の余白を `PAGED_NARROW_MARGIN_MM`
 * 以上に保つ最大の大きさを選ぶ（効くかどうかは `effectivePagedManuscriptMargins` だけで決める）。
 */
export type PagedManuscriptMargins = 'standard' | 'narrow'

export const PAGED_MANUSCRIPT_MARGINS: readonly PagedManuscriptMargins[] = ['standard', 'narrow']

export const DEFAULT_PAGED_MANUSCRIPT_MARGINS: PagedManuscriptMargins = 'standard'

export function isPagedManuscriptMargins(value: unknown): value is PagedManuscriptMargins {
  return value === 'standard' || value === 'narrow'
}

/** PV-2b-1: 原稿の形の余白の置き方（ノド:小口 = 1:1。左右の余白が同じ）。 */
export const PAGED_MANUSCRIPT_MARGIN_PLACEMENT: PagedMarginPlacement = 'A'

// ─── 定数 ────────────────────────────────────────────────────────────────────────────

/** 標準の行間（字）。 */
export const PAGED_STANDARD_LEADING = 0.75
/** 1 行の字数が多いときの行間（字。`'wide-over-35'`）。 */
export const PAGED_WIDE_LEADING = 0.875
/** `'wide-over-35'` で広げる、1 行の字数のしきい値（これを超えたら広げる）。 */
export const PAGED_WIDE_LEADING_THRESHOLD_CHARS = 35
/** PV-2b-1: 原稿の形の行間「広め」（字）。作者が見本を印刷して決める（段階 1 の見本は 1.0・1.25・1.5）。 */
export const PAGED_MANUSCRIPT_WIDE_LEADING = 1.25
/** PV-2b-1: 原稿の形の余白「狭め」の、四方の余白の下限（mm）。作者が見本を印刷して決める（段階 1 の見本は 10・12・15）。 */
export const PAGED_NARROW_MARGIN_MM = 12
/** 段間（字）。 */
export const PAGED_COLUMN_GAP_CHARS = 2
/** 自動の文字の大きさで、版面が紙に占める割合（充填率）。出発点。作者が見本で決める。 */
export const PAGED_DEFAULT_FILL_RATIO = 0.8
/** 文字の大きさの単位（pt）。 */
export const PAGED_FONT_SIZE_STEP_PT = 0.25
/** 余白の下限（mm）。 */
export const PAGED_MIN_MARGIN_MM = 8
/**
 * S6a-2b 追記 1（設計 §15 の第 30 版の 1）: 柱・ノンブルの大きさ（本文に対する比）。柱とノンブルは同じ大きさ。0.25pt 単位に
 * 切り下げる（`pagedFurnitureFontSizePt`）。作者が見本を実寸で印刷して決めた（第 30 版の「見本の判断」）。
 */
export const PAGED_FURNITURE_FONT_SIZE_RATIO = 0.8
/**
 * S6a-2b 追記 2: 柱・ノンブルの大きさの下限（pt）。本文がこれより小さいときは本文と同じ大きさ（作者の判断、第 30 版の
 * 「見本の判断」）。
 */
export const PAGED_FURNITURE_MIN_FONT_SIZE_PT = 6
/**
 * S6a-2b 追記 1・2: 柱・ノンブルと版面の間（本文の字の数）。天・地・小口の柱と、ノンブル（追記 2 から。余白の上下の真ん中に
 * 置く形はやめた）。柱とノンブルを同じ行に並べる形の行も、版面からこの間。
 */
export const PAGED_RUNNING_HEAD_GAP_BODY_CHARS = 1.5
/** S6a-2b 追記 1: 柱とノンブルを同じ行に並べたときの間（柱の字の数。全角の空白で作る）。 */
export const PAGED_FURNITURE_BESIDE_GAP_CHARS = 2
/**
 * S6a-2b 追記 1: 地の中央のノンブルの、柱との間を測るときに取っておくノンブルの幅（柱の字の数）。ノンブルの数字の幅は
 * ページで変わるので、この幅の箱の中央にノンブルを置き、柱はこの箱から `PAGED_FURNITURE_BESIDE_GAP_CHARS` 字離す
 * （4 桁の数字が入る幅。3 桁までは、柱とノンブルの間が 2 字より少し広くなる）。
 */
export const PAGED_PAGE_NUMBER_RESERVE_CHARS = 2

/**
 * S6a-2b 追記 1: 柱・ノンブルの体裁。純粋な関数はこの形の引数を受け、既定は上の定数（`DEFAULT_PAGED_FURNITURE_STYLE`）。
 * プレビュー画面（PV）で、大きさ・版面との間・柱の左右の位置に設定の値を渡す（設計 §15 の第 30 版の 3）。今は設定・IPC に
 * 無く、見本の道具（試験の入口）だけが既定でない値を渡す。追記 2 で、ノンブルの置き方（余白の上下の真ん中・版面から間）の
 * 項目を消した（作者の判断で、いつも版面から間）。
 */
export type PagedFurnitureStyle = {
  /** 柱・ノンブルの大きさ（本文に対する比）。 */
  sizeRatio: number
  /** 柱と版面の間（本文の字の数）。 */
  gapBodyChars: number
  /** 柱とノンブルを並べたときの間（柱の字の数。整数）。 */
  besideGapChars: number
  /** 天・地の柱の左右の位置（小口寄り・中央）。 */
  runningHeadAlign: 'outer' | 'center'
}

export const DEFAULT_PAGED_FURNITURE_STYLE: PagedFurnitureStyle = {
  sizeRatio: PAGED_FURNITURE_FONT_SIZE_RATIO,
  gapBodyChars: PAGED_RUNNING_HEAD_GAP_BODY_CHARS,
  besideGapChars: PAGED_FURNITURE_BESIDE_GAP_CHARS,
  runningHeadAlign: 'outer',
}

/**
 * S6a-2b 追記 1・2: 柱・ノンブルの文字の大きさ（pt）。本文 × 比を 0.25pt 単位に切り下げ、下限 6pt（本文が 6pt 未満のときは
 * 本文と同じ）。版面・CSS・見本は、この関数だけを使う（PV の大きさの選択肢も、比を渡してこの関数を通る）。
 */
export function pagedFurnitureFontSizePt(fontSizePt: number, sizeRatio: number = PAGED_FURNITURE_FONT_SIZE_RATIO): number {
  if (fontSizePt < PAGED_FURNITURE_MIN_FONT_SIZE_PT) return fontSizePt
  return Math.max(PAGED_FURNITURE_MIN_FONT_SIZE_PT, floorToFontSizeStep(fontSizePt * sizeRatio))
}

/** 外から来た体裁（試験の入口・見本の道具）を検査する。合わなければ `null`。 */
export function parsePagedFurnitureStyle(value: unknown): PagedFurnitureStyle | null {
  const record = readOwnDataRecord(value, ['sizeRatio', 'gapBodyChars', 'besideGapChars', 'runningHeadAlign'])
  if (!record || record.size !== 4) return null
  const sizeRatio = record.get('sizeRatio')
  const gapBodyChars = record.get('gapBodyChars')
  const besideGapChars = record.get('besideGapChars')
  const runningHeadAlign = record.get('runningHeadAlign')
  if (typeof sizeRatio !== 'number' || !(sizeRatio >= 0.5 && sizeRatio <= 1)) return null
  if (typeof gapBodyChars !== 'number' || !(gapBodyChars >= 0 && gapBodyChars <= 4)) return null
  if (!isIntegerInRange(besideGapChars, 0, 4)) return null
  if (runningHeadAlign !== 'outer' && runningHeadAlign !== 'center') return null
  return { sizeRatio, gapBodyChars, besideGapChars, runningHeadAlign }
}

/** 数字で指定する文字の大きさの範囲（pt）。 */
export const PAGED_FONT_SIZE_MIN_PT = 5
export const PAGED_FONT_SIZE_MAX_PT = 40
/** 1 行の字数・1 段の行数の範囲。 */
export const PAGED_CHARS_PER_LINE_MIN = 5
export const PAGED_CHARS_PER_LINE_MAX = 80
export const PAGED_LINES_PER_COLUMN_MIN = 3
export const PAGED_LINES_PER_COLUMN_MAX = 80

const POINTS_PER_INCH = 72
const MM_PER_INCH = 25.4

export function mmToPt(mm: number): number {
  return mm * POINTS_PER_INCH / MM_PER_INCH
}

export function ptToMm(pt: number): number {
  return pt * MM_PER_INCH / POINTS_PER_INCH
}

/** 余白の下限（pt）。 */
export const PAGED_MIN_MARGIN_PT = mmToPt(PAGED_MIN_MARGIN_MM)

/** 浮動小数の誤差を吸う幅（pt。比べ・切り下げに使う。版面の長さの丸めとは関係ない）。 */
const EPSILON = 1e-9

// ─── 既定の組（D3。提案 §2・§11.3）────────────────────────────────────────────────────

/**
 * 判型・書字方向ごとの、縦長の既定の組。並びの最初が既定（A5 の縦書きは 1 段が既定で、2 段は設定の対話で選べる。
 * S6a-2a）。文字の大きさはどれも「自動」。横長の既定の組は、この組から計算する（`landscapeDefaultPagedComposition`。
 * S6a-2b）。
 */
export const DEFAULT_PAGED_COMPOSITIONS: Readonly<Record<PagedPaperSize, Readonly<Record<ExportWritingMode, readonly PagedComposition[]>>>> = {
  A6: {
    'vertical-rl': [{ columns: 1, charsPerLine: 38, linesPerColumn: 16 }],
    'horizontal-tb': [{ columns: 1, charsPerLine: 28, linesPerColumn: 22 }],
  },
  shinsho: {
    'vertical-rl': [{ columns: 1, charsPerLine: 41, linesPerColumn: 15 }],
    'horizontal-tb': [{ columns: 1, charsPerLine: 26, linesPerColumn: 26 }],
  },
  B6: {
    'vertical-rl': [{ columns: 1, charsPerLine: 42, linesPerColumn: 16 }],
    'horizontal-tb': [{ columns: 1, charsPerLine: 32, linesPerColumn: 26 }],
  },
  shiroku: {
    'vertical-rl': [{ columns: 1, charsPerLine: 42, linesPerColumn: 17 }],
    'horizontal-tb': [{ columns: 1, charsPerLine: 30, linesPerColumn: 26 }],
  },
  A5: {
    'vertical-rl': [{ columns: 1, charsPerLine: 43, linesPerColumn: 18 }, { columns: 2, charsPerLine: 25, linesPerColumn: 21 }],
    'horizontal-tb': [{ columns: 1, charsPerLine: 34, linesPerColumn: 28 }],
  },
  B5: {
    'vertical-rl': [{ columns: 2, charsPerLine: 30, linesPerColumn: 25 }],
    'horizontal-tb': [{ columns: 2, charsPerLine: 24, linesPerColumn: 38 }],
  },
  A4: {
    'vertical-rl': [{ columns: 2, charsPerLine: 33, linesPerColumn: 28 }],
    'horizontal-tb': [{ columns: 2, charsPerLine: 26, linesPerColumn: 40 }],
  },
}

/**
 * S6a-2b: 横長で 2 段組にする、1 段の 1 行の字数のしきい値（これを超えたら 2 段組。JLREQ の目安。提案 §2 の出典）。
 */
export const PAGED_LANDSCAPE_TWO_COLUMN_THRESHOLD_CHARS: Readonly<Record<ExportWritingMode, number>> = {
  'horizontal-tb': 40,
  'vertical-rl': 52,
}

/**
 * S6a-2b: 横長の既定の組（作者の判断、2026-11-20）。
 *
 * 1. 文字の大きさ f0 は、同じ判型・書字方向の縦長の既定の組の自動の文字の大きさ（ルビ 50%・行間 `standard`・充填率 0.8）。
 * 2. f0 のまま、横長の紙の充填率に収まる最大の字数・行数にする。1 段の 1 行の字数 N = ⌊行の方向の長さ × 充填率 ÷ f0⌋。
 *    N がしきい値（横書き 40 字・縦書き 52 字）を超えるなら 2 段組にし、1 段の字数を ⌊(行の方向の長さ × 充填率 ÷ f0 − 2) ÷ 2⌋
 *    にする（段間 2 字）。行数 L = ⌊(行数の方向の長さ × 充填率 ÷ f0 ＋ k) ÷ (1 ＋ k)⌋（k は標準の行間）。
 * 3. 字数・行数は、モデルの範囲（字数 5〜80、行数 3〜80）の中に収める。
 *
 * 字数・行数を f0 で収まる最大にしたので、この組の自動の文字の大きさは f0 以上になる（unit が固定する）。
 */
export function landscapeDefaultPagedComposition(paperSize: PagedPaperSize, writingMode: ExportWritingMode): PagedComposition {
  const portrait = DEFAULT_PAGED_COMPOSITIONS[paperSize][writingMode][0]
  const leadingRatio = pagedLeadingRatio(DEFAULT_PDF_RUBY_SIZE, portrait.charsPerLine)
  const f0 = autoPagedFontSizePt({
    ...pagedAxisLengthsPt(pagedSheetSizePt(paperSize, 'portrait'), writingMode),
    composition: portrait,
    leadingRatio,
  })
  const axes = pagedAxisLengthsPt(pagedSheetSizePt(paperSize, 'landscape'), writingMode)
  const lineUnitsAvailable = axes.lineAxisPt * PAGED_DEFAULT_FILL_RATIO / f0
  const blockUnitsAvailable = axes.blockAxisPt * PAGED_DEFAULT_FILL_RATIO / f0
  const oneColumnChars = Math.floor(lineUnitsAvailable + EPSILON)
  const columns: PagedColumns = oneColumnChars > PAGED_LANDSCAPE_TWO_COLUMN_THRESHOLD_CHARS[writingMode] ? 2 : 1
  const chars = columns === 2 ? Math.floor((lineUnitsAvailable - PAGED_COLUMN_GAP_CHARS) / 2 + EPSILON) : oneColumnChars
  const lines = Math.floor((blockUnitsAvailable + leadingRatio) / (1 + leadingRatio) + EPSILON)
  const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))
  return {
    columns,
    charsPerLine: clamp(chars, PAGED_CHARS_PER_LINE_MIN, PAGED_CHARS_PER_LINE_MAX),
    linesPerColumn: clamp(lines, PAGED_LINES_PER_COLUMN_MIN, PAGED_LINES_PER_COLUMN_MAX),
  }
}

/** 本の形の、判型・用紙の向き・書字方向の既定の組の並び（縦長は表、横長は計算した組 1 つ）。 */
function bookDefaultPagedCompositions(
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation,
): readonly PagedComposition[] {
  return orientation === 'landscape'
    ? [landscapeDefaultPagedComposition(paperSize, writingMode)]
    : DEFAULT_PAGED_COMPOSITIONS[paperSize][writingMode]
}

/**
 * PV-2b-1: 原稿の形の既定の組（いつも 1 段。レビュー担当の推奨の規則）。
 *
 * 1. 本の形の既定の組（並びの最初）が 1 段なら、そのまま。
 * 2. 2 段なら、1 段にし、1 行の字数 N はしきい値（`PAGED_LANDSCAPE_TWO_COLUMN_THRESHOLD_CHARS`。横書き 40・縦書き 52）。
 *    その字数で行の方向が充填率 0.8 いっぱいになる大きさ f1 = ⌊行の方向の長さ × 0.8 ÷ N⌋（0.25pt 単位）から、行数
 *    L = ⌊(行の並ぶ方向の長さ × 0.8 ÷ f1 ＋ k) ÷ (1 ＋ k)⌋。k は標準の行間（ルビ 50%）で、原稿の形の行間・余白の選択に
 *    よらない（横長の既定の組と同じく、組は判型・向き・書字方向だけで決める。行間 広め・余白 狭めは、この組の文字の
 *    大きさを変える）。
 * 3. 字数・行数は、モデルの範囲（字数 5〜80、行数 3〜80）の中に収める。
 *
 * 行間 広め（追記 1 の 2。レビュー担当の修正つきの W2）: 字数と段数は行間 標準の組（上の 1〜3。C_std）のまま、行数だけを
 * 数え直す。C_std を行間 標準・余白 標準・文字は自動（ルビ 50%・充填率 0.8）で組んだ文字の大きさ f_ref から、
 * L = ⌊(行の並ぶ方向の長さ × 0.8 ÷ f_ref ＋ 1.25) ÷ (1 ＋ 1.25)⌋（k は `PAGED_MANUSCRIPT_WIDE_LEADING`。ルビの大きさは見ない）。
 * 本の形の既定の組が 1 段の判型も同じ規則で数え直す。組は判型・向き・書字方向・行間だけで決まり、余白（標準・狭め）・
 * ノンブル・柱・ルビの大きさ・体裁には依らない（文字の大きさだけが変わる）。
 */
export function manuscriptDefaultPagedComposition(
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation = 'portrait',
  lineSpacing: PagedManuscriptLineSpacing = DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING,
): PagedComposition {
  const standard = manuscriptStandardPagedComposition(paperSize, writingMode, orientation)
  if (lineSpacing !== 'wide') return standard
  const axes = pagedAxisLengthsPt(pagedSheetSizePt(paperSize, orientation), writingMode)
  const referencePt = autoPagedFontSizePt({
    ...axes,
    composition: standard,
    leadingRatio: pagedLeadingRatio(DEFAULT_PDF_RUBY_SIZE, standard.charsPerLine),
  })
  const wide = PAGED_MANUSCRIPT_WIDE_LEADING
  const lines = Math.floor((axes.blockAxisPt * PAGED_DEFAULT_FILL_RATIO / referencePt + wide) / (1 + wide) + EPSILON)
  return { ...standard, linesPerColumn: clampToRange(lines, PAGED_LINES_PER_COLUMN_MIN, PAGED_LINES_PER_COLUMN_MAX) }
}

function clampToRange(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** PV-2b-1: 原稿の形の、行間 標準の既定の組（上の 1〜3）。 */
function manuscriptStandardPagedComposition(
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation,
): PagedComposition {
  const book = bookDefaultPagedCompositions(paperSize, writingMode, orientation)[0]
  if (book.columns === 1) return { ...book }
  const axes = pagedAxisLengthsPt(pagedSheetSizePt(paperSize, orientation), writingMode)
  const chars = PAGED_LANDSCAPE_TWO_COLUMN_THRESHOLD_CHARS[writingMode]
  const leadingRatio = pagedLeadingRatio(DEFAULT_PDF_RUBY_SIZE, chars)
  const f1 = floorToFontSizeStep(axes.lineAxisPt * PAGED_DEFAULT_FILL_RATIO / chars)
  const lines = Math.floor((axes.blockAxisPt * PAGED_DEFAULT_FILL_RATIO / f1 + leadingRatio) / (1 + leadingRatio) + EPSILON)
  return {
    columns: 1,
    charsPerLine: clampToRange(chars, PAGED_CHARS_PER_LINE_MIN, PAGED_CHARS_PER_LINE_MAX),
    linesPerColumn: clampToRange(lines, PAGED_LINES_PER_COLUMN_MIN, PAGED_LINES_PER_COLUMN_MAX),
  }
}

/**
 * 判型・用紙の向き・書字方向の既定の組の並び（並びの最初が既定）。本の形（既定）は、縦長は表（`DEFAULT_PAGED_COMPOSITIONS`）、
 * 横長は計算した組 1 つ（S6a-2b）。原稿の形（PV-2b-1）は、原稿の形の既定の組 1 つ（2 段の並びは出さない。2 段は「指定する」
 * で選べる）。設定の対話・右の欄の組の並びも、この関数を使う。
 */
export function defaultPagedCompositions(
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation = 'portrait',
  printForm: PagedPrintForm = DEFAULT_PAGED_PRINT_FORM,
  manuscriptLineSpacing: PagedManuscriptLineSpacing = DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING,
): readonly PagedComposition[] {
  return printForm === 'manuscript'
    ? [manuscriptDefaultPagedComposition(paperSize, writingMode, orientation, manuscriptLineSpacing)]
    : bookDefaultPagedCompositions(paperSize, writingMode, orientation)
}

/** 判型・用紙の向き・書字方向（・印刷の形・原稿の形の行間）の既定の組（並びの最初）。 */
export function defaultPagedComposition(
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation = 'portrait',
  printForm: PagedPrintForm = DEFAULT_PAGED_PRINT_FORM,
  manuscriptLineSpacing: PagedManuscriptLineSpacing = DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING,
): PagedComposition {
  return defaultPagedCompositions(paperSize, writingMode, orientation, printForm, manuscriptLineSpacing)[0]
}

// ─── 要求と結果 ────────────────────────────────────────────────────────────────────────

/** 版面の要求（書き出しの設定から作る。S6a-2a から、製品は判型・向き・組・文字の大きさ・ルビの大きさを設定の値にする）。 */
export type PagedLayoutRequest = {
  paperSize: PagedPaperSize
  orientation: PagedOrientation
  /**
   * `'default'` は、判型・用紙の向き・書字方向（・印刷の形）の既定の組（`defaultPagedComposition`。横長は計算した組。
   * S6a-2b。原稿の形は 1 段。PV-2b-1）。
   */
  composition: 'default' | PagedComposition
  /** `'auto'`（既定）か pt（0.25pt 単位）。 */
  fontSize: 'auto' | number
  rubySize: PdfRubySize
  /** 見本のためだけ（省くと B）。原稿の形とは組み合わせない（`pagedLayoutRequestCombinationIssue`）。 */
  marginPlacement?: PagedMarginPlacement
  /** 見本のためだけ（省くと `'standard'`）。原稿の形とは組み合わせない。 */
  leading?: PagedLeadingRule
  /** PV-2b-1: 印刷の形（省くと本の形。今と同じ結果）。 */
  printForm?: PagedPrintForm
  /** PV-2b-1: 原稿の形の行間（省くと標準）。原稿の形のときだけ持てる。 */
  manuscriptLineSpacing?: PagedManuscriptLineSpacing
  /** PV-2b-1: 原稿の形の余白（省くと標準）。原稿の形のときだけ持てる。文字の大きさが数字のときは効かない。 */
  manuscriptMargins?: PagedManuscriptMargins
}

/** 判型だけを決めた既定の要求（縦長・既定の組・文字の大きさは自動・ルビは 50%）。 */
export function defaultPagedLayoutRequest(paperSize: PagedPaperSize): PagedLayoutRequest {
  return { paperSize, orientation: 'portrait', composition: 'default', fontSize: 'auto', rubySize: DEFAULT_PDF_RUBY_SIZE }
}

/** 4 方向の余白（pt）。天・地は紙の上下、ノド・小口は綴じ目の側と外の側（`:left`・`:right` で左右が入れ替わる）。 */
export type PagedMargins = { head: number; foot: number; gutter: number; fore: number }

/** 計算した版面。 */
export type PagedLayout = {
  paperSize: PagedPaperSize
  orientation: PagedOrientation
  writingMode: ExportWritingMode
  composition: PagedComposition
  /** 文字の大きさを自動で決めたか。 */
  fontSizeAuto: boolean
  /** 文字の大きさ f（pt）。 */
  fontSizePt: number
  rubySize: PdfRubySize
  marginPlacement: PagedMarginPlacement
  leading: PagedLeadingRule
  /** 行間の比 k（行間 = k × f）。 */
  leadingRatio: number
  /** 行間 g（pt）。 */
  lineGapPt: number
  /** 行送り（f ＋ g）の、文字の大きさに対する比（CSS の `line-height`）。 */
  lineHeight: number
  /** 段間（pt。2 段組のときだけ使う）。 */
  columnGapPt: number
  /** 紙の幅・高さ（pt。S5a の丸めの後の整数。横長なら入れ替えた後）。 */
  sheetWidthPt: number
  sheetHeightPt: number
  /** 版面の、行の方向の長さ（pt。C × N × f ＋ (C − 1) × 2f）。 */
  lineLengthPt: number
  /** 版面の、行の並ぶ方向の長さ（pt。L × f ＋ (L − 1) × g）。 */
  blockLengthPt: number
  /** 1 段の、行の方向の長さ（pt。N × f）。 */
  columnLengthPt: number
  /** 4 方向の余白（pt）。 */
  margins: PagedMargins
  /** ノンブルの文字の大きさ（pt）。S6a-2b 追記 1 から、柱と同じ（`pagedFurnitureFontSizePt`）。 */
  pageNumberFontSizePt: number
  /** S6a-2b: 柱の文字の大きさ（pt）。 */
  runningHeadFontSizePt: number
  /** S6a-2b 追記 1: 柱・ノンブルの体裁（紙面の CSS も、この値を使う）。 */
  furnitureStyle: PagedFurnitureStyle
  /** 自動の文字の大きさの充填率。 */
  fillRatio: number
  /**
   * PV-2b-1: 原稿の形の版面の値（効いた値）。本の形では持たない（本の形の object を今と同じにするため。形は
   * `pagedLayoutPrintForm` で読む）。
   */
  manuscript?: PagedManuscriptLayout
}

/** PV-2b-1: 原稿の形の版面の値。`margins` は効いた値（文字の大きさが数字のときは、狭めを選んでいても `'standard'`）。 */
export type PagedManuscriptLayout = {
  lineSpacing: PagedManuscriptLineSpacing
  margins: PagedManuscriptMargins
}

/** PV-2b-1: 計算した版面の印刷の形。 */
export function pagedLayoutPrintForm(layout: Pick<PagedLayout, 'manuscript'>): PagedPrintForm {
  return layout.manuscript === undefined ? 'book' : 'manuscript'
}

/** S6a-2b: ノンブル・柱を置く余白（天・地・小口）。 */
export type PagedFurnitureSide = 'head' | 'foot' | 'fore'

export type PagedLayoutFailure =
  /** 版面が紙に収まらない（余白のどれかが下限より小さい、またはノンブル・柱を置く余白が足りない）。 */
  | {
      kind: 'layout-does-not-fit'
      reason: 'margin' | 'page-number' | 'running-head'
      /** 計算した余白（mm）。 */
      marginsMm: PagedMargins
      minimumMarginMm: number
      /**
       * S6a-2b: ノンブル（`'page-number'`）・柱（`'running-head'`）を置く余白と、置くのに要る余白（mm。文字の大きさの
       * 2 倍。8mm の下限は含まない）。`'margin'` のときは `null`。
       */
      furnitureMarginMm: { side: PagedFurnitureSide; requiredMm: number } | null
      fontSizePt: number
      composition: PagedComposition
      /**
       * PV-2b-1（作者の判断）: 原稿の形のときだけ `'manuscript'`（知らせで、ノド・小口を左・右と呼ぶため）。本の形では
       * 持たない（本の形の object を今と同じにするため。版面の `manuscript` と同じ扱い）。
       */
      printForm?: 'manuscript'
    }
  /** 要求の値が範囲の外（試験の入口・設定の検査を通った値では起きない）。 */
  | { kind: 'invalid-layout'; field: string }

export type PagedLayoutResult = { kind: 'ok'; layout: PagedLayout } | PagedLayoutFailure

// ─── 計算 ────────────────────────────────────────────────────────────────────────────

/**
 * 行間の比 k。原稿の形の行間「広め」（PV-2b-1）は k = max(`PAGED_MANUSCRIPT_WIDE_LEADING`, r)（見本だけの `leading` とは
 * 組み合わせない。要求の検査が拒否する）。
 */
export function pagedLeadingRatio(
  rubySize: number,
  charsPerLine: number,
  leading: PagedLeadingRule = 'standard',
  manuscriptLineSpacing: PagedManuscriptLineSpacing = DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING,
): number {
  const base = manuscriptLineSpacing === 'wide'
    ? PAGED_MANUSCRIPT_WIDE_LEADING
    : leading === 'wide-over-35' && charsPerLine > PAGED_WIDE_LEADING_THRESHOLD_CHARS
      ? PAGED_WIDE_LEADING
      : PAGED_STANDARD_LEADING
  return Math.max(base, rubySize)
}

/** 紙の幅・高さ（pt）。 */
export function pagedSheetSizePt(paperSize: PagedPaperSize, orientation: PagedOrientation): { widthPt: number; heightPt: number } {
  const { widthMm, heightMm } = PAGED_PAPER_DIMENSIONS_MM[paperSize]
  const width = resolvePagedSheetPt(widthMm)
  const height = resolvePagedSheetPt(heightMm)
  return orientation === 'landscape' ? { widthPt: height, heightPt: width } : { widthPt: width, heightPt: height }
}

/** 字数の方向・行数の方向の紙の長さ（pt）。縦書きは、字数の方向が紙の高さ。 */
export function pagedAxisLengthsPt(sheet: { widthPt: number; heightPt: number }, writingMode: ExportWritingMode): { lineAxisPt: number; blockAxisPt: number } {
  return writingMode === 'vertical-rl'
    ? { lineAxisPt: sheet.heightPt, blockAxisPt: sheet.widthPt }
    : { lineAxisPt: sheet.widthPt, blockAxisPt: sheet.heightPt }
}

/** 行の方向の、版面の長さを字で数えた値（C × N ＋ (C − 1) × 2）。 */
function lineUnits(composition: PagedComposition): number {
  return composition.columns * composition.charsPerLine + (composition.columns - 1) * PAGED_COLUMN_GAP_CHARS
}

/** 行の並ぶ方向の、版面の長さを字で数えた値（L ＋ (L − 1) × k）。 */
function blockUnits(composition: PagedComposition, leadingRatio: number): number {
  return composition.linesPerColumn + (composition.linesPerColumn - 1) * leadingRatio
}

/** 0.25pt 単位で切り下げる（浮動小数の誤差で 1 段小さくならないように、わずかに足してから切り下げる）。 */
export function floorToFontSizeStep(pt: number): number {
  return Math.floor(pt / PAGED_FONT_SIZE_STEP_PT + EPSILON) * PAGED_FONT_SIZE_STEP_PT
}

/**
 * 自動の文字の大きさ（pt）。版面が、字数の方向・行数の方向とも紙の充填率の中に収まる最大の大きさを、0.25pt 単位で
 * 切り下げる。
 *
 * PV-2b-1: `narrowMarginPt` を渡すと（原稿の形の余白「狭め」）、方向ごとの使える長さを
 * max(紙の長さ × 充填率, 紙の長さ − 2 × 余白の下限) にする（追記 1 の 3。N1: 狭めが標準より余白を広げない。原稿の形は
 * 置き方 A で、天:地・左:右とも 1:1 に分けるので、四方の余白がどれも min(標準の余白, この下限) 以上になる）。
 * ノンブル・柱の要る余白は見ない（版面のモデルの `resolvePagedLayout` が、この大きさを上限にして判定する。N2）。
 */
export function autoPagedFontSizePt(input: {
  lineAxisPt: number
  blockAxisPt: number
  composition: PagedComposition
  leadingRatio: number
  fillRatio?: number
  narrowMarginPt?: number
}): number {
  const fill = input.fillRatio ?? PAGED_DEFAULT_FILL_RATIO
  const narrowMarginPt = input.narrowMarginPt
  const available = (axisPt: number): number => narrowMarginPt === undefined
    ? axisPt * fill
    : Math.max(axisPt * fill, axisPt - 2 * narrowMarginPt)
  const byLine = available(input.lineAxisPt) / lineUnits(input.composition)
  const byBlock = available(input.blockAxisPt) / blockUnits(input.composition, input.leadingRatio)
  return floorToFontSizeStep(Math.min(byLine, byBlock))
}

/** 残りを比で 2 つに分ける（2 つの和が残りと一致するように、後ろは引き算で求める）。 */
function split(rest: number, first: number, second: number): [number, number] {
  const a = rest * first / (first + second)
  return [a, rest - a]
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

/** 数字で指定する文字の大きさとして正しいか（範囲の中で、0.25pt 単位）。 */
export function isPagedFontSizePt(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) &&
    value >= PAGED_FONT_SIZE_MIN_PT && value <= PAGED_FONT_SIZE_MAX_PT &&
    Number.isInteger(value / PAGED_FONT_SIZE_STEP_PT)
}

/** 組の値として正しいか。 */
export function isPagedComposition(value: unknown): value is PagedComposition {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (record.columns === 1 || record.columns === 2) &&
    isIntegerInRange(record.charsPerLine, PAGED_CHARS_PER_LINE_MIN, PAGED_CHARS_PER_LINE_MAX) &&
    isIntegerInRange(record.linesPerColumn, PAGED_LINES_PER_COLUMN_MIN, PAGED_LINES_PER_COLUMN_MAX)
}

/** 余白がすべて下限以上か（下限ちょうどは収まる）。 */
export function pagedMarginsFit(margins: PagedMargins, minimumPt: number = PAGED_MIN_MARGIN_PT): boolean {
  return [margins.head, margins.foot, margins.gutter, margins.fore].every((margin) => margin >= minimumPt - EPSILON)
}

/** 置く余白が、要る余白以上か（ちょうどは足りる）。 */
export function pagedFurnitureFits(marginPt: number, requiredPt: number): boolean {
  return marginPt >= requiredPt - EPSILON
}

/** S6a-2b: 版面のモデルが見る、ノンブル・柱の設定（奇数ページ起こしは版面に関係ない）。 */
export type PagedFurnitureLayoutInput = Pick<PagedFurniture, 'pageNumberPosition' | 'runningHeadPosition' | 'runningHeadEven' | 'runningHeadOdd'>

/** S6a-2b: ノンブルを置く余白。ノンブルを出さないときは `null`。 */
export function pagedPageNumberSide(pageNumbers: boolean, furniture: PagedFurnitureLayoutInput | undefined): PagedFurnitureSide | null {
  if (!pageNumbers) return null
  return furniture?.pageNumberPosition === 'top-fore-edge' ? 'head' : 'foot'
}

/** S6a-2b: 柱を置く余白。柱を出さない（位置が「なし」、または偶数・奇数とも中身が「なし」）ときは `null`。 */
export function pagedRunningHeadSide(furniture: PagedFurnitureLayoutInput | undefined): PagedFurnitureSide | null {
  if (!furniture || !hasRunningHead(furniture)) return null
  return furniture.runningHeadPosition === 'top' ? 'head' : furniture.runningHeadPosition === 'bottom' ? 'foot' : 'fore'
}

/** S6a-2b 追記 1: 柱・ノンブルを置く余白と、要る余白（pt）。 */
export type PagedFurnitureRequirement = { side: PagedFurnitureSide; requiredPt: number }

/**
 * S6a-2b 追記 1: 柱・ノンブルを置くのに要る余白（版面のモデルの条件と、知らせの `furnitureMarginMm.requiredMm` の正本）。
 * f は本文の文字の大きさ、s は柱・ノンブルの大きさ（`pagedFurnitureFontSizePt`）、G は柱と版面の間（`gapBodyChars` × f）。
 *
 * 追記 2 から、ノンブル・柱・同じ行に並べた柱のどれも、版面から G 離して字 1 字ぶん（小口の柱は縦書きの字の列の幅 s）
 * なので、要る余白は G ＋ s（ノンブルを余白の上下の真ん中に置いた 2s の形はやめた）。
 */
export function pagedFurnitureRequirements(input: {
  fontSizePt: number
  pageNumbers: boolean
  furniture: PagedFurnitureLayoutInput | undefined
  style?: PagedFurnitureStyle
}): { pageNumber: PagedFurnitureRequirement | null; runningHead: PagedFurnitureRequirement | null } {
  const style = input.style ?? DEFAULT_PAGED_FURNITURE_STYLE
  const size = pagedFurnitureFontSizePt(input.fontSizePt, style.sizeRatio)
  const gap = style.gapBodyChars * input.fontSizePt
  const numberSide = pagedPageNumberSide(input.pageNumbers, input.furniture)
  const headSide = pagedRunningHeadSide(input.furniture)
  const required = gap + size
  return {
    pageNumber: numberSide === null ? null : { side: numberSide, requiredPt: required },
    runningHead: headSide === null ? null : { side: headSide, requiredPt: required },
  }
}

/**
 * PV-2b-1: 原稿の形の余白を選べるか（狭めが効くか）。原稿の形で、文字の大きさが自動のときだけ。版面のモデル
 * （`effectivePagedManuscriptMargins`）と、右の欄の「余白」の押せる・押せないが、この 1 つの関数を使う。
 */
export function pagedManuscriptMarginsSelectable(input: Pick<PagedLayoutRequest, 'printForm' | 'fontSize'>): boolean {
  return input.printForm === 'manuscript' && input.fontSize === 'auto'
}

/**
 * PV-2b-1: 効く余白。原稿の形で、狭めを選んでいて、選べる（文字の大きさが自動）ときだけ `'narrow'`。ほかは `'standard'`
 * （本の形では原稿の形の余白を使わない）。
 */
export function effectivePagedManuscriptMargins(
  input: Pick<PagedLayoutRequest, 'printForm' | 'fontSize' | 'manuscriptMargins'>,
): PagedManuscriptMargins {
  return pagedManuscriptMarginsSelectable(input) && input.manuscriptMargins === 'narrow' ? 'narrow' : 'standard'
}

/**
 * PV-2b-1: 要求の組み合わせの規則（版面のモデルと要求の検査が、この 1 つを使う）。合わない項目の名前を返す（合えば
 * `null`）。
 * - 原稿の形の項目（行間・余白）は、印刷の形が原稿のときだけ持てる（本の形・省いた形で持てば、値によらず拒否する）。
 * - 見本だけの項目（置き方・行間の決め方）は、本の形だけで持てる（原稿の形は置き方 A・行間は原稿の形の項目で決める）。
 */
export function pagedLayoutRequestCombinationIssue(
  request: Pick<PagedLayoutRequest, 'printForm' | 'manuscriptLineSpacing' | 'manuscriptMargins' | 'marginPlacement' | 'leading'>,
): 'manuscriptLineSpacing' | 'manuscriptMargins' | 'marginPlacement' | 'leading' | null {
  if (request.printForm === 'manuscript') {
    if (request.marginPlacement !== undefined) return 'marginPlacement'
    if (request.leading !== undefined) return 'leading'
    return null
  }
  if (request.manuscriptLineSpacing !== undefined) return 'manuscriptLineSpacing'
  if (request.manuscriptMargins !== undefined) return 'manuscriptMargins'
  return null
}

/**
 * PV-2b-1（追記 1 の 4。N2）: 余白 狭めの文字の大きさ。(a) 狭めの使える長さに収まる大きさ `limitPt`（N1。
 * `autoPagedFontSizePt` の `narrowMarginPt`）以下で、(b) 余白の下限とノンブル・柱の要る余白も満たす（`fits`）、0.25pt 単位の
 * 最大の大きさ。ただし余白 標準の大きさ `standardPt` より小さくしない（満たす大きさが標準以下なら標準。収まらないときの
 * 知らせは、標準と同じ形で版面のモデルが出す）。
 */
export function narrowPagedFontSizePt(input: { standardPt: number; limitPt: number; fits: (fontSizePt: number) => boolean }): number {
  const steps = Math.round((input.limitPt - input.standardPt) / PAGED_FONT_SIZE_STEP_PT)
  for (let step = steps; step >= 1; step -= 1) {
    const candidate = input.standardPt + step * PAGED_FONT_SIZE_STEP_PT
    if (input.fits(candidate)) return candidate
  }
  return input.standardPt
}

/** 版面を計算する。例外は投げない。 */
export function resolvePagedLayout(input: {
  request: PagedLayoutRequest
  writingMode: ExportWritingMode
  pageNumbers: boolean
  /** S6a-2b: ノンブルの位置と柱（省くと既定: 地の中央・柱なし）。 */
  furniture?: PagedFurnitureLayoutInput
  /** S6a-2b 追記 1: 柱・ノンブルの体裁（省くと既定。PV で設定の値を渡す）。 */
  furnitureStyle?: PagedFurnitureStyle
  /** 充填率（省くと 0.8）。 */
  fillRatio?: number
}): PagedLayoutResult {
  const { request, writingMode } = input
  if (!isPagedPaperSize(request.paperSize)) return { kind: 'invalid-layout', field: 'paperSize' }
  if (!isPagedOrientation(request.orientation)) return { kind: 'invalid-layout', field: 'orientation' }
  if (!isPdfRubySize(request.rubySize)) return { kind: 'invalid-layout', field: 'rubySize' }
  // PV-2b-1: 印刷の形（省くと本の形）。組み合わせの規則は 1 つの関数（要求の検査と同じ）。
  const printForm = request.printForm ?? DEFAULT_PAGED_PRINT_FORM
  if (!isPagedPrintForm(printForm)) return { kind: 'invalid-layout', field: 'printForm' }
  const combinationIssue = pagedLayoutRequestCombinationIssue(request)
  if (combinationIssue !== null) return { kind: 'invalid-layout', field: combinationIssue }
  const manuscript = printForm === 'manuscript'
  const manuscriptLineSpacing = request.manuscriptLineSpacing ?? DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING
  if (!isPagedManuscriptLineSpacing(manuscriptLineSpacing)) return { kind: 'invalid-layout', field: 'manuscriptLineSpacing' }
  if (!isPagedManuscriptMargins(request.manuscriptMargins ?? DEFAULT_PAGED_MANUSCRIPT_MARGINS)) {
    return { kind: 'invalid-layout', field: 'manuscriptMargins' }
  }
  const marginPlacement = manuscript ? PAGED_MANUSCRIPT_MARGIN_PLACEMENT : request.marginPlacement ?? DEFAULT_PAGED_MARGIN_PLACEMENT
  if (!(PAGED_MARGIN_PLACEMENTS as readonly string[]).includes(marginPlacement)) return { kind: 'invalid-layout', field: 'marginPlacement' }
  const leading = request.leading ?? DEFAULT_PAGED_LEADING_RULE
  if (!(PAGED_LEADING_RULES as readonly string[]).includes(leading)) return { kind: 'invalid-layout', field: 'leading' }
  const composition = request.composition === 'default'
    ? defaultPagedComposition(request.paperSize, writingMode, request.orientation, printForm, manuscriptLineSpacing)
    : request.composition
  if (!isPagedComposition(composition)) return { kind: 'invalid-layout', field: 'composition' }
  if (request.fontSize !== 'auto' && !isPagedFontSizePt(request.fontSize)) return { kind: 'invalid-layout', field: 'fontSize' }
  const fillRatio = input.fillRatio ?? PAGED_DEFAULT_FILL_RATIO
  if (!(fillRatio > 0 && fillRatio <= 1)) return { kind: 'invalid-layout', field: 'fillRatio' }

  const sheet = pagedSheetSizePt(request.paperSize, request.orientation)
  const { lineAxisPt, blockAxisPt } = pagedAxisLengthsPt(sheet, writingMode)
  const leadingRatio = pagedLeadingRatio(request.rubySize, composition.charsPerLine, leading, manuscriptLineSpacing)
  // PV-2b-1: 余白 狭めは、文字の大きさが自動のときだけ効く（効くかどうかは 1 つの関数）。
  const manuscriptMargins = effectivePagedManuscriptMargins(request)
  const fontSizeAuto = request.fontSize === 'auto'
  const ratio = PAGED_MARGIN_RATIOS[marginPlacement]
  const furnitureStyle = input.furnitureStyle ?? DEFAULT_PAGED_FURNITURE_STYLE
  /** 文字の大きさ f の版面の長さと余白（今の計算の順のまま）。 */
  const geometryAt = (fontSizePt: number) => {
    const lineGapPt = leadingRatio * fontSizePt
    const columnGapPt = PAGED_COLUMN_GAP_CHARS * fontSizePt
    const columnLengthPt = composition.charsPerLine * fontSizePt
    const lineLengthPt = composition.columns * columnLengthPt + (composition.columns - 1) * columnGapPt
    const blockLengthPt = composition.linesPerColumn * fontSizePt + (composition.linesPerColumn - 1) * lineGapPt
    const lineRest = lineAxisPt - lineLengthPt
    const blockRest = blockAxisPt - blockLengthPt
    // 縦書き: 行の方向（紙の上下）が天地、行の並ぶ方向（紙の左右）がノドと小口。横書きは逆。
    const [headFoot, gutterFore] = writingMode === 'vertical-rl' ? [lineRest, blockRest] : [blockRest, lineRest]
    const [head, foot] = split(headFoot, ratio.head, ratio.foot)
    const [gutter, fore] = split(gutterFore, ratio.gutter, ratio.fore)
    const margins: PagedMargins = { head, foot, gutter, fore }
    return { lineGapPt, columnGapPt, columnLengthPt, lineLengthPt, blockLengthPt, margins }
  }
  /** 余白が下限以上で、ノンブル・柱の要る余白も足りるか（要る余白は 1 つの関数）。 */
  const fitsAt = (fontSizePt: number): boolean => {
    const { margins } = geometryAt(fontSizePt)
    if (!pagedMarginsFit(margins)) return false
    const required = pagedFurnitureRequirements({ fontSizePt, pageNumbers: input.pageNumbers, furniture: input.furniture, style: furnitureStyle })
    return [required.pageNumber, required.runningHead].every((entry) => entry === null || pagedFurnitureFits(margins[entry.side], entry.requiredPt))
  }
  const autoFontSizePt = (narrowMarginPt?: number): number => autoPagedFontSizePt({
    lineAxisPt,
    blockAxisPt,
    composition,
    leadingRatio,
    fillRatio,
    ...(narrowMarginPt === undefined ? {} : { narrowMarginPt }),
  })
  const fontSizePt = request.fontSize !== 'auto'
    ? request.fontSize
    : manuscriptMargins === 'narrow'
      ? narrowPagedFontSizePt({ standardPt: autoFontSizePt(), limitPt: autoFontSizePt(mmToPt(PAGED_NARROW_MARGIN_MM)), fits: fitsAt })
      : autoFontSizePt()
  const { lineGapPt, columnGapPt, columnLengthPt, lineLengthPt, blockLengthPt, margins } = geometryAt(fontSizePt)
  const { head, foot, gutter, fore } = margins
  const pageNumberFontSizePt = pagedFurnitureFontSizePt(fontSizePt, furnitureStyle.sizeRatio)
  const runningHeadFontSizePt = pageNumberFontSizePt

  const failure = (
    reason: 'margin' | 'page-number' | 'running-head',
    furnitureMarginMm: { side: PagedFurnitureSide; requiredMm: number } | null = null,
  ): PagedLayoutFailure => ({
    kind: 'layout-does-not-fit',
    reason,
    marginsMm: { head: ptToMm(head), foot: ptToMm(foot), gutter: ptToMm(gutter), fore: ptToMm(fore) },
    minimumMarginMm: PAGED_MIN_MARGIN_MM,
    furnitureMarginMm,
    fontSizePt,
    composition,
    ...(manuscript ? { printForm: 'manuscript' as const } : {}),
  })
  if (!pagedMarginsFit(margins)) return failure('margin')
  // ノンブル・柱は、置く余白で判定する（同じ余白に並ぶときも、その余白。ノンブルを先に見る）。要る余白は 1 つの関数。
  const required = pagedFurnitureRequirements({ fontSizePt, pageNumbers: input.pageNumbers, furniture: input.furniture, style: furnitureStyle })
  if (required.pageNumber && !pagedFurnitureFits(margins[required.pageNumber.side], required.pageNumber.requiredPt)) {
    return failure('page-number', { side: required.pageNumber.side, requiredMm: ptToMm(required.pageNumber.requiredPt) })
  }
  if (required.runningHead && !pagedFurnitureFits(margins[required.runningHead.side], required.runningHead.requiredPt)) {
    return failure('running-head', { side: required.runningHead.side, requiredMm: ptToMm(required.runningHead.requiredPt) })
  }

  return {
    kind: 'ok',
    layout: {
      paperSize: request.paperSize,
      orientation: request.orientation,
      writingMode,
      composition,
      fontSizeAuto,
      fontSizePt,
      rubySize: request.rubySize,
      marginPlacement,
      leading,
      leadingRatio,
      lineGapPt,
      lineHeight: 1 + leadingRatio,
      columnGapPt,
      sheetWidthPt: sheet.widthPt,
      sheetHeightPt: sheet.heightPt,
      lineLengthPt,
      blockLengthPt,
      columnLengthPt,
      margins,
      pageNumberFontSizePt,
      runningHeadFontSizePt,
      furnitureStyle,
      fillRatio,
      // 本の形では持たない（今の object と同じ）。
      ...(manuscript ? { manuscript: { lineSpacing: manuscriptLineSpacing, margins: manuscriptMargins } } : {}),
    },
  }
}

/**
 * 判型・書字方向の既定の版面（既定の組・自動の文字の大きさ・ルビ 50%・置き方 B）。既定の組はどれも収まる
 * （unit が固定する）ので、収まらなければ例外（起きない）。試験・見本の道具の補助。
 */
export function resolveDefaultPagedLayout(paperSize: PagedPaperSize, writingMode: ExportWritingMode, pageNumbers = true): PagedLayout {
  const result = resolvePagedLayout({ request: defaultPagedLayoutRequest(paperSize), writingMode, pageNumbers })
  if (result.kind !== 'ok') throw new Error('the default layout does not fit: ' + paperSize + ' ' + writingMode)
  return result.layout
}

// ─── 外から来た要求の検査（設定の正規化・IPC の検査・試験の入口・見本の道具）─────────────────

const REQUEST_KEYS = [
  'paperSize', 'orientation', 'composition', 'fontSize', 'rubySize', 'marginPlacement', 'leading',
  'printForm', 'manuscriptLineSpacing', 'manuscriptMargins',
] as const
const COMPOSITION_KEYS = ['columns', 'charsPerLine', 'linesPerColumn'] as const

/**
 * 外から来た値の、決めた key の data property だけを読む。plain object（`Object.prototype` か `null` を prototype に
 * 持つ、配列でない object）で、symbol の key・決めた key の外の key（`__proto__` を含む）・getter / setter の key を
 * 持たないときだけ、key → 値の表を返す。getter は呼ばない。
 */
function readOwnDataRecord(value: unknown, keys: readonly string[]): Map<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return null
  const record = new Map<string, unknown>()
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !keys.includes(key)) return null
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !('value' in descriptor)) return null
    record.set(key, descriptor.value)
  }
  return record
}

/**
 * 外から来た組（`{ columns, charsPerLine, linesPerColumn }`）を検査する。data property だけを持つ plain object で、
 * key がちょうど 3 つ、型と範囲が正しいときだけ、新しい object を返す（getter は呼ばない）。合わなければ `null`。
 * 設定の正規化（`externalExportOptionsDefaults.ts`）・IPC の検査・試験の入口が、この 1 つを使う。
 */
export function parsePagedComposition(value: unknown): PagedComposition | null {
  const record = readOwnDataRecord(value, COMPOSITION_KEYS)
  if (!record || record.size !== COMPOSITION_KEYS.length) return null
  const composition = {
    columns: record.get('columns'),
    charsPerLine: record.get('charsPerLine'),
    linesPerColumn: record.get('linesPerColumn'),
  }
  return isPagedComposition(composition)
    ? { columns: composition.columns, charsPerLine: composition.charsPerLine, linesPerColumn: composition.linesPerColumn }
    : null
}

/**
 * 外から来た値を検査する。決めた key の data property だけを持つ plain object で、型と範囲が正しいときだけ要求を返す
 * （`paperSize`・`orientation`・`composition`・`fontSize`・`rubySize` は必須）。合わなければ `null`。getter は呼ばない
 * （上の段も、`composition` の中も）。
 *
 * PV-2b-1: `printForm`・`manuscriptLineSpacing`・`manuscriptMargins` は省ける（持てば値を検査する）。組み合わせは
 * `pagedLayoutRequestCombinationIssue` の規則（原稿の形の項目は原稿の形だけ、見本だけの項目は本の形だけ）。返す要求は、
 * 持っていた key だけを持つ（省いた要求は今と同じ形）。
 */
export function parsePagedLayoutRequest(value: unknown): PagedLayoutRequest | null {
  const record = readOwnDataRecord(value, REQUEST_KEYS)
  if (!record) return null
  const paperSize = record.get('paperSize')
  const orientation = record.get('orientation')
  const rawComposition = record.get('composition')
  const fontSize = record.get('fontSize')
  const rubySize = record.get('rubySize')
  const marginPlacement = record.get('marginPlacement')
  const leading = record.get('leading')
  const printForm = record.get('printForm')
  const manuscriptLineSpacing = record.get('manuscriptLineSpacing')
  const manuscriptMargins = record.get('manuscriptMargins')
  if (!isPagedPaperSize(paperSize) || !isPagedOrientation(orientation) || !isPdfRubySize(rubySize)) return null
  if (fontSize !== 'auto' && !isPagedFontSizePt(fontSize)) return null
  const composition = rawComposition === 'default' ? 'default' : parsePagedComposition(rawComposition)
  if (composition === null) return null
  if (record.has('marginPlacement') && !(PAGED_MARGIN_PLACEMENTS as readonly unknown[]).includes(marginPlacement)) return null
  if (record.has('leading') && !(PAGED_LEADING_RULES as readonly unknown[]).includes(leading)) return null
  if (record.has('printForm') && !isPagedPrintForm(printForm)) return null
  if (record.has('manuscriptLineSpacing') && !isPagedManuscriptLineSpacing(manuscriptLineSpacing)) return null
  if (record.has('manuscriptMargins') && !isPagedManuscriptMargins(manuscriptMargins)) return null
  const request: PagedLayoutRequest = {
    paperSize,
    orientation,
    composition,
    fontSize: fontSize === 'auto' ? 'auto' : fontSize as number,
    rubySize,
    ...(record.has('marginPlacement') ? { marginPlacement: marginPlacement as PagedMarginPlacement } : {}),
    ...(record.has('leading') ? { leading: leading as PagedLeadingRule } : {}),
    ...(record.has('printForm') ? { printForm: printForm as PagedPrintForm } : {}),
    ...(record.has('manuscriptLineSpacing') ? { manuscriptLineSpacing: manuscriptLineSpacing as PagedManuscriptLineSpacing } : {}),
    ...(record.has('manuscriptMargins') ? { manuscriptMargins: manuscriptMargins as PagedManuscriptMargins } : {}),
  }
  return pagedLayoutRequestCombinationIssue(request) === null ? request : null
}
