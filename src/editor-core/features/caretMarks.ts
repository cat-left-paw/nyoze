/**
 * CARET-MARKS1: 範囲を選ばずに太字などを入れた時に、切るまで（または入力の位置を動かすまで）続ける。
 *
 * ProseMirror は、範囲を選ばずに入れた装飾（`storedMarks`）を最初の 1 回の入力で消す。太字・斜体・取り消し線・ハイライト・下線は
 * `inclusive: false`（装飾した文字の隣に打った字へ引き継がない）なので、2 回目の入力から普通の字に戻っていた。
 *
 * 続けるのは、範囲を選ばずに入れられる 6 つの装飾だけ（`CARET_MARK_NAMES`）。リンクなどは続けない（リンクの中で太字を入れると、
 * 次の段落の字までリンクになる）。それ以外の装飾は、その位置の自然な装飾のまま。
 *
 * - 始まり: 文書を変えずに `storedMarks` が置かれ、その位置の自然な装飾と違う（ツールバー・右クリック・ショートカット）。
 * - 続く: 入力・削除・改行のように、入力の位置がその変更でそのまま送られた先にある。
 * - 終わり: 入力の位置を（見た目で）動かした・範囲を選んだ・もう一度押して自然な装飾に戻った・元に戻す / やり直す・文書を読み込んだ・
 *   装飾を置けない所（コードブロック・ルビの親文字の途中など）へ入った。
 *
 * 戻す（`storedMarks` を置き直す）のは `appendTransaction`。Host で変換している間は置き直さない（変換が終わってしまう）。
 * 代わりに、その変換で入れた所（`composed`）へ装飾を付ける: 変換の 2 回目からの更新は、入れ替える所の装飾を見て字を入れるので、
 * `inclusive: false` の装飾が落ちる。変換の後の `storedMarks` は、次の入力の前に `clearStoredMarksAtBoundary` の所でも
 * 置き直す（`boundaryGuard.ts`）。
 */
import { isHistoryTransaction } from '@tiptap/pm/history'
import { Mark, type MarkType } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { SOURCE_SPELLING_MARK_NAME } from '../io/sourceSpelling'
import { buildInlineContainerEdgeExit, resolveOutsideInlineContainerEdge } from './inlineContainerEdge'

/** 範囲を選ばずに入れられる装飾（ツールバー・右クリックのもの）。 */
const CARET_MARK_NAMES = ['bold', 'italic', 'strike', 'highlight', 'underline', 'code'] as const
export type CaretMarkName = (typeof CARET_MARK_NAMES)[number]

type CaretMarksState = {
  /** 続ける装飾（切ったまま続ける時は空）。 */
  marks: readonly Mark[]
  /** いまの変換（ProseMirror の変換の番号）で入れた所。 */
  composed: { id: unknown; from: number; to: number } | null
} | null

const caretMarksKey = new PluginKey<CaretMarksState>('nyozeCaretMarks')

const cursorOf = (state: EditorState) => (state.selection instanceof TextSelection ? state.selection.$cursor : null)
const isCaretMark = (mark: Mark) => (CARET_MARK_NAMES as readonly string[]).includes(mark.type.name)

/** 入力の位置。ルビ・縦中横の端の内側なら、見た目が同じ外側（打った字はそこへ入る）。 */
const typingPosition = (state: EditorState) => resolveOutsideInlineContainerEdge(state.doc, state.selection.head)

/** その位置の自然な装飾。リンクや太字の印はルビの node に付くので、端の内側では外側を見ないと分からない。 */
const naturalMarks = (state: EditorState): readonly Mark[] => (cursorOf(state) ? state.doc.resolve(typingPosition(state)).marks() : Mark.none)

/** 次の入力に付く装飾。 */
const nextMarks = (state: EditorState): readonly Mark[] => state.storedMarks ?? naturalMarks(state)

