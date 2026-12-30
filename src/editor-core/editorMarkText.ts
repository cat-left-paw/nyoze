/**
 * SMALL-FIXES3: 本文の中に出る印の文字（改ページ・空白ページの札、付箋の印の名前、見出しの折りたたみの名前）。
 *
 * - editor-core は UI の文言（`ui/i18n`）を読まない。UI（`useEditorMarkText`）が、表示の言語から決めた文字をここへ書く
 *   （入力欄の名前の `surfacePreferences.ts` と同じ形）。
 * - 印はこれから描くものだけでなく、もう描いてあるものも `refreshEditorMarkText` で書き直す。言語を変えた時の 1 回だけで、
 *   打鍵・選択の更新では走らない。書き直すのは、編集できない atom と widget の中の文字・属性だけ（ProseMirror は読まない）。
 *   文書・選択・履歴は変わらない。
 */
export type EditorMarkText = {
  pageBreak: string
  blankPage: string
  /** 2 ページ以上の空白ページ。`{count}` がページ数。 */
  blankPages: string
  note: string
  expandHeading: string
  collapseHeading: string
  foldedContent: string
}

/** UI が文字を渡す前（unit test など）の値。 */
const FALLBACK_EDITOR_MARK_TEXT: EditorMarkText = {
  pageBreak: '改ページ',
  blankPage: '空白ページ',
  blankPages: '空白ページ x {count}',
  note: '付箋',
  expandHeading: '展開',
  collapseHeading: '折りたたみ',
  foldedContent: '折りたたまれた内容',
}

let current: EditorMarkText = FALLBACK_EDITOR_MARK_TEXT

export function setEditorMarkText(next: EditorMarkText): void {
  current = next
}

export function readEditorMarkText(): EditorMarkText {
  return current
}

export function formatBlankPageLabel(count: number): string {
  return count > 1 ? current.blankPages.replace('{count}', () => String(count)) : current.blankPage
}

/**
 * もう描いてある印を、今の文字へ書き直す。付箋の吹き出しの文（`data-note-anchor-preview`）は、利用者の題・本文が入るので
 * ここでは触らない（既定の「付箋」は、`useNoteAnchorPreviews` が言語の変化で読み直して当てる）。
 */
export function refreshEditorMarkText(root: ParentNode): void {
  const setText = (element: Element, text: string) => {
    if (element.textContent !== text) element.textContent = text
  }
  root.querySelectorAll('.nyoze-page-break__label').forEach((label) => setText(label, current.pageBreak))
  root.querySelectorAll('.nyoze-blank-page__label').forEach((label) => {
    const count = /\d+/.exec(label.textContent ?? '')?.[0]
    setText(label, formatBlankPageLabel(count ? Number(count) : 1))
  })
  root.querySelectorAll('.note-anchor').forEach((marker) => marker.setAttribute('aria-label', current.note))
  root.querySelectorAll<HTMLElement>('.heading-fold-toggle').forEach((toggle) => {
    toggle.setAttribute('aria-label', toggle.dataset.folded === '1' ? current.expandHeading : current.collapseHeading)
  })
  root.querySelectorAll('.heading-fold-ellipsis').forEach((ellipsis) => ellipsis.setAttribute('aria-label', current.foldedContent))
}
