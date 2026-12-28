/**
 * PUBLICATION-EXPORT-PV-1b: 編集の窓の側の、PDF のプレビューとの口（main からの頼みに答える・開いたときのタブを見張る）。
 *
 * - 「原稿を読み直す」（単体の文書）: main が開いたときのタブ（tab id と `documentInstanceId`）について頼む。書き出しと同じ
 *   部品（gate → `flushDeferredUiSync` → `documentIdentity` の照合 → `peekMarkdown()`。`buildSingleDocumentExportRequest`）で
 *   新しい写しを作って返す。次の場合は写しを作らず、理由だけを返す: 対象のタブが閉じられた・別の文書に置き換わった
 *   （`source-closed`）、対象のタブが今のタブでない（`not-active`）、gate で止まった（`blocked`。Source Mode・段落プレーン
 *   編集・変換中など）。編集の窓には案内を出さない（利用者はプレビューの窓を見ている。gate の plain-mode の案内も出さない）。
 * - 「既定として保存」: 今の対話と同じ `saveDefault(scope, 'pdf', selection)` で書く（PV-4a: Web Book のタブでは
 *   `saveDefault(scope, 'webBook', selection)`。書く枠は頼みの `format` で決める）（設定の書き手は編集の窓だけ。編集の窓は
 *   `settings.json` の全体を記憶に持ち、どの設定を書くときも全体を書くため、ほかの書き手を作らない）。保存すると、対話を
 *   次に開いたときの初期値（`store`）も新しくなる。
 * - 開いたときのタブの見張り: タブの一覧が変わったときに、対象のタブの有無を確かめるだけ（timer・polling は使わない。タブの
 *   共通の setter には手を入れない）。閉じられた・置き換わったら main へ 1 回知らせる（表示のため。正本は読み直すときの照合）。
 * - PV-2b-2「自分のプリセット」の保存・消す: `usePdfPresets` の `change` で次の一覧を作って書き、書いた後の一覧か拒否の理由を
 *   答える（設定の書き手は編集の窓だけ）。
 *
 * 編集の経路（transaction・plugin・入力の処理）には何も入れない。
 */
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react'
import type { EditorCoreHandle } from '../../editor-core/types'
import type { ExternalExportFormat, ExternalExportOptionsScope, ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type {
  ExportPreviewEditorRequest,
  ExportPreviewPresetAnswer,
  ExportPreviewReloadAnswer,
  ExportPreviewSaveAnswer,
  ExportPreviewSourceTab,
} from '../export-preview/exportPreviewProtocol'
import type { DisplaySettings, DocumentColorSettings, DocumentHeadingFont } from '../../settings/types'
import type { DocumentIdentity } from '../utils/saveTargetIdentity'
import { buildExportPreviewReloadAnswer } from '../utils/exportPreviewReloadAnswer'
import { buildExportPreviewWebBookFields } from '../utils/exportPreviewWebBookFields'
import type { EditorTab } from './useAppUiState'
import { useExportDocumentActionGate } from './useExportDocumentActionGate'
import type { PdfPresetsStore } from './usePdfPresets'

export type UseExportPreviewEditorPortInput = {
  coreRef: RefObject<EditorCoreHandle | null>
  tabs: readonly EditorTab[]
  internalDocActive: boolean
  fullPlainEditActive: boolean
  paragraphPlainModeActive: boolean
  readTabs: () => readonly EditorTab[]
  readActiveTabId: () => string
  readEditorDocument: () => DocumentIdentity | null
  flushDeferredUiSync: (reason: string) => unknown
  saveDefault: (scope: ExternalExportOptionsScope, format: ExternalExportFormat, selection: ExternalExportOptionsSelection) => void
  /** 開いた単体の文書のプレビューのタブ（`useExportPreviewLauncher` が開けたときに入れる）。 */
  previewSourceRef: MutableRefObject<ExportPreviewSourceTab | null>
  /** PV-2b-2: 自分のプリセット（書き手は編集の窓だけ）。 */
  pdfPresets: PdfPresetsStore
  /** PV-4a: 読み直したときの Web Book を作る値（S7a の書き出しと同じ表示設定）。 */
  displaySettings: DisplaySettings
  docHeadingFont: DocumentHeadingFont
  docColorSettings: Pick<DocumentColorSettings, 'pageColor' | 'textColor' | 'headingColor'>
}

export function useExportPreviewEditorPort(input: UseExportPreviewEditorPortInput): void {
  const latest = useRef(input)
  latest.current = input
  // PDF のプレビューと同じ gate（reason も同じ）。止めたときの案内は出さない（第 3 引数を渡さない）。
  const checkGate = useExportDocumentActionGate('pdf-preview', {
    internalDocActive: input.internalDocActive,
    sourceModeActive: input.fullPlainEditActive,
    paragraphPlainActive: input.paragraphPlainModeActive,
  })

  useEffect(() => {
    const bridge = window.nyozeBridge?.exportPreview
    if (!bridge?.onRequest) return

    // 読み直しの答え（照合・今のタブ・書き出しと同じ部品）は純粋な関数（`exportPreviewReloadAnswer.ts`）。
    const reload = (request: Extract<ExportPreviewEditorRequest, { kind: 'reload-document' }>): ExportPreviewReloadAnswer => {
      const current = latest.current
      return buildExportPreviewReloadAnswer(request, {
        readTabs: current.readTabs,
        readActiveTabId: current.readActiveTabId,
        gate: () => {
          const gate = checkGate()
          return gate.kind === 'ready' ? gate : { kind: 'blocked', reason: gate.reason }
        },
        flushDeferredUiSync: (reason) => { current.flushDeferredUiSync(reason) },
        readEditorDocument: current.readEditorDocument,
        readCore: () => current.coreRef.current,
        webBookFields: (tab) => buildExportPreviewWebBookFields({
          tab: { title: tab.title, filePath: tab.filePath ?? null, frontmatterFields: tab.frontmatterFields },
          docColorSettings: current.docColorSettings,
          docHeadingFont: current.docHeadingFont,
          displaySettings: current.displaySettings,
        }),
      })
    }

    const save = (request: Extract<ExportPreviewEditorRequest, { kind: 'save-default' }>): ExportPreviewSaveAnswer => {
      try {
        if (request.format === 'webBook') latest.current.saveDefault(request.scope, 'webBook', request.selection)
        // PV-4b: EPUB のタブは `document.epub`・`book.epub` の枠（表紙は保存しない）。
        else if (request.format === 'epub') latest.current.saveDefault(request.scope, 'epub', request.selection)
        else latest.current.saveDefault(request.scope, 'pdf', request.selection)
        return { kind: 'saved' }
      } catch {
        return { kind: 'failed' }
      }
    }

    return bridge.onRequest((request) => {
      if (request.kind === 'reload-document') {
        let answer: ExportPreviewReloadAnswer
        try {
          answer = reload(request)
        } catch {
          answer = { kind: 'failed' }
        }
        bridge.respond({ requestId: request.requestId, answer })
      } else if (request.kind === 'save-default') {
        bridge.respond({ requestId: request.requestId, answer: save(request) })
      } else if (request.kind === 'save-preset' || request.kind === 'delete-preset') {
        const { requestId, ...change } = request
        void latest.current.pdfPresets.change(change)
          .catch((): ExportPreviewPresetAnswer => ({ kind: 'failed' }))
          .then((answer) => bridge.respond({ requestId, answer }))
      }
    })
  }, [checkGate])

  // 開いたときのタブの見張り（タブの一覧が変わったときだけ）。
  const { tabs, previewSourceRef } = input
  useEffect(() => {
    const target = previewSourceRef.current
    if (!target) return
    const tab = tabs.find((candidate) => candidate.id === target.tabId)
    if (tab && tab.documentInstanceId === target.documentInstanceId) return
    previewSourceRef.current = null
    window.nyozeBridge?.exportPreview?.notifySourceClosed?.(target)
  }, [tabs, previewSourceRef])
}
