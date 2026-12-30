/**
 * PUBLICATION-EXPORT-S6a-2a: 書き出しの設定の対話の、PDF の版面の項目の値の扱い（純粋。React・DOM・electron に依存しない）。
 *
 * - 版面の計算は、版面のモデル（`pagedLayout.ts` の `resolvePagedLayout`）だけで行う（式を写さない）。main の書き出しも
 *   同じ関数を使うので、対話の「計算の結果」と書き出した PDF の版面は同じ（書字方向は呼び出し側が main と同じ規則で渡す）。
 * - 組の選択: 判型・用紙の向き・書字方向の既定の組（`defaultPagedCompositions` の並び。横長は計算した組 1 つ。S6a-2b）と
 *   「指定する」。並びの最初を選ぶと `'default'`（書字方向・用紙の向きが変われば付いていく）、ほかは数字の組として
 *   保存する。判型を変えたら、組は既定に戻す。用紙の向きを変えたら、既定の組の並びから選んでいた組は既定に戻す
 *   （「指定する」の数字は残す。S6a-2b）。
 * - 版面の計算には、ノンブルの位置と柱（S6a-2b）も渡す（置く余白の条件。`pdfFurnitureSelection.ts`）。
 * - PV-2b-1: 印刷の形が原稿の形なら、要求に印刷の形・行間・余白を足し（`pagedPrintFormLayoutRequest`）、柱・ノンブルは原稿の
 *   形の値を写して渡す（`pagedLayoutFurnitureInput`）。書き出し・プレビューの main と同じ関数。既定の組の並びも、印刷の形と
 *   行間で決まる（原稿の形は 1 つ）。
 * - 収まらないときの文（どの余白が 8mm に足りないか、ノンブルを置く地の余白が足りないか）は、対話と結果の表示
 *   （`mapPdfExportResultToDisplay.ts`）で同じ関数を使う。
 * - PV-2b-1（作者の判断）: 原稿の形では、ノド・小口を左・右と呼ぶ（計算の結果の行と、収まらないときの文）。原稿の形の紙面は
 *   左のページの余白を 1 回だけ書く（`pagedMediaCss.ts`）ので、左 = 小口、右 = ノド（置き方 A で同じ値）。
 */
import {
  defaultPagedCompositions,
  isPagedFontSizePt,
  PAGED_FONT_SIZE_MAX_PT,
  PAGED_FONT_SIZE_MIN_PT,
  PAGED_FONT_SIZE_STEP_PT,
  PAGED_CHARS_PER_LINE_MAX,
  PAGED_CHARS_PER_LINE_MIN,
  PAGED_LINES_PER_COLUMN_MAX,
  PAGED_LINES_PER_COLUMN_MIN,
  ptToMm,
  resolvePagedLayout,
  type PagedComposition,
  type PagedLayoutFailure,
  type PagedLayoutRequest,
  type PagedLayoutResult,
  type PagedManuscriptLineSpacing,
  type PagedMargins,
  type PagedOrientation,
  type PagedPaperSize,
  type PagedPrintForm,
} from '../../editor-core/export/pagedLayout'
import { pagedLayoutFurnitureInput, pagedPrintFormLayoutRequest } from '../../editor-core/export/pagedManuscript'
import type { ExportWritingMode } from '../../editor-core/export/singleDocumentExportRequest'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import {
  pdfFurnitureFromSelection,
  pdfFurnitureStyleFromSelection,
  pdfManuscriptFurnitureFromSelection,
  type PdfFurnitureSelection,
  type PdfFurnitureStyleSelection,
  type PdfManuscriptFurnitureSelection,
} from './pdfFurnitureSelection'

type TextGetter = (key: UiTextKey) => string

