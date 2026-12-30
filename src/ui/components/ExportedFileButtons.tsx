import { useState } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'
import type { ExportedFile, ExportedFileAction, ExportedFileActionResult } from '../utils/exportedFileKinds'

/** 編集の窓とプレビューの窓の、それぞれの口（どちらも main が覚えているパスだけを開く）。 */
function requestAction(action: ExportedFileAction, filePath: string): Promise<ExportedFileActionResult> {
  const send = window.nyozeExportPreview?.actOnExportedFile ?? window.nyozeBridge?.fs?.actOnExportedFile
  return send ? send({ action, filePath }).catch(() => 'failed' as const) : Promise.resolve('failed')
}

/**
 * EXPORT-OPEN-FILE1: 書き出しの知らせに付ける「開く」「フォルダで表示」。できなかった時だけ、その場に 1 文を出す。
 * 押しても focus を移さない（編集の窓では、本文の入力の位置をそのまま保つ）。
 */
export function ExportedFileButtons({ file, uiLanguageMode }: { file: ExportedFile; uiLanguageMode: UiLanguageMode }) {
  const t = createUiTextGetter(uiLanguageMode)
  const [problem, setProblem] = useState<ExportedFileActionResult>('ok')
  const button = (action: ExportedFileAction, label: string) => (
    <button
      type='button'
      data-testid={'exported-file-' + action}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => void requestAction(action, file.filePath).then(setProblem)}
    >
      {label}
    </button>
  )
  return (
    <>
      {problem !== 'ok' && (
        <span className='exported-file-problem' role='alert' data-testid='exported-file-problem'>
          {t(problem === 'missing' ? 'export.openFileMissing' : 'export.openFileFailed')}
        </span>
      )}
      {file.openable && button('open', t('export.openFile'))}
      {button('reveal', t('export.revealFile'))}
    </>
  )
}
