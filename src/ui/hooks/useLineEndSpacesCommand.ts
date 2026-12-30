import { useCallback, type RefObject } from 'react'
import { requestDocumentAction } from '../../editor-core/features/documentActionBarrier'
import type { LineEndSpacesMode } from '../../editor-core/io/lineEndSpaces'
import type { EditorCoreHandle } from '../../editor-core/types'
import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'

const MODES: Readonly<Record<string, LineEndSpacesMode>> = {
  'menu:add-line-end-spaces': 'add',
  'menu:remove-line-end-spaces': 'remove',
}

/**
 * LINE-END-SPACES1: 編集メニューの「行末に半角空白2個を追加」「行末の半角空白を削除」を、editor core へ渡す。
 * 変えた行の数・対象がないこと・変えなかったことを、短い文で知らせる（空白は目に見えないため）。
 * 変換中・確定できなかった文字があるときは barrier が止め、入力面の既存の通知が出る。
 */
export function useLineEndSpacesCommand({
  coreRef,
  internalDocActive,
  plainModeActive,
  uiLanguageMode,
  showEditorInlineHint,
}: {
  coreRef: RefObject<EditorCoreHandle | null>
  internalDocActive: boolean
  /** ソースモード・段落プレーン編集のどちらかを開いている。 */
  plainModeActive: boolean
  uiLanguageMode: UiLanguageMode
  showEditorInlineHint: (message: string, durationMs?: number) => void
}): (command: string) => boolean {
  return useCallback((command) => {
    const mode = MODES[command]
    if (mode === undefined) return false
    if (internalDocActive) return true
    const t = createUiTextGetter(uiLanguageMode)
    if (plainModeActive) {
      showEditorInlineHint(t('lineEndSpaces.plainModeBlocked'))
      return true
    }
    if (requestDocumentAction('line-end-spaces').status !== 'ready') return true
    const result = coreRef.current?.convertLineEndSpaces(mode)
    if (result?.kind === 'applied') {
      showEditorInlineHint(t(mode === 'add' ? 'lineEndSpaces.added' : 'lineEndSpaces.removed').replace('{count}', String(result.lines)))
    } else if (result?.kind === 'nothing') {
      showEditorInlineHint(t(mode === 'add' ? 'lineEndSpaces.nothingToAdd' : 'lineEndSpaces.nothingToRemove'))
    } else if (result?.kind === 'refused') {
      showEditorInlineHint(t('lineEndSpaces.refused'), 6000)
    }
    return true
  }, [coreRef, internalDocActive, plainModeActive, uiLanguageMode, showEditorInlineHint])
}
