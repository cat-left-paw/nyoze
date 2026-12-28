import { useEffect, useRef, useState } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'
import { useFocusTrap } from '../hooks/useFocusTrap'
import type { ManuscriptCountModalState } from '../hooks/useManuscriptCount'
import { InfoTip } from '../export-preview/ExportPreviewControls'
import type { ManuscriptSheetTotals } from '../../editor-core/export/manuscriptSheetCount'
import './ManuscriptCountModal.css'

type Props = {
  state: ManuscriptCountModalState | null
  uiLanguageMode: UiLanguageMode
  onClose: () => void
}

export function ManuscriptCountModal({ state, uiLanguageMode, onClose }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  useFocusTrap(overlayRef, state !== null)
  const open = state !== null
  // ⓘ の吹き出しを固定している間、吹き出しの外（窓の中のほかの場所）を押したら固定を外す。窓の外は onClick が窓を閉じる。
  useEffect(() => {
    if (!open) setInfoOpen(false)
  }, [open])
  useEffect(() => {
    if (!infoOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target && target.closest('[data-info-id="manuscript-count"]')) return
      setInfoOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [infoOpen])
  if (!state) return null

  const t = createUiTextGetter(uiLanguageMode)
  const format = new Intl.NumberFormat(uiLanguageMode === 'ja' ? 'ja' : 'en')
  const sheetLabel = (label: string, total: ManuscriptSheetTotals) =>
    label.replace('{sheets}', format.format(total.sheets)).replace('{lines}', format.format(total.lines))
  const { book } = state

  return (
    <div className='prompt-overlay' ref={overlayRef} onClick={onClose}>
      <section
        className='prompt-dialog manuscript-count-dialog'
        role='dialog'
        aria-modal='true'
        aria-labelledby='manuscript-count-title'
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            // 吹き出しを固定している間、または吹き出しが出ている ⓘ からの Esc は、吹き出しだけを消す。
            const target = event.target as Element | null
            const infoShown = target?.closest('[aria-expanded="true"]')?.closest('[data-info-id="manuscript-count"]')
            if (infoOpen || infoShown) {
              setInfoOpen(false)
              return
            }
            onClose()
          }
        }}
      >
        <div className='manuscript-count-heading'>
          <h2 id='manuscript-count-title' className='prompt-title'>{t('manuscriptCount.title')}</h2>
          <InfoTip
            id='manuscript-count'
            label={t('manuscriptCount.info')}
            text={t('manuscriptCount.explanation', 'body')}
            open={infoOpen}
            onToggle={() => setInfoOpen((value) => !value)}
          />
        </div>
        <section className='manuscript-count-section' aria-labelledby='manuscript-count-document'>
          <h3 id='manuscript-count-document'>{t('manuscriptCount.thisDocument')}</h3>
          <p className='manuscript-count-value'>{sheetLabel(t('manuscriptCount.documentSheets'), state.document)}</p>
          <p className='manuscript-count-note'>{t('manuscriptCount.characters').replace('{characters}', format.format(state.document.characters))}</p>
          {state.rubyAsText && <p className='manuscript-count-note'>{t('manuscriptCount.rubyAsText', 'body')}</p>}
        </section>
        {book && (
          <section className='manuscript-count-section manuscript-count-book' aria-labelledby='manuscript-count-book' aria-live='polite'>
            <h3 id='manuscript-count-book'>{book.kind === 'ok'
              ? t('manuscriptCount.bookChapters').replace('{chapters}', format.format(book.chapters))
              : t('manuscriptCount.book')}</h3>
            {book.kind === 'pending' && <p>{t('manuscriptCount.counting')}</p>}
            {book.kind === 'failed' && <p>{t(book.message, 'body')}</p>}
            {book.kind === 'ok' && (
              <>
                <p className='manuscript-count-value'>{sheetLabel(t('manuscriptCount.bookSheets'), book.total)}</p>
                <p>{t('manuscriptCount.savedFiles', 'body')}</p>
              </>
            )}
          </section>
        )}
        <div className='prompt-buttons'>
          <button type='button' autoFocus onClick={onClose}>{t('common.close')}</button>
        </div>
      </section>
    </div>
  )
}
