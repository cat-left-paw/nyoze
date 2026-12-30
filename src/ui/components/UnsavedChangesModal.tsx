import { useRef } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useCurrentUiText } from '../i18n/useCurrentUiText'

type UnsavedChangesModalProps = {
  open: boolean
  onCancel: () => void
  onSaveAndContinue: () => void
  onDiscardAndContinue: () => void
}

export function UnsavedChangesModal({
  open,
  onCancel,
  onSaveAndContinue,
  onDiscardAndContinue,
}: UnsavedChangesModalProps) {
  const t = useCurrentUiText()
  const overlayRef = useRef<HTMLDivElement>(null)
  useFocusTrap(overlayRef, open)

  if (!open) return null

  return (
    <div ref={overlayRef} className='prompt-overlay' onClick={onCancel}>
      <section className='unsaved-changes-dialog' onClick={(event) => event.stopPropagation()}>
        <div className='prompt-title'>{t('unsavedChanges.title')}</div>
        <p className='unsaved-changes-message'>
          {t('unsavedChanges.message', 'helper')}
        </p>
        <div className='prompt-buttons'>
          <button type='button' onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type='button' onClick={onSaveAndContinue}>
            {t('unsavedChanges.save')}
          </button>
          <button type='button' className='danger' onClick={onDiscardAndContinue}>
            {t('unsavedChanges.discard')}
          </button>
        </div>
      </section>
    </div>
  )
}
