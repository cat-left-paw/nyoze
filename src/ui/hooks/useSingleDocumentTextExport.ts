import { useCallback, useMemo, useRef, type RefObject } from 'react'
import type { SingleDocumentAozoraOptions, SingleDocumentTextFormat } from '../../editor-core/export/singleDocumentTextExport'
import type { EditorCoreHandle } from '../../editor-core/types'
import type { UiLanguageMode, WritingMode } from '../../settings/types'
import type { SaveFailureAction, SaveFailureInfo } from '../components/SaveFailureModal'
import { getUiText } from '../i18n/uiText'
import {
  buildSingleDocumentExportRequest,
  findExportMetadataOverLimit,
  type ExportMetadataOverLimit,
  type SingleDocumentExportRequestPorts,
} from '../utils/singleDocumentExportRequestBuilder'
import { suggestAozoraExportPath } from '../utils/suggestAozoraExportPath'
import { suggestDendenExportPath } from '../utils/suggestDendenExportPath'
import { suggestLeMEExportPath } from '../utils/suggestLeMEExportPath'
import type { EditorTab } from './useAppUiState'
import { useExportDocumentActionGate } from './useExportDocumentActionGate'
import type { ExternalExportOptionsSelection, TextExportDialogFormat } from './useExternalExportOptionsPrompt'
import { displayExportWritingMode } from './usePublicationPdfExport'

export type UseSingleDocumentTextExportInput = {
  onRecoveryOutput?: (kind: 'export') => void
  coreRef: RefObject<EditorCoreHandle | null>
  readTabs: () => readonly EditorTab[]
  readActiveTabId: () => string | null
  readEditorDocument: SingleDocumentExportRequestPorts['readEditorDocument']
  flushDeferredUiSync: SingleDocumentExportRequestPorts['flushDeferredUiSync']
  writingMode: WritingMode
  internalDocActive: boolean
  fullPlainEditActive: boolean
  paragraphPlainModeActive: boolean
  uiLanguageMode: UiLanguageMode
  /** 書き出せた知らせ（「開く」「フォルダで表示」が付く）。 */
  showExportedFile: (message: string, filePath: string) => void
  showEditorInlineHint: (message: string) => void
  showBackupWarningIfPresent: (warning: string | undefined | null) => void
  requestSaveFailureAction: (info: SaveFailureInfo) => Promise<SaveFailureAction>
  requestExportOptions: (
    format: TextExportDialogFormat,
    metadataOverLimit?: readonly ExportMetadataOverLimit[],
  ) => Promise<ExternalExportOptionsSelection | null>
}

const FORMATS = {
  aozora: {
    suggestPath: suggestAozoraExportPath,
    plainMode: 'export.aozoraPlainModeBlocked',
    success: 'export.aozoraSuccess',
    successWithWarnings: 'export.aozoraSuccessWithWarnings',
  },
  leme: {
    suggestPath: suggestLeMEExportPath,
    plainMode: 'export.lemePlainModeBlocked',
    success: 'export.lemeSuccess',
    successWithWarnings: 'export.lemeSuccessWithWarnings',
  },
  denden: {
    suggestPath: suggestDendenExportPath,
    plainMode: 'export.dendenRejectedPlainMode',
    success: 'export.dendenSuccess',
    successWithWarnings: 'export.dendenSuccessWithWarnings',
  },
} as const

const VALIDATION_MESSAGES = {
  'invalid-request': 'export.textFailureValidation',
  'invalid-metadata': 'export.textFailureMetadata',
  'markdown-too-long': 'export.textFailureMarkdownTooLong',
} as const