/** 版面の計算に使う選択の項目（S6a-2b から、ノンブルの位置と柱を含む。PV-2b-1 から、印刷の形と原稿の形の 6 つを含む）。 */
export type PdfLayoutSelection = Pick<
  ExternalExportOptionsSelection,
  'pdfPaperSize' | 'pdfOrientation' | 'pdfComposition' | 'pdfFontSize' | 'pdfRubySize' | 'pdfPageNumbers'
  | 'pdfPrintForm' | 'pdfManuscriptLineSpacing' | 'pdfManuscriptMargins'
> & PdfFurnitureSelection & PdfFurnitureStyleSelection & PdfManuscriptFurnitureSelection

/**
 * 選択 → 版面の要求（main へ送る値と同じ。置き方・行間の決め方は既定）。PV-2b-1: 原稿の形は、印刷の形・行間・余白を足す
 * （写しは `pagedPrintFormLayoutRequest` の 1 つ。本の形は今と同じ要求）。
 */
export function pdfLayoutRequestFromSelection(selection: PdfLayoutSelection): PagedLayoutRequest {
  return pagedPrintFormLayoutRequest<PagedLayoutRequest>({
    paperSize: selection.pdfPaperSize,
    orientation: selection.pdfOrientation,
    composition: selection.pdfComposition,
    fontSize: selection.pdfFontSize,
    rubySize: selection.pdfRubySize,
  }, selection.pdfPrintForm, { lineSpacing: selection.pdfManuscriptLineSpacing, margins: selection.pdfManuscriptMargins })
}

/** PV-2b-1: 既定の組の並びを決める印刷の形と行間（本の形では行間は効かない）。 */
export type PdfCompositionForm = { printForm: PagedPrintForm; lineSpacing: PagedManuscriptLineSpacing }

/** 本の形（今の並び）。 */
export const PDF_BOOK_COMPOSITION_FORM: PdfCompositionForm = Object.freeze({ printForm: 'book', lineSpacing: 'standard' })

/** 選択 → 既定の組の並びを決める印刷の形と行間。 */
export function pdfCompositionFormOf(selection: Pick<ExternalExportOptionsSelection, 'pdfPrintForm' | 'pdfManuscriptLineSpacing'>): PdfCompositionForm {
  return { printForm: selection.pdfPrintForm, lineSpacing: selection.pdfManuscriptLineSpacing }
}

/** 計算の結果（版面のモデルの関数そのもの）。書字方向が分からなければ `null`（推測で埋めない）。 */
export function resolvePdfLayoutPreview(
  selection: PdfLayoutSelection,
  writingMode: ExportWritingMode | null | undefined,
): PagedLayoutResult | null {
  if (writingMode !== 'vertical-rl' && writingMode !== 'horizontal-tb') return null
  return resolvePagedLayout({
    request: pdfLayoutRequestFromSelection(selection),
    writingMode,
    pageNumbers: selection.pdfPageNumbers,
    // PV-2b-1: 原稿の形の柱・ノンブルは、置く余白が同じ本の形の値へ写す（書き出しの main と同じ関数）。
    furniture: pagedLayoutFurnitureInput({
      printForm: selection.pdfPrintForm,
      pageNumbers: selection.pdfPageNumbers,
      furniture: pdfFurnitureFromSelection(selection),
      manuscriptFurniture: pdfManuscriptFurnitureFromSelection(selection),
    }),
    // PV-2: 体裁（大きさ・本文との間・柱の左右の位置）。書き出しと同じ選択肢 → 体裁の関数（収まりの判定が書き出しと同じになる）。
    furnitureStyle: pdfFurnitureStyleFromSelection(selection),
  })
}

/** 確定のボタンを押せるか（計算できて、収まり、数字の欄に範囲の外の値が無い）。 */
export function isPdfLayoutConfirmable(preview: PagedLayoutResult | null, draftsValid: boolean): boolean {
  return preview !== null && preview.kind === 'ok' && draftsValid
}

// ─── 組の選択 ─────────────────────────────────────────────────────────────────────────

