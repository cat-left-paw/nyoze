import type { EditorState } from '@tiptap/pm/state'
import type { CommandAvailability } from '../types'
import { canToggleCaretMark, isCaretMarkOnAtEdge, type CaretMarkName } from './caretMarks'
import {
  isNoteAnchorNodeSelection,
  resolveNoteAnchorContextId,
  selectionTouchesNoteAnchor,
} from './noteAnchorProtection'
import { resolveSelectedTcyRanges } from './tcyFormatting'
import { isPageBreakNodeSelected, resolveCurrentDirectiveDescriptor } from '../commands/customBlockDirectiveCommands'
import { formatDirectiveToken } from '../io/customBlockDirective'
import { hasDocumentText } from './documentTextPresence'
import { canReparseParagraphAtSelection } from './paragraphReparse/reparseCommand'

type ActiveMarksSnapshot = {
  isBold: boolean
  isItalic: boolean
  isStrike: boolean
  isHighlight: boolean
  isUnderline: boolean
  isInlineCode: boolean
  isBulletList: boolean
  isOrderedList: boolean
  isBlockquote: boolean
  isCodeBlock: boolean
}

type BuildCommandAvailabilityInput = {
  state: EditorState
  composing: boolean
  /**
   * Undo/Redo 専用の composition gate。
   * 省略時は `composing` と同じ。局所 IME slot の `armed` はここへ載せない
   * （`composing` 側には残し、他 command は従来どおり無効化する）。
   */
  historyComposing?: boolean
  canMoveListUp: boolean
  canMoveListDown: boolean
  canUndo: boolean
  canRedo: boolean
  active: ActiveMarksSnapshot
  enableRuby: boolean
}

function resolveChecklistState(state: EditorState): boolean {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name !== 'listItem') continue
    return node.attrs.checked === true || node.attrs.checked === false
  }
  return false
}

function resolveHeadingState(state: EditorState): false | number {
  const parentType = state.selection.$from.parent.type.name
  if (parentType !== 'heading') return false
  return (state.selection.$from.parent.attrs.level as number) ?? 1
}

function resolveParagraphPlainState(state: EditorState): boolean {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    let insideListItem = false
    for (let d = depth - 1; d > 0; d--) {
      if ($from.node(d).type.name === 'listItem') {
        insideListItem = true
        break
      }
    }
    if (insideListItem) continue

    const typeName = $from.node(depth).type.name
    if (
      typeName === 'paragraph' ||
      typeName === 'heading' ||
      typeName === 'codeBlock' ||
      typeName === 'html_block_atom'
    ) {
      return true
    }
  }
  return false
}

export function buildCommandAvailability({
  state,
  composing,
  historyComposing,
  canMoveListUp,
  canMoveListDown,
  canUndo,
  canRedo,
  active,
  enableRuby,
}: BuildCommandAvailabilityInput): CommandAvailability {
  const { from, to } = state.selection
  const hasSelection = from !== to
  const hasNonAnchorTextSelection = hasSelection && !isNoteAnchorNodeSelection(state)
  const hasTcyClearTarget = resolveSelectedTcyRanges(state).length > 0
  const touchesNoteAnchor = selectionTouchesNoteAnchor(state)
  const noteAnchorContextId = resolveNoteAnchorContextId(state)
  const blockNoteAnchorEdits = touchesNoteAnchor && !composing
  const directiveDescriptor = resolveCurrentDirectiveDescriptor(state)
  const blockDirectiveToken = directiveDescriptor ? formatDirectiveToken(directiveDescriptor) : null
  const historyBlocked = historyComposing ?? composing

  // CARET-MARKS1: 範囲を選んでいなくても、入力の位置に装飾を置ける所なら押せる（次に打つ字から付く）。付箋のマーカーの隣でも
  // 押せる（マーカーは変わらない。押せないと、入れた装飾をボタンで切れない）。
  const canToggleMark = (name: CaretMarkName) =>
    !composing && (hasSelection ? !blockNoteAnchorEdits : canToggleCaretMark(state, name))
  // ルビ・縦中横の端の内側（見た目は直後・直前と同じ）では、外側の装飾で点灯する。
  const isMarkOn = (name: CaretMarkName, measured: boolean) => isCaretMarkOnAtEdge(state, name) ?? measured

  return {
    hasSelection,
    hasNonAnchorTextSelection,
    canBold: canToggleMark('bold'),
    canItalic: canToggleMark('italic'),
    canStrike: canToggleMark('strike'),
    canHighlight: canToggleMark('highlight'),
    canUnderline: canToggleMark('underline'),
    canInlineCode: canToggleMark('code'),
    canClearFormat: (hasSelection || hasTcyClearTarget) && !composing && !blockNoteAnchorEdits,
    canBlockTransforms: !composing && !blockNoteAnchorEdits,
    canUndo: !historyBlocked && canUndo,
    canRedo: !historyBlocked && canRedo,
    canInsertRuby: hasSelection && !composing && enableRuby && !blockNoteAnchorEdits,
    canParagraphPlain: !composing && resolveParagraphPlainState(state),
    canToggleTcy: hasSelection && !composing && !blockNoteAnchorEdits,
    canCopy: hasSelection && !composing,
    canCut: hasSelection && !composing && !blockNoteAnchorEdits,
    canPaste: !composing,
    canSelectAll: !composing && hasDocumentText(state.doc),
    canMoveListUp: canMoveListUp,
    canMoveListDown: canMoveListDown,
    isHeading: resolveHeadingState(state),
    isBold: isMarkOn('bold', active.isBold),
    isItalic: isMarkOn('italic', active.isItalic),
    isStrike: isMarkOn('strike', active.isStrike),
    isHighlight: isMarkOn('highlight', active.isHighlight),
    isUnderline: isMarkOn('underline', active.isUnderline),
    isInlineCode: isMarkOn('code', active.isInlineCode),
    isBulletList: active.isBulletList,
    isOrderedList: active.isOrderedList,
    isChecklist: resolveChecklistState(state),
    isBlockquote: active.isBlockquote,
    isCodeBlock: active.isCodeBlock,
    canBlockDirective: !composing,
    // EDITOR-PARAGRAPH-REPARSE1: 構造だけの判定（段落・見出しの中の選択）。実行できない場面は command が 'unavailable' を返す。
    canReparseParagraph: !composing && canReparseParagraphAtSelection(state),
    blockDirectiveToken,
    canDeletePageBreak: !composing && isPageBreakNodeSelected(state),
    noteAnchorContextId,
    touchesNoteAnchor,
    canShowNoteInPanel: noteAnchorContextId !== null && !composing,
    canDeleteNoteAnchor: noteAnchorContextId !== null && !composing,
  }
}
