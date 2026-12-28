import type { Fragment, Mark, Node as PMNode } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import { TextSelection } from '@tiptap/pm/state'
import { parseMarkdown } from '../io/parseMarkdown'
import type { LineBreakPolicy } from '../types'

// ---------------------------------------------------------------------------
// Search match finding (pure function, exported for tests)
// ---------------------------------------------------------------------------

export type SearchMatch = {
  from: number
  to: number
}

/**
 * Find all occurrences of `query` in the document text content.
 * Walks the PM Doc and maps character offsets to document positions.
 *
 * Returns an array of { from, to } document positions.
 */
export function findMatches(
  doc: PMNode,
  query: string,
  caseSensitive: boolean,
): SearchMatch[] {
  if (!query) return []

  const matches: SearchMatch[] = []
  const normalizedQuery = caseSensitive ? query : query.toLowerCase()
  const queryLen = normalizedQuery.length

  // Collect text segments with their document positions
  // We walk each text block, gather its text and positions, then search
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true // continue into children
    // For each textblock: collect text content and position mapping
    const segments: { text: string; pos: number }[] = []
    let blockText = ''

    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        segments.push({ text: child.text, pos: pos + 1 + offset })
        blockText += child.text
      } else if (child.type.name === 'aozoraRuby') {
        // Ruby node: search on the base text content
        const rubyText = child.textContent
        segments.push({ text: rubyText, pos: pos + 1 + offset + 1 }) // +1 for node open
        blockText += rubyText
      } else if (child.type.name === 'aozoraTcy') {
        const tcyText = child.textContent
        segments.push({ text: tcyText, pos: pos + 1 + offset + 1 })
        blockText += tcyText
      } else {
        // Non-text inline (hard_break, html_inline_atom, etc.)
        // Treat as single character boundary
        blockText += '\uFFFF'
        segments.push({ text: '\uFFFF', pos: pos + 1 + offset })
      }
    })

    const searchText = caseSensitive ? blockText : blockText.toLowerCase()

    let searchFrom = 0
    while (searchFrom <= searchText.length - queryLen) {
      const idx = searchText.indexOf(normalizedQuery, searchFrom)
      if (idx < 0) break

      // Map blockText index to document position.
      // 終わりは「最後の字の直後」（その字と同じ部品の中）。次の字の位置を使うと、ルビ・縦中横が
      // 隣り合うとき、終わりが次の部品の中へ入る。
      const docFrom = mapBlockIndexToDocPos(segments, idx)
      const docLast = mapBlockIndexToDocPos(segments, idx + queryLen - 1)

      if (docFrom >= 0 && docLast >= 0) {
        matches.push({ from: docFrom, to: docLast + 1 })
      }

      searchFrom = idx + 1
    }

    return false // don't descend into textblock children (already handled)
  })

  return matches
}

/**
 * Map a character index within the concatenated block text to a document position.
 */
function mapBlockIndexToDocPos(
  segments: { text: string; pos: number }[],
  charIndex: number,
): number {
  let consumed = 0
  for (const seg of segments) {
    const segLen = seg.text.length
    if (charIndex < consumed + segLen) {
      return seg.pos + (charIndex - consumed)
    }
    consumed += segLen
  }
  // At the exact end
  if (segments.length > 0) {
    const last = segments[segments.length - 1]
    return last.pos + last.text.length
  }
  return -1
}

// ---------------------------------------------------------------------------
// Inline Markdown replacement helpers
// ---------------------------------------------------------------------------

/**
 * If `replacement` parses as a single paragraph of inline Markdown
 * (bold / italic / strike / highlight / ruby / link / etc.), return its
 * inline content as a Fragment so the caller can insert marks instead of
 * a literal string. Returns null when:
 *   - `replacement` is empty
 *   - it contains a newline (would be multi-block)
 *   - markdown-it produces multiple top-level blocks
 *   - the single top-level block is not a `paragraph` (e.g., heading,
 *     list, blockquote, code block)
 *   - the parsed fragment is just a single unmarked text node identical
 *     to `replacement` (no marks, no inline atoms). In that case we
 *     fall back to `insertText()` so existing surrounding marks
 *     (bold, link, etc.) are preserved at the match position.
 *
 * block 構造化は対象外。inline fragment 化できない場合は呼び出し側で
 * 従来通り `insertText()` にフォールバックする。
 */
function buildInlineFragmentReplacement(
  state: EditorState,
  replacement: string,
  lineBreakPolicy: LineBreakPolicy,
): Fragment | null {
  if (!replacement) return null
  if (replacement.includes('\n')) return null

  let parsedDoc: PMNode
  try {
    parsedDoc = parseMarkdown(state.schema, replacement, lineBreakPolicy)
  } catch {
    return null
  }
  if (parsedDoc.childCount !== 1) return null
  const firstChild = parsedDoc.firstChild
  if (!firstChild) return null
  if (firstChild.type.name !== 'paragraph') return null
  if (!firstChild.type.inlineContent) return null
  const fragment = firstChild.content
  if (isPlainUnmarkedTextFragment(fragment, replacement)) return null
  return fragment
}