/** 組の選択の値（`<select>` の value）。`preset-<i>` は既定の組の並びの i 番目。 */
export const PDF_COMPOSITION_CUSTOM = 'custom'
export type PdfCompositionChoice = `preset-${number}` | typeof PDF_COMPOSITION_CUSTOM

export type PdfCompositionPreset = {
  choice: `preset-${number}`
  composition: PagedComposition
}

/**
 * 判型・書字方向・用紙の向きの既定の組の並び（並びの最初が既定。横長は計算した組 1 つ）。PV-2b-1: 原稿の形は、印刷の形と
 * 行間で決まる組 1 つ。
 */
export function pdfCompositionPresets(
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation = 'portrait',
  form: PdfCompositionForm = PDF_BOOK_COMPOSITION_FORM,
): PdfCompositionPreset[] {
  return defaultPagedCompositions(paperSize, writingMode, orientation, form.printForm, form.lineSpacing).map((composition, index) => ({
    choice: `preset-${index}` as const,
    composition: { ...composition },
  }))
}

export function samePagedComposition(a: PagedComposition, b: PagedComposition): boolean {
  return a.columns === b.columns && a.charsPerLine === b.charsPerLine && a.linesPerColumn === b.linesPerColumn
}

/** 実際に使う組（`'default'` は判型・書字方向・用紙の向きの既定）。 */
export function effectivePdfComposition(
  composition: 'default' | PagedComposition,
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation = 'portrait',
  form: PdfCompositionForm = PDF_BOOK_COMPOSITION_FORM,
): PagedComposition {
  return composition === 'default'
    ? { ...defaultPagedCompositions(paperSize, writingMode, orientation, form.printForm, form.lineSpacing)[0] }
    : { ...composition }
}

/**
 * 選択の組 → `<select>` の値。`'default'` は並びの最初。数字の組は、並びの 2 つ目以降と同じならそれ、ほかは
 * 「指定する」（並びの最初と同じ数字でも「指定する」。書字方向が変わっても付いていかない値なので）。
 */
export function pdfCompositionChoiceOf(
  composition: 'default' | PagedComposition,
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation = 'portrait',
  form: PdfCompositionForm = PDF_BOOK_COMPOSITION_FORM,
): PdfCompositionChoice {
  if (composition === 'default') return 'preset-0'
  const preset = pdfCompositionPresets(paperSize, writingMode, orientation, form)
    .slice(1)
    .find((candidate) => samePagedComposition(candidate.composition, composition))
  return preset ? preset.choice : PDF_COMPOSITION_CUSTOM
}

/**
 * `<select>` の値 → 選択の組。並びの最初は `'default'`、ほかの既定は数字の組（写し）。「指定する」は、今の実際の組
 * （数字）から始める。知らない値は `null`。
 */
export function pdfCompositionFromChoice(
  choice: string,
  current: 'default' | PagedComposition,
  paperSize: PagedPaperSize,
  writingMode: ExportWritingMode,
  orientation: PagedOrientation = 'portrait',
  form: PdfCompositionForm = PDF_BOOK_COMPOSITION_FORM,
): 'default' | PagedComposition | null {
  if (choice === PDF_COMPOSITION_CUSTOM) return effectivePdfComposition(current, paperSize, writingMode, orientation, form)
  const preset = pdfCompositionPresets(paperSize, writingMode, orientation, form).find((candidate) => candidate.choice === choice)
  if (!preset) return null
  return preset.choice === 'preset-0' ? 'default' : preset.composition
}

/** 判型を変えたときの変更（組は、その判型の既定に戻す）。 */
export function pdfPaperSizePatch(paperSize: PagedPaperSize): Pick<ExternalExportOptionsSelection, 'pdfPaperSize' | 'pdfComposition'> {
  return { pdfPaperSize: paperSize, pdfComposition: 'default' }
}

/**
 * S6a-2b: 用紙の向きを変えたときの変更。既定の組の並びから選んでいた組（`preset-…`）は、新しい向きの既定に戻す（並びが
 * 向きで変わるため）。「指定する」の数字は残す。
 */
