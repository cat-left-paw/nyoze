import type { EditorView } from '@tiptap/pm/view'

/**
 * RELEASE-FIX1-C: 編集の操作が、原稿をこわさないために何かをしなかったとき、理由をユーザーへ知らせるための受け口。
 *
 * - `replace-skipped`: 検索の置換が、ルビ・縦中横の一部だけに当たる一致を置き換えなかった（`count` は件数）。
 * - `code-block-note-anchor`: 付箋のマーカーを含む段落を、コードブロックにしなかった。
 *
 * 判定は操作の側が持ち、ここは typed に渡すだけ。表示（既存の inline hint）は受け手（App の hook）が持つ。
 * view ごとに sink は最大 1 件で、timer / queue は持たない（`noteAnchorProtectionNotice.ts` と同じ形）。
 */
export type EditorActionNotice =
  | { kind: 'replace-skipped'; count: number }
  | { kind: 'code-block-note-anchor' }
export type EditorActionNoticeSink = (notice: EditorActionNotice) => void

const sinks = new WeakMap<EditorView, EditorActionNoticeSink>()

export function registerEditorActionNoticeSink(view: EditorView, sink: EditorActionNoticeSink | null): void {
  if (sink) sinks.set(view, sink)
  else sinks.delete(view)
}

export function notifyEditorAction(view: EditorView, notice: EditorActionNotice): void {
  sinks.get(view)?.(notice)
}
