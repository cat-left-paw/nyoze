/**
 * PUBLICATION-EXPORT-S6a-2b: PDF の柱・ノンブルの位置・奇数ページ起こし（D8）の型・既定・検査（純粋）。
 *
 * - ノンブルの位置: 地の中央（既定。S5a からの形）・地の小口寄り・天の小口寄り。
 * - 柱の位置: なし（既定）・天・地・小口。中身は、偶数ページ・奇数ページの柱を、それぞれ書名・章の題名・なしから選ぶ
 *   （既定 偶数 書名・奇数 章の題名。作者の判断、2026-11-20）。偶数・奇数はノンブルの数え方（本文の 1 ページ目が 1）で、
 *   本文の 1 ページ目はいつも recto に来る（作者の判断、2026-11-20）ので、recto が奇数ページ。
 * - 奇数ページ起こし: しない（既定）・する（2 章目からの章の始まりを recto に送る）。
 * - PV-2b-5: 章の始まりのページにも柱を出すか（既定 出さない。本の作法。作者の判断、2026-12-11）。出さないときも、柱を消すのは
 *   改ページで始まる見出しのページだけ（`pagedFurnitureCss.ts`）。
 * - 柱・ノンブルを置く余白の条件は、版面のモデル（`pagedLayout.ts` の `resolvePagedLayout`）が判定する。
 *
 * 外から来た値（設定・IPC・試験の入口）は、`parsePagedFurniture` だけで検査する（data property だけを読む）。
 */

/** ノンブルの位置。 */
export type PagedPageNumberPosition = 'bottom-center' | 'bottom-fore-edge' | 'top-fore-edge'

export const PAGED_PAGE_NUMBER_POSITIONS: readonly PagedPageNumberPosition[] = ['bottom-center', 'bottom-fore-edge', 'top-fore-edge']

export const DEFAULT_PAGED_PAGE_NUMBER_POSITION: PagedPageNumberPosition = 'bottom-center'

export function isPagedPageNumberPosition(value: unknown): value is PagedPageNumberPosition {
  return typeof value === 'string' && (PAGED_PAGE_NUMBER_POSITIONS as readonly string[]).includes(value)
}

/** 柱の位置（「地」は作者の要望で足した。2026-11-20）。 */
export type PagedRunningHeadPosition = 'none' | 'top' | 'bottom' | 'fore-edge'

export const PAGED_RUNNING_HEAD_POSITIONS: readonly PagedRunningHeadPosition[] = ['none', 'top', 'bottom', 'fore-edge']

export const DEFAULT_PAGED_RUNNING_HEAD_POSITION: PagedRunningHeadPosition = 'none'

export function isPagedRunningHeadPosition(value: unknown): value is PagedRunningHeadPosition {
  return typeof value === 'string' && (PAGED_RUNNING_HEAD_POSITIONS as readonly string[]).includes(value)
}

/** 柱の中身。書名は Book の題名（単体の文書は文書の題名）、章の題名は Book の章の題（単体の文書は大見出し）。 */
export type PagedRunningHeadContent = 'book-title' | 'chapter-title' | 'none'

export const PAGED_RUNNING_HEAD_CONTENTS: readonly PagedRunningHeadContent[] = ['book-title', 'chapter-title', 'none']

export const DEFAULT_PAGED_RUNNING_HEAD_EVEN: PagedRunningHeadContent = 'book-title'
export const DEFAULT_PAGED_RUNNING_HEAD_ODD: PagedRunningHeadContent = 'chapter-title'

export function isPagedRunningHeadContent(value: unknown): value is PagedRunningHeadContent {
  return typeof value === 'string' && (PAGED_RUNNING_HEAD_CONTENTS as readonly string[]).includes(value)
}

/** 柱・ノンブルの位置・奇数ページ起こし・章の始まりのページの柱（設定の 6 項目）。 */
export type PagedFurniture = {
  pageNumberPosition: PagedPageNumberPosition
  runningHeadPosition: PagedRunningHeadPosition
  runningHeadEven: PagedRunningHeadContent
  runningHeadOdd: PagedRunningHeadContent
  oddPageStart: boolean
  /** PV-2b-5: 章の始まりのページ（改ページで始まる見出しのページ）にも柱を出す（既定 出さない）。 */
  runningHeadOnChapterStart: boolean
}

export const DEFAULT_PAGED_FURNITURE: PagedFurniture = {
  pageNumberPosition: DEFAULT_PAGED_PAGE_NUMBER_POSITION,
  runningHeadPosition: DEFAULT_PAGED_RUNNING_HEAD_POSITION,
  runningHeadEven: DEFAULT_PAGED_RUNNING_HEAD_EVEN,
  runningHeadOdd: DEFAULT_PAGED_RUNNING_HEAD_ODD,
  oddPageStart: false,
  runningHeadOnChapterStart: false,
}

export const PAGED_FURNITURE_KEYS = [
  'pageNumberPosition', 'runningHeadPosition', 'runningHeadEven', 'runningHeadOdd', 'oddPageStart', 'runningHeadOnChapterStart',
] as const

/** 柱を出すか（位置が「なし」でなく、偶数・奇数のどちらかに中身がある）。 */
export function hasRunningHead(furniture: Pick<PagedFurniture, 'runningHeadPosition' | 'runningHeadEven' | 'runningHeadOdd'>): boolean {
  return furniture.runningHeadPosition !== 'none' && (furniture.runningHeadEven !== 'none' || furniture.runningHeadOdd !== 'none')
}

/**
 * 外から来た柱・ノンブルの位置・奇数ページ起こし・章の始まりのページの柱を検査する。決めた 6 つの key の data property だけを持つ plain object
 * で、型が正しいときだけ新しい object を返す（getter は呼ばない。知らない key・`__proto__`・symbol は拒否）。
 */
export function parsePagedFurniture(value: unknown): PagedFurniture | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return null
  const record = new Map<string, unknown>()
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !(PAGED_FURNITURE_KEYS as readonly string[]).includes(key)) return null
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !('value' in descriptor)) return null
    record.set(key, descriptor.value)
  }
  if (record.size !== PAGED_FURNITURE_KEYS.length) return null
  const pageNumberPosition = record.get('pageNumberPosition')
  const runningHeadPosition = record.get('runningHeadPosition')
  const runningHeadEven = record.get('runningHeadEven')
  const runningHeadOdd = record.get('runningHeadOdd')
  const oddPageStart = record.get('oddPageStart')
  const runningHeadOnChapterStart = record.get('runningHeadOnChapterStart')
  if (!isPagedPageNumberPosition(pageNumberPosition) || !isPagedRunningHeadPosition(runningHeadPosition)) return null
  if (!isPagedRunningHeadContent(runningHeadEven) || !isPagedRunningHeadContent(runningHeadOdd)) return null
  if (typeof oddPageStart !== 'boolean' || typeof runningHeadOnChapterStart !== 'boolean') return null
  return { pageNumberPosition, runningHeadPosition, runningHeadEven, runningHeadOdd, oddPageStart, runningHeadOnChapterStart }
}