function isPlainUnmarkedTextFragment(fragment: Fragment, expected: string): boolean {
  if (fragment.childCount !== 1) return false
  const only = fragment.firstChild
  if (!only) return false
  if (!only.isText) return false
  if (only.marks.length > 0) return false
  return only.text === expected
}

function isPositionInCodeBlock(doc: PMNode, pos: number): boolean {
  if (pos < 0 || pos > doc.content.size) return false
  const $pos = doc.resolve(pos)
  for (let depth = $pos.depth; depth > 0; depth--) {
    if ($pos.node(depth).type.name === 'codeBlock') return true
  }
  return false
}

/**
 * Marks of the text node at the start of the match range. Used so that a
 * plain-text replacement inherits the marks of the text being replaced
 * (e.g., replacing "old" inside `**old**` keeps bold). `marksAcross` would
 * drop bold/link here because both are configured `inclusive: false` to
 * prevent mark creep on typing — but search-replace is an explicit range
 * operation where the user expects the existing mark set to survive.
 */
function getMarksAtMatchStart(doc: PMNode, from: number, to: number): readonly Mark[] {
  if (to <= from) return []
  if (from < 0 || from > doc.content.size) return []
  const $from = doc.resolve(from)
  const parent = $from.parent
  if (!parent.inlineContent) return []
  const child = parent.maybeChild($from.index())
  if (!child || !child.isInline) return []
  return child.marks
}

function applyPlainReplacement(
  tr: Transaction,
  schema: EditorState['schema'],
  marksDoc: PMNode,
  match: SearchMatch,
  replacement: string,
): void {
  if (replacement.length === 0) {
    tr.delete(match.from, match.to)
    return
  }
  const marks = getMarksAtMatchStart(marksDoc, match.from, match.to)
  tr.replaceWith(match.from, match.to, schema.text(replacement, marks))
}

// ---------------------------------------------------------------------------
// Replacement planning（ルビ・縦中横をこわさない置換の範囲）
// ---------------------------------------------------------------------------

/** 位置が、中身を持つ inline の部品（ルビ・縦中横）の中なら、その部品の外側の範囲。 */
function resolveInlineContainer(doc: PMNode, pos: number): { from: number; to: number } | null {
  const $pos = doc.resolve(pos)
  if (!$pos.parent.isInline) return null
  return { from: $pos.before(), to: $pos.after() }
}

function containsNonText(fragment: Fragment): boolean {
  for (let i = 0; i < fragment.childCount; i++) if (!fragment.child(i).isText) return true
  return false
}

/**
 * 一致を置き換える範囲を決める。置き換えると部品がこわれるときは null（置き換えない）。
 * - 一致が 1 つの部品の中だけ: その部品の中で置き換える（読みは残る）。部品の字がすべて無くなるとき・部品の中に
 *   入れられないもの（ルビなど）を入れるときは、一致が部品の全部のときだけ部品ごと置き換える。
 * - 一致が部品の境をまたぐ: 触る部品をすべて全部覆うときだけ、まるごと置き換える。
 */
function planMatchReplacement(doc: PMNode, match: SearchMatch, content: Fragment | null, plainText: string): SearchMatch | null {
  const start = resolveInlineContainer(doc, match.from)
  const end = resolveInlineContainer(doc, match.to)
  const coversStart = !start || match.from === start.from + 1
  const coversEnd = !end || match.to === end.to - 1
  if (start && end && start.from === end.from) {
    const coversAll = coversStart && coversEnd
    const fitsInside = content ? !containsNonText(content) : plainText.length > 0 || !coversAll
    if (fitsInside) return match
    return coversAll ? start : null
  }
  if (!coversStart || !coversEnd) return null
  return { from: start ? start.from : match.from, to: end ? end.to : match.to }
}

// ---------------------------------------------------------------------------
// Replace helpers (pure-ish: they create transactions)
// ---------------------------------------------------------------------------

export type SearchReplaceResult = {
  /** 置き換えた件数。 */
  replaced: number
  /** ルビ・縦中横の一部だけに当たるため、置き換えなかった件数。 */
  skipped: number
}

const SEARCH_REPLACE_RESULT_META = 'searchReplaceResult'

/** `replaceMatchInDoc` / `replaceAllMatchesInDoc` が作った transaction の、置き換えた・置き換えなかった件数。 */
export function readSearchReplaceResult(tr: Transaction): SearchReplaceResult {
  return (tr.getMeta(SEARCH_REPLACE_RESULT_META) as SearchReplaceResult | undefined) ?? { replaced: 0, skipped: 0 }
}

