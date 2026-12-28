import { useEffect, useRef } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter, resolveUiTextLocale, type UiTextKey } from '../i18n/uiText'
import { useFocusTrap } from '../hooks/useFocusTrap'
import type { RecoveryRestoreRow, RecoveryRestoreState, RecoveryRowNotice } from '../hooks/useRecoveryRestore'
import type { RecoveryItemState } from '../recovery/recoveryRestore'
import './RecoveryRestoreModal.css'

/**
 * RECOVERY-RESTORE1 (R3): 前に残った控えの一覧の画面。
 * 表示するのは main が返した項目だけで、ここからは `id` のほかに何も main へ渡さない（操作は hook の口を呼ぶ）。
 */
type Props = {
  state: RecoveryRestoreState
  uiLanguageMode: UiLanguageMode
}

const STATE_TEXT: Record<RecoveryItemState, UiTextKey> = {
  unchanged: 'recoveryRestore.state.unchanged',
  changed: 'recoveryRestore.state.changed',
  'no-base': 'recoveryRestore.state.noBase',
  missing: 'recoveryRestore.state.missing',
  untitled: 'recoveryRestore.state.untitled',
  unknown: 'recoveryRestore.state.unknown',
  unreadable: 'recoveryRestore.state.unreadable',
}
const NOTICE_TEXT: Record<RecoveryRowNotice, UiTextKey> = {
  'tab-limit': 'recoveryRestore.notice.tabLimit',
  'same-file-dirty': 'recoveryRestore.notice.sameFileDirty',
  'open-failed': 'recoveryRestore.notice.openFailed',
  'trash-failed': 'recoveryRestore.notice.trashFailed',
}

/** 「12月17日 23:02」／ "Dec 17, 11:02 PM"。表示の言語に合わせる。 */
function formatRecoverySavedAt(savedAt: string | null, locale: 'ja' | 'en'): string | null {
  if (savedAt === null) return null
  const date = new Date(savedAt)
  if (Number.isNaN(date.getTime())) return null
  if (locale === 'ja') {
    return `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
  }
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date)
}

export function RecoveryRestoreModal({ state, uiLanguageMode }: Props) {
  const { view, actions } = state
  const overlayRef = useRef<HTMLDivElement>(null)
  const open = view !== null
  // Closing returns focus to what had it before the screen (the body text at startup).
  useFocusTrap(overlayRef, open)
  useEffect(() => {
    if (open) performance.mark('nyoze-recovery-screen-shown')
  }, [open])
  if (!view) return null

  const t = createUiTextGetter(uiLanguageMode)
  const locale = resolveUiTextLocale(uiLanguageMode, 'body')
  const numbers = new Intl.NumberFormat(locale)
  const meta = (row: RecoveryRestoreRow) => {
    const time = formatRecoverySavedAt(row.savedAt, locale)
    return [
      time === null ? null : t('recoveryRestore.savedAt', 'body').replace('{time}', time),
      row.characterCount === null ? null : t('recoveryRestore.characters', 'body').replace('{count}', numbers.format(row.characterCount)),
    ].filter(part => part !== null).join(t('recoveryRestore.metaSeparator', 'body'))
  }
  const { busy } = view
  const canOpenAny = view.rows.some(row => row.state !== 'unreadable')

  return (
    <div className='prompt-overlay' ref={overlayRef}>
      <section
        className='prompt-dialog recovery-restore-dialog'
        role='dialog'
        aria-modal='true'
        aria-labelledby='recovery-restore-title'
        aria-busy={busy}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          actions.later()
        }}
      >
        <h2 id='recovery-restore-title' className='prompt-title'>{t('recoveryRestore.title')}</h2>
        <p className='recovery-restore-intro'>{t('recoveryRestore.intro', 'body')}</p>
        <ul className='recovery-restore-list'>
          {view.rows.map(row => (
            <li key={row.id} className='recovery-restore-row' data-recovery-state={row.state}>
              <div className='recovery-restore-row__text'>
                <div className='recovery-restore-row__title'>{row.title || t('recoveryRestore.unnamed', 'body')}</div>
                <div className='recovery-restore-row__meta'>{meta(row)}</div>
                <div className='recovery-restore-row__state'>{t(STATE_TEXT[row.state], 'body')}</div>
                {row.notIncluded.length > 0 && (
                  <div className='recovery-restore-row__omitted'>
                    <div className='recovery-restore-row__omitted-label'>{t('recoveryRestore.notIncluded', 'body')}</div>
                    {row.notIncluded.map((edit, index) => (
                      <textarea
                        key={edit.kind + index}
                        className='recovery-restore-row__omitted-text'
                        readOnly
                        rows={2}
                        aria-label={t('recoveryRestore.notIncluded', 'body')}
                        value={edit.text}
                      />
                    ))}
                  </div>
                )}
                {row.notice && <div className='recovery-restore-row__notice' role='alert'>{t(NOTICE_TEXT[row.notice], 'body')}</div>}
              </div>
              <div className='recovery-restore-row__buttons'>
                {row.state !== 'unreadable' && (
                  <button type='button' disabled={busy} onClick={() => { void actions.open(row.id) }}>
                    {t('recoveryRestore.open')}
                  </button>
                )}
                <button type='button' disabled={busy} onClick={() => { void actions.trash(row.id) }}>
                  {t('recoveryRestore.trash')}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div className='prompt-buttons recovery-restore-buttons'>
          <button type='button' className='recovery-restore-buttons__folder' onClick={actions.openFolder}>
            {t('recoveryRestore.openFolder')}
          </button>
          <button type='button' disabled={busy || !canOpenAny} onClick={() => { void actions.openAll() }}>
            {t('recoveryRestore.openAll')}
          </button>
          <button type='button' autoFocus disabled={busy} onClick={actions.later}>
            {t('recoveryRestore.later')}
          </button>
        </div>
      </section>
    </div>
  )
}
