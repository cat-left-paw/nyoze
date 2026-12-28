/**
 * 検索barを閉じたあとの focus 復帰。既存 BETA-A11Y1 の host editor 復帰（PIS では host の
 * `focus` command が入力面へ focus する）。timer / polling / rAF は持たない。
 * captured token は core / epoch を判定し、不一致なら skip する。検索欄や別の UI が focus を
 * 持っていれば奪わない。
 *
 * LOCAL-WINDOW-RETIRE1（2026-11）: Local Window の root へ戻す枝（identity / generation の
 * 再証明、`focus-local-window`）を撤去した。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeSearchCloseFocusRestore.ts`）。
 */

export type SearchCloseFocusOwner =
  | 'vacant'
  | 'host-editor'
  | 'search'
  | 'other'

export type SearchCloseFocusRestoreToken = {
  readonly epoch: number
  readonly coreInstanceId: number
}

export type SearchCloseFocusRestoreDecision =
  | {
      readonly action: 'skip'
      readonly reason:
        | 'stale-core'
        | 'stale-epoch'
        | 'foreign-focus-owner'
    }
  | {
      readonly action: 'focus-host-editor'
      /** Local Window の撤去の前からの理由の名前（Local Window がない）。 */
      readonly reason: 'local-unavailable'
    }

type SearchCloseFocusTraceSink = {
  records: Array<Record<string, unknown>>
}

type NodeLike = {
  readonly nodeName?: string
  readonly isConnected?: boolean
}

let nextCoreInstanceId = 0

export function allocateSearchCloseFocusRestoreCoreInstanceId(): number {
  nextCoreInstanceId += 1
  return nextCoreInstanceId
}

/** E2E が `window.__searchCloseFocusTrace` を置いたときだけ記録する。production 経路は no-op。 */
export function emitSearchCloseFocusTraceForTest(
  label: string,
  extra: Record<string, unknown> = {},
): void {
  if (typeof window === 'undefined') return
  const trace = (window as Window & {
    __searchCloseFocusTrace?: SearchCloseFocusTraceSink
  }).__searchCloseFocusTrace
  if (!trace || !Array.isArray(trace.records)) return
  trace.records.push({
    label,
    atMs: typeof performance !== 'undefined' ? performance.now() : 0,
    ...extra,
  })
}

export function nextSearchCloseFocusRestoreEpoch(current: number): number {
  if (!Number.isInteger(current) || current < 0) return 1
  return current + 1
}

export function classifySearchCloseFocusOwner(input: {
  readonly activeElement: NodeLike | null
  readonly searchContainsActive: boolean
  readonly hostContainsActive: boolean
}): SearchCloseFocusOwner {
  const active = input.activeElement
  if (!active || active.isConnected === false) return 'vacant'
  const name = active.nodeName
  if (name === 'BODY' || name === 'HTML') return 'vacant'
  if (input.searchContainsActive) return 'search'
  if (input.hostContainsActive) return 'host-editor'
  return 'other'
}

export function resolveSearchCloseFocusRestore(input: {
  readonly token: SearchCloseFocusRestoreToken
  readonly currentEpoch: number
  readonly currentCoreInstanceId: number
  readonly focusOwner: SearchCloseFocusOwner
}): SearchCloseFocusRestoreDecision {
  if (input.token.coreInstanceId !== input.currentCoreInstanceId) {
    return { action: 'skip', reason: 'stale-core' }
  }
  if (input.token.epoch !== input.currentEpoch) {
    return { action: 'skip', reason: 'stale-epoch' }
  }
  if (input.focusOwner === 'search' || input.focusOwner === 'other') {
    return { action: 'skip', reason: 'foreign-focus-owner' }
  }
  return { action: 'focus-host-editor', reason: 'local-unavailable' }
}
