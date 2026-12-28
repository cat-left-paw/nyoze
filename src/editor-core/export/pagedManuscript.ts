/**
 * PUBLICATION-EXPORT-PV-2b-1: PDF の原稿の形（片面）の柱・ノンブルと、印刷の形で変わる効く値（純粋）。
 *
 * - ノンブルと柱は天・地 × 左・中央・右。柱の `top`・`bottom` は中央。両方を同じ位置に置く設定では、柱を同じ列の
 *   反対の余白に出す。効く位置は `effectivePagedManuscriptRunningHeadPosition` で決め、保存した値はそのまま。
 * - 要る余白の判定（`pagedFurnitureRequirements`）には、置く余白が同じ本の形の値を渡す（`pagedLayoutFurnitureInput`）。
 * - 原稿の形では、扉・目次の後の白紙（本文の 1 ページ目を奇数ページにするための白紙）と、奇数ページ起こしを出さない。効く値は
 *   `effectivePagedPagination` の 1 つで、紙面の CSS・扉の後の白紙・プレビューの数え方・右の欄が使う。
 * - 設定 → 版面の要求への写し（`pagedPrintFormLayoutRequest`）も 1 つ。本の形では、今の要求と同じ値（印刷の形の key を
 *   足さない）を返す。
 */
import {
  DEFAULT_PAGED_PRINT_FORM,
  pagedLayoutPrintForm,
  type PagedFurnitureLayoutInput,
  type PagedLayout,
  type PagedLayoutRequest,
  type PagedManuscriptLineSpacing,
  type PagedManuscriptMargins,
  type PagedPrintForm,
} from './pagedLayout'

type ManuscriptMargin = 'top' | 'bottom'
type ManuscriptColumn = 'left' | 'center' | 'right'
type ManuscriptCorner = `${ManuscriptMargin}-${Exclude<ManuscriptColumn, 'center'>}`

/** 原稿の形のノンブルの位置。 */
export type PagedManuscriptPageNumberPosition = `${ManuscriptMargin}-${ManuscriptColumn}`
export const PAGED_MANUSCRIPT_PAGE_NUMBER_POSITIONS: readonly PagedManuscriptPageNumberPosition[] = [
  'top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right',
]
export const DEFAULT_PAGED_MANUSCRIPT_PAGE_NUMBER_POSITION: PagedManuscriptPageNumberPosition = 'bottom-center'

export function isPagedManuscriptPageNumberPosition(value: unknown): value is PagedManuscriptPageNumberPosition {
  return typeof value === 'string' && (PAGED_MANUSCRIPT_PAGE_NUMBER_POSITIONS as readonly string[]).includes(value)
}

/** 原稿の形の柱の位置。中央の保存値は従来どおり `top`・`bottom`。 */
export type PagedManuscriptRunningHeadPosition = 'none' | ManuscriptMargin | ManuscriptCorner
export const PAGED_MANUSCRIPT_RUNNING_HEAD_POSITIONS: readonly PagedManuscriptRunningHeadPosition[] = [
  'none', 'top-left', 'top', 'top-right', 'bottom-left', 'bottom', 'bottom-right',
]
export const DEFAULT_PAGED_MANUSCRIPT_RUNNING_HEAD_POSITION: PagedManuscriptRunningHeadPosition = 'none'

export function isPagedManuscriptRunningHeadPosition(value: unknown): value is PagedManuscriptRunningHeadPosition {
  return typeof value === 'string' && (PAGED_MANUSCRIPT_RUNNING_HEAD_POSITIONS as readonly string[]).includes(value)
}

/** 原稿の形の柱の中身（どのページも同じ）。 */
export type PagedManuscriptRunningHeadContent = 'book-title' | 'chapter-title'
export const PAGED_MANUSCRIPT_RUNNING_HEAD_CONTENTS: readonly PagedManuscriptRunningHeadContent[] = ['book-title', 'chapter-title']
export const DEFAULT_PAGED_MANUSCRIPT_RUNNING_HEAD_CONTENT: PagedManuscriptRunningHeadContent = 'book-title'

export function isPagedManuscriptRunningHeadContent(value: unknown): value is PagedManuscriptRunningHeadContent {
  return typeof value === 'string' && (PAGED_MANUSCRIPT_RUNNING_HEAD_CONTENTS as readonly string[]).includes(value)
}

