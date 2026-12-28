/**
 * PUBLICATION-EXPORT-PV-2: PDF の柱・ノンブルの体裁の 3 つの選択肢（純粋）。
 *
 * - 大きさ（小さめ・標準・大きめ = 本文の 7 割・8 割・9 割）、本文との間（狭い・標準・広い = 本文の字 1 字・1.5 字・2 字）、
 *   柱の左右の位置（小口寄り・中央）。選択肢 → 版面のモデルの体裁（`PagedFurnitureStyle`）の写しはここだけ（設定の正規化・
 *   main の検査・書き出し・プレビュー・renderer の収まりの判定が同じ関数を使う。第二の定義を書かない）。
 *   `besideGapChars`（柱とノンブルを並べたときの間）は今の値のまま設定にしない。
 * - 既定の選択肢は、今の紙面（`DEFAULT_PAGED_FURNITURE_STYLE`）と同じ体裁になる（試験で固定する）。
 * - 中央が効く条件（`effectivePagedRunningHeadAlign`）も 1 か所。紙面の CSS（`pagedFurnitureCss.ts`）と右の欄の「左右の位置」の
 *   効く・効かないが、この関数を使う。
 */
import { hasRunningHead, type PagedFurniture } from './pagedFurniture'
import { DEFAULT_PAGED_FURNITURE_STYLE, type PagedFurnitureStyle } from './pagedLayout'

export type PagedFurnitureSizeChoice = 'small' | 'standard' | 'large'
export type PagedFurnitureGapChoice = 'narrow' | 'standard' | 'wide'
export type PagedRunningHeadAlignChoice = 'outer' | 'center'

export const PAGED_FURNITURE_SIZE_CHOICES: readonly PagedFurnitureSizeChoice[] = ['small', 'standard', 'large']
export const PAGED_FURNITURE_GAP_CHOICES: readonly PagedFurnitureGapChoice[] = ['narrow', 'standard', 'wide']
export const PAGED_RUNNING_HEAD_ALIGN_CHOICES: readonly PagedRunningHeadAlignChoice[] = ['outer', 'center']

export const DEFAULT_PAGED_FURNITURE_SIZE_CHOICE: PagedFurnitureSizeChoice = 'standard'
export const DEFAULT_PAGED_FURNITURE_GAP_CHOICE: PagedFurnitureGapChoice = 'standard'
export const DEFAULT_PAGED_RUNNING_HEAD_ALIGN_CHOICE: PagedRunningHeadAlignChoice = 'outer'

/** 選択肢 → 本文に対する比（大きさ）・本文の字の数（間）。 */
export const PAGED_FURNITURE_SIZE_RATIOS: Readonly<Record<PagedFurnitureSizeChoice, number>> = { small: 0.7, standard: 0.8, large: 0.9 }
export const PAGED_FURNITURE_GAP_BODY_CHARS: Readonly<Record<PagedFurnitureGapChoice, number>> = { narrow: 1, standard: 1.5, wide: 2 }

export function isPagedFurnitureSizeChoice(value: unknown): value is PagedFurnitureSizeChoice {
  return typeof value === 'string' && (PAGED_FURNITURE_SIZE_CHOICES as readonly string[]).includes(value)
}

export function isPagedFurnitureGapChoice(value: unknown): value is PagedFurnitureGapChoice {
  return typeof value === 'string' && (PAGED_FURNITURE_GAP_CHOICES as readonly string[]).includes(value)
}

export function isPagedRunningHeadAlignChoice(value: unknown): value is PagedRunningHeadAlignChoice {
  return typeof value === 'string' && (PAGED_RUNNING_HEAD_ALIGN_CHOICES as readonly string[]).includes(value)
}

/** 設定の 3 つの選択肢。 */
export type PagedFurnitureStyleChoice = {
  size: PagedFurnitureSizeChoice
  gap: PagedFurnitureGapChoice
  align: PagedRunningHeadAlignChoice
}

export const DEFAULT_PAGED_FURNITURE_STYLE_CHOICE: Readonly<PagedFurnitureStyleChoice> = Object.freeze({
  size: DEFAULT_PAGED_FURNITURE_SIZE_CHOICE,
  gap: DEFAULT_PAGED_FURNITURE_GAP_CHOICE,
  align: DEFAULT_PAGED_RUNNING_HEAD_ALIGN_CHOICE,
})

/** 選択肢 → 版面のモデルの体裁（新しい object）。`besideGapChars` は今の値のまま。 */
export function pagedFurnitureStyleFromChoice(choice: PagedFurnitureStyleChoice): PagedFurnitureStyle {
  return {
    sizeRatio: PAGED_FURNITURE_SIZE_RATIOS[choice.size],
    gapBodyChars: PAGED_FURNITURE_GAP_BODY_CHARS[choice.gap],
    besideGapChars: DEFAULT_PAGED_FURNITURE_STYLE.besideGapChars,
    runningHeadAlign: choice.align,
  }
}

/** 3 つとも既定の選択肢か（対話の読むだけの 1 行・分類の要約が、既定のままなら何も足さないための判定）。 */
export function isDefaultPagedFurnitureStyleChoice(choice: PagedFurnitureStyleChoice): boolean {
  return choice.size === DEFAULT_PAGED_FURNITURE_SIZE_CHOICE
    && choice.gap === DEFAULT_PAGED_FURNITURE_GAP_CHOICE
    && choice.align === DEFAULT_PAGED_RUNNING_HEAD_ALIGN_CHOICE
}

/**
 * 柱の左右の位置が実際に効く値。中央になるのは、選んだ位置が中央で、柱が天・地にあって中身があり、かつ「柱が地で、
 * ノンブルを出し、ノンブルが地の中央」でないとき（同じ余白の中央にノンブルがあるので、柱を中央にしない）。柱が小口・なしの
 * ときは、柱が中央の対象でないので、いつも小口寄り。
 */
export function effectivePagedRunningHeadAlign(
  furniture: Pick<PagedFurniture, 'runningHeadPosition' | 'runningHeadEven' | 'runningHeadOdd' | 'pageNumberPosition'>,
  pageNumbers: boolean,
  align: PagedRunningHeadAlignChoice,
): PagedRunningHeadAlignChoice {
  if (align !== 'center' || !hasRunningHead(furniture)) return 'outer'
  const position = furniture.runningHeadPosition
  if (position !== 'top' && position !== 'bottom') return 'outer'
  if (position === 'bottom' && pageNumbers && furniture.pageNumberPosition === 'bottom-center') return 'outer'
  return 'center'
}
