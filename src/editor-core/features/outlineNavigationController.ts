import type { Editor } from '@tiptap/core'
import { Selection } from '@tiptap/pm/state'
import { collectHeadingUiState } from './outlineTracking'
import {
  extractFoldPreview,
  findFoldedAncestor,
  headingFoldPluginKey,
  resolveFoldRange,
} from '../extensions/headingFold'
import type { HeadingInfo, HeadingUiSnapshot } from '../types'
import { PM_SCROLL_MARGIN, revealCaret } from './inputSurface/navigation/scroll'

type LogPush = (event: string, detail: string) => void

type CreateOutlineNavigationControllerOptions = {
  editor: Editor
  getIsComposing: () => boolean
  pushLog: LogPush
  emitFoldChange: () => void
  /** scrollToPos / 検索ジャンプ等のプログラム選択の直前 */
  noteTypewriterProgrammaticJump?: () => void
  /** 見出し折りたたみトグル直前（UI / shortcut / クリック） */
  noteTypewriterFoldToggleJump?: () => void
}

export type ScrollToPosOptions = {
  /**
   * false: 本文・入力欄へ focus を移さず、選択と scroll だけを行う（検索の一致への移動。入力の方式に依らない。
   * PUBLICATION-EXPORT-S1 の (7) と PIS-SEARCH-ENTER）。省略・true は今どおり focus する（アウトライン・付箋など）。
   */
  readonly focus?: boolean
}

