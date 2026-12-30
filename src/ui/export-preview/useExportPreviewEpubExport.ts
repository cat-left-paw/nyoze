/**
 * PUBLICATION-EXPORT-PV-4b: プレビューの窓の EPUB のタブの「出力」。
 *
 * - 書き出しは main が今の EPUB の書き出しの本体で行う（`exportPreview:export` に引数なしで送る。main が窓の今の形と対象で分け、
 *   既定として保存してから書き出す。保存の dialog の親はプレビューの窓）。
 * - 結果の文と「詳細」は、編集の窓の EPUB の書き出し（`usePublicationExport.ts`）と同じ文言・同じ部品（`BookExportResultDetailsModal`。
 *   警告・画像の失敗・XML で使えない文字の一覧・読めない章）を、PV-4a の流儀（下の帯の進みの欄の枠と「詳細」、保存できないときは
 *   `SaveFailureModal`（やり直す・別の場所へ））で出す。キャンセルは何も出さない。
 * - 表紙の失敗（`cover-invalid`・`cover-unavailable`）は、main が表紙を「なし」に戻し（状態で届く）、ここは編集の窓と同じ文を出す。
 * - 対話を出している間は、中身の view を隠す（中身の view は窓の UI の上に重なるため）。
 */
import { useCallback, useRef, useState } from 'react'
import type { BookEpubExportIpcResult, DocumentPublicationExportIpcResult } from '../../../electron/publicationExportOperation'
import type { SaveFailureAction, SaveFailureInfo } from '../components/SaveFailureModal'
import type { BookExportResultDetailsPromptState } from '../hooks/useBookExportResultDetailsPrompt'
import type { PublicationExportPanelState } from '../hooks/usePublicationPdfExport'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import {
  mapBookExportChapterLoadWarningsToDisplayItems,
  mapWebBookAssetFailuresToDisplayItems,
} from '../utils/mapBookExportWarningsToDisplayItems'
import { mapBookExportLoaderFailureToKey } from '../utils/mapBookExportResultToNotice'
import {
  mapEpubInvalidCharactersToDisplayItems,
  mapEpubWarningsToDisplayItems,
} from '../utils/mapEpubExportResultToDisplayItems'
import type { ExportPreviewExportResult } from './exportPreviewProtocol'
import { exportedFileOfPreviewResult } from './exportedFileOfPreviewResult'

export type ExportPreviewEpubExportControls = {
  panel: PublicationExportPanelState | null
  message: string | null
  running: boolean
  details: BookExportResultDetailsPromptState | null
  saveFailure: SaveFailureInfo | null
  run: () => void
  resolveSaveFailure: (action: SaveFailureAction) => void
  cancel: () => void
  dismiss: () => void
  showDetails: () => void
  closeDetails: () => void
}

/** 結果を窓に出す形（枠・注意・「詳細」・保存できないときの対話の中身）。 */
export type PresentedEpubExport = {
  panel: { tone: 'success' | 'error'; message: string } | null
  backupWarning: string | null
  details: BookExportResultDetailsPromptState | null
  saveFailure: Omit<SaveFailureInfo, 'tabTitle'> | null
}

type Text = (key: UiTextKey) => string

const NONE: PresentedEpubExport = { panel: null, backupWarning: null, details: null, saveFailure: null }

const error = (message: string): PresentedEpubExport => ({ ...NONE, panel: { tone: 'error', message } })

/** XML で使えない文字（自己検査の失敗）。一覧が空なら内部の不整合（編集の窓と同じ）。 */
function invalidCharacters(reports: Parameters<typeof mapEpubInvalidCharactersToDisplayItems>[0] | undefined, t: Text): PresentedEpubExport {
  if (!reports || reports.length === 0) return error(t('export.epubFailureInternal'))
  return {
    ...error(t('export.epubFailureInvalidCharacter')),
    details: { format: 'epub', outcome: 'epub-invalid-character', chapterWarnings: [], conversionWarnings: mapEpubInvalidCharactersToDisplayItems(reports, t) },
  }
}

function assetError(failures: Parameters<typeof mapWebBookAssetFailuresToDisplayItems>[0], t: Text): PresentedEpubExport {
  return {
    ...error(t('export.epubFailureAssetError')),
    details: { format: 'epub', outcome: 'asset-error', chapterWarnings: [], conversionWarnings: [], assetFailures: mapWebBookAssetFailuresToDisplayItems(failures) },
  }
}

/** 単体の文書の EPUB の書き出しの結果 → 窓に出す形（純粋。編集の窓と同じ文）。 */
export function presentDocumentEpubExportResult(result: DocumentPublicationExportIpcResult, t: Text): PresentedEpubExport {
  if (result.saved) {
    return {
      ...NONE,
      panel: { tone: 'success', message: t(result.warnings.length > 0 ? 'export.epubSuccessWithWarnings' : 'export.epubSuccess') },
      backupWarning: result.backupWarning ?? null,
      details: result.warnings.length > 0
        ? { format: 'epub', outcome: 'success-with-warnings', chapterWarnings: [], conversionWarnings: mapEpubWarningsToDisplayItems(result.warnings, t) }
        : null,
    }
  }
  switch (result.errorKind) {
    case 'canceled':
      return NONE
    case 'validation':
      return error(t('export.epubFailureValidation'))
    case 'source-document-unavailable':
      return error(t('export.epubFailureSourceUnavailable'))
    case 'asset-error':
      return assetError(result.assetFailures ?? [], t)
    case 'cover-invalid':
      return error(t('export.epubFailureCoverInvalid'))
    case 'cover-unavailable':
      return error(t('export.epubFailureCoverUnavailable'))
    case 'self-check-failed':
      return invalidCharacters(result.invalidCharacters, t)
    case 'internal-error':
      return error(t('export.epubFailureInternal'))
    default:
      return {
        ...NONE,
        backupWarning: result.backupWarning ?? null,
        saveFailure: { filePath: null, errorKind: result.errorKind, errorMessage: result.errorMessage },
      }
  }
}

