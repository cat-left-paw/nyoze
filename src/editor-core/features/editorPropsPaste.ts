import { Slice } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { parseMarkdown } from '../io/parseMarkdown'
import type { LineBreakPolicy, MarkdownDocumentOptions } from '../types'
import { isNyozeClipboardHtml } from './clipboardInternalMark'
import { isTrivialClipboardHtml } from './clipboardPasteHtmlTriviality'
import { preparePasteSelectionForSlice, removeEmptiedInlineContainers } from './inlineContainerEdge'
import { buildLiteralPlainPasteTransaction, isLiteralPlainPasteData } from './literalPlainPaste'

type LogPush = (event: string, detail: string) => void

type CreateEditorPropsPasteHandlerOptions = {
  getIsComposing: (viewComposing: boolean) => boolean
  getLineBreakPolicy: () => LineBreakPolicy
  getDocumentMarkdownOptions: () => MarkdownDocumentOptions
  pushLog: LogPush
}

function isSelectionInsideCodeBlock(state: EditorState): boolean {
  const { $from } = state.selection
  for (let depth = $from.depth; depth >= 0; depth--) {
    if ($from.node(depth).type.name === 'codeBlock') {
      return true
    }
  }
  return false
}

function canInlineInsertIntoSelection(state: EditorState): boolean {
  const { $from, $to } = state.selection
  return $from.sameParent($to) && $from.parent.inlineContent
}

function buildInlinePasteSlice(state: EditorState, parsedDoc: EditorState['doc']): Slice | null {
  if (!canInlineInsertIntoSelection(state)) return null
  if (parsedDoc.childCount !== 1) return null
  const firstChild = parsedDoc.firstChild
  if (!firstChild || !firstChild.type.inlineContent) return null
  return new Slice(firstChild.content, 0, 0)
}

export type MarkdownPlainPasteInput = {
  state: EditorState
  plainText: string
  lineBreakPolicy: LineBreakPolicy
  documentMarkdownOptions: MarkdownDocumentOptions
}

export type MarkdownPlainPasteResult =
  | { ok: true; tr: Transaction }
  | { ok: false; reason: 'empty-parsed-content' }

/**
 * 通常 PM の Markdown-aware plain paste と局所 IME slot adapter が共有する primitive。
 * `text/plain` を Nyoze Markdown として parse し、inline / block 挿入 slice を
 * `replaceSelection` する transaction を組み立てるだけで、dispatch はしない
 * （呼び出し側が guard・composing・scrollIntoView 契約を個別に持つため）。
 */
export function buildMarkdownPlainPasteTransaction(
  input: MarkdownPlainPasteInput,
): MarkdownPlainPasteResult {
  const parsedDoc = parseMarkdown(input.state.schema, input.plainText, input.lineBreakPolicy, {
    preserveEmptyParagraphs: input.documentMarkdownOptions.preserveEmptyParagraphs,
  })
  if (parsedDoc.content.size === 0) return { ok: false, reason: 'empty-parsed-content' }

  const inlineSlice = buildInlinePasteSlice(input.state, parsedDoc)
  const tr = inlineSlice
    ? input.state.tr.replaceSelection(inlineSlice)
    : input.state.tr.replaceSelection(new Slice(parsedDoc.content, 0, 0))
  return { ok: true, tr }
}

export function createEditorPropsPasteHandler({
  getIsComposing,
  getLineBreakPolicy,
  getDocumentMarkdownOptions,
  pushLog,
}: CreateEditorPropsPasteHandlerOptions): (
  view: EditorView,
  event: ClipboardEvent,
  _slice: Slice,
) => boolean {
  return (view: EditorView, event: ClipboardEvent, slice: Slice): boolean => {
    if (getIsComposing(view.composing)) return false
    if (isSelectionInsideCodeBlock(view.state)) return false

    const clipboardData = event.clipboardData
    if (!clipboardData) return false

    // CLIPBOARD-INTERNAL-PASTE2: 右クリックの「プレーンテキストとして貼り付け」が、Nyoze の中で
    // コピーした内容だと確かめて足した指示。`text/plain` を Markdown として読み直さず、
    // 標準のプレーンテキストの貼り付けと同じ形（行ごとの段落）で、文字のまま入れる。
    if (isLiteralPlainPasteData(clipboardData)) {
      const literalText = clipboardData.getData('text/plain')
      const literalTr = buildLiteralPlainPasteTransaction(view.state, literalText)
      if (literalTr) {
        event.preventDefault()
        view.dispatch(removeEmptiedInlineContainers(literalTr, view.state).scrollIntoView())
        pushLog('paste', `literalPlain chars=${literalText.length}`)
        return true
      }
    }

    const plainText = clipboardData.getData('text/plain')
    if (!plainText) {
      preparePasteSelectionForSlice(view, slice)
      return false
    }

    const htmlText = clipboardData.getData('text/html')
    // CLIPBOARD-INTERNAL-PASTE1: Nyoze の中でコピーした内容は ProseMirror の標準の貼り付け
    // （`data-pm-slice` からコピーした slice をそのまま組み立て直す）に任せる。
    // `text/plain` を Markdown として読み直すと、文字の記号が見出し・強調などになる。
    if (isNyozeClipboardHtml(htmlText)) {
      preparePasteSelectionForSlice(view, slice)
      pushLog('paste', `nyozeInternal chars=${plainText.length}`)
      return false
    }
    if (htmlText.trim().length > 0 && !isTrivialClipboardHtml(htmlText)) {
      preparePasteSelectionForSlice(view, slice)
      return false
    }

    const lineBreakPolicy = getLineBreakPolicy()
    const result = buildMarkdownPlainPasteTransaction({
      state: view.state,
      plainText,
      lineBreakPolicy,
      documentMarkdownOptions: getDocumentMarkdownOptions(),
    })
    if (!result.ok) return false

    event.preventDefault()
    view.dispatch(removeEmptiedInlineContainers(result.tr, view.state).scrollIntoView())
    pushLog('paste', `markdownPlain policy=${lineBreakPolicy} chars=${plainText.length}`)
    return true
  }
}