export function createOutlineNavigationController({
  editor,
  getIsComposing,
  pushLog,
  emitFoldChange,
  noteTypewriterProgrammaticJump,
  noteTypewriterFoldToggleJump,
}: CreateOutlineNavigationControllerOptions): {
  toggleHeading: (level: number) => void
  getHeadings: () => HeadingInfo[]
  getHeadingSnapshot: () => HeadingUiSnapshot
  getActiveHeadingIndex: () => number
  toggleHeadingFold: (pos: number) => void
  getFoldedHeadingPositions: () => Set<number>
  unfoldAll: () => void
  scrollToPos: (pos: number, options?: ScrollToPosOptions) => void
  getHeadingPreview: (pos: number) => string
  jumpToPreviousHeading: () => boolean
  jumpToNextHeading: () => boolean
  toggleCurrentHeadingFold: () => boolean
} {
  function getHeadingSnapshot(): HeadingUiSnapshot {
    const pluginState = headingFoldPluginKey.getState(editor.state)
    return collectHeadingUiState({
      doc: editor.state.doc,
      selectionFrom: editor.state.selection.from,
      foldedHeadingPositions: pluginState?.folded ?? [],
    })
  }

  function getHeadings(): HeadingInfo[] {
    return getHeadingSnapshot().headings
  }

  function getActiveHeadingIndex(): number {
    return getHeadingSnapshot().activeHeadingIndex
  }

  function toggleHeading(level: number): void {
    if (getIsComposing()) return
    if (level <= 0) {
      editor.chain().focus().setParagraph().run()
      pushLog('command', 'toggleHeading(0)')
      return
    }
    if (editor.isActive('heading', { level })) {
      editor.chain().focus().setParagraph().run()
    } else {
      editor.chain().focus().toggleHeading({ level: level as 1 | 2 | 3 | 4 | 5 | 6 }).run()
    }
    pushLog('command', `toggleHeading(${level})`)
  }

  function toggleHeadingFold(pos: number): void {
    noteTypewriterFoldToggleJump?.()
    editor.commands.toggleHeadingFold(pos)
    pushLog('command', `toggleHeadingFold pos=${pos}`)
    emitFoldChange()
  }

  function getFoldedHeadingPositions(): Set<number> {
    const pluginState = headingFoldPluginKey.getState(editor.state)
    return new Set(pluginState?.folded ?? [])
  }

  function unfoldAll(): void {
    editor.commands.unfoldAll()
    pushLog('command', 'unfoldAll')
    emitFoldChange()
  }

  /**
   * `options.focus === false` のとき、本文・入力欄へ focus を移さない。focus すると、以前の入力方式では Tiptap の focus が
   * requestAnimationFrame で本文へ、PIS では focus command が同期で入力欄へ focus し、検索欄は `setTimeout(0)` で focus を
   * 取り戻すので、その間に押した Enter が本文・入力欄に届いて段落が分かれていた（続けて押した 2 回目の Enter。非干渉の起動で
   * 確かめた）。focus の後に行っていた caret の reveal（以前の入力方式は PM の `scrollIntoView`、PIS は `caretReveal.ts`）は、
   * DOM の選択が本文・入力欄にないと行われないので、どちらの方式も PM と同じ規則（`scrollMargin` 5 px）の `revealCaret` で行う。
   * timer・rAF は足さない。
   */
  function scrollToPos(pos: number, options: ScrollToPosOptions = {}): void {
    noteTypewriterProgrammaticJump?.()
    const docSize = editor.state.doc.content.size
    const safePos = Math.max(0, Math.min(pos, docSize))

    // Auto-unfold if target is inside a folded section.
    const pluginState = headingFoldPluginKey.getState(editor.state)
    if (pluginState && pluginState.folded.length > 0) {
      const ancestor = findFoldedAncestor(editor.state.doc, pluginState.folded, safePos)
      if (ancestor >= 0) {
        editor.commands.toggleHeadingFold(ancestor)
        emitFoldChange()
      }
    }

    try {
      const resolvedPos = editor.state.doc.resolve(safePos)
      const selection = Selection.near(resolvedPos, 1)
      editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView())
      const focus = options.focus !== false
      if (focus) editor.commands.focus()
      const targetNode = editor.view.nodeDOM(safePos)
      const targetElement =
        targetNode instanceof Element
          ? targetNode
          : targetNode instanceof Text
            ? targetNode.parentElement
            : null
      const blockTarget = targetElement?.closest(
        'h1, h2, h3, h4, h5, h6, p, li, blockquote, pre',
      )

      if (blockTarget) {
        blockTarget.scrollIntoView({ block: 'start', inline: 'nearest' })
      }
      if (!focus) {
        const head = editor.state.selection.head
        revealCaret(editor.view, editor.view.coordsAtPos(head, 1), head, { margin: PM_SCROLL_MARGIN })
      }
    } catch {
      // pos may be unreachable in some edge cases; silently ignore.
    }
  }

  function getHeadingPreview(pos: number): string {
    const range = resolveFoldRange(editor.state.doc, pos)
    if (!range) return ''
    return extractFoldPreview(editor.state.doc, range.from, range.to)
  }

  function jumpToPreviousHeading(): boolean {
    // キャレットが所属する「現在見出し」を起点にし、その 1 つ手前を previous とする。
    // selection.from が heading.pos ちょうどでも、heading.pos + 1 以降にあっても
    // `resolveActiveHeadingIndex` が正しく所属見出しを返すので、境界条件で
    // 1 つ飛ばしてしまう旧バグ (cursorPos との大小比較のみに頼る実装) を避けられる。
    const snapshot = getHeadingSnapshot()
    const { headings, activeHeadingIndex } = snapshot
    if (headings.length === 0) return false
    if (activeHeadingIndex > 0) {
      scrollToPos(headings[activeHeadingIndex - 1].pos)
      return true
    }
    // キャレットが最初の見出しより前にあるときだけ、そこから最初の見出しに寄せる。
    if (activeHeadingIndex === -1) {
      scrollToPos(headings[0].pos)
      return true
    }
    return false
  }

  function jumpToNextHeading(): boolean {
    const snapshot = getHeadingSnapshot()
    const { headings, activeHeadingIndex } = snapshot
    if (headings.length === 0) return false
    const nextIndex = activeHeadingIndex + 1
    if (nextIndex < headings.length) {
      scrollToPos(headings[nextIndex].pos)
      return true
    }
    return false
  }

  function toggleCurrentHeadingFold(): boolean {
    const snapshot = getHeadingSnapshot()
    const activeIndex = snapshot.activeHeadingIndex
    if (activeIndex < 0) return false
    if (activeIndex >= snapshot.headings.length) return false
    toggleHeadingFold(snapshot.headings[activeIndex].pos)
    return true
  }

  return {
    toggleHeading,
    getHeadings,
    getHeadingSnapshot,
    getActiveHeadingIndex,
    toggleHeadingFold,
    getFoldedHeadingPositions,
    unfoldAll,
    scrollToPos,
    getHeadingPreview,
    jumpToPreviousHeading,
    jumpToNextHeading,
    toggleCurrentHeadingFold,
  }
}
