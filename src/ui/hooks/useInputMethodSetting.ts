/**
 * 入力方式の設定の入口。製品の互換設定（`classicInputEnabled`）をPISのadapterへ渡す。
 *
 * PIS-S10-ENTRY1a: 入口の枠（設定UIへ渡すview）は1つで、中身はPersistent Input Surfaceの
 * adapter（`useInputSurfaceProductEntry`）が持つ。製品の入口がない起動（利用できないplatform）は、
 * 設定UIを出さない（`settingVisible: false`）。
 * LOCAL-WINDOW-RETIRE1（2026-11）: 開発用の指定で戻したLocal Windowのadapterと、旧設定
 * `experimentalLocalImeEnabled`の受け渡しを撤去した。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`useLocalImeExperimentalPreview.ts`）。
 */

import { useClassicInputSetting } from './useClassicInputSetting'
import type { InputMethodSettingView, ProductEntryOptions } from './inputMethodSettingView'
import { useInputSurfaceProductEntry } from './useInputSurfaceProductEntry'

export {
  INPUT_METHOD_SETTING_DISABLE_REASON,
  type InputMethodNoticeKind,
  type InputMethodSettingView,
  type ProductEntryOptions,
} from './inputMethodSettingView'

/** Appが渡すもの。希望の方式は互換設定から読む。 */
export type ProductEntryAppOptions = Omit<ProductEntryOptions, 'preferenceEnabled' | 'setPreferenceEnabled'>

export function useInputMethodSetting(options: ProductEntryAppOptions): InputMethodSettingView {
  const classicInput = useClassicInputSetting()
  return useInputSurfaceProductEntry({
    ...options,
    preferenceEnabled: !classicInput.classicInputEnabled,
    setPreferenceEnabled: classicInput.setInputSurfaceEnabled,
  })
}
