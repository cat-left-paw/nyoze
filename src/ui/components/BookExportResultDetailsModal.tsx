import { useRef } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'
import { useFocusTrap } from '../hooks/useFocusTrap'
import type { BookExportResultDetailsPromptState } from '../hooks/useBookExportResultDetailsPrompt'
import { PdfFontReportSection } from './PdfFontReportSection'

type BookExportResultDetailsModalProps = {
  state: BookExportResultDetailsPromptState | null
  uiLanguageMode: UiLanguageMode
  onClose: () => void
}

type TextGetter = ReturnType<typeof createUiTextGetter>

function chapterWarningKindLabel(t: TextGetter, kind: string): string {
  return kind === 'chapter-read-error'
    ? t('export.bookResultDetailsChapterReadError')
    : t('export.bookResultDetailsChapterMissing')
}

/** 章を読めない理由。UTF-8 でない章は、エディタで開いた時と同じ文にする（ほかは OS の番号のまま）。 */
function chapterWarningDetail(t: TextGetter, detail: string): string {
  return detail === 'decode-failed' ? t('documentRead.decodeFailed') : detail
}

function conversionWarningMeta(nodeType?: string, markType?: string, directive?: string): string {
  return [
    nodeType ? `node: ${nodeType}` : null,
    markType ? `mark: ${markType}` : null,
    directive ? `directive: ${directive}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' / ')
}

/**
 * Book export 実行後、warning 付き成功 / missing-chapters 中断の詳細を確認する read-only モーダル。
 * warning message 自体は既存 converter の pure warning をそのまま表示する（MVP、追加翻訳なし）。
 */
export function BookExportResultDetailsModal({
  state,
  uiLanguageMode,
  onClose,
}: BookExportResultDetailsModalProps) {
  const t = createUiTextGetter(uiLanguageMode)
  const overlayRef = useRef<HTMLDivElement>(null)
  useFocusTrap(overlayRef, state !== null)

  if (!state) return null

  // PUBLICATION-EXPORT-S4b: EPUB は、単体の文書の結果もこの対話で見せる（題名だけ EPUB のものにする）。
  // PUBLICATION-EXPORT-S5b: PDF も同じ（結果の 1 文・警告・書体の検査の情報、失敗の詳細）。
  const isEpub = state.format === 'epub'
  const isPdf = state.format === 'pdf'
  const titleKey =
    state.outcome === 'missing-chapters'
      ? 'export.bookResultDetailsTitleMissingChapters'
      : state.outcome === 'epub-invalid-character'
        ? 'export.epubResultDetailsTitleInvalidCharacter'
        : state.outcome === 'pdf-invalid-character'
          ? 'export.pdfResultDetailsTitleFailed'
          : state.outcome === 'pdf-result'
            ? state.conversionWarnings.length > 0 || state.chapterWarnings.length > 0
              ? 'export.pdfResultDetailsTitleWarnings'
              : 'export.pdfResultDetailsTitle'
            : state.outcome === 'asset-error'
              ? isPdf ? 'export.pdfResultDetailsTitleAssetError'
                : isEpub ? 'export.epubResultDetailsTitleAssetError' : 'export.bookResultDetailsTitleAssetError'
              : isEpub ? 'export.epubResultDetailsTitleWarnings' : 'export.bookResultDetailsTitleWarnings'

  return (
    <div ref={overlayRef} className='prompt-overlay' onClick={onClose}>
      <section
        className='prompt-dialog book-export-result-details-dialog'
        role='dialog'
        aria-modal='true'
        aria-labelledby='book-export-result-details-title'
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id='book-export-result-details-title' className='prompt-title'>
          {t(titleKey)}
        </h2>

        {/* S5b 追記 2: 題名と「閉じる」の間をスクロールさせる（項目が多いと下が切れていた）。 */}
        <div className='book-export-result-details-body' data-testid='export-result-details-body'>
          {state.summary && (
            <p className='book-export-result-details-summary' data-testid='export-result-summary'>{state.summary}</p>
          )}

          {state.outcome === 'missing-chapters' && state.totalChapterCount !== undefined && (
            <p className='book-export-result-details-summary'>
              {t('export.bookResultDetailsMissingSummary')
                .replace('{count}', String(state.chapterWarnings.length))
                .replace('{total}', String(state.totalChapterCount))}
            </p>
          )}

          {state.chapterWarnings.length > 0 && (
            <div className='book-export-result-details-section'>
              <h3 className='book-export-result-details-section-title'>
                {t('export.bookResultDetailsChapterSectionTitle')}
              </h3>
              <ul className='book-export-result-details-list'>
                {state.chapterWarnings.map((warning) => (
                  <li key={warning.id} className='book-export-result-details-item'>
                    <span className='book-export-result-details-item-title'>{warning.title}</span>
                    <span className='book-export-result-details-item-kind'>
                      {chapterWarningKindLabel(t, warning.kind)}
                    </span>
                    <span className='book-export-result-details-item-path' title={warning.path}>
                      {warning.path}
                    </span>
                    {warning.detail && (
                      <span className='book-export-result-details-item-detail'>{chapterWarningDetail(t, warning.detail)}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {state.assetFailures && state.assetFailures.length > 0 && (
            <div className='book-export-result-details-section'>
              <h3 className='book-export-result-details-section-title'>
                {t('export.bookResultDetailsAssetSectionTitle')}
              </h3>
              <ul className='book-export-result-details-list'>
                {state.assetFailures.map((failure) => (
                  <li key={failure.id} className='book-export-result-details-item'>
                    <span className='book-export-result-details-item-title'>{failure.originLabel}</span>
                    <span className='book-export-result-details-item-kind'>{failure.code}</span>
                    <span className='book-export-result-details-item-path' title={failure.rawSrc}>
                      {failure.rawSrc}
                    </span>
                    <span className='book-export-result-details-item-detail'>{failure.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {state.conversionWarnings.length > 0 && (
            <div className='book-export-result-details-section'>
              <h3 className='book-export-result-details-section-title'>
                {t('export.bookResultDetailsConversionSectionTitle')}
              </h3>
              <ul className='book-export-result-details-list'>
                {state.conversionWarnings.map((warning) => {
                  const meta = conversionWarningMeta(warning.nodeType, warning.markType, warning.directive)
                  return (
                    <li key={warning.id} className='book-export-result-details-item'>
                      <span className='book-export-result-details-item-kind'>{warning.code}</span>
                      <span className='book-export-result-details-item-detail'>{warning.message}</span>
                      {meta && <span className='book-export-result-details-item-path'>{meta}</span>}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {state.fontReport && <PdfFontReportSection report={state.fontReport} t={t} />}
        </div>

        <div className='prompt-buttons'>
          <button type='button' onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </section>
    </div>
  )
}
