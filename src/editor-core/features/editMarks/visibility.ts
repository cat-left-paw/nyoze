/**
 * EDIT-MARKS1: 編集記号を表示するか（表示だけの値）。書くのは `useEditMarks`（メニューと設定）だけ、読むのはエディタの層だけ。
 * App の state にしない（切り替えで App を描き直さない）。
 */
let visible = false
const listeners = new Set<() => void>()

export const editMarksVisibility = {
  get: () => visible,
  set(next: boolean) {
    if (next === visible) return
    visible = next
    for (const listener of listeners) listener()
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
}
