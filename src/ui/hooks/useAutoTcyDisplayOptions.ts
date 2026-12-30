import { useMemo } from 'react'
import type { DisplaySettings, WritingMode } from '../../settings/types'
import { shouldEnableAutoTcyDisplay } from '../../editor-core/io/autoTcy'

export type AutoTcyDisplayOptions = {
  readonly enabled: boolean
  readonly numbersOnly: boolean
  readonly minDigits: number
  readonly maxDigits: number
}

type AutoTcyDisplaySource = {
  displaySettings: Pick<
    DisplaySettings,
    'autoTcyEnabled' | 'autoTcyNumbersOnly' | 'autoTcyMinDigits' | 'autoTcyMaxDigits'
  >
  writingMode: WritingMode
  fullPlainEditActive: boolean
  paragraphPlainModeActive: boolean
}

/** 自動の縦中横の、今の表示での設定。本文（EditorCore）と本文の前の文書情報が、この 1 つを使う（SMALL-FIXES2）。 */
export function useAutoTcyDisplayOptions({
  displaySettings: { autoTcyEnabled, autoTcyNumbersOnly, autoTcyMinDigits, autoTcyMaxDigits },
  writingMode,
  fullPlainEditActive,
  paragraphPlainModeActive,
}: AutoTcyDisplaySource): AutoTcyDisplayOptions {
  return useMemo(
    () => ({
      enabled: shouldEnableAutoTcyDisplay({
        autoTcyEnabled,
        writingMode,
        fullPlainEditActive,
        paragraphPlainModeActive,
      }),
      numbersOnly: autoTcyNumbersOnly,
      minDigits: autoTcyMinDigits,
      maxDigits: autoTcyMaxDigits,
    }),
    [autoTcyEnabled, autoTcyNumbersOnly, autoTcyMinDigits, autoTcyMaxDigits, writingMode, fullPlainEditActive, paragraphPlainModeActive],
  )
}
