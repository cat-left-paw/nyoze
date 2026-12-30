/**
 * PUBLICATION-EXPORT-PV-4a: プレビューの窓の Web Book のタブの「出力」。
 *
 * - 書き出しは main が S7a の本体で行う（`exportPreview:export` に引数を付けて送る。保存の dialog の親はプレビューの窓）。
 *   main は既定として保存してから書き出す。
 * - 結果の文は編集の窓の書き出し（`useWebBookExport.ts`）と同じ: 成功（警告の有無で 2 つ）・画像を埋め込めない（「詳細」で
 *   `BookExportResultDetailsModal`）・単一 HTML の上限・文書が保存されていない・形の不正・保存できない（`SaveFailureModal`。
 *   やり直す・別の場所へ）・キャンセル（何も出さない）。
 * - 容量の確認（`WebBookCapacityConfirmModal`）は、この窓で出す。「パッケージに切り替える」はこの 1 回だけ（既定は変えない）。
 * - 対話を出している間は、中身の view を隠す（中身の view は窓の UI の上に重なるため）。
 * - PV-4a2: Book の窓の答え（`book-web-book`。Book の書き出しの結果）は、編集の窓の Book の書き出し（`useBookExport.ts`）と同じ文:
 *   成功（警告の有無で 2 つ。警告があれば「詳細」）・読めない章・画像を埋め込めない（どちらも「詳細」）・単一 HTML の上限・保存できない
 *   （`SaveFailureModal`）・キャンセル。容量の確認も同じ。
 */
import { useCallback, useRef, useState } from 'react'
import type { WebBookCapacityReport } from '../../../electron/webBookCapacity'
import type { WebBookDocumentExportIpcResult } from '../../../electron/webBookExportOperation'
import type { BookExportIpcResult } from '../../../electron/bookExportOperation'
import type { SaveFailureAction, SaveFailureInfo } from '../components/SaveFailureModal'
import type { BookExportResultDetailsPromptState } from '../hooks/useBookExportResultDetailsPrompt'
import type { PublicationExportPanelState } from '../hooks/usePublicationPdfExport'
import type { WebBookCapacityConfirmDecision } from '../hooks/useWebBookCapacityConfirmPrompt'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import { mapBookExportResultToNotice } from '../utils/mapBookExportResultToNotice'
import {
  mapBookExportChapterLoadWarningsToDisplayItems,
  mapBookExportConversionWarningsToDisplayItems,
  mapWebBookAssetFailuresToDisplayItems,
} from '../utils/mapBookExportWarningsToDisplayItems'
import type { ExportPreviewWebBookExportArgs } from './exportPreviewProtocol'
import { exportedFileOfPreviewResult } from './exportedFileOfPreviewResult'

export type ExportPreviewWebBookExportControls = {
  panel: PublicationExportPanelState | null
  message: string | null
  running: boolean
  details: BookExportResultDetailsPromptState | null
  capacity: WebBookCapacityReport | null
  saveFailure: SaveFailureInfo | null
  run: () => void
  resolveCapacity: (decision: WebBookCapacityConfirmDecision) => void
  resolveSaveFailure: (action: SaveFailureAction) => void
  cancel: () => void
  dismiss: () => void
  showDetails: () => void
  closeDetails: () => void
}

/** 結果 → 枠の文・「詳細」・次の対話（純粋。編集の窓の書き出しと同じ文）。 */
export function presentWebBookExportResult(result: WebBookDocumentExportIpcResult, t: (key: UiTextKey) => string): {
  panel: { tone: 'success' | 'error'; message: string } | null
  backupWarning: string | null
  details: BookExportResultDetailsPromptState | null
  next: 'none' | 'capacity' | 'save-failure'
} {
  if (result.saved) {
    return {
      panel: { tone: 'success', message: t(result.warningCount > 0 ? 'export.webBookSuccessWithWarnings' : 'export.webBookSuccess') },
      backupWarning: result.backupWarning ?? null,
      details: null,
      next: 'none',
    }
  }
  const error = (key: UiTextKey) => ({ panel: { tone: 'error' as const, message: t(key) }, backupWarning: null, details: null, next: 'none' as const })
  switch (result.errorKind) {
    case 'canceled':
      return { panel: null, backupWarning: null, details: null, next: 'none' }
    case 'validation':
      return error('export.webBookFailureValidation')
    case 'source-document-unavailable':
      return error('export.webBookFailureSourceUnavailable')
    case 'html-too-large':
      return error('export.webBookFailureHtmlTooLarge')
    case 'asset-error':
      return {
        ...error('export.webBookFailureAssetError'),
        details: {
          format: 'webBook',
          outcome: 'asset-error',
          chapterWarnings: [],
          conversionWarnings: [],
          assetFailures: mapWebBookAssetFailuresToDisplayItems(result.assetFailures ?? []),
        },
      }
    case 'needs-capacity-confirm':
      return { panel: null, backupWarning: null, details: null, next: result.capacity ? 'capacity' : 'none' }
    default:
      return { panel: null, backupWarning: result.backupWarning ?? null, details: null, next: 'save-failure' }
  }
}

