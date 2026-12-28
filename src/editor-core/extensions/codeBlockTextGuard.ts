import type { InputRule } from '@tiptap/core'
import type { EditorView } from '@tiptap/pm/view'
import { replaceInlineNodesWithCodeText, textblocksHaveNoteAnchor } from '../features/codeBlockText'
import { notifyEditorAction } from '../features/editorActionNotice'

/**
 * RELEASE-FIX1-C C5: 段落の先頭で「``` 」「~~~ 」と打ってコードブロックにする入力規則を、文字を失わない形にする。
 * 元の規則（`setBlockType`）は、ルビ・縦中横・画像・inline HTML を消すので、その前に、保存と同じ書き方の文字へ
 * 置き換える（同じ transaction。Undo 1 回・直後の Backspace で元へ戻る）。
 * 付箋のマーカーを含む段落は変えず、理由を知らせる（打った文字はそのまま入る）。
 */
export function keepInlineTextInCodeBlockRule(rule: InputRule, getView: () => EditorView): InputRule {
  return {
    find: rule.find,
    undoable: rule.undoable,
    handler: (props) => {
      const { state, range } = props
      if (textblocksHaveNoteAnchor(state.doc, range.from, range.from)) {
        notifyEditorAction(getView(), { kind: 'code-block-note-anchor' })
        return null
      }
      // 記号は段落の先頭にあるので、置き換える node はどれも `range` より後ろにある（`range` はずれない）。
      replaceInlineNodesWithCodeText(state.tr, range.from, range.from)
      return rule.handler(props)
    },
  }
}