/** 続ける装飾と、その位置の自然な装飾（続けない種類のもの）を合わせた、次の入力の装飾。 */
function marksToType(at: EditorState, marks: readonly Mark[]): readonly Mark[] {
  const around = naturalMarks(at).filter((mark) => !isCaretMark(mark) && mark.type.name !== SOURCE_SPELLING_MARK_NAME)
  return marks.reduce<readonly Mark[]>((set, mark) => mark.addToSet(set), around)
}

/** 変更の後の入力の位置が、変更の前の入力の位置を送った先か（入力・削除・改行）。まとめて入れ替えた所の中なら違う。 */
function caretFollowed(tr: Transaction, before: number, after: number): boolean {
  const mapped = tr.mapping.mapResult(before, 1)
  if (mapped.deletedAcross) return false
  return mapped.pos === after || tr.mapping.map(before, -1) === after
}

/** その変更で入れた所（変更の後の位置）。 */
function insertedRanges(tr: Transaction): Array<{ from: number; to: number }> {
  return tr.mapping.maps.flatMap((map, index) => {
    const ranges: Array<{ from: number; to: number }> = []
    const rest = tr.mapping.slice(index + 1)
    map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      if (newEnd > newStart) ranges.push({ from: rest.map(newStart, -1), to: rest.map(newEnd, 1) })
    })
    return ranges
  })
}

/** その変更で入れた字の直後に入力の位置があり、その字に続ける装飾が付いている（ルビの端での確定など、入れる位置をずらした入力）。 */
function caretAfterMarkedInsertion(tr: Transaction, state: EditorState, marks: readonly Mark[]): boolean {
  const before = cursorOf(state)?.nodeBefore
  if (!before?.isText || !Mark.sameSet(before.marks.filter(isCaretMark), marks)) return false
  return insertedRanges(tr).some((range) => range.to === state.selection.head)
}

/** Host の変換の更新: いまの変換で入れた所を送り、広げる。入力の位置（変換中の範囲も）がその中に無ければ null。 */
function composedAfter(tr: Transaction, id: unknown, value: NonNullable<CaretMarksState>, oldState: EditorState, newState: EditorState) {
  const previous = value.composed?.id === id ? value.composed : null
  const ranges = insertedRanges(tr)
  if (previous) ranges.push({ from: tr.mapping.map(previous.from, -1), to: tr.mapping.map(previous.to, 1) })
  if (ranges.length === 0) return null
  const composed = { id, from: Math.min(...ranges.map((range) => range.from)), to: Math.max(...ranges.map((range) => range.to)) }
  const within = (position: number) => position >= composed.from && position <= composed.to
  // 変換の始まりは、続けていた入力の位置から入れたものだけ。
  if (!previous && !within(tr.mapping.map(oldState.selection.head, -1))) return null
  return within(newState.selection.from) && within(newState.selection.to) ? composed : null
}

/** 続ける装飾を置ける所か。ルビの親文字・縦中横の中（inline の node の中）は、保存に残らないので置かない。 */
const holdsMarks = (state: EditorState, marks: readonly Mark[]) => {
  const { $from, $to } = state.selection
  return $from.sameParent($to) && $from.parent.isTextblock && marks.every((mark) => $from.parent.type.allowsMarkType(mark.type))
}