export function useSingleDocumentTextExport(format: SingleDocumentTextFormat, {
  onRecoveryOutput,
  coreRef, readTabs, readActiveTabId, readEditorDocument, flushDeferredUiSync, writingMode,
  internalDocActive, fullPlainEditActive, paragraphPlainModeActive, uiLanguageMode,
  showExportedFile, showEditorInlineHint, showBackupWarningIfPresent, requestSaveFailureAction, requestExportOptions,
}: UseSingleDocumentTextExportInput) {
  const latestWritingMode = useRef(writingMode)
  latestWritingMode.current = writingMode
  const formatSettings = FORMATS[format]
  const checkExportGate = useExportDocumentActionGate(format, {
    internalDocActive,
    sourceModeActive: fullPlainEditActive,
    paragraphPlainActive: paragraphPlainModeActive,
  }, () => showEditorInlineHint(getUiText(uiLanguageMode, formatSettings.plainMode)))

  const exportActiveDocument = useCallback(async () => {
    if (checkExportGate().kind !== 'ready') return
    onRecoveryOutput?.('export')

    const targetTabId = readActiveTabId()
    const target = readTabs().find((tab) => tab.id === targetTabId)
    if (!target) return
    const targetFilePath = target.filePath
    const targetDocumentInstanceId = target.documentInstanceId
    // 題名・著者・訳者の上限は、要求と同じ値で対話を開く前に確かめる。超えていれば、対話の中に理由を出して「書き出す」を押せなく
    // する（押した後の知らせだけだと、書き出せたと思われる）。main の検査は安全網として残す。
    const metadataOverLimit = findExportMetadataOverLimit(target)
    const selection = await requestExportOptions(format, metadataOverLimit)
    if (!selection) return

    const currentTabId = readActiveTabId()
    const tab = readTabs().find((candidate) => candidate.id === currentTabId)
    if (!tab || tab.id !== targetTabId || tab.filePath !== targetFilePath ||
      tab.documentInstanceId !== targetDocumentInstanceId) return

    const built = buildSingleDocumentExportRequest(
      { tab, writingMode: displayExportWritingMode(latestWritingMode.current) },
      { gate: checkExportGate, flushDeferredUiSync, readEditorDocument, readCore: () => coreRef.current },
    )
    if (!built.ok) {
      if (built.reason !== 'gate-blocked') showEditorInlineHint(getUiText(uiLanguageMode, 'export.textFailureNotReady'))
      return
    }

    const fs = window.nyozeBridge?.fs
    if (!fs) return
    const options: SingleDocumentAozoraOptions = {
      pageBreak: selection.pageBreak,
      pageBreakBeforeHeading: selection.pageBreakBeforeHeading,
      pageBreakBeforeHeadingMaxLevel: selection.pageBreakBeforeHeadingMaxLevel,
      includeDocumentInfo: selection.includeDocumentInfo,
      showRoleLabels: selection.showRoleLabels,
      documentInfoTitle: tab.frontmatterFields.title ?? '',
    }
    const payload = { request: built.request, suggestedPath: formatSettings.suggestPath(tab.filePath) }
    const markdownOptions = {
      ...options,
      autoTcy: selection.autoTcy,
      tcyMinDigits: selection.tcyMinDigits,
      tcyMaxDigits: selection.tcyMaxDigits,
      tcyNumbersOnly: selection.tcyNumbersOnly,
    }
    const send = format === 'aozora'
      ? fs.exportAozoraText?.bind(fs, { ...payload, options })
      : (format === 'leme' ? fs.exportLeMEMarkdown : fs.exportDendenMarkdown)?.bind(fs, { ...payload, options: markdownOptions })
    if (!send) return

    for (;;) {
      const result = await send()
      if (result.saved) {
        showBackupWarningIfPresent(result.backupWarning)
        showExportedFile(getUiText(uiLanguageMode, result.warningCount > 0 ? formatSettings.successWithWarnings : formatSettings.success), result.filePath)
        return
      }
      if (result.errorKind === 'canceled') return
      if (result.errorKind === 'validation') {
        showEditorInlineHint(getUiText(uiLanguageMode, VALIDATION_MESSAGES[result.validationReason ?? 'invalid-request']))
        return
      }
      if (result.errorKind === 'conversion-failed') {
        showEditorInlineHint(getUiText(uiLanguageMode, 'export.textFailureConversion'))
        return
      }
      const action = await requestSaveFailureAction({
        tabTitle: tab.title,
        filePath: null,
        errorKind: result.errorKind ?? 'write-failed',
        errorMessage: result.errorMessage,
      })
      if (action !== 'retry' && action !== 'saveAs') return
    }
  }, [
    onRecoveryOutput,
    checkExportGate, coreRef, flushDeferredUiSync, format, formatSettings, readActiveTabId, readEditorDocument,
    readTabs, requestExportOptions, requestSaveFailureAction, showBackupWarningIfPresent, showEditorInlineHint,
    showExportedFile, uiLanguageMode,
  ])

  return useMemo(() => ({ exportActiveDocument }), [exportActiveDocument])
}
