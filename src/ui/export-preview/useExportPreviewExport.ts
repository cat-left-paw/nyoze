/**
 * PUBLICATION-EXPORT-PV-1b: プレビューの窓の「書き出す…」（進み具合・キャンセル・結果の 1 文・「詳細」）。
 *
 * - 書き出しは main が今の書き出しの経路で行う（`exportPreview:export`。プレビューの組みは使わない）。保存の dialog の親は
 *   プレビューの窓、進み具合（`export:progress`）はこの窓へだけ届き、キャンセルはこの窓の main frame からだけ受ける。
 * - 結果の振り分けは、編集の窓の書き出しと同じ純粋な関数（`presentPdfExportResult`）。部品（`PublicationExportProgressPanel`・
 *   `BookExportResultDetailsModal`）も同じ。枠の外の短い知らせ（ほかの書き出しの間の「書き出し中です」など）は、窓の中に出す。
 * - 「詳細」の対話を出している間は、中身の view を隠す（中身の view は窓の UI の上に重なるため）。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PublicationExportProgress } from '../../../electron/publicationExportJobs'
import type { BookExportResultDetailsPromptState } from '../hooks/useBookExportResultDetailsPrompt'
import type { PublicationExportPanelState } from '../hooks/usePublicationPdfExport'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import { presentPdfExportResult } from '../utils/pdfExportResultPresentation'
import { exportedFileOfPreviewResult } from './exportedFileOfPreviewResult'

export type ExportPreviewExportControls = {
  panel: PublicationExportPanelState | null
  /** 枠の外の短い知らせ（無ければ `null`）。 */
  message: string | null
  running: boolean
  details: BookExportResultDetailsPromptState | null
  run: () => void
  cancel: () => void
  dismiss: () => void
  showDetails: () => void
  closeDetails: () => void
}

export function useExportPreviewExport(scope: 'document' | 'book' | null, text: (key: UiTextKey) => string): ExportPreviewExportControls {
  const [panel, setPanel] = useState<PublicationExportPanelState | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [details, setDetails] = useState<BookExportResultDetailsPromptState | null>(null)
  const busyRef = useRef(false)
  const jobIdRef = useRef<string | null>(null)
  const detailsRef = useRef<BookExportResultDetailsPromptState | null>(null)
  const latest = useRef({ scope, text })
  latest.current = { scope, text }

  // main → この窓の進み具合（書き出しの間だけ反映する）。
  useEffect(() => {
    const bridge = window.nyozeExportPreview
    if (!bridge) return
    return bridge.onExportProgress((progress: PublicationExportProgress) => {
      if (!busyRef.current) return
      jobIdRef.current = progress.jobId
      setPanel((current) => current?.kind === 'running'
        ? { ...current, stage: progress.stage, pages: progress.pages, canCancel: true }
        : current)
    })
  }, [])

  const run = useCallback(() => {
    const bridge = window.nyozeExportPreview
    const currentScope = latest.current.scope
    if (!bridge || busyRef.current || !currentScope) return
    busyRef.current = true
    jobIdRef.current = null
    detailsRef.current = null
    setMessage(null)
    setPanel({ kind: 'running', stage: 'reading', pages: 0, canCancel: false, canceling: false })
    void (async () => {
      try {
        const result = await bridge.exportPdf()
        const t = latest.current.text
        // PV-4a: Web Book のタブへ移った後の答え（PDF の書き出しではない）は、書き出せなかった扱い。PV-4a2: Book の窓も同じ。
        // PV-4b: EPUB のタブへ移った後の答えも同じ。
        if (
          result.kind === 'unavailable' || result.kind === 'web-book' || result.kind === 'book-web-book'
          || result.kind === 'epub-document' || result.kind === 'epub-book'
        ) {
          setPanel(null)
          setMessage(t('exportPreview.exportUnavailable'))
          return
        }
        const presented = presentPdfExportResult(result, currentScope, t)
        detailsRef.current = presented.details
        setPanel(presented.panel
          ? { kind: 'finished', tone: presented.panel.tone, message: presented.panel.message, hasDetails: presented.details !== null, file: exportedFileOfPreviewResult(result) }
          : null)
        const notes = [presented.backupWarning, presented.hintKey ? t(presented.hintKey) : null].filter((note): note is string => !!note)
        setMessage(notes.length > 0 ? notes.join(' ') : null)
      } catch {
        setPanel(null)
        setMessage(latest.current.text('export.pdfFailureInternal'))
      } finally {
        busyRef.current = false
        jobIdRef.current = null
      }
    })()
  }, [])

  const cancel = useCallback(() => {
    const jobId = jobIdRef.current
    const bridge = window.nyozeExportPreview
    if (!jobId || !bridge || !busyRef.current) return
    setPanel((current) => current?.kind === 'running' ? { ...current, canceling: true } : current)
    void bridge.cancelExport(jobId)
  }, [])

  const dismiss = useCallback(() => {
    if (busyRef.current) return
    detailsRef.current = null
    setPanel(null)
  }, [])

  const showDetails = useCallback(() => {
    if (!detailsRef.current) return
    setDetails(detailsRef.current)
    void window.nyozeExportPreview?.command({ kind: 'content-hidden', hidden: true })
  }, [])

  const closeDetails = useCallback(() => {
    setDetails(null)
    void window.nyozeExportPreview?.command({ kind: 'content-hidden', hidden: false })
  }, [])

  return { panel, message, running: panel?.kind === 'running', details, run, cancel, dismiss, showDetails, closeDetails }
}