function reduce(tr: Transaction, value: CaretMarksState, oldState: EditorState, newState: EditorState): CaretMarksState {
  const own: unknown = tr.getMeta(caretMarksKey)
  if (own) return own === 'stop' ? null : value // 'stop' は `stopInLink`、ほかは `restoreTransaction`（文字の位置は変わらない）
  if (isHistoryTransaction(tr)) return null
  if (!(newState.selection instanceof TextSelection)) return null
  const composition: unknown = tr.getMeta('composition')
  if (value && composition !== undefined && holdsMarks(newState, value.marks)) {
    const composed = composedAfter(tr, composition, value, oldState, newState)
    if (composed) return { marks: value.marks, composed }
  }
  const $cursor = cursorOf(newState)
  if (!$cursor) return null
  if (!tr.docChanged) {
    if (tr.storedMarksSet && tr.storedMarks) {
      const marks = tr.storedMarks.filter(isCaretMark)
      if (value && Mark.sameSet(marks, value.marks)) return value
      return !holdsMarks(newState, marks) || Mark.sameSet(marks, $cursor.marks().filter(isCaretMark)) ? null : { marks, composed: null }
    }
    if (!tr.selectionSet || oldState.selection.eq(newState.selection)) return value
    // ルビ・縦中横の端の内側と外側は、見た目が同じ場所（ブラウザーの選択の読み直しで、行き来する）。
    if (value && !value.composed && typingPosition(oldState) === typingPosition(newState)) return value
    // 変換の確定で、入力の位置が変換中の文節から、入れた字の終わりへ動いた（字が変わらない確定は、選択の変更だけが届く）。
    return value?.composed && $cursor.pos === value.composed.to && oldState.selection.from >= value.composed.from ? { marks: value.marks, composed: null } : null
  }
  if (!value || !holdsMarks(newState, value.marks)) return null
  if (!caretFollowed(tr, oldState.selection.head, $cursor.pos) && !caretAfterMarkedInsertion(tr, newState, value.marks)) return null
  return value.composed ? { marks: value.marks, composed: null } : value
}

/** 変換で入れた所の装飾（続ける 6 つだけ）を、続ける装飾にそろえる。 */
function markComposed(tr: Transaction, from: number, to: number, marks: readonly Mark[]): void {
  tr.doc.nodesBetween(from, to, (node, position) => {
    if (!node.isText) return
    const start = Math.max(from, position), end = Math.min(to, position + node.nodeSize)
    for (const mark of node.marks) if (isCaretMark(mark) && !mark.isInSet(marks)) tr.removeMark(start, end, mark)
    for (const mark of marks) if (!mark.isInSet(node.marks)) tr.addMark(start, end, mark)
  })
}

/**
 * ルビ・縦中横の端の内側（見た目は直後・直前と同じ。矢印・クリックで着く）で入れた時は、入力の位置を外側へ直して続ける。
 * 打った字は外側へ入るので、内側に置いた装飾は残らない。直し方は Enter・貼り付けと同じ（`inlineContainerEdge.ts`）。
 * 押した装飾は内側の装飾を見て入／切が決まっているので、押して変わったものだけを、外側の装飾に対して入／切し直す。
 */
function exitEdgeTransaction(transactions: readonly Transaction[], oldState: EditorState, newState: EditorState): Transaction | null {
  const set = transactions.some((tr) => tr.storedMarksSet && !tr.docChanged && !tr.selectionSet && !tr.getMeta(caretMarksKey))
  const stored = newState.storedMarks
  if (!set || !stored?.some(isCaretMark)) return null
  const exit = buildInlineContainerEdgeExit(newState)
  if (!exit) return null
  const inside = oldState.storedMarks ?? cursorOf(oldState)?.marks() ?? Mark.none
  const removed = inside.filter((mark) => isCaretMark(mark) && !mark.isInSet(stored))
  const pressed = stored.filter((mark) => isCaretMark(mark) && !mark.isInSet(inside))
  const kept = nextMarks(oldState).filter((mark) => !mark.isInSet(removed))
  return exit.setStoredMarks(pressed.reduce<readonly Mark[]>((marks, mark) => (mark.isInSet(marks) ? mark.removeFromSet(marks) : mark.addToSet(marks)), kept))
}

/** 変換で入れた字・次の入力の装飾が、続ける装飾と違う時だけ、そろえる transaction を返す。 */
function restoreTransaction(state: EditorState, composing: boolean): Transaction | null {
  const value = caretMarksKey.getState(state)
  if (!value) return null
  const tr = state.tr
  if (value.composed) markComposed(tr, value.composed.from, value.composed.to, value.marks)
  // 変換の間に `storedMarks` を置くと、変換が終わる。
  if (!composing && cursorOf(state)) {
    const marks = marksToType(state, value.marks)
    if (tr.docChanged || !Mark.sameSet(nextMarks(state), marks)) tr.setStoredMarks(marks)
  }
  return tr.docChanged || tr.storedMarksSet ? tr.setMeta(caretMarksKey, true) : null
}

