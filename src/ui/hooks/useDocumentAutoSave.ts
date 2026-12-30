/**
 * DOCUMENT-AUTOSAVE1: 元のファイルへの自動保存のつなぎ込み（係・書き込み・保存の順の印を作り、ports をつなぐ）。
 *
 * - 行・今のタブ・エディタの文書・Source Mode は、その場で `readTabs()`・`readActiveTabId()`・`documentIdentity` から読む
 *   （render の時点の `ui.activeTab` などを、書くかどうかの判定に使わない）。
 * - 通知は、控え（R2）と同じ呼び出しの場所から届ける。`recovery` は、R2 の係と自動保存の係の両方へ届ける薄い包みで、
 *   App.tsx・useTabManager.ts の呼び出しの場所を増やさない。
 * - 自動保存の成否は、離脱・閉じる・終了・未保存の判定に使わない。設定オフ（既定）では、係は予約も書き込みもしない。
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { hasPayloadBearingDocumentActionState } from '../../editor-core/features/documentActionBarrier'
import type { EditorCoreHandle } from '../../editor-core/types'
import { DEFAULT_DOCUMENT_AUTOSAVE, type DocumentAutoSaveMode } from '../../settings/documentAutoSave'
import { loadDocumentAutoSave, saveDocumentAutoSave } from '../../settings/storage'
import {
  awaitDocumentAutoSaveCompletionHoldForE2e, documentAutoSaveClockForE2e, registerDocumentAutoSaveReaderForE2e,
} from '../autosave/documentAutoSaveForE2e'
import { createDocumentAutoSavePlanner, type DocumentAutoSavePorts, type DocumentAutoSaveResult } from '../autosave/documentAutoSavePlanner'
import { createDocumentAutoSaveWriter } from '../autosave/documentAutoSaveWriter'
import { completeDocumentSave, type DocumentSaveCompletionDeps, type DocumentSaveCompletionInput } from '../autosave/documentSaveCompletion'
import { createDocumentSaveGate } from '../autosave/documentSaveGate'
import { recordRendererDiagnostics } from '../diagnostics/rendererDiagnostics'
import { getUiText } from '../i18n/uiText'
import { saveTargetRefusal, type DocumentIdentity } from '../utils/saveTargetIdentity'
import type { useAppUiState } from './useAppUiState'
import type { RecoveryPlanner } from './useRecoverySnapshots'
import type { SourceModeController } from './useSourceModeController'

type Ui = ReturnType<typeof useAppUiState>
/** R2 の係の入口と、読み込みの成功の知らせ（`gate` の「破棄」の印を外すためだけ）。 */
export type DocumentNotices = RecoveryPlanner & { documentLoaded(document: DocumentIdentity): void }

