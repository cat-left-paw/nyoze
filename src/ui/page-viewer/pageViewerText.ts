/**
 * SMALL-FIXES2: ページビューアの画面の文字。表示の言語は、窓を開いた時に main が URL で渡す（開いている間は変わらない。
 * ほかの表示設定の写しと同じ扱い）。文言は `uiTextRegistry.ts` の `pageViewer.*` の 1 か所。
 * ページの中に出る文字（「目次」「著」「訳」）は `body` の種類で引く（混在の表示では日本語。エディタの文書情報と同じ）。
 */
import { createContext, useContext } from 'react'
import { createUiTextGetter } from '../i18n/uiText'

export type PageViewerText = ReturnType<typeof createUiTextGetter>

export const PageViewerTextContext = createContext<PageViewerText>(createUiTextGetter('ja'))

export function usePageViewerText(): PageViewerText {
  return useContext(PageViewerTextContext)
}
