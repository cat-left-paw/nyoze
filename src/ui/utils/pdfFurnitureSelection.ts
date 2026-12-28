/**
 * PUBLICATION-EXPORT-S6a-2b: 書き出しの設定の対話の、PDF の柱・ノンブルの位置・奇数ページ起こしの値の扱い（純粋。
 * React・DOM・electron に依存しない）。プレビュー画面（PV）も、同じ関数と同じ部品を使い回す。
 *
 * - 選択（`ExternalExportOptionsSelection` の `pdf…` の 5 つ）↔ 版面のモデル・main へ送る値（`PagedFurniture`）。
 * - 欄が効くか: ノンブルの位置はノンブルを出すときだけ、偶数・奇数ページの柱は柱の位置が「なし」でないときだけ。
 * - 選択肢の並びと文言の key。
 * - PV-2b-1: 原稿の形の柱・ノンブルの 3 つ（`pdfManuscript…`）↔ 版面のモデル・紙面の CSS へ渡す値（`PagedManuscriptFurniture`）。
 */
import {
  DEFAULT_PAGED_RUNNING_HEAD_ALIGN_CHOICE,
  effectivePagedRunningHeadAlign,
  isDefaultPagedFurnitureStyleChoice,
  pagedFurnitureStyleFromChoice,
  PAGED_FURNITURE_GAP_CHOICES,
  PAGED_FURNITURE_SIZE_CHOICES,
  PAGED_RUNNING_HEAD_ALIGN_CHOICES,
  type PagedFurnitureGapChoice,
  type PagedFurnitureSizeChoice,
  type PagedFurnitureStyleChoice,
  type PagedRunningHeadAlignChoice,
} from '../../editor-core/export/pagedFurnitureStyleChoice'
import type { PagedFurnitureStyle } from '../../editor-core/export/pagedLayout'
import {
  hasRunningHead,
  PAGED_PAGE_NUMBER_POSITIONS,
  PAGED_RUNNING_HEAD_CONTENTS,
  PAGED_RUNNING_HEAD_POSITIONS,
  type PagedFurniture,
  type PagedPageNumberPosition,
  type PagedRunningHeadContent,
  type PagedRunningHeadPosition,
} from '../../editor-core/export/pagedFurniture'
import {
  effectivePagedManuscriptRunningHeadPosition,
  PAGED_MANUSCRIPT_PAGE_NUMBER_POSITIONS,
  pagedManuscriptPosition,
  PAGED_MANUSCRIPT_RUNNING_HEAD_CONTENTS,
  PAGED_MANUSCRIPT_RUNNING_HEAD_POSITIONS,
  type PagedManuscriptFurniture,
  type PagedManuscriptPageNumberPosition,
  type PagedManuscriptRunningHeadContent,
  type PagedManuscriptRunningHeadPosition,
} from '../../editor-core/export/pagedManuscript'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { UiTextKey } from '../i18n/uiTextRegistry'

/** 柱・ノンブルの位置・奇数ページ起こし・章の始まりのページの柱（PV-2b-5）の選択の項目。 */
export type PdfFurnitureSelection = Pick<
  ExternalExportOptionsSelection,
  'pdfPageNumbers' | 'pdfPageNumberPosition' | 'pdfRunningHeadPosition' | 'pdfRunningHeadEven' | 'pdfRunningHeadOdd' | 'pdfOddPageStart'
  | 'pdfRunningHeadOnChapterStart'
>

/** 選択 → 版面のモデル・main へ送る値。 */
export function pdfFurnitureFromSelection(selection: PdfFurnitureSelection): PagedFurniture {
  return {
    pageNumberPosition: selection.pdfPageNumberPosition,
    runningHeadPosition: selection.pdfRunningHeadPosition,
    runningHeadEven: selection.pdfRunningHeadEven,
    runningHeadOdd: selection.pdfRunningHeadOdd,
    oddPageStart: selection.pdfOddPageStart,
    runningHeadOnChapterStart: selection.pdfRunningHeadOnChapterStart,
  }
}

/** PV-2b-1: 原稿の形の柱・ノンブルの 4 つの選択（PV-2b-5 で章の始まりのページの柱を足した）。 */
export type PdfManuscriptFurnitureSelection = Pick<
  ExternalExportOptionsSelection,
  'pdfManuscriptPageNumberPosition' | 'pdfManuscriptRunningHeadPosition' | 'pdfManuscriptRunningHeadContent'
  | 'pdfManuscriptRunningHeadOnChapterStart'
>

