import { useEffect, useState } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import type { ExportedFileNotice } from '../hooks/useExportedFileNotice'
import { getUiText } from '../i18n/uiText'
import { ExportedFileButtons } from './ExportedFileButtons'
import './ExportedFileToast.css'

/** 押すボタンがあるので、ほかの知らせ（4.2 秒）より長く出す。マウスを載せている間は消さない。 */
export const EXPORTED_FILE_TOAST_MS = 12_000

type ExportedFileToastProps = {
  notice: ExportedFileNotice | null
  onDismiss: () => void
  uiLanguageMode: UiLanguageMode
  /** 上に別の画面（結果の詳細）が出ている間は、時間で消さない。 */
  covered?: boolean
}

function ExportedFileToastBody({ notice, onDismiss, uiLanguageMode, covered = false }: ExportedFileToastProps & { notice: ExportedFileNotice }) {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held || covered) return
    const timer = window.setTimeout(onDismiss, EXPORTED_FILE_TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [held, covered, onDismiss])
  return (
    <div
      className='app-global-toast exported-file-toast'
      role='status'
      aria-live='polite'
      data-testid='exported-file-toast'
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
    >
      <span className='app-global-toast-message'>{notice.message}</span>
      <span className='exported-file-toast-actions'>
        <ExportedFileButtons file={notice.file} uiLanguageMode={uiLanguageMode} />
      </span>
      <button
        type='button'
        className='app-global-toast-close'
        onMouseDown={(event) => event.preventDefault()}
        onClick={onDismiss}
        aria-label={getUiText(uiLanguageMode, 'notice.dismiss')}
      >
        ×
      </button>
    </div>
  )
}

/** EXPORT-OPEN-FILE1: テキストの書き出しができた知らせ（右上）。本文の focus は動かさない。 */
export function ExportedFileToast({ notice, ...props }: ExportedFileToastProps) {
  return notice ? <ExportedFileToastBody key={notice.id} notice={notice} {...props} /> : null
}
