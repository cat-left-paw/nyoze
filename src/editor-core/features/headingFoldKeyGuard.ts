import { TextSelection, type EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { buildUnfoldTransaction, findFoldsHiding, headingFoldPluginKey } from '../extensions/headingFold'
import { resolveOutsideInlineContainerEdge } from './inlineContainerEdge'

/**
 * RELEASE-FIX1-C C4: 折りたたんで見えない本文を、キーで消したり、見えない所へ段落を作ったりしないための、操作の前の判定。
 *
 * 隠れた本文と隣り合うのは、折りたたんだ見出しの末尾と、その章の次の見出しの先頭だけ。
 * - Backspace（次の見出しの先頭）・Delete（折りたたんだ見出しの末尾）: 章を開くだけで、本文は変えない。
 * - Enter（同じ 2 か所）: 章を開いてから、今までどおり段落を作る。
 * - ⌥・Ctrl を伴う削除は、語の単位で隠れた本文まで消し得るので、間に語の字が無ければ（「。」だけなど）同じく開く。
 *   ⌘ は行の端までなので、端にあるときだけ。
 * - Mac の Control+H・Control+D・Control+K・⌥D・Control+⌥+Backspace も、同じ削除として扱う。
 * 範囲を選んでいるときは何もしない。
 */
const WORD_CHARACTER = /[\p{L}\p{N}]/u

/** caret の前（後ろ）が、隠れた本文に接しているとき、それを隠している見出し。接していなければ空。 */
function foldsNextToCaret(state: EditorState, side: 'before' | 'after', options: { byWord: boolean; insideRubyEnd: boolean }): number[] {
  const folded = headingFoldPluginKey.getState(state)?.folded ?? []
  const { selection, doc } = state
  if (folded.length === 0 || !(selection instanceof TextSelection) || !selection.empty) return []
  const caret = selection.head
  const pos = side === 'after' && !options.insideRubyEnd ? caret : resolveOutsideInlineContainerEdge(doc, caret)
  const $pos = doc.resolve(pos)
  const blockStart = $pos.before(1)
  const blockEnd = $pos.after(1)
  if (side === 'before') {
    // 先頭 = 祖先がどれも最初の子で、段落の中の位置も 0。
    if (pos !== blockStart + $pos.depth && !(options.byWord && !WORD_CHARACTER.test(doc.textBetween(blockStart, pos)))) return []
    const previous = doc.resolve(blockStart).nodeBefore
    return previous ? findFoldsHiding(doc, folded, blockStart - previous.nodeSize) : []
  }
  if (pos !== blockEnd - $pos.depth && !(options.byWord && !WORD_CHARACTER.test(doc.textBetween(pos, blockEnd)))) return []
  return blockEnd < doc.content.size ? findFoldsHiding(doc, folded, blockEnd) : []
}

const foldChangeSinks = new WeakMap<EditorView, () => void>()
/** キーで章を開いたことを、右のアウトラインの表示へ伝える（本文が変わらないので、全文の同期は走らない）。 */
export function registerHeadingUnfoldSink(view: EditorView, sink: () => void): void {
  foldChangeSinks.set(view, sink)
}

function unfold(view: EditorView, positions: readonly number[]): void {
  view.dispatch(buildUnfoldTransaction(view.state, positions).scrollIntoView())
  foldChangeSinks.get(view)?.()
}

type DeletionKey = {
  side: 'before' | 'after'
  byWord: boolean
  /** ルビの末尾の内側も段落の末尾とみなすか。素の Delete は、そこではルビを丸ごと消す今までの動き（隠れた本文に触れない）。 */
  insideRubyEnd: boolean
}

/** 削除のキーと、その向き。Tiptap の Mac の keymap（`Ctrl-h` など）と、Chromium の Control+K を含む。 */
function resolveDeletionKey(event: KeyboardEvent, isMac: boolean): DeletionKey | null {
  const byWord = event.altKey || event.ctrlKey
  if (event.key === 'Delete') return { side: 'after', byWord, insideRubyEnd: byWord || event.metaKey }
  if (event.key === 'Backspace') return { side: isMac && event.ctrlKey && event.altKey ? 'after' : 'before', byWord, insideRubyEnd: true }
  if (!isMac || event.metaKey || event.shiftKey || event.ctrlKey === event.altKey) return null
  if (event.ctrlKey && event.code === 'KeyH') return { side: 'before', byWord: false, insideRubyEnd: true }
  if (event.code === 'KeyD' || (event.ctrlKey && event.code === 'KeyK')) return { side: 'after', byWord: false, insideRubyEnd: true }
  return null
}

/**
 * keydown の最初に呼ぶ。true を返したら、そのキーは処理した（章を開いただけ）。Enter は開いた後に false を返し、
 * 今までの処理へ続ける。
 */
export function handleHeadingFoldEditingKey(view: EditorView, event: KeyboardEvent): boolean {
  if (view.composing || !view.editable || event.isComposing || event.keyCode === 229) return false
  if ((headingFoldPluginKey.getState(view.state)?.folded.length ?? 0) === 0) return false // 折りたたみが無ければ、何も読まない
  const deletion = resolveDeletionKey(event, /Mac/.test(view.dom.ownerDocument.defaultView?.navigator.platform ?? ''))
  if (deletion) {
    const folds = foldsNextToCaret(view.state, deletion.side, deletion)
    if (folds.length === 0) return false
    unfold(view, folds)
    return true
  }
  if (event.key === 'Enter' && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey) {
    const options = { byWord: false, insideRubyEnd: true }
    const folds = [...foldsNextToCaret(view.state, 'after', options), ...foldsNextToCaret(view.state, 'before', options)]
    if (folds.length > 0) unfold(view, folds)
  }
  return false
}
