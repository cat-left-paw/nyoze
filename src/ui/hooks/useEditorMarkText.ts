import { useLayoutEffect, type RefObject } from 'react'
import { refreshEditorMarkText, setEditorMarkText } from '../../editor-core/editorMarkText'
import type { UiLanguageMode } from '../../settings/types'
import { getUiText, type UiTextKey } from '../i18n/uiText'

/**
 * SMALL-FIXES3: 本文の中の印の文字（改ページ・空白ページ・付箋・見出しの折りたたみ）を、表示の言語に合わせる。
 * 紙面の中の文字なので `body` で引く（混在の表示では日本語）。editor を作る前に最初の 1 回が終わる。
 */
export function useEditorMarkText(mode: UiLanguageMode, editorRootRef: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const text = (key: UiTextKey) => getUiText(mode, key, 'body')
    setEditorMarkText({
      pageBreak: text('editorMark.pageBreak'),
      blankPage: text('editorMark.blankPage'),
      blankPages: text('editorMark.blankPages'),
      note: text('editorMark.note'),
      expandHeading: text('editorMark.expandHeading'),
      collapseHeading: text('editorMark.collapseHeading'),
      foldedContent: text('editorMark.foldedContent'),
    })
    if (editorRootRef.current) refreshEditorMarkText(editorRootRef.current)
  }, [mode, editorRootRef])
}
