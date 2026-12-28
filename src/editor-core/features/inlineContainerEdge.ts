import type { Node as PMNode, Slice } from '@tiptap/pm/model'
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

/**
 * RELEASE-FIX1-C C6: ルビ・縦中横の「端の内側」にある caret・範囲の端を、見た目が同じ外側へ直す。
 *
 * 矢印でルビを越えると、caret は一度「親文字の終わりの内側」に止まる（見た目はルビの直後と同じ）。そのまま Enter・
 * 貼り付け・区切り線・画像の挿入を行うと、効かない・ルビが割れて読みだけのルビが残る。打った文字の確定
 * （`inputSurface/rubyInsertionPosition.ts` の `normalizeRubyInsertionRange`、B14）と同じ規則で、操作の前に外へ直す。
 *
 * - 末尾の内側 → 直後、先頭の内側 → 直前。途中はそのまま。
 * - 種類の名前では分けず、中身を持つ inline の node（ルビ・縦中横）を対象にする。
 */
export function resolveOutsideInlineContainerEdge(doc: PMNode, pos: number): number {
  const $pos = doc.resolve(pos)
  if (!$pos.parent.isInline) return pos
  if ($pos.parentOffset === 0) return $pos.before()
  if ($pos.parentOffset === $pos.parent.content.size) return $pos.after()
  return pos
}

/** 選択の端が端の内側にあるときだけ、外側へ直した選択の transaction を返す（本文・履歴は変えない）。 */
export function buildInlineContainerEdgeExit(state: EditorState): Transaction | null {
  const { selection, doc } = state
  if (!(selection instanceof TextSelection)) return null
  const anchor = resolveOutsideInlineContainerEdge(doc, selection.anchor)
  const head = resolveOutsideInlineContainerEdge(doc, selection.head)
  if (anchor === selection.anchor && head === selection.head) return null
  return state.tr.setSelection(TextSelection.create(doc, anchor, head)).setMeta('addToHistory', false)
}

/** 操作の直前に、選択の端を外側へ直す。変換中・編集できないときは何もしない。 */
export function moveSelectionOutOfInlineContainerEdge(view: EditorView): void {
  if (view.composing || !view.editable) return
  const tr = buildInlineContainerEdgeExit(view.state)
  if (tr) view.dispatch(tr)
}

/** 範囲が、1 つのルビ・縦中横の中の一部の字だけか（全部を選んでいるときは false）。 */
function isPartialInlineContainerRange(state: EditorState): boolean {
  const { $from, $to, empty } = state.selection
  if (empty || !$from.parent.isInline || !$from.sameParent($to)) return false
  return $from.parentOffset > 0 || $to.parentOffset < $to.parent.content.size
}

/**
 * 貼り付けの前に選択の端を外側へ直す。ただし、1 つのルビの中の一部の字を選んでいるときは直さない
 * （文字を貼ると、今までどおりその字だけが置き換わる。外側へ直すとルビの外へ入る）。
 */
export function preparePasteSelection(view: EditorView): void {
  if (!isPartialInlineContainerRange(view.state)) moveSelectionOutOfInlineContainerEdge(view)
}

/** slice が 1 行の文字だけか（ルビ・縦中横の中に、そのまま入る）。閉じた段落（全選択のコピーなど）は、段落のまま入る。 */
function isPlainTextSlice(slice: Slice): boolean {
  if (slice.content.firstChild?.isBlock && (slice.openStart === 0 || slice.openEnd === 0)) return false
  let textblocks = 0
  let textOnly = true
  slice.content.descendants((node) => {
    if (node.isTextblock) textblocks += 1
    else if (!node.isText && node.isInline) textOnly = false
    else if (node.isBlock && node.isAtom) textOnly = false
    return textOnly
  })
  return textOnly && textblocks <= 1
}

/** ProseMirror の標準の貼り付けに任せる前に: 一部の字の範囲へ、文字でないものを貼ると空のルビが残るので、端を外側へ直す。 */
export function preparePasteSelectionForSlice(view: EditorView, slice: Slice | null): void {
  if (slice && isPartialInlineContainerRange(view.state) && !isPlainTextSlice(slice)) moveSelectionOutOfInlineContainerEdge(view)
}

/** 貼り付けで割れて中身がなくなった、選択の終わりの側・始まりの側のルビ・縦中横（読みだけのルビ）を取り除く。 */
export function removeEmptiedInlineContainers(tr: Transaction, state: EditorState): Transaction {
  const from = Math.max(0, tr.mapping.map(state.selection.from, -1) - 1)
  const to = Math.min(tr.doc.content.size, tr.mapping.map(state.selection.to, 1) + 1)
  const empty: number[] = []
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (node.isInline && !node.isLeaf && node.content.size === 0) empty.push(pos)
    return true
  })
  for (const pos of empty.reverse()) tr.delete(pos, pos + 2)
  return tr
}