export function pdfOrientationPatch(
  orientation: PagedOrientation,
  currentChoice: PdfCompositionChoice,
): Pick<ExternalExportOptionsSelection, 'pdfOrientation'> & Partial<Pick<ExternalExportOptionsSelection, 'pdfComposition'>> {
  return currentChoice === PDF_COMPOSITION_CUSTOM ? { pdfOrientation: orientation } : { pdfOrientation: orientation, pdfComposition: 'default' }
}

/**
 * PV-2b-1: 印刷の形を変えたときの変更。既定の組の並びから選んでいた組（`preset-…`）は、新しい形の既定に戻す（並びが形で
 * 変わるため。用紙の向きと同じ考え方）。「指定する」の数字は残す。原稿の形の行間を変えたときも同じ（並びが行間で変わる）。
 */
export function pdfPrintFormPatch(
  printForm: PagedPrintForm,
  currentChoice: PdfCompositionChoice,
): Pick<ExternalExportOptionsSelection, 'pdfPrintForm'> & Partial<Pick<ExternalExportOptionsSelection, 'pdfComposition'>> {
  return currentChoice === PDF_COMPOSITION_CUSTOM ? { pdfPrintForm: printForm } : { pdfPrintForm: printForm, pdfComposition: 'default' }
}

/** PV-2b-1: 原稿の形の行間を変えたときの変更（`pdfPrintFormPatch` と同じ規則）。 */
export function pdfManuscriptLineSpacingPatch(
  lineSpacing: PagedManuscriptLineSpacing,
  currentChoice: PdfCompositionChoice,
): Pick<ExternalExportOptionsSelection, 'pdfManuscriptLineSpacing'> & Partial<Pick<ExternalExportOptionsSelection, 'pdfComposition'>> {
  return currentChoice === PDF_COMPOSITION_CUSTOM
    ? { pdfManuscriptLineSpacing: lineSpacing }
    : { pdfManuscriptLineSpacing: lineSpacing, pdfComposition: 'default' }
}

// ─── 数字の欄 ─────────────────────────────────────────────────────────────────────────

export const PDF_CHARS_PER_LINE_RANGE = { min: PAGED_CHARS_PER_LINE_MIN, max: PAGED_CHARS_PER_LINE_MAX } as const
export const PDF_LINES_PER_COLUMN_RANGE = { min: PAGED_LINES_PER_COLUMN_MIN, max: PAGED_LINES_PER_COLUMN_MAX } as const

/** 整数の欄（半角の数字だけ。範囲の中）。合わなければ `null`。 */
export function parsePdfIntegerDraft(text: string, range: { min: number; max: number }): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,3}$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= range.min && value <= range.max ? value : null
}

/** 文字の大きさの欄（pt。範囲の中で 0.25pt 単位。判定は版面のモデルの関数）。合わなければ `null`。 */
export function parsePdfFontSizeDraft(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(trimmed)) return null
  const value = Number(trimmed)
  return isPagedFontSizePt(value) ? value : null
}

/** 文字の大きさを「指定する」にしたときの、計算の結果が無いときの値（pt）。 */
const FALLBACK_CUSTOM_FONT_SIZE_PT = 9

/**
 * SMALL-FIXES3: 文字の大きさを「自動」から「指定する」へ切り替えたときの、最初の値（pt）。今の計算の結果から始める。
 * 自動の計算は下限より小さい値も出す（字数・行数を詰めた組。例: A4 横長・2 段・48 字 × 39 行は 4.75pt）ので、数字で
 * 指定できる範囲（5〜40pt・0.25pt 単位）へ寄せる。寄せた大きさで紙に収まらないときは、「収まらない」の知らせになる。
 */
