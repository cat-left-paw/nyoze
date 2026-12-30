import { useLayoutEffect, useMemo, useSyncExternalStore } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import { readCurrentUiLanguageMode, setCurrentUiLanguageMode, subscribeCurrentUiLanguageMode } from './currentUiText'
import { createUiTextGetter } from './uiText'

/** 今の UI の言語（SMALL-FIXES3）。変わったら描き直す。 */
export function useCurrentUiLanguageMode(): UiLanguageMode {
  return useSyncExternalStore(subscribeCurrentUiLanguageMode, readCurrentUiLanguageMode, readCurrentUiLanguageMode)
}

/** 今の UI の言語の文言を引く関数。 */
export function useCurrentUiText(): ReturnType<typeof createUiTextGetter> {
  const mode = useCurrentUiLanguageMode()
  return useMemo(() => createUiTextGetter(mode), [mode])
}

/** 窓の根で 1 回だけ使う。この窓の「今の UI の言語」を合わせる（最初の画面が出る前に終わる）。 */
export function useCurrentUiLanguageSync(mode: UiLanguageMode): void {
  useLayoutEffect(() => {
    setCurrentUiLanguageMode(mode)
  }, [mode])
}