/** PV-2b-1: 選択 → 原稿の形の柱・ノンブル（版面のモデル・紙面の CSS へ渡す値）。 */
export function pdfManuscriptFurnitureFromSelection(selection: PdfManuscriptFurnitureSelection): PagedManuscriptFurniture {
  return {
    pageNumberPosition: selection.pdfManuscriptPageNumberPosition,
    runningHeadPosition: selection.pdfManuscriptRunningHeadPosition,
    runningHeadContent: selection.pdfManuscriptRunningHeadContent,
    runningHeadOnChapterStart: selection.pdfManuscriptRunningHeadOnChapterStart,
  }
}

/**
 * PV-2b-1: 原稿の形の柱が効く位置（柱が地で、ノンブルを出して地の中央に置くときは天。紙面の CSS と同じ関数）。
 */
export function pdfManuscriptEffectiveRunningHeadPosition(
  selection: PdfManuscriptFurnitureSelection & Pick<ExternalExportOptionsSelection, 'pdfPageNumbers'>,
): PagedManuscriptRunningHeadPosition {
  return effectivePagedManuscriptRunningHeadPosition(pdfManuscriptFurnitureFromSelection(selection), selection.pdfPageNumbers)
}

/**
 * PV-2b-1: 原稿の形の欄が効くか（効かない欄は無効にし、値は残す）。ノンブルの位置はノンブルを出すときだけ、柱の中身は柱の
 * 位置が「なし」でないときだけ、大きさ・本文との間は柱かノンブルのどちらかを出すときだけ。
 */
export function pdfManuscriptFieldsEnabled(
  selection: PdfManuscriptFurnitureSelection & Pick<ExternalExportOptionsSelection, 'pdfPageNumbers'>,
): { pageNumberPosition: boolean; runningHeadContent: boolean; sizeAndGap: boolean } {
  const head = pdfManuscriptEffectiveRunningHeadPosition(selection) !== 'none'
  return {
    pageNumberPosition: selection.pdfPageNumbers,
    runningHeadContent: head,
    sizeAndGap: selection.pdfPageNumbers || head,
  }
}

/**
 * PV-2: 柱・ノンブルの体裁の 3 つの選択（`pdfFurnitureSize`・`pdfFurnitureGap`・`pdfRunningHeadAlign`）。
 * 選択肢 → 版面のモデルの体裁の写しは `pagedFurnitureStyleChoice.ts` だけ（ここは選択の項目を渡すだけ）。
 */
export type PdfFurnitureStyleSelection = Pick<ExternalExportOptionsSelection, 'pdfFurnitureSize' | 'pdfFurnitureGap' | 'pdfRunningHeadAlign'>

/** 選択 → 体裁の 3 つの選択肢。 */
export function pdfFurnitureStyleChoiceFromSelection(selection: PdfFurnitureStyleSelection): PagedFurnitureStyleChoice {
  return { size: selection.pdfFurnitureSize, gap: selection.pdfFurnitureGap, align: selection.pdfRunningHeadAlign }
}

/** 選択 → 版面のモデルの体裁（収まりの判定・書き出し・プレビューが同じ関数を通る）。 */
export function pdfFurnitureStyleFromSelection(selection: PdfFurnitureStyleSelection): PagedFurnitureStyle {
  return pagedFurnitureStyleFromChoice(pdfFurnitureStyleChoiceFromSelection(selection))
}

/** 選択 → main へ送る体裁の 3 つの値（`PdfExportOptions` の key）。 */
export function pdfFurnitureStyleOptionsFromSelection(selection: PdfFurnitureStyleSelection): {
  furnitureSize: PagedFurnitureSizeChoice
  furnitureGap: PagedFurnitureGapChoice
  runningHeadAlign: PagedRunningHeadAlignChoice
} {
  return { furnitureSize: selection.pdfFurnitureSize, furnitureGap: selection.pdfFurnitureGap, runningHeadAlign: selection.pdfRunningHeadAlign }
}

/** 3 つとも既定か（既定のままなら、対話の読むだけの 1 行・要約の追加は出さない）。 */
export function isDefaultPdfFurnitureStyle(selection: PdfFurnitureStyleSelection): boolean {
  return isDefaultPagedFurnitureStyleChoice(pdfFurnitureStyleChoiceFromSelection(selection))
}

/**
 * PV-2b-1: 原稿の形の体裁が既定か（大きさ・本文との間だけを見る。左右の位置は原稿の形では効かない。値は保つ）。
 */
