import type { Fragment, Node as PMNode, Slice } from '@tiptap/pm/model'
import { keepPrecedingText, rubyNeedsDelimiter } from './fallbackEmphasis'
import { hardBreakSource } from './hardBreakSource'
import { SOURCE_SPELLING_MARK_NAME, writeSourceSpelling } from './sourceSpelling'

/**
 * Encode aozoraRuby / aozoraTcy as Aozora source text (clipboard + markdown serializer).
 * `precedingText` は、このすぐ前に書いた文字（終わりの数文字でよい）。「｜」なしのルビでも、開き直すと
 * 親文字の範囲が変わるときは「｜」を付ける（`rubyNeedsDelimiter`）。
 */
export function encodeAozoraInlineNode(node: PMNode, precedingText = ''): string | null {
  if (node.type.name === 'aozoraRuby') {
    const base = node.textContent
    const ruby = (node.attrs.ruby as string) ?? ''
    const hasDelimiter = Boolean(node.attrs.hasDelimiter) || rubyNeedsDelimiter(precedingText, base, ruby)
    return hasDelimiter ? `｜${base}《${ruby}》` : `${base}《${ruby}》`
  }
  if (node.type.name === 'aozoraTcy') {
    return `｟${node.textContent}｠`
  }
  return null
}

function serializeClipboardLeafishNode(node: PMNode): string {
  const encoded = encodeAozoraInlineNode(node)
  if (encoded !== null) return encoded
  switch (node.type.name) {
    case 'html_inline_atom':
      return (node.attrs.raw as string) ?? ''
    case 'html_block_atom':
      return (node.attrs.raw as string) ?? ''
    case 'noteAnchor':
      // WYSIWYG の通常 copy では付箋アンカー comment を外部 clipboard へ含めない
      return ''
    case 'hardBreak':
      return '\n'
    default:
      return node.textContent
  }
}

/**
 * Walk inline (and nested inline) nodes. `Fragment.textBetween` skips non-leaf inlines
 * like `aozoraRuby` (empty for the wrapper, then only inner base text), so we recurse explicitly.
 */
function serializeInlineFragmentForClipboard(fragment: Fragment, rawSpelling: boolean): string {
  let out = ''
  let precedingText = ''
  fragment.forEach((child, _offset, index) => {
    // 選んだ範囲の最後の改行は、`\` を書かない（貼った先で、改行の印でなく文字の `\` に見えるため）。
    const endsWithMark = child.type.name === 'hardBreak' && index === fragment.childCount - 1 && hardBreakSource(child) === '\\'
    const text = endsWithMark ? '\n' : serializeInlineNodeForClipboard(child, rawSpelling, precedingText)
    out += text
    precedingText = keepPrecedingText(precedingText, text)
  })
  return out
}

/**
 * MD-ESCAPE-EXPLICIT1: `rawSpelling` が true（`text/markdown`）のとき、`sourceSpelling` mark のある文字を
 * 元の綴り（`\*` `&amp;`）で書く。段落の中の改行も、元の書き方（行末の空白・`\`。LINEBREAK-SOURCE1）で書く。false（`text/plain`）は文字そのまま。
 */
function serializeTextForClipboard(node: PMNode, rawSpelling: boolean): string {
  const text = node.text ?? ''
  if (!rawSpelling) return text
  const spelling = node.marks.find((mark) => mark.type.name === SOURCE_SPELLING_MARK_NAME)
  return spelling === undefined ? text : writeSourceSpelling(text, spelling.attrs.raw, (chunk) => chunk)
}

function serializeInlineNodeForClipboard(node: PMNode, rawSpelling: boolean, precedingText: string): string {
  if (node.isText) return serializeTextForClipboard(node, rawSpelling)
  const encoded = encodeAozoraInlineNode(node, precedingText)
  if (encoded !== null) return encoded
  if (node.type.name === 'hardBreak') return rawSpelling ? `${hardBreakSource(node)}\n` : '\n'
  if (node.type.name === 'html_inline_atom') return (node.attrs.raw as string) ?? ''
  if (node.type.name === 'noteAnchor') return ''
  if (node.content.size > 0) {
    return serializeInlineFragmentForClipboard(node.content, rawSpelling)
  }
  return serializeClipboardLeafishNode(node)
}

function serializeBlockNodeForClipboard(node: PMNode, rawSpelling: boolean): string {
  const inlineEncoded = encodeAozoraInlineNode(node)
  if (inlineEncoded !== null) return inlineEncoded
  if (node.isText) return serializeTextForClipboard(node, rawSpelling)
  if (node.isTextblock) {
    return serializeInlineFragmentForClipboard(node.content, rawSpelling)
  }
  if (node.content.size > 0) {
    const parts: string[] = []
    node.content.forEach((child) => {
      parts.push(serializeBlockNodeForClipboard(child, rawSpelling))
    })
    return parts.join('\n')
  }
  return serializeClipboardLeafishNode(node)
}

function fragmentHasBlockChild(fragment: Fragment): boolean {
  let found = false
  fragment.forEach((child) => {
    if (child.isBlock) found = true
  })
  return found
}

/**
 * Plain-text serialization for clipboard.
 * Uses a single `\n` between top-level **block** siblings; inline-only fragments (open slices) stay one line.
 */
export function serializeClipboardSliceToPlainText(slice: Slice, options?: { rawSpelling?: boolean }): string {
  const rawSpelling = options?.rawSpelling === true
  if (slice.content.size > 0 && !fragmentHasBlockChild(slice.content)) {
    return serializeInlineFragmentForClipboard(slice.content, rawSpelling)
  }
  const parts: string[] = []
  slice.content.forEach((child) => {
    parts.push(serializeBlockNodeForClipboard(child, rawSpelling))
  })
  return parts.join('\n')
}
