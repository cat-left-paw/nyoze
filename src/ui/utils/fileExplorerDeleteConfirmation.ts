import type { UiLanguageMode } from '../../settings/types'
import { getUiText } from '../i18n/uiText'

/** File Explorer 削除専用。Windows で IPC が失敗しても問題の window.confirm へ戻さない。 */
export async function confirmFileExplorerDelete(
  name: string,
  uiLanguageMode: UiLanguageMode,
  bridge = window.nyozeBridge,
  browserConfirm = (message: string) => window.confirm(message),
): Promise<boolean> {
  try {
    if (bridge?.platform === 'win32') {
      return (await bridge.fileExplorer?.confirmDelete(name)) === true
    }
    return browserConfirm(buildFileExplorerDeleteMessage(name, uiLanguageMode))
  } catch {
    return false
  }
}

/** 名前に `$&` などが入っていてもそのまま出すため、置き換えは関数で行う。 */
export function buildFileExplorerDeleteMessage(name: string, uiLanguageMode: UiLanguageMode): string {
  return getUiText(uiLanguageMode, 'explorer.deleteConfirm').replace('{name}', () => name)
}
