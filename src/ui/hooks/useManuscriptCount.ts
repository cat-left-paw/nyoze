import { useCallback, useRef, useState } from 'react'
import type { BookManuscriptCountResult } from '../../../electron/manuscriptCountOperation'
import type { ManuscriptSheetTotals } from '../../editor-core/export/manuscriptSheetCount'
import type { LineBreakPolicy } from '../../editor-core/types'
import { getUiText, type UiTextKey } from '../i18n/uiText'
import { mapBookExportLoaderFailureToKey } from '../utils/mapBookExportResultToNotice'
import { resolveBookExportTarget } from '../utils/resolveBookExportTarget'
import { matchesDocumentIdentity } from '../utils/saveTargetIdentity'
import { buildSingleDocumentExportRequest } from '../utils/singleDocumentExportRequestBuilder'
import { useExportDocumentActionGate } from './useExportDocumentActionGate'
import type { UseExportPreviewLauncherInput } from './useExportPreviewLauncher'
import { displayExportWritingMode } from './usePublicationPdfExport'

type UseManuscriptCountInput = Pick<UseExportPreviewLauncherInput,
  'coreRef' | 'internalDocActive' | 'fullPlainEditActive' | 'paragraphPlainModeActive' | 'uiLanguageMode' |
  'writingMode' | 'defaultLineBreakPolicy' | 'readTabs' | 'readActiveTabId' | 'readEditorDocument' |
  'flushDeferredUiSync' | 'showEditorInlineHint'>

type BookCount =
  | { kind: 'pending' }
  | { kind: 'ok'; total: ManuscriptSheetTotals; chapters: number }
  | { kind: 'failed'; message: UiTextKey }

export type ManuscriptCountModalState = { document: ManuscriptSheetTotals; rubyAsText: boolean; book: BookCount | null }

function bookFailure(message: UiTextKey): BookCount {
  return { kind: 'failed', message }
}

function bookCountResult(result: BookManuscriptCountResult): BookCount {
  switch (result.kind) {
    case 'ok': return { kind: 'ok', total: result.total, chapters: result.chapters.length }
    case 'not-in-project': return bookFailure('export.bookFailureNotInProject')
    case 'loader-failed': return bookFailure(mapBookExportLoaderFailureToKey(result.failure))
    case 'missing-chapters': return bookFailure('manuscriptCount.bookMissingChapters')
    case 'validation-failed': return bookFailure('manuscriptCount.bookUnavailable')
  }
}

type CountBridge = NonNullable<typeof window.nyozeBridge>

async function countCurrentBook(
  bridge: CountBridge,
  filePath: string,
  lineBreakPolicy: LineBreakPolicy,
  showCounting: () => boolean,
): Promise<BookCount | null> {
  try {
    const target = await resolveBookExportTarget(bridge.project, filePath)
    if (!target.ok) {
      if (target.reason === 'not-in-project' || target.reason === 'no-current-book') return null
      return bookFailure(target.reason === 'loader-failed'
        ? mapBookExportLoaderFailureToKey(target.failure)
        : 'manuscriptCount.bookUnavailable')
    }
    if (!showCounting()) return null
    return bookCountResult(await bridge.manuscriptCount.countBook(filePath, {
      selector: { bookId: target.bookId },
      lineBreakPolicy,
    }))
  } catch {
    return bookFailure('manuscriptCount.bookUnavailable')
  }
}

export function useManuscriptCount(input: UseManuscriptCountInput) {
  const [state, setState] = useState<ManuscriptCountModalState | null>(null)
  const requestId = useRef(0)
  const latest = useRef(input)
  latest.current = input
  const checkGate = useExportDocumentActionGate('manuscript-count', {
    internalDocActive: input.internalDocActive,
    sourceModeActive: input.fullPlainEditActive,
    paragraphPlainActive: input.paragraphPlainModeActive,
  }, () => input.showEditorInlineHint(getUiText(input.uiLanguageMode, 'manuscriptCount.plainModeBlocked')))

  const close = useCallback(() => {
    requestId.current += 1
    setState(null)
  }, [])

  const open = useCallback(async (): Promise<void> => {
    const current = latest.current
    const tab = current.readTabs().find((candidate) => candidate.id === current.readActiveTabId())
    const bridge = window.nyozeBridge
    if (!tab || !bridge?.manuscriptCount) return
    const built = buildSingleDocumentExportRequest(
      { tab, writingMode: displayExportWritingMode(current.writingMode) },
      {
        gate: checkGate,
        flushDeferredUiSync: current.flushDeferredUiSync,
        readEditorDocument: current.readEditorDocument,
        readCore: () => current.coreRef.current,
      },
    )
    const showFailure = () => {
      const { showEditorInlineHint, uiLanguageMode } = latest.current
      showEditorInlineHint(getUiText(uiLanguageMode, 'manuscriptCount.documentFailed'))
    }
    if (!built.ok) {
      if (built.reason !== 'gate-blocked') showFailure()
      return
    }

    const id = ++requestId.current
    setState(null)
    const isCurrentDocument = () =>
      requestId.current === id &&
      current.readActiveTabId() === tab.id &&
      matchesDocumentIdentity(current.readEditorDocument(), tab)
    let result
    try {
      result = await bridge.manuscriptCount.countDocument(built.request)
    } catch {
      if (isCurrentDocument()) showFailure()
      return
    }
    if (!isCurrentDocument()) return
    if (result.kind !== 'ok') {
      showFailure()
      return
    }
    // 結果の到着までに変換や編集モードの切り替えが始まっていれば、対話で focus を移さない。
    if (checkGate().kind !== 'ready') return

    const document = result.total
    const filePath = tab.filePath
    const rubyAsText = !built.request.enableRuby
    setState({ document, rubyAsText, book: null })
    if (!filePath) return
    const book = await countCurrentBook(bridge, filePath, current.defaultLineBreakPolicy, () => {
      if (requestId.current !== id) return false
      setState({ document, rubyAsText, book: { kind: 'pending' } })
      return true
    })
    if (requestId.current !== id) return
    setState({ document, rubyAsText, book })
  }, [checkGate])

  const handleMenuCommand = useCallback((command: string): boolean => {
    if (command !== 'menu:manuscript-count') return false
    void open()
    return true
  }, [open])

  return { state, close, handleMenuCommand }
}