/** 原稿の形の柱・ノンブル（設定の 4 項目）。 */
export type PagedManuscriptFurniture = {
  pageNumberPosition: PagedManuscriptPageNumberPosition
  runningHeadPosition: PagedManuscriptRunningHeadPosition
  runningHeadContent: PagedManuscriptRunningHeadContent
  /**
   * PV-2b-5: 章の始まりのページ（改ページで始まる見出しのページ）にも柱を出す（既定 出す。原稿は読み手が柱で位置を知るため。
   * 作者の判断、2026-12-11）。本の形の値（`PagedFurniture`）とは別の値。
   */
  runningHeadOnChapterStart: boolean
}

export const DEFAULT_PAGED_MANUSCRIPT_FURNITURE: Readonly<PagedManuscriptFurniture> = Object.freeze({
  pageNumberPosition: DEFAULT_PAGED_MANUSCRIPT_PAGE_NUMBER_POSITION,
  runningHeadPosition: DEFAULT_PAGED_MANUSCRIPT_RUNNING_HEAD_POSITION,
  runningHeadContent: DEFAULT_PAGED_MANUSCRIPT_RUNNING_HEAD_CONTENT,
  runningHeadOnChapterStart: true,
})

const MANUSCRIPT_FURNITURE_KEYS = ['pageNumberPosition', 'runningHeadPosition', 'runningHeadContent', 'runningHeadOnChapterStart'] as const

/**
 * 外から来た原稿の形の柱・ノンブル（試験の入口）を検査する。決めた 4 つの key の data property だけを持つ plain object で、
 * 値が正しいときだけ新しい object を返す（getter は呼ばない）。
 */
export function parsePagedManuscriptFurniture(value: unknown): PagedManuscriptFurniture | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return null
  const record = new Map<string, unknown>()
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !(MANUSCRIPT_FURNITURE_KEYS as readonly string[]).includes(key)) return null
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !('value' in descriptor)) return null
    record.set(key, descriptor.value)
  }
  if (record.size !== MANUSCRIPT_FURNITURE_KEYS.length) return null
  const pageNumberPosition = record.get('pageNumberPosition')
  const runningHeadPosition = record.get('runningHeadPosition')
  const runningHeadContent = record.get('runningHeadContent')
  const runningHeadOnChapterStart = record.get('runningHeadOnChapterStart')
  if (!isPagedManuscriptPageNumberPosition(pageNumberPosition)) return null
  if (!isPagedManuscriptRunningHeadPosition(runningHeadPosition)) return null
  if (!isPagedManuscriptRunningHeadContent(runningHeadContent)) return null
  if (typeof runningHeadOnChapterStart !== 'boolean') return null
  return { pageNumberPosition, runningHeadPosition, runningHeadContent, runningHeadOnChapterStart }
}

type ManuscriptSlot = Readonly<{ margin: ManuscriptMargin; column: ManuscriptColumn }>

const MANUSCRIPT_SLOTS: Readonly<Record<PagedManuscriptPageNumberPosition, ManuscriptSlot>> = {
  'top-left': { margin: 'top', column: 'left' },
  'top-center': { margin: 'top', column: 'center' },
  'top-right': { margin: 'top', column: 'right' },
  'bottom-left': { margin: 'bottom', column: 'left' },
  'bottom-center': { margin: 'bottom', column: 'center' },
  'bottom-right': { margin: 'bottom', column: 'right' },
}

export function pagedManuscriptPosition(position: PagedManuscriptPageNumberPosition | Exclude<PagedManuscriptRunningHeadPosition, 'none'>): ManuscriptSlot
export function pagedManuscriptPosition(position: PagedManuscriptPageNumberPosition | PagedManuscriptRunningHeadPosition): ManuscriptSlot | null
export function pagedManuscriptPosition(position: PagedManuscriptPageNumberPosition | PagedManuscriptRunningHeadPosition): ManuscriptSlot | null {
  if (position === 'none') return null
  return MANUSCRIPT_SLOTS[position === 'top' ? 'top-center' : position === 'bottom' ? 'bottom-center' : position]
}

/** 同じ箱を指定したとき、柱は同じ列の反対の余白に出す。設定値は保つ。 */
export function effectivePagedManuscriptRunningHeadPosition(
  furniture: Pick<PagedManuscriptFurniture, 'runningHeadPosition' | 'pageNumberPosition'>,
  pageNumbers: boolean,
): PagedManuscriptRunningHeadPosition {
  const head = pagedManuscriptPosition(furniture.runningHeadPosition)
  const number = pagedManuscriptPosition(furniture.pageNumberPosition)
  if (!pageNumbers || head?.margin !== number.margin || head.column !== number.column) return furniture.runningHeadPosition
  const opposite = head.margin === 'top' ? 'bottom' : 'top'
  return head.column === 'center' ? opposite : `${opposite}-${head.column}`
}

