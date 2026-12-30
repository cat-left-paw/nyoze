import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'
import type { PublicationExportPanelState } from '../hooks/usePublicationPdfExport'
import { ExportedFileButtons } from './ExportedFileButtons'
import './PublicationExportProgressPanel.css'

type PublicationExportProgressPanelProps = {
  /** `usePublicationPdfExport` の枠の状態と操作。 */
  controls: {
    panel: PublicationExportPanelState | null
    cancel: () => void
    showDetails: () => void
    dismiss: () => void
  }
  uiLanguageMode: UiLanguageMode
}

/**
 * PUBLICATION-EXPORT-S5b: PDF の書き出しの進み具合と結果の小さな枠（右下。設計 §9.3）。
 *
 * - **modal にしない**: overlay・focus trap・自動の focus を持たない（`role="status"` で読み上げるだけ）。表示の
 *   あいだも、編集の窓で文字を打つ・保存する・タブを切り替えることができる（組版の途中も編集を止めない。設計 §5.5）。
 * - 組版の途中: 段階（「原稿を読んでいます」「ページを組んでいます（n ページ）」「PDF を書いています」）と、キャンセルの
 *   ボタンだけ。割合は出さない。
 * - 終わった後: 結果の 1 文と、詳細（書体の検査の情報・警告・失敗の詳細）を開くボタン・閉じるボタン。結果の詳細の
 *   対話を自動では開かない（打っている途中の文字が対話へ入らないように）。
 */
export function PublicationExportProgressPanel({ controls, uiLanguageMode }: PublicationExportProgressPanelProps) {
  const { panel: state, cancel: onCancel, showDetails: onShowDetails, dismiss: onDismiss } = controls
  if (!state) return null
  const t = createUiTextGetter(uiLanguageMode)
  if (state.kind === 'running') {
    const stageText = state.stage === 'reading'
      ? t('export.pdfProgressReading')
      : state.stage === 'paginating'
        ? t('export.pdfProgressPaginating').replace('{pages}', String(state.pages))
        : t('export.pdfProgressPrinting')
    return (
      <div className='publication-export-progress' role='status' aria-live='polite' data-testid='publication-export-progress' data-state='running' data-stage={state.stage}>
        <span className='publication-export-progress-message'>
          <span className='publication-export-progress-title'>{t('export.pdfProgressTitle')}</span>
          <span data-testid='publication-export-progress-stage'>{state.canceling ? t('export.pdfProgressCanceling') : stageText}</span>
        </span>
        <span className='publication-export-progress-buttons'>
          <button type='button' data-testid='publication-export-progress-cancel' disabled={!state.canCancel || state.canceling} onClick={onCancel}>
            {t('export.pdfProgressCancel')}
          </button>
        </span>
      </div>
    )
  }
  return (
    <div className='publication-export-progress' role='status' aria-live='polite' data-testid='publication-export-progress' data-state='finished' data-tone={state.tone} data-file={state.file !== null}>
      <span className='publication-export-progress-message' data-testid='publication-export-progress-message'>{state.message}</span>
      <span className='publication-export-progress-buttons'>
        {state.file && <ExportedFileButtons key={state.file.filePath} file={state.file} uiLanguageMode={uiLanguageMode} />}
        {state.hasDetails && (
          <button type='button' data-testid='publication-export-progress-details' onClick={onShowDetails}>
            {t('export.pdfProgressDetails')}
          </button>
        )}
        <button type='button' data-testid='publication-export-progress-dismiss' onClick={onDismiss}>
          {t('export.pdfProgressDismiss')}
        </button>
      </span>
    </div>
  )
}