export function useDocumentAutoSave(
  ui: Ui, coreRef: RefObject<EditorCoreHandle | null>, source: SourceModeController, recoveryPlanner: RecoveryPlanner,
) {
  const latest = useRef(ui)
  latest.current = ui
  const mode = useRef<DocumentAutoSaveMode | null>(null)
  const [value, setValue] = useState<DocumentAutoSaveMode | null>(null)
  // 手動の保存と共有する完了の処理の依存（App が毎 render で渡す最新のもの）。
  const completion = useRef<DocumentSaveCompletionDeps | null>(null)

  const [runtime] = useState(() => {
    const { readTabs, readActiveTabId, documentIdentity } = ui
    // 試験の読み取りのためだけの記録（直近の分だけ。判断には使わない）。
    const runs: Array<{ startMs: number; endMs: number; target: string; result: DocumentAutoSaveResult }> = []
    let started = 0
    const complete = async (input: DocumentSaveCompletionInput) => {
      const deps = completion.current
      if (!deps) throw new Error('document save completion is not bound')
      await completeDocumentSave(deps, input)
    }
    // 係と印は互いを読むので、印が読む係は後から入れる。
    const plannerRef: { current: ReturnType<typeof createDocumentAutoSavePlanner> | null } = { current: null }
    const gate = createDocumentSaveGate({
      settled: () => plannerRef.current?.settled() ?? Promise.resolve(),
      isWriting: () => plannerRef.current?.isWriting() === true,
      conditionsChanged: () => plannerRef.current?.conditionsChanged(),
    }, readTabs)
    const write = createDocumentAutoSaveWriter({
      readTabs, readActiveTabId,
      canWrite: target => saveTargetRefusal(target, readTabs().find(tab => tab.id === target.tabId)) === null,
      mustNotWrite: target => gate.closing() || gate.otherSaveInFlight() || gate.isDiscarding(target),
      fs: () => {
        const fs = window.nyozeBridge?.fs
        return typeof fs?.getFileStat === 'function' && typeof fs.writeFile === 'function' ? fs : null
      },
      complete,
      beforeCompletion: awaitDocumentAutoSaveCompletionHoldForE2e,
    })
    const ports: DocumentAutoSavePorts = {
      now: documentAutoSaveClockForE2e.now,
      schedule(run, delay) {
        const timer = setTimeout(run, documentAutoSaveClockForE2e.delay(delay))
        return () => clearTimeout(timer)
      },
      readTabs, readActiveTabId,
      readEditor: documentIdentity.readEditor, readSource: documentIdentity.readSource,
      mode: () => mode.current ?? DEFAULT_DOCUMENT_AUTOSAVE,
      peekMarkdown: () => coreRef.current!.peekMarkdown(),
      isComposing: () => coreRef.current?.isComposing() !== false || source.isComposing(),
      paragraphPlainActive: () => coreRef.current?.isParagraphPlainModeActive() !== false,
      inputPayload: hasPayloadBearingDocumentActionState,
      otherSaveInFlight: gate.otherSaveInFlight,
      closing: gate.closing,
      write(request, done) {
        started += 1
        const startMs = performance.now()
        write(request, result => {
          runs.push({ startMs, endMs: performance.now(), target: request.target, result })
          if (runs.length > 200) runs.shift()
          done(result)
        })
      },
      paused(_document, reason) {
        const now = latest.current
        now.showLineBreakPolicyNotice(getUiText(now.uiLanguageMode, reason === 'conflict' ? 'autosave.pausedConflict' : 'autosave.pausedFailed'), false, 9000)
        recordRendererDiagnostics('autosave-paused', { reason })
      },
    }
    const planner = createDocumentAutoSavePlanner(ports)
    plannerRef.current = planner
    // R2 の係と自動保存の係の両方へ届ける包み（R2 の係の入口は、名前も引数もそのまま）。
    const recovery: DocumentNotices = {
      ...recoveryPlanner,
      changed() { recoveryPlanner.changed(); planner.changed() },
      leaving(expected) { recoveryPlanner.leaving(expected); planner.leaving(expected) },
      blurred() { recoveryPlanner.blurred(); planner.blurred() },
      hidden() { recoveryPlanner.hidden(); planner.hidden() },
      editorReady() { recoveryPlanner.editorReady(); planner.conditionsChanged() },
      // 控えから戻した行（新しいタブ・きれいなタブの置き換えの両方が、入れた直後にここを通る）。
      adopting(expected) { recoveryPlanner.adopting(expected); planner.restoredRow(expected) },
      documentLoaded: gate.loaded,
    }
    const manualSaveSucceeded = (identity: DocumentIdentity) => {
      gate.saved(identity)
      planner.manualSaveSucceeded(identity)
    }
    return {
      planner, gate, recovery, complete, manualSaveSucceeded,
      snapshot: () => ({
        mode: mode.current ?? 'loading', started, results: runs.map(run => run.result), runs: [...runs], writing: planner.isWriting(),
        closing: gate.closing(), otherSaveInFlight: gate.otherSaveInFlight(),
      }),
    }
  })
  const { planner, gate } = runtime

  useLayoutEffect(() => {
    let live = true
    registerDocumentAutoSaveReaderForE2e(runtime.snapshot)
    void loadDocumentAutoSave().then(next => {
      if (!live || mode.current !== null) return
      mode.current = next
      setValue(next)
      planner.settingChanged()
    })
    const onEnd = () => queueMicrotask(() => { if (live) planner.compositionEnded() })
    const dispose = () => planner.dispose()
    // 閉じる流れの始まり・窓を閉じずに終わった（main からの一方向の知らせ）。
    const offCloseFlow = window.nyozeBridge?.appState?.onCloseFlow?.(gate.setCloseFlow)
    document.addEventListener('compositionend', onEnd)
    window.addEventListener('pagehide', dispose)
    return () => {
      live = false
      registerDocumentAutoSaveReaderForE2e(null)
      offCloseFlow?.()
      document.removeEventListener('compositionend', onEnd)
      window.removeEventListener('pagehide', dispose)
    }
  }, [planner, gate, runtime])

  // 段落プレーン編集・Source Mode を出た。render の値はきっかけだけで、書けるかは係がその場で読み直す。
  const { paragraphPlainModeActive, fullPlainEditActive } = ui
  useEffect(() => { if (!paragraphPlainModeActive) planner.paragraphPlainExited() }, [planner, paragraphPlainModeActive])
  useEffect(() => { if (!fullPlainEditActive) planner.sourceExited() }, [planner, fullPlainEditActive])

  // SMALL-FIXES1: まだ保存先の無い文書は自動保存の対象にならない。書き始めた時に、文書ごとに 1 回だけ知らせる（表示だけ）。
  const noticedUntitled = useRef(new Set<string>())
  // 表示設定の画面で入れた時は、画面を閉じてから出す（知らせが画面の裏に隠れるため）。
  const { activeTab, displaySettingsOpen, showEditorInlineHint, uiLanguageMode } = ui
  const untitledDocument = value !== null && value !== 'off' && !displaySettingsOpen && activeTab.dirty && !activeTab.filePath && !activeTab.internalDocId
    ? activeTab.documentInstanceId : null
  useEffect(() => {
    if (untitledDocument === null || noticedUntitled.current.has(untitledDocument)) return
    noticedUntitled.current.add(untitledDocument)
    showEditorInlineHint(getUiText(uiLanguageMode, 'autosave.untitledNotSaved'), 7000)
  }, [showEditorInlineHint, uiLanguageMode, untitledDocument])

  const [autoSave] = useState(() => ({
    gate,
    /** 手動の保存と共有する完了の処理の依存を渡す（毎 render。最新のものを使う）。 */
    bind(deps: DocumentSaveCompletionDeps) { completion.current = deps },
    /** 手動の保存の完了（自動保存と同じ処理）。済んだら、止めた文書・控えから戻した文書の自動保存を再開する。 */
    async completeManualSave(input: DocumentSaveCompletionInput) {
      await runtime.complete(input)
      runtime.manualSaveSucceeded(input.identity)
    },
    manualSaveSucceeded: (identity: DocumentIdentity) => runtime.manualSaveSucceeded(identity),
  }))

  return {
    recovery: runtime.recovery,
    autoSave,
    autoSaveSetting: {
      value,
      change(next: DocumentAutoSaveMode) {
        if (mode.current === null || mode.current === next) return
        mode.current = next
        setValue(next)
        planner.settingChanged()
        void saveDocumentAutoSave(next)
      },
    },
  }
}

export type DocumentAutoSaveSetting = ReturnType<typeof useDocumentAutoSave>['autoSaveSetting']