export function pdfCustomFontSizeStart(preview: PagedLayoutResult | null): number {
  const computed = preview?.kind === 'ok'
    ? preview.layout.fontSizePt
    : preview?.kind === 'layout-does-not-fit' ? preview.fontSizePt : null
  if (computed === null || !Number.isFinite(computed)) return FALLBACK_CUSTOM_FONT_SIZE_PT
  const stepped = Math.round(computed / PAGED_FONT_SIZE_STEP_PT) * PAGED_FONT_SIZE_STEP_PT
  return Math.min(PAGED_FONT_SIZE_MAX_PT, Math.max(PAGED_FONT_SIZE_MIN_PT, stepped))
}

// ─── 表示の値 ─────────────────────────────────────────────────────────────────────────

function fill(template: string, values: Record<string, string | number>): string {
  let text = template
  for (const [key, value] of Object.entries(values)) text = text.split('{' + key + '}').join(String(value))
  return text
}

/** pt を、末尾の 0 を除いて小数 2 けたまで（8.25 → "8.25"、6.375 → "6.38"、9 → "9"）。 */
export function formatPdfPt(pt: number): string {
  return String(Math.round(pt * 100) / 100)
}

/** mm を小数 1 けた（参考の表示）。 */
export function formatPdfMm(mm: number): string {
  return (Math.round(mm * 10) / 10).toFixed(1)
}

const SIDE_KEYS: Record<keyof PagedMargins, UiTextKey> = {
  head: 'export.pdfOptionsLayoutSideHead',
  foot: 'export.pdfOptionsLayoutSideFoot',
  gutter: 'export.pdfOptionsLayoutSideGutter',
  fore: 'export.pdfOptionsLayoutSideFore',
}

/** PV-2b-1: 原稿の形の呼び方（左 = 小口、右 = ノド。`pagedMediaCss.ts` の原稿の形の `@page` と同じ対応）。 */
const MANUSCRIPT_SIDE_KEYS: Record<keyof PagedMargins, UiTextKey> = {
  head: 'export.pdfOptionsLayoutSideHead',
  foot: 'export.pdfOptionsLayoutSideFoot',
  gutter: 'export.pdfOptionsLayoutSideRight',
  fore: 'export.pdfOptionsLayoutSideLeft',
}

const SIDES: readonly (keyof PagedMargins)[] = ['head', 'foot', 'gutter', 'fore']
/** PV-2b-1: 原稿の形の並び（天・地・左・右）。 */
const MANUSCRIPT_SIDES: readonly (keyof PagedMargins)[] = ['head', 'foot', 'fore', 'gutter']

/** 収まらないときの値（対話の知らせと、main から来た結果の表示で共通）。 */
export type PdfLayoutDoesNotFit = Pick<
  Extract<PagedLayoutFailure, { kind: 'layout-does-not-fit' }>,
  'reason' | 'marginsMm' | 'minimumMarginMm' | 'furnitureMarginMm' | 'printForm'
>

/** 余白の呼び方の文言（原稿の形では左・右）。 */
function sideKey(side: keyof PagedMargins, printForm: PdfLayoutDoesNotFit['printForm']): UiTextKey {
  return (printForm === 'manuscript' ? MANUSCRIPT_SIDE_KEYS : SIDE_KEYS)[side]
}

/** 下限に足りない余白（天・地・ノド・小口の順。原稿の形は天・地・左・右の順）。 */
export function pdfMarginsBelowMinimum(failure: PdfLayoutDoesNotFit): { side: keyof PagedMargins; marginMm: number }[] {
  return (failure.printForm === 'manuscript' ? MANUSCRIPT_SIDES : SIDES)
    .filter((side) => failure.marginsMm[side] < failure.minimumMarginMm - 1e-9)
    .map((side) => ({ side, marginMm: failure.marginsMm[side] }))
}

