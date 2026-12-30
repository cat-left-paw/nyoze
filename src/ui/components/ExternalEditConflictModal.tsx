import { useRef } from 'react'
import type { ConflictKind } from '../utils/externalEditConflict'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useCurrentUiText } from '../i18n/useCurrentUiText'

export type ExternalEditConflictAction = 'overwrite' | 'saveAs' | 'cancel'

type ExternalEditConflictModalProps = {
  conflictKind: ConflictKind | null
  onAction: (action: ExternalEditConflictAction) => void
}

export function ExternalEditConflictModal({
  conflictKind,
  onAction,
}: ExternalEditConflictModalProps) {
  const t = useCurrentUiText()
  const overlayRef = useRef<HTMLDivElement>(null)
  useFocusTrap(overlayRef, conflictKind !== null)

  if (!conflictKind) return null

  const message =
    conflictKind === 'deleted'
      ? t('editConflict.deleted', 'helper')
      : t('editConflict.modified', 'helper')

  return (
    <div ref={overlayRef} className='prompt-overlay' onClick={() => onAction('cancel')}>
      <section
        className='external-edit-conflict-dialog'
        onClick={(event) => event.stopPropagation()}
      >
        <div className='prompt-title'>{t('editConflict.title')}</div>
        <p className='external-edit-conflict-message'>{message}</p>
        <div className='prompt-buttons'>
          <button type='button' onClick={() => onAction('cancel')}>
            {t('common.cancel')}
          </button>
          <button type='button' onClick={() => onAction('saveAs')}>
            {t('editConflict.saveAs')}
          </button>
          <button type='button' className='danger' onClick={() => onAction('overwrite')}>
            {t('editConflict.overwrite')}
          </button>
        </div>
      </section>
    </div>
  )
}
