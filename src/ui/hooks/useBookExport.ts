import { useCallback, useMemo } from 'react'
import type { EditorTab } from './useAppUiState'
import type { SaveFailureAction, SaveFailureInfo } from '../components/SaveFailureModal'
import type { UiLanguageMode } from '../../settings/types'
import { getUiText } from '../i18n/uiText'
import {
  mapBookExportLoaderFailureToKey,
  mapBookExportResultToNotice,
  mapBookExportTargetFailureToKey,
} from '../utils/mapBookExportResultToNotice'
import { resolveBookExportTarget } from '../utils/resolveBookExportTarget'
import {
  mapBookExportChapterLoadWarningsToDisplayItems,
  mapBookExportConversionWarningsToDisplayItems,
} from '../utils/mapBookExportWarningsToDisplayItems'
import type { ExternalExportOptionsSelection, TextExportDialogFormat } from './useExternalExportOptionsPrompt'
import type { BookExportResultDetailsPromptState } from './useBookExportResultDetailsPrompt'

/**
 * この hook が扱う形式（テキストの 3 形式）。PUBLICATION-EXPORT-PV-4c: 編集の窓からの Book の Web Book・EPUB・PDF の
 * 書き出しは消した（プレビューの窓の「出力」だけ）。
 */
type BookExportFormat = TextExportDialogFormat

type UseBookExportInput = {
  onRecoveryOutput?: (kind: 'export') => void
  activeTab: EditorTab
  internalDocActive: boolean
  uiLanguageMode: UiLanguageMode
  /** 書き出せた知らせ（「開く」「フォルダで表示」が付く）。 */
  showExportedFile: (message: string, filePath: string) => void
  showEditorInlineHint: (message: string) => void
  showBackupWarningIfPresent: (warning: string | undefined | null) => void
  requestSaveFailureAction: (info: SaveFailureInfo) => Promise<SaveFailureAction>
  requestBookExportOptions: (format: BookExportFormat) => Promise<ExternalExportOptionsSelection | null>
  showBookExportResultDetails: (state: BookExportResultDetailsPromptState) => void
}

export function useBookExport({
  onRecoveryOutput,
  activeTab,
  internalDocActive,
  uiLanguageMode,
  showExportedFile,
  showEditorInlineHint,
  showBackupWarningIfPresent,
  requestSaveFailureAction,
  requestBookExportOptions,
  showBookExportResultDetails,
}: UseBookExportInput) {
  const exportBookWithFormat = useCallback(
    async (format: BookExportFormat) => {
      if (internalDocActive) return
      onRecoveryOutput?.('export')

      const filePath = activeTab.filePath
      if (!filePath) {
        showEditorInlineHint(getUiText(uiLanguageMode, 'export.bookFailureUnavailable'))
        return
      }

      const projectBridge = window.nyozeBridge?.project
      if (!projectBridge) {
        showEditorInlineHint(getUiText(uiLanguageMode, 'export.bookFailureUnavailable'))
        return
      }

      const target = await resolveBookExportTarget(projectBridge, filePath)
      if (!target.ok) {
        const key =
          target.reason === 'loader-failed'
            ? mapBookExportLoaderFailureToKey(target.failure)
            : mapBookExportTargetFailureToKey(target.reason)
        showEditorInlineHint(getUiText(uiLanguageMode, key))
        return
      }

      if (activeTab.dirty) {
        showEditorInlineHint(getUiText(uiLanguageMode, 'export.bookDirtyNotice'))
      }

      const selection = await requestBookExportOptions(format)
      if (!selection) return

      const exportBridge = window.nyozeBridge?.fs?.exportBook
      if (!exportBridge) return

      let retry = true
      while (retry) {
        retry = false
        const result = await exportBridge({
          filePath,
          selector: { bookId: target.bookId },
          format,
          options: {
            boundary: {
              insertPageBreakBetweenChapters: selection.insertPageBreakBetweenChapters,
            },
            export: {
              pageBreak: selection.pageBreak,
              pageBreakBeforeHeading: selection.pageBreakBeforeHeading,
              pageBreakBeforeHeadingMaxLevel: selection.pageBreakBeforeHeadingMaxLevel,
              ...(format === 'leme' || format === 'denden'
                ? {
                    autoTcy: selection.autoTcy,
                    tcyMinDigits: selection.tcyMinDigits,
                    tcyMaxDigits: selection.tcyMaxDigits,
                    tcyNumbersOnly: selection.tcyNumbersOnly,
                  }
                : {}),
            },
            includeBookInfo: selection.includeBookInfo,
            includeChapterInfo: selection.includeChapterInfo,
            showRoleLabels: selection.showRoleLabels,
          },
        })

        const notice = mapBookExportResultToNotice(result)
        if (notice.kind === 'canceled') return

        if (notice.kind === 'success') {
          if (result.kind === 'saved') {
            showBackupWarningIfPresent(result.backupWarning)
            if (result.conversionWarnings.length > 0 || result.chapterLoadWarnings.length > 0) {
              showBookExportResultDetails({
                format,
                outcome: 'success-with-warnings',
                chapterWarnings: mapBookExportChapterLoadWarningsToDisplayItems(
                  result.chapterLoadWarnings,
                ),
                conversionWarnings: mapBookExportConversionWarningsToDisplayItems(
                  result.conversionWarnings,
                ),
              })
            }
          }
          if (result.kind === 'saved') showExportedFile(getUiText(uiLanguageMode, notice.key), result.filePath)
          return
        }

        if (notice.kind === 'failure-hint') {
          showEditorInlineHint(getUiText(uiLanguageMode, notice.key))
          if (result.kind === 'conversion-failed') {
            showBookExportResultDetails({
              format,
              outcome: 'missing-chapters',
              chapterWarnings: mapBookExportChapterLoadWarningsToDisplayItems(
                result.chapterLoadWarnings,
              ),
              conversionWarnings: [],
              totalChapterCount: result.plan.length,
            })
          }
          return
        }

        const action = await requestSaveFailureAction({
          tabTitle: activeTab.title,
          filePath: notice.filePath ?? null,
          errorKind: notice.errorKind,
          errorMessage: notice.errorMessage,
        })
        if (action === 'retry' || action === 'saveAs') {
          retry = true
        }
      }
    },
    [
      onRecoveryOutput,
      activeTab.dirty,
      activeTab.filePath,
      activeTab.title,
      internalDocActive,
      requestBookExportOptions,
      requestSaveFailureAction,
      showBackupWarningIfPresent,
      showBookExportResultDetails,
      showEditorInlineHint,
      showExportedFile,
      uiLanguageMode,
    ],
  )

  const exportBookAsLeME = useCallback(
    () => exportBookWithFormat('leme'),
    [exportBookWithFormat],
  )
  const exportBookAsDenden = useCallback(
    () => exportBookWithFormat('denden'),
    [exportBookWithFormat],
  )
  const exportBookAsAozora = useCallback(
    () => exportBookWithFormat('aozora'),
    [exportBookWithFormat],
  )

  return useMemo(
    () => ({
      exportBookAsLeME,
      exportBookAsDenden,
      exportBookAsAozora,
    }),
    [exportBookAsAozora, exportBookAsDenden, exportBookAsLeME],
  )
}