/**
 * 収まらないときの 1 文（字数・行数・文字の大きさを減らすよう促す）。4 つの形:
 * - 余白のどれかが 0 未満（版面が紙より大きい）: 余白の数字を出さない（負の mm は意味が伝わらない）。
 * - 0 以上で下限（8mm）未満の余白がある: どの余白が何 mm か。
 * - ノンブルを置く余白（地か天）が足りない: その余白と、ノンブルに要る余白。
 * - 柱を置く余白（天・地・小口。S6a-2b）が足りない: その余白と、柱に要る余白。
 */
export function describePdfLayoutDoesNotFit(failure: PdfLayoutDoesNotFit, t: TextGetter): string {
  if (SIDES.some((side) => failure.marginsMm[side] < 0)) return t('export.pdfOptionsLayoutNotFitTooLarge')
  if ((failure.reason === 'page-number' || failure.reason === 'running-head') && failure.furnitureMarginMm) {
    const { side, requiredMm } = failure.furnitureMarginMm
    return fill(t(failure.reason === 'page-number' ? 'export.pdfOptionsLayoutNotFitPageNumber' : 'export.pdfOptionsLayoutNotFitRunningHead'), {
      side: t(sideKey(side, failure.printForm)),
      margin: formatPdfMm(failure.marginsMm[side]),
      required: formatPdfMm(requiredMm),
    })
  }
  const sides = pdfMarginsBelowMinimum(failure)
    .map(({ side, marginMm }) => fill(t('export.pdfOptionsLayoutSide'), { side: t(sideKey(side, failure.printForm)), margin: formatPdfMm(marginMm) }))
    .join(t('export.pdfOptionsLayoutSideSeparator'))
  return fill(t('export.pdfOptionsLayoutNotFitMargin'), { sides, minimum: failure.minimumMarginMm })
}

/** 計算の結果の行（文字の大きさ・行間・余白（参考））。 */
export function describePdfLayoutResult(
  layout: Extract<PagedLayoutResult, { kind: 'ok' }>['layout'],
  t: TextGetter,
): { fontSize: string; leading: string; margins: string } {
  const mm = (pt: number) => formatPdfMm(ptToMm(pt))
  return {
    fontSize: fill(t(layout.fontSizeAuto ? 'export.pdfOptionsLayoutResultFontSizeAuto' : 'export.pdfOptionsLayoutResultFontSize'), {
      size: formatPdfPt(layout.fontSizePt),
    }),
    leading: fill(t('export.pdfOptionsLayoutResultLeading'), { gap: formatPdfPt(layout.lineGapPt), ratio: String(layout.leadingRatio) }),
    // PV-2b-1: 原稿の形は左（小口）・右（ノド）。
    margins: layout.manuscript !== undefined
      ? fill(t('export.pdfOptionsLayoutResultMarginsManuscript'), {
          head: mm(layout.margins.head),
          foot: mm(layout.margins.foot),
          left: mm(layout.margins.fore),
          right: mm(layout.margins.gutter),
        })
      : fill(t('export.pdfOptionsLayoutResultMargins'), {
          head: mm(layout.margins.head),
          foot: mm(layout.margins.foot),
          gutter: mm(layout.margins.gutter),
          fore: mm(layout.margins.fore),
        }),
  }
}

/** 組の選択肢の文（並びが 1 つなら「既定（…）」、2 つ以上なら「1 段（…）」「2 段（…）」）。 */
export function describePdfCompositionPreset(preset: PdfCompositionPreset, presetCount: number, t: TextGetter): string {
  const { composition } = preset
  const size = fill(t(composition.columns === 2 ? 'export.pdfOptionsCompositionSizeTwoColumns' : 'export.pdfOptionsCompositionSize'), {
    chars: composition.charsPerLine,
    lines: composition.linesPerColumn,
  })
  const key: UiTextKey = presetCount === 1
    ? 'export.pdfOptionsCompositionDefault'
    : composition.columns === 2 ? 'export.pdfOptionsCompositionTwoColumns' : 'export.pdfOptionsCompositionOneColumn'
  return fill(t(key), { size })
}