export function isDefaultPdfManuscriptFurnitureStyle(selection: PdfFurnitureStyleSelection): boolean {
  return isDefaultPagedFurnitureStyleChoice({ ...pdfFurnitureStyleChoiceFromSelection(selection), align: DEFAULT_PAGED_RUNNING_HEAD_ALIGN_CHOICE })
}

/**
 * PV-2: 体裁の欄が効くか（効かない欄は、画面で無効にし、値は残す）。大きさ・本文との間は、柱かノンブルのどちらかを出すとき
 * だけ。左右の位置は、中央が効くとき（`effectivePagedRunningHeadAlign` が、中央を選んだ場合に中央を返す。紙面の CSS と同じ関数）
 * だけ。
 */
export function pdfFurnitureStyleFieldsEnabled(selection: PdfFurnitureSelection): { sizeAndGap: boolean; runningHeadAlign: boolean } {
  const furniture = pdfFurnitureFromSelection(selection)
  return {
    sizeAndGap: selection.pdfPageNumbers || hasRunningHead(furniture),
    runningHeadAlign: effectivePagedRunningHeadAlign(furniture, selection.pdfPageNumbers, 'center') === 'center',
  }
}

/**
 * PV-2b-5: 本の形の「章の始まりのページにも柱を出す」が効くか（柱を出すときだけ。効かないときは押せない形にし、値は残す）。
 * 柱を出すかは、位置が「なし」でなく、偶数・奇数のどちらかに中身があるとき（紙面の CSS と同じ `hasRunningHead`）。
 */
export function pdfRunningHeadOnChapterStartEnabled(selection: PdfFurnitureSelection): boolean {
  return hasRunningHead(pdfFurnitureFromSelection(selection))
}

/**
 * PV-2b-5: 原稿の形の「章の始まりのページにも柱を出す」が効くか（柱の効く位置が「なし」でないとき。紙面の CSS と同じ
 * `effectivePagedManuscriptRunningHeadPosition`。柱の中身の欄と同じ条件）。
 */
export function pdfManuscriptRunningHeadOnChapterStartEnabled(
  selection: PdfManuscriptFurnitureSelection & Pick<ExternalExportOptionsSelection, 'pdfPageNumbers'>,
): boolean {
  return pdfManuscriptEffectiveRunningHeadPosition(selection) !== 'none'
}

/** 欄が効くか（効かない欄は、画面で無効にする。値は残す）。 */
export function pdfFurnitureFieldsEnabled(selection: PdfFurnitureSelection): { pageNumberPosition: boolean; runningHeadContents: boolean } {
  return {
    pageNumberPosition: selection.pdfPageNumbers,
    runningHeadContents: selection.pdfRunningHeadPosition !== 'none',
  }
}

export const PDF_PAGE_NUMBER_POSITION_OPTIONS: readonly (readonly [PagedPageNumberPosition, UiTextKey])[] = [
  ['bottom-center', 'export.pdfOptionsPageNumberPositionBottomCenter'],
  ['bottom-fore-edge', 'export.pdfOptionsPageNumberPositionBottomForeEdge'],
  ['top-fore-edge', 'export.pdfOptionsPageNumberPositionTopForeEdge'],
]

export const PDF_RUNNING_HEAD_POSITION_OPTIONS: readonly (readonly [PagedRunningHeadPosition, UiTextKey])[] = [
  ['none', 'export.pdfOptionsRunningHeadPositionNone'],
  ['top', 'export.pdfOptionsRunningHeadPositionTop'],
  ['bottom', 'export.pdfOptionsRunningHeadPositionBottom'],
  ['fore-edge', 'export.pdfOptionsRunningHeadPositionForeEdge'],
]

export const PDF_RUNNING_HEAD_CONTENT_OPTIONS: readonly (readonly [PagedRunningHeadContent, UiTextKey])[] = [
  ['book-title', 'export.pdfOptionsRunningHeadContentBookTitle'],
  ['chapter-title', 'export.pdfOptionsRunningHeadContentChapterTitle'],
  ['none', 'export.pdfOptionsRunningHeadContentNone'],
]

const MANUSCRIPT_POSITION_KEYS = {
  'top-left': 'exportPreview.manuscriptPageNumberTopLeft',
  'top-center': 'exportPreview.manuscriptPageNumberTopCenter',
  'top-right': 'exportPreview.manuscriptPageNumberTopRight',
  'bottom-left': 'exportPreview.manuscriptPageNumberBottomLeft',
  'bottom-center': 'exportPreview.manuscriptPageNumberBottomCenter',
  'bottom-right': 'exportPreview.manuscriptPageNumberBottomRight',
} as const satisfies Record<PagedManuscriptPageNumberPosition, UiTextKey>

