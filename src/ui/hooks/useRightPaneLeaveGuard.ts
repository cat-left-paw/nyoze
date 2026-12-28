import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { RightPaneTab } from '../components/RightPaneTabBar'
import { getUiText, type UiTextKey } from '../i18n/uiText'
import { readUnsavedRightPaneNotice, registerRightPaneDraft, requestRightPaneLeave } from '../utils/rightPaneDraftGuard'
import type { useAppUiState } from './useAppUiState'

type Ui = Pick<ReturnType<typeof useAppUiState>, 'rightPaneTab' | 'setRightPaneTab' | 'uiLanguageMode' | 'showLineBreakPolicyNotice'>

/** 欄の側: 描かれている間だけ登録する。`unsavedNotice` は、下書きが未保存の時だけ文の key。 */
export function useRightPaneDraft(unsavedNotice: UiTextKey | null, requestLeave: () => boolean) {
  const latest = useRef({ unsavedNotice, requestLeave })
  latest.current = { unsavedNotice, requestLeave }
  useLayoutEffect(() => registerRightPaneDraft({
    unsavedNotice: () => latest.current.unsavedNotice,
    requestLeave: () => latest.current.requestLeave(),
  }), [])
}

/** 離れる側（App）: 右ペインのタブの切り替えと、窓を閉じる・終了。 */
export function useRightPaneLeaveGuard(ui: Ui) {
  const latest = useRef(ui)
  latest.current = ui
  /** 替えた（か、すでにそのタブ）なら true。下書きがあって止めたら false（知らせは欄の中に出る）。 */
  const setRightPaneTab = useCallback((tab: RightPaneTab): boolean => {
    const now = latest.current
    if (now.rightPaneTab !== tab && requestRightPaneLeave()) return false
    now.setRightPaneTab(tab)
    return true
  }, [])
  /** 保存していない下書きがあれば、知らせを出して true（閉じない）。 */
  const blocksWindowClose = useCallback((): boolean => {
    const notice = readUnsavedRightPaneNotice()
    if (!notice) return false
    const now = latest.current
    now.showLineBreakPolicyNotice(getUiText(now.uiLanguageMode, notice), false, 9000)
    return true
  }, [])
  // 未保存の文書が無い窓は、main が確認なしに閉じる。段落プレーン編集・入力面と同じ形で、ここで止める
  // （main は `will-prevent-unload` で、終了の途中の状態を捨てる）。
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (!blocksWindowClose()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [blocksWindowClose])
  return { setRightPaneTab, blocksWindowClose }
}