/** Book の EPUB の書き出しの結果 → 窓に出す形（純粋。編集の窓の Book の EPUB の書き出しと同じ文）。 */
export function presentBookEpubExportResult(result: BookEpubExportIpcResult, t: Text): PresentedEpubExport {
  switch (result.kind) {
    case 'canceled':
      return NONE
    case 'saved': {
      const epubWarnings = result.epubWarnings ?? []
      const chapterWarnings = mapBookExportChapterLoadWarningsToDisplayItems(result.chapterLoadWarnings)
      const hasWarnings = epubWarnings.length > 0 || chapterWarnings.length > 0
      return {
        ...NONE,
        panel: { tone: 'success', message: t(hasWarnings ? 'export.epubBookSuccessFromDiskWithWarnings' : 'export.epubBookSuccessFromDisk') },
        backupWarning: result.backupWarning ?? null,
        details: hasWarnings
          ? { format: 'epub', outcome: 'success-with-warnings', chapterWarnings, conversionWarnings: mapEpubWarningsToDisplayItems(epubWarnings, t) }
          : null,
      }
    }
    case 'write-failed':
      return {
        ...NONE,
        backupWarning: result.backupWarning ?? null,
        saveFailure: { filePath: null, errorKind: result.errorKind, errorMessage: result.errorMessage },
      }
    case 'conversion-failed':
      return {
        ...error(t('export.bookFailureMissingChapters')),
        details: {
          format: 'epub',
          outcome: 'missing-chapters',
          chapterWarnings: mapBookExportChapterLoadWarningsToDisplayItems(result.chapterLoadWarnings),
          conversionWarnings: [],
          totalChapterCount: result.plan.length,
        },
      }
    case 'asset-error':
      return assetError(result.failures, t)
    case 'cover-invalid':
      return error(t('export.epubFailureCoverInvalid'))
    case 'cover-unavailable':
      return error(t('export.epubFailureCoverUnavailable'))
    case 'self-check-failed':
      return invalidCharacters(result.invalidCharacters, t)
    case 'internal-error':
      return error(t('export.epubFailureInternal'))
    case 'loader-failed':
      return error(t(mapBookExportLoaderFailureToKey(result.failure)))
    case 'not-in-project':
      return error(t('export.bookFailureNotInProject'))
    default:
      return error(t('export.epubFailureValidation'))
  }
}

/** main の答え → 窓に出す形（EPUB の答えでなければ `null`。タブを移った後の答えなど）。 */
export function presentEpubExportOutcome(outcome: ExportPreviewExportResult, t: Text): PresentedEpubExport | null {
  if (outcome.kind === 'epub-document') return presentDocumentEpubExportResult(outcome.result, t)
  if (outcome.kind === 'epub-book') return presentBookEpubExportResult(outcome.result, t)
  return null
}

export function useExportPreviewEpubExport(title: string, text: Text): ExportPreviewEpubExportControls {
  const [panel, setPanel] = useState<PublicationExportPanelState | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [details, setDetails] = useState<BookExportResultDetailsPromptState | null>(null)
  const [saveFailure, setSaveFailure] = useState<SaveFailureInfo | null>(null)
  const [running, setRunning] = useState(false)
  const busyRef = useRef(false)
  const detailsRef = useRef<BookExportResultDetailsPromptState | null>(null)
  const latest = useRef({ title, text })
  latest.current = { title, text }

  const setContentHidden = (hidden: boolean) => {
    void window.nyozeExportPreview?.command({ kind: 'content-hidden', hidden })
  }

  const run = useCallback(() => {
    const bridge = window.nyozeExportPreview
    if (!bridge || busyRef.current) return
    busyRef.current = true
    setRunning(true)
    detailsRef.current = null
    setMessage(null)
    setPanel(null)
    void (async () => {
      try {
        const outcome = await bridge.exportEpub()
        const t = latest.current.text
        const presented = presentEpubExportOutcome(outcome, t)
        if (!presented) {
          setMessage(t('exportPreview.exportUnavailable'))
          return
        }
        detailsRef.current = presented.details
        setPanel(presented.panel
          ? { kind: 'finished', tone: presented.panel.tone, message: presented.panel.message, hasDetails: presented.details !== null, file: exportedFileOfPreviewResult(outcome) }
          : null)
        setMessage(presented.backupWarning)
        if (presented.saveFailure) {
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

  const resolveSaveFailure = useCallback((action: SaveFailureAction) => {
    setSaveFailure(null)
    setContentHidden(false)
    if (action === 'retry' || action === 'saveAs') run()
  }, [run])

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

  return { panel, message, running, details, saveFailure, run, resolveSaveFailure, cancel: () => undefined, dismiss, showDetails, closeDetails }
}