/**
 * Replace the text at the given match range with `replacement`.
 * Returns the new transaction and the position after replacement.
 *
 * `replacement` が単一段落の inline Markdown として解釈できる場合は
 * parsed Fragment で置換し、`**太字**` などを mark 表示で即時反映する。
 * codeBlock 内、または block / 複数 block / inline fragment として扱えない
 * 場合は従来通りプレーンテキスト挿入にフォールバックする。
 *
 * ルビ・縦中横の一部だけに当たる一致は置き換えない（文書を変えない transaction を返し、
 * `readSearchReplaceResult` の `skipped` が 1 になる）。
 */
export function replaceMatchInDoc(
  state: EditorState,
  target: SearchMatch,
  replacement: string,
  lineBreakPolicy: LineBreakPolicy = 'obsidian-paragraph',
): Transaction {
  const tr = state.tr
  const inCodeBlock = isPositionInCodeBlock(state.doc, target.from)
  const fragment = inCodeBlock
    ? null
    : buildInlineFragmentReplacement(state, replacement, lineBreakPolicy)
  const match = planMatchReplacement(state.doc, target, fragment, replacement)
  if (!match) return tr.setMeta(SEARCH_REPLACE_RESULT_META, { replaced: 0, skipped: 1 } satisfies SearchReplaceResult)
  const done: SearchReplaceResult = { replaced: 1, skipped: 0 }

  let cursorPos: number
  if (fragment) {
    try {
      tr.replaceWith(match.from, match.to, fragment)
      cursorPos = match.from + fragment.size
    } catch {
      // Fragment did not fit the parent; fall back to plain text.
      const fallback = state.tr
      applyPlainReplacement(fallback, state.schema, state.doc, match, replacement)
      const safe = Math.min(match.from + replacement.length, fallback.doc.content.size)
      fallback.setSelection(TextSelection.create(fallback.doc, safe))
      return fallback.setMeta(SEARCH_REPLACE_RESULT_META, done)
    }
  } else {
    applyPlainReplacement(tr, state.schema, state.doc, match, replacement)
    cursorPos = match.from + replacement.length
  }

  const safePos = Math.min(cursorPos, tr.doc.content.size)
  tr.setSelection(TextSelection.create(tr.doc, safePos))
  return tr.setMeta(SEARCH_REPLACE_RESULT_META, done)
}

/**
 * Replace all matches with `replacement`.
 * Replaces from end to start to preserve earlier positions.
 * Returns the transaction.
 *
 * Inline Markdown handling は `replaceMatchInDoc` と同じ。codeBlock 内の
 * 個別 match だけはプレーンテキストで上書きする。
 */
export function replaceAllMatchesInDoc(
  state: EditorState,
  matches: SearchMatch[],
  replacement: string,
  lineBreakPolicy: LineBreakPolicy = 'obsidian-paragraph',
): Transaction {
  const tr = state.tr
  const fragment = buildInlineFragmentReplacement(state, replacement, lineBreakPolicy)
  // Use only non-overlapping ranges (left-to-right), then replace from the end.
  // ルビ・縦中横の一部だけに当たる一致は選ばない（次の重なる一致を妨げない）。
  const nonOverlapping: SearchMatch[] = []
  const chosen: SearchMatch[] = []
  const refused: SearchMatch[] = []
  const sortedAsc = [...matches].sort((a, b) => a.from - b.from || a.to - b.to)
  let lastTo = -1
  for (const match of sortedAsc) {
    if (match.to <= match.from) continue
    if (match.from < lastTo) continue
    const content = fragment && !isPositionInCodeBlock(state.doc, match.from) ? fragment : null
    const range = planMatchReplacement(state.doc, match, content, replacement)
    if (!range) {
      refused.push(match)
      continue
    }
    nonOverlapping.push(range)
    chosen.push(match)
    lastTo = match.to
  }

  const sortedDesc = nonOverlapping.sort((a, b) => b.from - a.from)
  for (const match of sortedDesc) {
    const inCodeBlock = isPositionInCodeBlock(state.doc, match.from)
    if (fragment && !inCodeBlock) {
      try {
        tr.replaceWith(match.from, match.to, fragment)
        continue
      } catch {
        // Fall through to plain text replacement below.
      }
    }
    applyPlainReplacement(tr, state.schema, state.doc, match, replacement)
  }
  return tr.setMeta(SEARCH_REPLACE_RESULT_META, {
    replaced: chosen.length,
    skipped: countRefusedMatches(refused, chosen),
  } satisfies SearchReplaceResult)
}

/** 置き換えなかった一致の数。置き換えた一致と重なるもの・互いに重なるものは、別に数えない。 */
function countRefusedMatches(refused: readonly SearchMatch[], chosen: readonly SearchMatch[]): number {
  let count = 0
  let lastTo = -1
  let next = 0
  for (const match of refused) {
    if (match.from < lastTo) continue
    while (next < chosen.length && chosen[next].to <= match.from) next++
    if (next < chosen.length && chosen[next].from < match.to) continue
    count++
    lastTo = match.to
  }
  return count
}
