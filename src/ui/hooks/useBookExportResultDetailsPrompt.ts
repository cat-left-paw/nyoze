import { useCallback, useState } from 'react'
import type { BookExportFormat } from '../../../electron/bookExportOperation'
import type {
  BookExportChapterWarningDisplayItem,
  BookExportConversionWarningDisplayItem,
  WebBookAssetFailureDisplayItem,
} from '../utils/mapBookExportWarningsToDisplayItems'
import type { PdfFontReportDisplay } from '../utils/mapPdfExportResultToDisplay'

export type BookExportResultDetailsOutcome =
  | 'success-with-warnings'
  | 'missing-chapters'
  | 'asset-error'
  /** PUBLICATION-EXPORT-S4b: EPUB に書けない文字があって、書き出しを止めた。 */
  | 'epub-invalid-character'
  /** PUBLICATION-EXPORT-S5b: PDF を書き出した（警告と、書体の検査の情報）。 */
  | 'pdf-result'
  /** PUBLICATION-EXPORT-S5b: PDF に書けない文字があって、書き出しを止めた。 */
  | 'pdf-invalid-character'

export type BookExportResultDetailsPromptState = {
  format: BookExportFormat
  outcome: BookExportResultDetailsOutcome
  chapterWarnings: BookExportChapterWarningDisplayItem[]
  conversionWarnings: BookExportConversionWarningDisplayItem[]
  /** `missing-chapters` のときだけ、plan 由来の章数（部分 export しない不変条件の可視化）。 */
  totalChapterCount?: number
  /** WB-IMG-1: `asset-error` のときだけ、画像 embed に失敗した一覧。 */
  assetFailures?: WebBookAssetFailureDisplayItem[]
  /** PUBLICATION-EXPORT-S5b: `pdf-result` のときだけ。結果の 1 文（「PDF を書き出しました（n ページ）」など）。 */
  summary?: string
  /** PUBLICATION-EXPORT-S5b: `pdf-result` のときだけ。書体の検査（情報。警告にしない）。 */
  fontReport?: PdfFontReportDisplay
}

/**
 * Book export 結果（warning 付き成功 / missing-chapters）の詳細確認モーダル状態。
 * options prompt と異なり、閉じても後続処理を分岐させないため resolver は不要。
 */
export function useBookExportResultDetailsPrompt() {
  const [state, setState] = useState<BookExportResultDetailsPromptState | null>(null)

  const showBookExportResultDetails = useCallback(
    (next: BookExportResultDetailsPromptState) => setState(next),
    [],
  )

  const closeBookExportResultDetails = useCallback(() => setState(null), [])

  return { state, showBookExportResultDetails, closeBookExportResultDetails }
}