export function pdfManuscriptPositionKey(position: PagedManuscriptPageNumberPosition | PagedManuscriptRunningHeadPosition): UiTextKey {
  const slot = pagedManuscriptPosition(position)
  return slot ? MANUSCRIPT_POSITION_KEYS[`${slot.margin}-${slot.column}`] : 'export.pdfOptionsRunningHeadPositionNone'
}

/** 両方の欄で紙の上の位置と同じ順に並べる。柱は先頭に「なし」を置く。 */
export const PDF_MANUSCRIPT_PAGE_NUMBER_POSITION_OPTIONS = (
  ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'] as const
).map((position): readonly [PagedManuscriptPageNumberPosition, UiTextKey] => [position, pdfManuscriptPositionKey(position)])

export const PDF_MANUSCRIPT_RUNNING_HEAD_POSITION_OPTIONS = (
  ['none', 'top-left', 'top', 'top-right', 'bottom-left', 'bottom', 'bottom-right'] as const
).map((position): readonly [PagedManuscriptRunningHeadPosition, UiTextKey] => [position, pdfManuscriptPositionKey(position)])

/** PV-2b-1: 原稿の形の柱の中身（どのページも同じ）。 */
export const PDF_MANUSCRIPT_RUNNING_HEAD_CONTENT_OPTIONS: readonly (readonly [PagedManuscriptRunningHeadContent, UiTextKey])[] = [
  ['book-title', 'exportPreview.manuscriptRunningHeadBookTitle'],
  ['chapter-title', 'exportPreview.manuscriptRunningHeadChapterTitle'],
]

export const PDF_FURNITURE_SIZE_OPTIONS: readonly (readonly [PagedFurnitureSizeChoice, UiTextKey])[] = [
  ['small', 'exportPreview.furnitureSizeSmall'],
  ['standard', 'exportPreview.furnitureSizeStandard'],
  ['large', 'exportPreview.furnitureSizeLarge'],
]

export const PDF_FURNITURE_GAP_OPTIONS: readonly (readonly [PagedFurnitureGapChoice, UiTextKey])[] = [
  ['narrow', 'exportPreview.furnitureGapNarrow'],
  ['standard', 'exportPreview.furnitureGapStandard'],
  ['wide', 'exportPreview.furnitureGapWide'],
]

export const PDF_RUNNING_HEAD_ALIGN_OPTIONS: readonly (readonly [PagedRunningHeadAlignChoice, UiTextKey])[] = [
  ['outer', 'exportPreview.runningHeadAlignOuter'],
  ['center', 'exportPreview.runningHeadAlignCenter'],
]

// 並びは、モデルの並びと同じ（選択肢を足し忘れない）。
if (PDF_PAGE_NUMBER_POSITION_OPTIONS.map(([value]) => value).join() !== PAGED_PAGE_NUMBER_POSITIONS.join() ||
    PDF_RUNNING_HEAD_POSITION_OPTIONS.map(([value]) => value).join() !== PAGED_RUNNING_HEAD_POSITIONS.join() ||
    PDF_RUNNING_HEAD_CONTENT_OPTIONS.map(([value]) => value).join() !== PAGED_RUNNING_HEAD_CONTENTS.join() ||
    PDF_FURNITURE_SIZE_OPTIONS.map(([value]) => value).join() !== PAGED_FURNITURE_SIZE_CHOICES.join() ||
    PDF_FURNITURE_GAP_OPTIONS.map(([value]) => value).join() !== PAGED_FURNITURE_GAP_CHOICES.join() ||
    PDF_RUNNING_HEAD_ALIGN_OPTIONS.map(([value]) => value).join() !== PAGED_RUNNING_HEAD_ALIGN_CHOICES.join() ||
    PDF_MANUSCRIPT_PAGE_NUMBER_POSITION_OPTIONS.map(([value]) => value).join() !== PAGED_MANUSCRIPT_PAGE_NUMBER_POSITIONS.join() ||
    PDF_MANUSCRIPT_RUNNING_HEAD_POSITION_OPTIONS.map(([value]) => value).join() !== PAGED_MANUSCRIPT_RUNNING_HEAD_POSITIONS.join() ||
    PDF_MANUSCRIPT_RUNNING_HEAD_CONTENT_OPTIONS.map(([value]) => value).join() !== PAGED_MANUSCRIPT_RUNNING_HEAD_CONTENTS.join()) {
  throw new Error('pdfFurnitureSelection: the options differ from the model')
}
