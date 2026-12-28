/**
 * PUBLICATION-EXPORT-PV-1d 追記 1: プレビューの Book（章ごとの文書を並べる形）で、Core 2.46 の page counter の扱いを、実行のときに
 * 補う（依存のファイルは変えない）。設計 `docs/export-preview-design-2026-11.md` §15、`.local-notes/publication-export-pv1d/addendum-1.md`。
 *
 * Core 2.46 の `OPFView.preparePageCountersForRender(viewItem, pageIndex)` は、まだ組んでいないページの counter を「最後に組んだ
 * ページの後の値」（`counterStore.currentPageCounters`）から始める。文書の最初のページは `startPage` で決まるが、2 ページ目からは
 * その値を引き継ぐ。並べる形で後ろの章を先に組んだ（目次で飛んだ）後に前の章を組み、それからその章の 2 ページ目を組むと、
 * 前の章の最後のページの後の値から数えて、ノンブルがずれる。
 *
 * 補い:
 * - `counterStore.updatePageCounters`（ページを組み始めるときに、そのページの page counter を進める）の直後に、今組んでいるページ
 *   （view item とページの番号）の counter の写しを記録する（view item ごとの `WeakMap`、ページの番号ごと）。記録を「次の呼び出しの
 *   時点の counter」で取らない（Core は `target-counter` の解決の組み直しで counter を push・pop するので、その時点の値はページの
 *   終わりとは限らない）。
 * - `preparePageCountersForRender` が「今の counter から始める」場合（そのページの記録か始まりの記録が無い）で、2 ページ目以降で、
 *   同じ view item の前のページの記録があるときだけ、元の処理の前に `currentPageCounters` をその記録の写しにする。組み直し・最初の
 *   ページでは何もしない（最初のページは Core が `startPage` で決める）。
 *
 * 入れる時機: `new CoreViewer(...)` の直後・`loadDocument` の前に `adaptViewer_.reset` を包み、最初の `reset` の直後（OPF の view が
 * できた所）に、OPF の view と counterStore の prototype のメソッドを包む（prototype に印を付けて 1 度だけ）。最初のページより後に
 * 入れると、すでに組んだページの記録が無いので効かない。timer・polling・rAF は使わない。
 *
 * 入れられないとき（名前が無い・関数でない）は、何も包まずに `'unavailable'` を知らせる。main はそのとき番号を「正確」と出さない。
 * Core の版が変わったら確かめ直す（単体の試験が、`@vivliostyle/core` の版と、元の処理の文字列を固定する）。
 *
 * ページの番号（counter）だけを扱う。外へ通信しない・原稿を変えない。
 */

/** 補いの状態（ホストの `window` に置き、main が読む）。 */
export type PageCounterContinuityState = 'pending' | 'installed' | 'unavailable'

/** counter（名前 → 数の配列）。 */
type CounterValues = Record<string, number[]>

type ViewItem = { pages: unknown[]; pageCounterStarts: unknown[] }

const PATCHED = Symbol.for('nyoze.pageCounterContinuity')

function isObject(value: unknown): value is Record<PropertyKey, unknown> {
  return (typeof value === 'object' || typeof value === 'function') && value !== null
}

/** counter の写し（Core の写し方と同じ: key ごとに配列を写す）。 */
export function copyPageCounters(counters: CounterValues): CounterValues {
  const out: CounterValues = {}
  for (const key of Object.keys(counters)) out[key] = Array.from(counters[key])
  return out
}

function isViewItem(value: unknown): value is ViewItem {
  return isObject(value) && Array.isArray(value.pages) && Array.isArray(value.pageCounterStarts)
}

/**
 * OPF の view と counterStore の prototype のメソッドを包む。どれかが無ければ何も包まずに `'unavailable'`。prototype に印があれば
 * 包み直さない（同じページの中で 2 度目の `reset`）。
 */
export function patchOpfViewPageCounters(opfView: unknown): 'installed' | 'unavailable' {
  if (!isObject(opfView)) return 'unavailable'
  const store = opfView.counterStore
  if (!isObject(store)) return 'unavailable'
  const viewPrototype = Object.getPrototypeOf(opfView) as Record<PropertyKey, unknown> | null
  const storePrototype = Object.getPrototypeOf(store) as Record<PropertyKey, unknown> | null
  if (!viewPrototype || !storePrototype) return 'unavailable'
  const prepare = viewPrototype.preparePageCountersForRender
  const update = storePrototype.updatePageCounters
  if (typeof prepare !== 'function' || typeof update !== 'function') return 'unavailable'
  if (viewPrototype[PATCHED] === true) return 'installed'

  /** 今組んでいるページ（`preparePageCountersForRender` で覚える）。 */
  let current: { item: ViewItem; index: number } | null = null
  /** view item ごとの、ページの番号 → そのページの counter（`updatePageCounters` の直後の写し）。 */
  const records = new WeakMap<ViewItem, CounterValues[]>()

  storePrototype.updatePageCounters = function (this: { currentPageCounters: CounterValues }, ...args: unknown[]) {
    const result = (update as (...values: unknown[]) => unknown).apply(this, args)
    if (current && isObject(this.currentPageCounters)) {
      let pages = records.get(current.item)
      if (!pages) {
        pages = []
        records.set(current.item, pages)
      }
      pages[current.index] = copyPageCounters(this.currentPageCounters)
    }
    return result
  }

  viewPrototype.preparePageCountersForRender = function (
    this: { counterStore: { currentPageCounters: CounterValues } },
    item: unknown,
    index: unknown,
    ...rest: unknown[]
  ) {
    if (isViewItem(item) && typeof index === 'number' && Number.isInteger(index) && index > 0) {
      // 元の処理が「今の counter から始める」場合だけ（そのページの記録か始まりの記録が無い）。
      const startsFromCurrent = !(item.pages[index] && item.pageCounterStarts[index])
      const previous = records.get(item)?.[index - 1]
      if (startsFromCurrent && previous) this.counterStore.currentPageCounters = copyPageCounters(previous)
    }
    const result = (prepare as (...values: unknown[]) => unknown).call(this, item, index, ...rest)
    current = isViewItem(item) && typeof index === 'number' ? { item, index } : null
    return result
  }

  Object.defineProperty(viewPrototype, PATCHED, { value: true })
  return 'installed'
}

/**
 * 補いを入れる（`new CoreViewer(...)` の直後・`loadDocument` の前に呼ぶ）。`adaptViewer_.reset` を包み、最初の `reset` の直後に
 * `patchOpfViewPageCounters` を呼んで、結果を `report` で知らせる。`adaptViewer_`・`reset` が無ければ何も包まずに `'unavailable'`。
 * 包めたら `'pending'`（最初の `reset` の後に `report` が来る）。
 */
export function installPageCounterContinuity(
  viewer: unknown,
  report: (state: 'installed' | 'unavailable') => void,
): 'pending' | 'unavailable' {
  if (!isObject(viewer)) return 'unavailable'
  const adaptive = viewer.adaptViewer_
  if (!isObject(adaptive) || typeof adaptive.reset !== 'function') return 'unavailable'
  const reset = adaptive.reset as (...values: unknown[]) => unknown
  let settled = false
  adaptive.reset = function (this: { opfView?: unknown }, ...args: unknown[]) {
    const result = reset.apply(this, args)
    if (!settled) {
      settled = true
      let state: 'installed' | 'unavailable'
      try {
        state = patchOpfViewPageCounters(this.opfView)
      } catch {
        state = 'unavailable'
      }
      report(state)
    }
    return result
  }
  return 'pending'
}
