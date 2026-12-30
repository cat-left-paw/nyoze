import { useRef } from 'react'
import type { SaveErrorKind } from '../utils/externalEditConflict'
import { useFocusTrap } from '../hooks/useFocusTrap'
import type { UiTextKey } from '../i18n/uiText'
import { useCurrentUiText } from '../i18n/useCurrentUiText'

/**
 * R3.5-2: Save 失敗時にユーザーへ対処方法を問うモーダル。
 *
 * 'retry'  : 同じパスに再書き込みを試みる
 * 'saveAs' : 別名で保存（ユーザーに保存先を選ばせる）
 * 'cancel' : 閉じて続行を止める
 */
export type SaveFailureAction = 'retry' | 'saveAs' | 'cancel'

export type SaveFailureInfo = {
  tabTitle: string
  filePath: string | null
  errorKind: SaveErrorKind
  errorMessage?: string
}

type SaveFailureModalProps = {
  info: SaveFailureInfo | null
  onAction: (action: SaveFailureAction) => void
}

const DEFAULT_MESSAGE_KEYS: Record<SaveErrorKind, UiTextKey> = {
  'disk-full': 'saveError.diskFull',
  permission: 'saveError.permission',
  'parent-missing': 'saveError.parentMissing',
  validation: 'saveError.invalidTarget',
  canceled: 'saveFailure.canceled',
  'write-failed': 'saveError.writeFailed',
}

export function SaveFailureModal({ info, onAction }: SaveFailureModalProps) {
  const t = useCurrentUiText()
  const overlayRef = useRef<HTMLDivElement>(null)
  useFocusTrap(overlayRef, info !== null)

  if (!info) return null

  const message = info.errorMessage?.trim() || t(DEFAULT_MESSAGE_KEYS[info.errorKind] ?? 'saveError.writeFailed', 'helper')
  const pathHint = info.filePath ? info.filePath : info.tabTitle

  return (
    <div ref={overlayRef} className='prompt-overlay' onClick={() => onAction('cancel')}>
      <section
        className='save-failure-dialog'
        onClick={(event) => event.stopPropagation()}
      >
        <div className='prompt-title'>{t('saveFailure.title')}</div>
        <p className='save-failure-message'>{message}</p>
        <p className='save-failure-path' title={pathHint}>
          {pathHint}
        </p>
        <div className='prompt-buttons'>
          <button type='button' onClick={() => onAction('cancel')}>
            {t('common.cancel')}
          </button>
          <button type='button' onClick={() => onAction('saveAs')}>
            {t('saveFailure.saveAs')}
          </button>
          <button type='button' className='danger' onClick={() => onAction('retry')}>
            {t('saveFailure.retry')}
          </button>
        </div>
      </section>
    </div>
  )
}
