import type { Node } from '@tiptap/pm/model'
import type { EditorState } from '@tiptap/pm/state'
import { countVisibleCharacters } from '../../editor-core/io/visibleCharacterCount'

type SelectionCharacterCountStoreDeps = {
  /** いまの editor の state（editor がまだ無ければ null）。 */
  readState: () => EditorState | null
  requestFrame?: (callback: () => void) => number
  cancelFrame?: (id: number) => void
  /** 試験用の差し替え。既定は `countVisibleCharacters`。 */
  count?: (doc: Node, from: number, to: number) => number
}

/**
 * EDITOR-SELECTION-CHARCOUNT1: 左ペインの選択範囲の文字数の局所の store（`activeHeadingStore` と同じ形）。
 *
 * - 値は、選択が空でない（`from < to`）ときの見える字の数、空なら null。表示の部品だけが `useSyncExternalStore` で受ける。
 *   App の state には置かない（EDITOR-INPUT-PERF2 の C: 選択の変化から App を描き直さない）。
 * - 数えるのは購読があるときだけで、1 frame に最大 1 回（rAF で集める。rAF は表示のためだけに使う）。timer・polling なし。
 * - 選択が空のままの変化（caret の移動・通常の入力）では、範囲を数えず、rAF も予約しない。
 * - 同じ文書で片方の端だけが動いたときは、動いた分だけを数えて足し引きする（差分の計算）。
 * - 最後の購読が外れたら値を null に戻す（再び購読したときに古い値を見せない）。
 */
export function createSelectionCharacterCountStore(deps: SelectionCharacterCountStoreDeps) {
  const requestFrame = deps.requestFrame ?? ((callback: () => void) => requestAnimationFrame(callback))
  const cancelFrame = deps.cancelFrame ?? ((id: number) => cancelAnimationFrame(id))
  const count = deps.count ?? countVisibleCharacters
  const listeners = new Set<() => void>()
  let value: number | null = null
  let frame: number | null = null
  // 値を出した文書と選択の範囲。同じなら数え直さない（選択・本文を変えない transaction の分）。
  let countedDoc: Node | null = null
  let countedFrom = 0
  let countedTo = 0

  const rangeOf = (state: EditorState | null): { doc: Node; from: number; to: number } | null => {
    if (!state) return null
    const { from, to } = state.selection
    return from < to ? { doc: state.doc, from, to } : null
  }
  const isCurrent = (range: { doc: Node; from: number; to: number } | null): boolean =>
    range === null ? value === null : value !== null && range.doc === countedDoc && range.from === countedFrom && range.to === countedTo

  // 同じ文書で範囲の片方の端だけが動いたとき（Shift+矢印・drag の続き）は、動いた分だけを足し引きする
  // （数え方の加法性 count(a,b)+count(b,c)=count(a,c) による。`tests/editor-selection-charcount1.test.ts` が固定）。
  const countFromPrevious = (range: { doc: Node; from: number; to: number }): number | null => {
    if (value === null || range.doc !== countedDoc) return null
    if (range.from === countedFrom) {
      return range.to >= countedTo ? value + count(range.doc, countedTo, range.to) : value - count(range.doc, range.to, countedTo)
    }
    if (range.to === countedTo) {
      return range.from <= countedFrom ? value + count(range.doc, range.from, countedFrom) : value - count(range.doc, countedFrom, range.from)
    }
    return null
  }

  function publish(next: number | null): void {
    if (next === value) return
    value = next
    for (const listener of [...listeners]) listener()
  }

  function compute(): void {
    frame = null
    if (listeners.size === 0) return
    const range = rangeOf(deps.readState())
    if (isCurrent(range)) return
    if (range === null) {
      countedDoc = null
      publish(null)
      return
    }
    const next = countFromPrevious(range) ?? count(range.doc, range.from, range.to)
    countedDoc = range.doc
    countedFrom = range.from
    countedTo = range.to
    publish(next)
  }

  function schedule(): void {
    if (frame !== null || listeners.size === 0) return
    frame = requestFrame(compute)
  }

  return {
    getSnapshot: (): number | null => value,
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      if (listeners.size === 1 && !isCurrent(rangeOf(deps.readState()))) schedule()
      return () => {
        if (!listeners.delete(listener) || listeners.size > 0) return
        if (frame !== null) cancelFrame(frame)
        frame = null
        value = null
        countedDoc = null
      }
    },
    /** view の state が変わった（editor から同期で呼ばれる）。購読がない・値が今の選択に合っているなら何もしない。 */
    noteStateChange(): void {
      if (listeners.size === 0 || frame !== null) return
      if (isCurrent(rangeOf(deps.readState()))) return
      schedule()
    },
  }
}

export type SelectionCharacterCountStore = ReturnType<typeof createSelectionCharacterCountStore>
