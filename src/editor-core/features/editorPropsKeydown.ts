import type { EditorState, Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import type { LineBreakPolicy } from '../types'
import { handleHomeEndKey, resetHomeEndState } from './homeEndNavigation'
import { handlePageUpDownKey } from './pageUpDownNavigation'
import { handleHeadingFoldStartArrowKey } from './headingFoldStartArrowNavigation'
import { handleRubyBoundaryArrowKey } from './rubyBoundaryArrowNavigation'
import { handleNoteAnchorDeleteKey } from './noteAnchorDeleteKey'
import { handleRubyBaseBackspaceKey } from './rubyBoundarySelection'
import { handleListTabKey } from './listTabNavigation'
import { runRegularBodyShiftEnter } from './lineBreakCommands'
import { runVerticalRlArrowNavigationCommand } from './verticalRlArrowNavigationAdapter'
import { handleInlineNodeDeletion } from './inlineNodeDeletion'
import { moveSelectionOutOfInlineContainerEdge } from './inlineContainerEdge'
import { handleHeadingFoldEditingKey } from './headingFoldKeyGuard'

type Dispatch = (tr: Transaction) => void
type LogPush = (event: string, detail: string) => void

type CreateEditorPropsKeyDownHandlerOptions = {
  getIsComposing: (viewComposing: boolean) => boolean
  /**
   * bare Arrow が上記の特殊 handler に掴まれず、共有navigationのresolve成功後に呼ぶ。
   * macOS Arrow scroll clamp など、dispatch直前の既存表示副作用用。
   */
  onBareArrowNavigationKeydown?: (view: EditorView, event: KeyboardEvent) => void
  noteTypewriterKeyboardNavigationIntent?: (
    event: KeyboardEvent,
    view: EditorView,
  ) => void
  /** Typewriter のジャンプ抑制（値は typewriterSuppression と同期） */
  noteTypewriterJumpNavigationSuppress?: (
    source:
      | 'home-end-page'
      | 'page-up-down'
      | 'outline-search-scroll'
      | 'pointer-click'
      | 'fold-toggle'
      | 'viewport-restore'
      | 'programmatic-scroll',
  ) => void
  getLineBreakPolicy: () => LineBreakPolicy
  deleteHorizontalRuleWithKey: (
    state: EditorState,
    event: KeyboardEvent,
    dispatch?: Dispatch,
  ) => string | null
  shouldBlockShiftEnterInRegularBody: (
    state: EditorState,
    lineBreakPolicy: LineBreakPolicy,
  ) => boolean
  shouldInsertHardBreakOnShiftEnterInRegularBody: (
    state: EditorState,
    lineBreakPolicy: LineBreakPolicy,
  ) => boolean
  pushLog: LogPush
}

export function createEditorPropsKeyDownHandler({
  getIsComposing,
  onBareArrowNavigationKeydown,
  noteTypewriterKeyboardNavigationIntent,
  noteTypewriterJumpNavigationSuppress,
  getLineBreakPolicy,
  deleteHorizontalRuleWithKey,
  pushLog,
}: CreateEditorPropsKeyDownHandlerOptions): (view: EditorView, event: KeyboardEvent) => boolean {
  return (view: EditorView, event: KeyboardEvent): boolean => {
    noteTypewriterKeyboardNavigationIntent?.(event, view)

    // Home / End 2段階移動（通常エディタ専用）
    if (event.key === 'Home' || event.key === 'End') {
      const handled = handleHomeEndKey(view, event, {
        getIsComposing: () => getIsComposing(view.composing),
        pushLog,
      })
      if (handled) {
        noteTypewriterJumpNavigationSuppress?.('home-end-page')
      }
      return handled
    }
    // Home/End 以外のキーで2段階状態をリセット
    resetHomeEndState()

    // RELEASE-FIX1-C C6: ルビ・縦中横の端の内側での Enter / Shift+Enter は、外側で行う。
    if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229 && !getIsComposing(view.composing)) {
      moveSelectionOutOfInlineContainerEdge(view)
    }
    // RELEASE-FIX1-C C4: 折りたたんで見えない本文に触れるキーは、先に章を開く。
    if (!getIsComposing(view.composing) && handleHeadingFoldEditingKey(view, event)) {
      event.preventDefault()
      pushLog('command', 'unfold heading before editing next to hidden content')
      return true
    }

    if ((event.key === 'Backspace' || event.key === 'Delete') && !getIsComposing(view.composing) && handleInlineNodeDeletion(view, event)) {
      return true
    }

    if (handleRubyBaseBackspaceKey(view, event, { pushLog })) {
      return true
    }

    if (handleNoteAnchorDeleteKey(view, event)) {
      pushLog('command', 'blocked noteAnchor delete key')
      return true
    }

    if (
      handlePageUpDownKey(view, event, {
        getIsComposing: () => getIsComposing(view.composing),
        pushLog,
      })
    ) {
      noteTypewriterJumpNavigationSuppress?.('page-up-down')
      return true
    }

    if (
      handleHeadingFoldStartArrowKey(view, event, {
        getIsComposing: () => getIsComposing(view.composing),
        pushLog,
      })
    ) {
      return true
    }

    if (
      handleRubyBoundaryArrowKey(view, event, {
        getIsComposing: () => getIsComposing(view.composing),
        pushLog,
      })
    ) {
      return true
    }

    // リスト文脈の Tab / Shift+Tab（フォーカス流出防止 + indent/outdent）
    if (
      handleListTabKey(view, event, {
        getIsComposing: () => getIsComposing(view.composing),
      })
    ) {
      return true
    }

    if (!getIsComposing(view.composing)) {
      const deleted = deleteHorizontalRuleWithKey(view.state, event, (tr) => view.dispatch(tr))
      if (deleted) {
        event.preventDefault()
        pushLog('command', `deleteHorizontalRule(${deleted})`)
        return true
      }
    }

    // Block Mod-Enter so the HardBreak extension's default shortcut does not
    // insert a hard break in paragraph / heading.  The visible line break it
    // creates desynchronises the document structure and Paragraph Plain view.
    if (
      event.key === 'Enter' &&
      (event.metaKey || event.ctrlKey) &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault()
      pushLog('lineBreakGuard', 'blocked Mod-Enter hardBreak in regular editor')
      return true
    }

    if (
      event.key === 'Enter' &&
      event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      const result = runRegularBodyShiftEnter({
        state: view.state,
        lineBreakPolicy: getLineBreakPolicy(),
        dispatch: (tr) => view.dispatch(tr),
      })
      if (result === 'inserted-hard-break') {
        event.preventDefault()
        pushLog('lineBreakGuard', 'inserted hardBreak in strict paragraph/heading')
        return true
      }
      if (result === 'blocked') {
        event.preventDefault()
        pushLog('lineBreakGuard', 'blocked Shift+Enter in regular paragraph/heading')
        return true
      }
    }

    if (
      (event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight') &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.shiftKey
    ) {
      if (!getIsComposing(view.composing)) {
        const writingMode =
          view.dom.ownerDocument.defaultView?.getComputedStyle?.(view.dom).writingMode ?? ''
        const navigation = runVerticalRlArrowNavigationCommand({
          view,
          event,
          writingMode,
          dispatch: (transaction) => view.dispatch(transaction),
          beforeDispatch: () => onBareArrowNavigationKeydown?.(view, event),
        })
        if (navigation.handled) {
          event.preventDefault()
          return true
        }
      }
      onBareArrowNavigationKeydown?.(view, event)
    }

    return false
  }
}
