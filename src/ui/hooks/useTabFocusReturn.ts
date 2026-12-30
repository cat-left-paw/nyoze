import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { EditorCoreHandle } from '../../editor-core/types'
import { focusPlainEditingField } from '../utils/plainEditingFieldFocus'

/**
 * EDITOR-TAB-SWITCH-FOCUS1: タブ列で文書を切り替えた・タブを閉じた後、入力の位置を本文へ戻す。
 *
 * - 渡してよいかの判定は、File Explorer から開くとき（`openDocumentWithFocus`）と同じ: 押したタブがまだ focus を持って
 *   いる・誰も持っていないときだけ。待つ間に検索欄やほかの窓へ移っていたら奪わない。
 * - 切り替えたときも、切り替えた文書の描画の後（layout effect）に渡す。Source Mode を閉じた直後は、本文がまだ隠れていて
 *   focus を受け取れない（以前の入力方式）。
 * - 戻した scroll の位置を変えない（caret の見える所まで動かさない）。
 * - 閉じるときは、押した「×」がタブごと消えるので、そのタブが消えた描画の後（layout effect）に、誰も focus を
 *   持っていないことを確かめて渡す。取りやめたときは渡さず、待つのもやめる（後で別の理由でタブが消えても渡さない）。
 *   timer・rAF は使わない。
 */
export function useTabFocusReturn(options: {
  tabs: readonly { id: string }[]
  /** その場のタブの一覧（render を待たない）。 */
  readTabs: () => readonly { id: string }[]
  getCore: () => EditorCoreHandle | null
  /** 元のテキストを表示中なら、その欄。 */
  getSourceField: () => { focus(): void } | null
  switchTab: (tabId: string) => Promise<'switched' | 'cancelled'>
  closeTab: (tabId: string) => Promise<void>
}) {
  const { tabs, switchTab, closeTab } = options
  const optionsRef = useRef(options)
  optionsRef.current = options
  const closingRef = useRef<string | null>(null)
  const [switched, setSwitched] = useState<{ handoffFrom: Element | null } | null>(null)

  const handToEditor = useCallback((handoffFrom: Element | null) => {
    const { getCore, getSourceField } = optionsRef.current
    if (focusPlainEditingField(getSourceField(), handoffFrom)) return
    getCore()?.focusCurrentEditingOwner(handoffFrom, { keepScroll: true })
  }, [])

  useLayoutEffect(() => {
    if (switched) handToEditor(switched.handoffFrom)
  }, [switched, handToEditor])

  useLayoutEffect(() => {
    const closing = closingRef.current
    if (closing === null || tabs.some((tab) => tab.id === closing)) return
    closingRef.current = null
    handToEditor(null)
  }, [tabs, handToEditor])

  const switchTabWithFocus = useCallback(async (tabId: string) => {
    const handoffFrom = document.activeElement
    if (await switchTab(tabId) === 'switched') setSwitched({ handoffFrom })
  }, [switchTab])

  const closeTabWithFocus = useCallback(async (tabId: string) => {
    closingRef.current = tabId
    try {
      await closeTab(tabId)
    } finally {
      if (closingRef.current === tabId && optionsRef.current.readTabs().some((tab) => tab.id === tabId)) closingRef.current = null
    }
  }, [closeTab])

  return { switchTabWithFocus, closeTabWithFocus }
}
