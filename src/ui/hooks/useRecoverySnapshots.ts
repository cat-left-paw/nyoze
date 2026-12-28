import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { subscribeInputSurfaceNotice } from '../../editor-core/features/inputSurface/documentAction'
import { subscribeParagraphPlainContent } from '../../editor-core/features/paragraphPlainPendingChanges'
import type { EditorCoreHandle } from '../../editor-core/types'
import { loadRecoverySnapshotsEnabled, saveRecoverySnapshotsEnabled } from '../../settings/storage'
import { getUiText } from '../i18n/uiText'
import { createRecoverySnapshotPlanner, type RecoveryPorts } from '../recovery/recoverySnapshotPlanner'
import type { useAppUiState } from './useAppUiState'
import type { SourceModeController } from './useSourceModeController'

type Ui = ReturnType<typeof useAppUiState>
export type RecoveryPlanner = ReturnType<typeof createRecoverySnapshotPlanner>

export function useRecoverySnapshots(ui: Ui, coreRef: RefObject<EditorCoreHandle | null>, source: SourceModeController) {
  const latest = useRef(ui)
  latest.current = ui
  const enabled = useRef<boolean | null>(null)
  const [value, setValue] = useState<boolean | null>(null)
  const [planner] = useState(() => {
    const ports: RecoveryPorts = {
      readTabs: ui.readTabs, readActiveTabId: ui.readActiveTabId,
      readEditor: ui.documentIdentity.readEditor, readSource: ui.documentIdentity.readSource,
      readDraft: source.getValue,
      isComposing: () => coreRef.current?.isComposing() !== false || source.isComposing()
        // 段落プレーン編集の入力欄で変換中（未確定の文字はあるが、まだ読めない）。「無くなった」と読み違えて控えを消さない。
        || (coreRef.current.hasParagraphPlainPendingOverlayChanges() && coreRef.current.readPendingParagraphText() === null),
      version: () => coreRef.current!.getMarkdownVersion(),
      peekMarkdown: () => coreRef.current!.peekMarkdown(),
      paragraphPlainPending: () => coreRef.current?.readPendingParagraphText() ?? null,
      retainedText: () => coreRef.current?.readRetainedInputText() ?? null,
      enabled: () => enabled.current === true,
      now: () => performance.now(),
      schedule(run, delay) {
        const timer = setTimeout(run, delay)
        return () => clearTimeout(timer)
      },
      write(request, done) {
        window.nyozeBridge!.recovery.write(request).then(done, () => done({ ok: false, code: 'closed' }))
      },
      clear(request, done) {
        window.nyozeBridge!.recovery.clear(request).then(done, () => done({ ok: false, code: 'closed' }))
      },
      notice: () => latest.current.showLineBreakPolicyNotice(getUiText(latest.current.uiLanguageMode, 'recovery.writeFailed'), false),
    }
    return createRecoverySnapshotPlanner(ports)
  })

  const { recoveryRef, documentIdentity } = ui
  useLayoutEffect(() => {
    recoveryRef.current = planner
    let live = true
    void loadRecoverySnapshotsEnabled().then(next => {
      if (!live || enabled.current !== null) return
      enabled.current = next
      setValue(next)
      planner.settingChanged()
    })
    // The session exists before CodeMirror mounts. Its attachment publishes the first draft.
    let attached = false
    const unsubscribe = source.subscribe(() => {
      const ready = source.hasEditor() && !!documentIdentity.readSource()
      if (ready && !attached) planner.sourceEntered()
      attached = ready
    })
    // 本文に入っていない文字（段落プレーン編集の入力欄、入力面に残った文字）が変わった。
    const offPlain = subscribeParagraphPlainContent(planner.uncommittedChanged)
    const offRetained = subscribeInputSurfaceNotice(planner.uncommittedChanged)
    const onEnd = () => queueMicrotask(() => { if (live) planner.compositionEnded() })
    const dispose = () => planner.dispose()
    document.addEventListener('compositionend', onEnd)
    window.addEventListener('pagehide', dispose)
    return () => {
      live = false
      recoveryRef.current = null
      unsubscribe()
      offPlain()
      offRetained()
      document.removeEventListener('compositionend', onEnd)
      window.removeEventListener('pagehide', dispose)
      // StrictMode replays layout effects without ending this load.
      queueMicrotask(() => { if (recoveryRef.current !== planner) dispose() })
    }
  }, [planner, recoveryRef, source, documentIdentity])

  return {
    planner,
    setting: {
      enabled: value,
      change(next: boolean) {
        if (enabled.current === null || enabled.current === next) return
        enabled.current = next
        setValue(next)
        planner.settingChanged()
        void saveRecoverySnapshotsEnabled(next)
      },
    },
  }
}
