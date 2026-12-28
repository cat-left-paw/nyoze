import type { UiLanguageMode } from '../../settings/types'
import type { InputMethodSettingView } from '../hooks/inputMethodSettingView'
import type { InputPathSwitchBlockedReason } from '../hooks/inputPathSwitchNotice'
import { createUiTextGetter, type UiTextKey } from '../i18n/uiText'

const BLOCKED_TEXT: Record<InputPathSwitchBlockedReason, UiTextKey> = {
  composing: 'inputMethod.notice.switchBlocked.composing',
  'host-pending-input': 'inputMethod.notice.switchBlocked.hostPendingInput',
  'surface-payload': 'inputMethod.notice.switchBlocked.surfacePayload',
  'start-failed': 'inputMethod.notice.startFailed',
}

/** 製品の切り替えの通知（PIS）。LOCAL-WINDOW-RETIRE1でLocal Windowのrecoveryの通知を撤去した。 */
export function InputMethodSwitchNotice({ preview, uiLanguageMode }: { preview: InputMethodSettingView; uiLanguageMode: UiLanguageMode }) {
  const t = createUiTextGetter(uiLanguageMode)
  const confirming = preview.notice === 'confirm-discard-composition' && preview.effectiveEnabled
  const reason = preview.notice === 'switch-blocked' ? preview.switchBlockedReason : null
  if (!confirming && !reason) return null
  return <div className="input-method-notice" data-testid="input-method-notice" data-local-ime-control-surface="true" data-notice-kind={preview.notice} data-switch-blocked-reason={reason ?? undefined} role="status" aria-live="polite">
    <span className="input-method-notice-message">{t(confirming ? 'inputMethod.notice.confirmDiscardComposition' : BLOCKED_TEXT[reason!])}</span>
    {confirming ? <>
      <button type="button" data-testid="input-method-notice-discard-composition-confirm" onClick={preview.onConfirmForceReset}>{t('inputMethod.notice.confirmDiscardComposition.confirm')}</button>
      <button type="button" data-testid="input-method-notice-discard-composition-cancel" onClick={preview.onCancelForceReset}>{t('common.cancel')}</button>
    </> : <button type="button" className="input-method-notice-dismiss" data-testid="input-method-notice-dismiss" onClick={preview.onDismissNotice} aria-label={t('inputMethod.notice.dismiss')}>×</button>}
  </div>
}
