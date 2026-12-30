import { useMemo, type ReactNode } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'
import { PageViewerTextContext } from './pageViewerText'

/** 表示の言語をページビューアの全体へ配る（SMALL-FIXES2）。`mode` は窓を開いた時の値。 */
export function PageViewerTextProvider({ mode, children }: { mode: UiLanguageMode; children: ReactNode }) {
  const text = useMemo(() => createUiTextGetter(mode), [mode])
  return <PageViewerTextContext.Provider value={text}>{children}</PageViewerTextContext.Provider>
}
