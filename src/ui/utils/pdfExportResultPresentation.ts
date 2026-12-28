/**
 * PUBLICATION-EXPORT-S5b・PV-1b: PDF の書き出しの結果（`PdfExportIpcResult`）の振り分け（純粋）。
 *
 * 編集の窓の書き出し（`usePublicationPdfExport.ts` の `report`）と、プレビューの窓の「書き出す…」が、この 1 つの関数で
 * 枠の 1 文・結果の詳細・短い知らせを決める（中身を同じにする。第二の振り分けを書かない）。
 *
 * - `panel`: 枠に出す結果（`null` は枠を消す）。
 * - `details`: 「詳細」で開く結果の詳細（無ければ `null`）。
 * - `hintKey`: 枠の外に出す短い知らせ（編集の窓は `showEditorInlineHint`、プレビューの窓は窓の中の知らせ）。
 * - `backupWarning`: 上書きの前の backup の警告（編集の窓は今の警告の出し方、プレビューの窓は窓の中の知らせ）。
 */
import type { PdfExportIpcResult } from '../../../electron/publicationPdfExportOperation'
import type { BookExportResultDetailsPromptState } from '../hooks/useBookExportResultDetailsPrompt'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import {
  mapBookExportChapterLoadWarningsToDisplayItems,
  mapWebBookAssetFailuresToDisplayItems,
} from './mapBookExportWarningsToDisplayItems'
import { mapBookExportLoaderFailureToKey } from './mapBookExportResultToNotice'
import {
  describePdfExportFailure,
  mapPdfFontSummaryToDisplay,
  mapPdfInvalidCharactersToDisplayItems,
  mapPdfWarningsToDisplayItems,
} from './mapPdfExportResultToDisplay'

export type PdfExportResultTone = 'success' | 'warning' | 'error' | 'info'

export type PdfExportResultPresentation = {
  panel: { tone: PdfExportResultTone; message: string } | null
  details: BookExportResultDetailsPromptState | null
  hintKey: UiTextKey | null
  backupWarning: string | null
}

const cleared = (hintKey: UiTextKey | null = null): PdfExportResultPresentation =>
  ({ panel: null, details: null, hintKey, backupWarning: null })

/** IPC の結果を、枠・知らせ・結果の詳細に振り分ける。 */
export function presentPdfExportResult(
  result: PdfExportIpcResult,
  scope: 'document' | 'book',
  text: (key: UiTextKey) => string,
): PdfExportResultPresentation {
  const finish = (tone: PdfExportResultTone, message: string, details: BookExportResultDetailsPromptState | null): PdfExportResultPresentation =>
    ({ panel: { tone, message }, details, hintKey: null, backupWarning: null })
  switch (result.kind) {
    case 'saved': {
      const conversionWarnings = mapPdfWarningsToDisplayItems(result.warnings, text)
      const chapterWarnings = mapBookExportChapterLoadWarningsToDisplayItems([...result.chapterLoadWarnings])
      const hasWarnings = conversionWarnings.length > 0 || chapterWarnings.length > 0
      const key: UiTextKey = scope === 'book'
        ? hasWarnings ? 'export.pdfBookSuccessFromDiskWithWarnings' : 'export.pdfBookSuccessFromDisk'
        : hasWarnings ? 'export.pdfSuccessWithWarnings' : 'export.pdfSuccess'
      const message = text(key).replace('{pages}', String(result.pages))
      return {
        ...finish(hasWarnings ? 'warning' : 'success', message, {
          format: 'pdf',
          outcome: 'pdf-result',
          summary: message,
          chapterWarnings,
          conversionWarnings,
          fontReport: mapPdfFontSummaryToDisplay(result.fonts),
        }),
        backupWarning: result.backupWarning ?? null,
      }
    }
    case 'canceled':
      return result.stage === 'dialog' ? cleared() : finish('info', text('export.pdfCanceled'), null)
    case 'busy':
      return cleared('export.pdfBusy')
    case 'asset-error':
      return finish('error', text('export.pdfFailureAssetError'), {
        format: 'pdf',
        outcome: 'asset-error',
        chapterWarnings: mapBookExportChapterLoadWarningsToDisplayItems([...result.chapterLoadWarnings]),
        conversionWarnings: [],
        assetFailures: mapWebBookAssetFailuresToDisplayItems(result.failures),
      })
    case 'invalid-characters':
      return finish('error', text('export.pdfFailureInvalidCharacter'), {
        format: 'pdf',
        outcome: 'pdf-invalid-character',
        chapterWarnings: [],
        conversionWarnings: mapPdfInvalidCharactersToDisplayItems(result.characters, text),
      })
    case 'missing-chapters':
      return finish('error', text('export.bookFailureMissingChapters'), {
        format: 'pdf',
        outcome: 'missing-chapters',
        chapterWarnings: mapBookExportChapterLoadWarningsToDisplayItems([...result.chapterLoadWarnings]),
        conversionWarnings: [],
        totalChapterCount: result.totalChapterCount,
      })
    case 'loader-failed':
      return cleared(mapBookExportLoaderFailureToKey(result.failure))
    case 'not-in-project':
      return cleared('export.bookFailureNotInProject')
    default:
      return finish('error', describePdfExportFailure(result, text) ?? text('export.pdfFailureInternal'), null)
  }
}
