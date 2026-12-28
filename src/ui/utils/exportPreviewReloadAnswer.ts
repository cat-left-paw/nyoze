/**
 * PUBLICATION-EXPORT-PV-1b: プレビューの「原稿を読み直す」の頼みへの、編集の窓の答え（純粋。React・DOM に依存しない）。
 *
 * 順は次のとおりで、入れ替えない:
 *   1. 開いたときのタブ（tab id と `documentInstanceId`）がある。無い・別の文書に置き換わった → `source-closed`。
 *   2. そのタブが今のタブ → でなければ `not-active`（エディタに入っているのは今のタブの文書だけ）。
 *   3. 書き出しと同じ部品（`buildSingleDocumentExportRequest`: gate → `flushDeferredUiSync` → `documentIdentity` の照合 →
 *      `peekMarkdown()`）で写しを作る。gate で止まった → `blocked`、照合が合わない・エディタが無い → `failed`。
 * 書字方向は、開いたときの値（頼みに入っている値）で作る。
 * PV-4a: 写しを作れたら、Web Book を作る値も今の表示設定から作り直して添える（`webBookFields`。作れなければ `null`）。
 */
import type {
  ExportPreviewEditorRequest,
  ExportPreviewReloadAnswer,
  ExportPreviewWebBookFields,
} from '../export-preview/exportPreviewProtocol'
import {
  buildSingleDocumentExportRequest,
  type SingleDocumentExportRequestPorts,
  type SingleDocumentExportTarget,
} from './singleDocumentExportRequestBuilder'

export type ExportPreviewReloadTab = SingleDocumentExportTarget['tab'] & { filePath?: string | null }

export type ExportPreviewReloadPorts = SingleDocumentExportRequestPorts & {
  readTabs: () => readonly ExportPreviewReloadTab[]
  readActiveTabId: () => string
  /** PV-4a: Web Book を作る値（今の表示設定から。作れなければ `null`）。 */
  webBookFields: (tab: ExportPreviewReloadTab) => ExportPreviewWebBookFields | null
}

export function buildExportPreviewReloadAnswer(
  request: Extract<ExportPreviewEditorRequest, { kind: 'reload-document' }>,
  ports: ExportPreviewReloadPorts,
): ExportPreviewReloadAnswer {
  const tab = ports.readTabs().find((candidate) => candidate.id === request.tabId)
  if (!tab || tab.documentInstanceId !== request.documentInstanceId) return { kind: 'source-closed' }
  if (ports.readActiveTabId() !== request.tabId) return { kind: 'not-active' }
  const built = buildSingleDocumentExportRequest(
    {
      tab: { id: tab.id, documentInstanceId: tab.documentInstanceId, title: tab.title, frontmatterFields: tab.frontmatterFields },
      writingMode: request.writingMode,
    },
    ports,
  )
  if (!built.ok) return built.reason === 'gate-blocked' ? { kind: 'blocked' } : { kind: 'failed' }
  return { kind: 'ok', request: built.request, documentPath: tab.filePath ?? null, webBook: ports.webBookFields(tab) }
}
