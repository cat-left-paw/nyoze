import { useRef } from 'react'
import type { DocumentType } from '../../editor-core/io/frontmatterDocumentSettings'
import type { LineBreakPolicy } from '../../editor-core/types'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useCurrentUiLanguageMode, useCurrentUiText } from '../i18n/useCurrentUiText'
import {
  formatDocumentTypeConfirmNote,
  formatDocumentTypeConfirmTitle,
} from '../utils/documentTypePresentation'

type LineBreakPolicyConfirmModalProps = {
  pendingPolicy: LineBreakPolicy | null
  documentType: DocumentType
  onConfirm: () => void
  onCancel: () => void
}

export function LineBreakPolicyConfirmModal({
  pendingPolicy,
  documentType,
  onConfirm,
  onCancel,
}: LineBreakPolicyConfirmModalProps) {
  const uiLanguageMode = useCurrentUiLanguageMode()
  const t = useCurrentUiText()
  const overlayRef = useRef<HTMLDivElement>(null)
  useFocusTrap(overlayRef, pendingPolicy === 'commonmark-strict')

  if (pendingPolicy !== 'commonmark-strict') return null

  return (
    <div ref={overlayRef} className='prompt-overlay' onClick={onCancel}>
      <section
        className='prompt-dialog'
        onClick={(e) => e.stopPropagation()}
      >
        <label className='prompt-title'>{formatDocumentTypeConfirmTitle(documentType, uiLanguageMode)}</label>
        <p className='prompt-note'>
          {formatDocumentTypeConfirmNote(documentType, uiLanguageMode)}
        </p>
        <div className='prompt-buttons'>
          <button type='button' onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type='button' onClick={onConfirm}>
            {t('documentTypeChange.apply')}
          </button>
        </div>
      </section>
    </div>
  )
}