/** 結果を窓に出す形（枠・注意・「詳細」・次の対話の中身）。単体の文書と Book で共通。 */
type PresentedWebBookExport = {
  panel: { tone: 'success' | 'error'; message: string } | null
  backupWarning: string | null
  details: BookExportResultDetailsPromptState | null
  capacity: WebBookCapacityReport | null
  saveFailure: Omit<SaveFailureInfo, 'tabTitle'> | null
}

function fromDocumentResult(result: WebBookDocumentExportIpcResult, t: (key: UiTextKey) => string): PresentedWebBookExport {
  const presented = presentWebBookExportResult(result, t)
  return {
    panel: presented.panel,
    backupWarning: presented.backupWarning,
    details: presented.details,
    capacity: presented.next === 'capacity' && !result.saved && result.capacity ? result.capacity : null,
    saveFailure: presented.next === 'save-failure' && !result.saved
      ? { filePath: result.filePath ?? null, errorKind: result.errorKind as SaveFailureInfo['errorKind'], errorMessage: result.errorMessage }
      : null,
  }
}

/**
 * PV-4a2: Book の Web Book の書き出しの結果 → 窓に出す形（純粋）。文と「詳細」は編集の窓の Book の書き出し（`useBookExport.ts`。
 * `mapBookExportResultToNotice`）と同じ。
 */
export function presentBookWebBookExportResult(result: BookExportIpcResult, t: (key: UiTextKey) => string): PresentedWebBookExport {
  const none: PresentedWebBookExport = { panel: null, backupWarning: null, details: null, capacity: null, saveFailure: null }
  if (result.kind === 'needs-capacity-confirm') return { ...none, capacity: result.capacity }
  const notice = mapBookExportResultToNotice(result)
  switch (notice.kind) {
    case 'canceled':
      return none
    case 'success': {
      if (result.kind !== 'saved') return { ...none, panel: { tone: 'success', message: t(notice.key) } }
      const hasWarnings = result.conversionWarnings.length > 0 || result.chapterLoadWarnings.length > 0
      return {
        ...none,
        panel: { tone: 'success', message: t(notice.key) },
        backupWarning: result.backupWarning ?? null,
        details: hasWarnings
          ? {
            format: 'webBook',
            outcome: 'success-with-warnings',
            chapterWarnings: mapBookExportChapterLoadWarningsToDisplayItems(result.chapterLoadWarnings),
            conversionWarnings: mapBookExportConversionWarningsToDisplayItems(result.conversionWarnings),
          }
          : null,
      }
    }
    case 'failure-hint': {
      const panel = { tone: 'error' as const, message: t(notice.key) }
      if (result.kind === 'conversion-failed') {
        return {
          ...none,
          panel,
          details: {
            format: 'webBook',
            outcome: 'missing-chapters',
            chapterWarnings: mapBookExportChapterLoadWarningsToDisplayItems(result.chapterLoadWarnings),
            conversionWarnings: [],
            totalChapterCount: result.plan.length,
          },
        }
      }
      if (result.kind === 'asset-error') {
        return {
          ...none,
          panel,
          details: {
            format: 'webBook',
            outcome: 'asset-error',
            chapterWarnings: [],
            conversionWarnings: [],
            assetFailures: mapWebBookAssetFailuresToDisplayItems(result.failures),
          },
        }
      }
      return { ...none, panel }
    }
    case 'write-failed':
      return {
        ...none,
        backupWarning: result.kind === 'write-failed' ? result.backupWarning ?? null : null,
        saveFailure: { filePath: notice.filePath ?? null, errorKind: notice.errorKind, errorMessage: notice.errorMessage },
      }
  }
}