/**
 * 版面のモデル（`resolvePagedLayout` の `furniture`）へ渡す柱・ノンブル。本の形はそのまま。原稿の形は、置く余白が同じ本の形の
 * 値へ写す（柱は効く位置で、偶数・奇数とも同じ中身）。
 */
export function pagedLayoutFurnitureInput(input: {
  printForm: PagedPrintForm
  pageNumbers: boolean
  /** 本の形の柱・ノンブル（省くと既定）。本の形では、受け取った値（`undefined` を含む）をそのまま返す。 */
  furniture: PagedFurnitureLayoutInput | undefined
  /** 原稿の形の柱・ノンブル（省くと既定）。 */
  manuscriptFurniture: PagedManuscriptFurniture | undefined
}): PagedFurnitureLayoutInput | undefined {
  if (input.printForm !== 'manuscript') return input.furniture
  const manuscript = input.manuscriptFurniture ?? DEFAULT_PAGED_MANUSCRIPT_FURNITURE
  const number = pagedManuscriptPosition(manuscript.pageNumberPosition)
  const head = pagedManuscriptPosition(effectivePagedManuscriptRunningHeadPosition(manuscript, input.pageNumbers))
  return {
    pageNumberPosition: number.margin === 'top' ? 'top-fore-edge' : number.column === 'center' ? 'bottom-center' : 'bottom-fore-edge',
    runningHeadPosition: head?.margin ?? 'none',
    runningHeadEven: manuscript.runningHeadContent,
    runningHeadOdd: manuscript.runningHeadContent,
  }
}

/**
 * 印刷の形で変わる、改ページ・白紙の効く値。原稿の形では、扉・目次の後の白紙を足さず、奇数ページ起こしをしない（設定の
 * 値は保つ）。本の形は今のまま（扉・目次の後の白紙を足し、奇数ページ起こしは設定の値）。
 */
export function effectivePagedPagination(input: { printForm: PagedPrintForm; oddPageStart: boolean }): { frontPadding: boolean; oddPageStart: boolean } {
  return input.printForm === 'manuscript' ? { frontPadding: false, oddPageStart: false } : { frontPadding: true, oddPageStart: input.oddPageStart }
}

/**
 * 計算した版面（印刷の形は `layout.manuscript` で決まる）から、改ページ・白紙の効く値。紙面の CSS・扉の後の白紙（書き出しと
 * プレビュー）・プレビューの数え方が、この関数を使う。
 */
export function pagedLayoutPagination(layout: Pick<PagedLayout, 'manuscript'>, oddPageStart: boolean): { frontPadding: boolean; oddPageStart: boolean } {
  return effectivePagedPagination({ printForm: pagedLayoutPrintForm(layout), oddPageStart })
}

/** 原稿の形の版面の 2 つの設定（行間・余白）。 */
export type PagedManuscriptLayoutSettings = {
  lineSpacing: PagedManuscriptLineSpacing
  margins: PagedManuscriptMargins
}

/**
 * 設定 → 版面の要求。本の形は、受け取った要求をそのまま返す（印刷の形の key を足さない。今の要求と同じ）。原稿の形は、
 * 印刷の形と行間・余白を足す。書き出し・プレビュー・renderer の収まりの判定・main の検査（検査の前の値にも使う）が、この
 * 関数を使う。
 */
export function pagedPrintFormLayoutRequest<Base extends object>(
  base: Base,
  printForm: PagedPrintForm,
  manuscript: PagedManuscriptLayoutSettings,
): Base & Partial<Pick<PagedLayoutRequest, 'printForm' | 'manuscriptLineSpacing' | 'manuscriptMargins'>> {
  if (printForm !== 'manuscript') return base
  return { ...base, printForm: 'manuscript', manuscriptLineSpacing: manuscript.lineSpacing, manuscriptMargins: manuscript.margins }
}

/** 要求の印刷の形（省くと本の形）。 */
export function pagedRequestPrintForm(request: Pick<PagedLayoutRequest, 'printForm'>): PagedPrintForm {
  return request.printForm ?? DEFAULT_PAGED_PRINT_FORM
}