/**
 * リンクの中で Host の変換が始まる時は、続ける装飾をやめる（その字はリンクの普通の字になる）。装飾を置いたまま変換すると、
 * ProseMirror がリンクを分けて変換の枠を作り、Chromium がリンクの端の入力を外へ出すので、途中の読みが本文に残る。
 * 入力面（PIS）の変換は、本文の要素に届かないので当たらない。
 */
function stopInLink(view: EditorView): false {
  const { state } = view
  if (!view.composing && cursorOf(state) && nextMarks(state).some((mark) => mark.type.name === 'link') && state.storedMarks) {
    view.dispatch(state.tr.setStoredMarks(null).setMeta(caretMarksKey, 'stop'))
  }
  return false
}

/** `onChange` は、続ける装飾が変わった時（どの経路で押しても同じ）。選択も文書も変わらないので、ツールバーの点灯に要る。 */
export function createCaretMarksPlugin(onChange: () => void = () => {}): Plugin<CaretMarksState> {
  let view: EditorView | null = null
  return new Plugin<CaretMarksState>({
    key: caretMarksKey,
    state: { init: () => null, apply: reduce },
    props: { handleDOMEvents: { compositionstart: stopInLink } },
    appendTransaction: (transactions, oldState, newState) => (view?.composing ? null : exitEdgeTransaction(transactions, oldState, newState))
      ?? restoreTransaction(newState, view?.composing === true),
    view: (editorView) => {
      view = editorView
      return {
        update: (updated, previous) => {
          if (caretMarksKey.getState(updated.state)?.marks !== caretMarksKey.getState(previous)?.marks) onChange()
        },
        destroy: () => { view = null },
      }
    },
  })
}

/** 続けている間は true（境界で装飾を外す処理を働かせない）。変換の間に消えた分は、ここで置き直す。 */
export function keepCaretMarks(view: EditorView): boolean {
  if (!caretMarksKey.getState(view.state)) return false
  const tr = view.composing ? null : restoreTransaction(view.state, false)
  if (tr) view.dispatch(tr)
  return true
}

/** 続けている装飾（続けていなければ空）。字を自分で作って入れる経路（ルビ・縦中横の端の確定）が、入れる字に付ける。 */
export function heldCaretMarks(state: EditorState): readonly Mark[] {
  return caretMarksKey.getState(state)?.marks ?? Mark.none
}

/** `state` で続けている装飾を、plugin を持たない作業用の state（`work`）の次の入力へ置く（まとめて入った文字列を 1 文字ずつ試す時）。 */
export function carryCaretMarks(state: EditorState, work: EditorState): EditorState {
  const value = caretMarksKey.getState(state)
  return value ? work.apply(work.tr.setStoredMarks(marksToType(work, value.marks))) : work
}

/**
 * 範囲を選ばずに、その装飾を入れる・切ることができるか（Tiptap の `canSetMark` と同じ条件）。ルビ・縦中横の途中では
 * できない。端の内側（見た目は直後・直前と同じ）では、外側の位置で判定する。
 */
export function canToggleCaretMark(state: EditorState, name: CaretMarkName): boolean {
  if (!cursorOf(state)) return false
  const $cursor = state.doc.resolve(typingPosition(state))
  const type: MarkType | undefined = state.schema.marks[name]
  if (!type || !$cursor.parent.isTextblock || !$cursor.parent.type.allowsMarkType(type)) return false
  const marks = nextMarks(state)
  return Boolean(type.isInSet(marks)) || !marks.some((mark) => mark.type.excludes(type))
}

/** ルビ・縦中横の端の内側で、次に打つ字にその装飾が付くか（ボタンの点灯）。端の内側でなければ null（今までの判定に任せる）。 */
export function isCaretMarkOnAtEdge(state: EditorState, name: CaretMarkName): boolean | null {
  if (!cursorOf(state) || typingPosition(state) === state.selection.head) return null
  return nextMarks(state).some((mark) => mark.type.name === name)
}