const FIRST_ATTEMPT: ExportPreviewWebBookExportArgs = { outputProfile: null, capacityWarningsAcknowledged: false }

export function useExportPreviewWebBookExport(title: string, text: (key: UiTextKey) => string): ExportPreviewWebBookExportControls {
  const [panel, setPanel] = useState<PublicationExportPanelState | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [details, setDetails] = useState<BookExportResultDetailsPromptState | null>(null)
  const [capacity, setCapacity] = useState<WebBookCapacityReport | null>(null)
  const [saveFailure, setSaveFailure] = useState<SaveFailureInfo | null>(null)
  const [running, setRunning] = useState(false)
  const busyRef = useRef(false)
  /** 最後に送った引数（容量の確認・保存の失敗の後に送り直す元）。 */
  const argsRef = useRef<ExportPreviewWebBookExportArgs>(FIRST_ATTEMPT)
  const detailsRef = useRef<BookExportResultDetailsPromptState | null>(null)
  const latest = useRef({ title, text })
  latest.current = { title, text }

  const setContentHidden = (hidden: boolean) => {
    void window.nyozeExportPreview?.command({ kind: 'content-hidden', hidden })
  }

  const attempt = useCallback((args: ExportPreviewWebBookExportArgs) => {
    const bridge = window.nyozeExportPreview
    if (!bridge || busyRef.current) return
    busyRef.current = true
    setRunning(true)
    argsRef.current = args
    detailsRef.current = null
    setMessage(null)
    setPanel(null)
    void (async () => {
      try {
        const outcome = await bridge.exportWebBook(args)
        const t = latest.current.text
        // PV-4a2: Book の窓は Book の書き出しの結果（`book-web-book`）。
        const presented = outcome.kind === 'web-book'
          ? fromDocumentResult(outcome.result, t)
          : outcome.kind === 'book-web-book' ? presentBookWebBookExportResult(outcome.result, t) : null
        if (!presented) {
          setMessage(t('exportPreview.exportUnavailable'))
          return
        }
        detailsRef.current = presented.details
        setPanel(presented.panel
          ? { kind: 'finished', tone: presented.panel.tone, message: presented.panel.message, hasDetails: presented.details !== null, file: exportedFileOfPreviewResult(outcome) }
          : null)
        setMessage(presented.backupWarning)
        if (presented.capacity) {
          setContentHidden(true)
          setCapacity(presented.capacity)
        } else if (presented.saveFailure) {
          setContentHidden(true)
          setSaveFailure({ tabTitle: latest.current.title, ...presented.saveFailure })
        }
      } catch {
        setMessage(latest.current.text('exportPreview.exportUnavailable'))
      } finally {
        busyRef.current = false
        setRunning(false)
      }
    })()
  }, [])

  const run = useCallback(() => attempt(FIRST_ATTEMPT), [attempt])

  const resolveCapacity = useCallback((decision: WebBookCapacityConfirmDecision) => {
    setCapacity(null)
    setContentHidden(false)
    if (decision.action === 'cancel') return
    // 「パッケージに切り替える」はこの 1 回だけ（既定は変えない）。続けるときは同じ形で、確認を済ませて送り直す。
    if (decision.action === 'switch-to-package') attempt({ outputProfile: 'package', capacityWarningsAcknowledged: false })
    else attempt({ ...argsRef.current, capacityWarningsAcknowledged: true })
  }, [attempt])

  const resolveSaveFailure = useCallback((action: SaveFailureAction) => {
    setSaveFailure(null)
    setContentHidden(false)
    if (action === 'retry' || action === 'saveAs') attempt(argsRef.current)
  }, [attempt])

  const dismiss = useCallback(() => {
    if (busyRef.current) return
    detailsRef.current = null
    setPanel(null)
  }, [])

  const showDetails = useCallback(() => {
    if (!detailsRef.current) return
    setDetails(detailsRef.current)
    setContentHidden(true)
  }, [])

  const closeDetails = useCallback(() => {
    setDetails(null)
    setContentHidden(false)
  }, [])

  return {
    panel, message, running, details, capacity, saveFailure,
    run, resolveCapacity, resolveSaveFailure, cancel: () => undefined, dismiss, showDetails, closeDetails,
  }
}
