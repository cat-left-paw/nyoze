import type MarkdownIt from 'markdown-it'
import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs'
import type Token from 'markdown-it/lib/token.mjs'
import { Fragment, type Node as PMNode } from '@tiptap/pm/model'
import { SOURCE_SPELLING_MARK_NAME } from './sourceSpelling'
// markdown-it の inline rule は型宣言を持たない（公開しているのは実装だけ）。
// @ts-expect-error TS7016: newline rule の型宣言が無い
import newlineRule from 'markdown-it/lib/rules_inline/newline.mjs'
// @ts-expect-error TS7016: escape rule の型宣言が無い
import escapeRule from 'markdown-it/lib/rules_inline/escape.mjs'

/**
 * LINEBREAK-SOURCE1: 段落の中の改行（`hardBreak`）に、ファイルでの書き方を持たせる。
 *
 * Markdown では、行末の半角空白（0 個以上）と `\` のどれでも、Nyoze の表示は同じ「段落の中の改行」になる。
 * 書き方を node の属性 `raw`（改行の前の半角空白の並び、または `\`。既定は空 = 通常の改行）に持ち、保存でそのまま書く。
 * アプリが行末の空白を足す・消すことはしない（足す・消すのは、利用者が選ぶ一括変換だけ）。
 */
export const HARD_BREAK_NODE_NAME = 'hardBreak'

type InlineRule = (state: StateInline, silent: boolean) => boolean
/** `raw` = 改行の前の書き方。`at` = inline の文字列の中の、改行の文字（`\n`）の位置。 */
type LineBreakTokenMeta = { raw: string; at: number }

/** `md` の改行の token（`softbreak` / `hardbreak`）に、元の書き方と位置を持たせる。読み方は変えない。 */
export function registerHardBreakSource(md: MarkdownIt): void {
  const record = (original: InlineRule, describe: (state: StateInline) => LineBreakTokenMeta): InlineRule => (state, silent) => {
    const count = state.tokens.length
    const meta = silent ? null : describe(state)
    const matched = original(state, silent)
    if (!matched || meta === null || state.tokens.length === count) return matched
    const last = state.tokens[state.tokens.length - 1]
    if (last.type === 'softbreak' || last.type === 'hardbreak') last.meta = meta
    return matched
  }
  md.inline.ruler.at('newline', record(newlineRule as InlineRule, (state) => ({ raw: trailingSpaces(state.pending), at: state.pos })))
  md.inline.ruler.at('escape', record(escapeRule as InlineRule, (state) => ({ raw: '\\', at: state.pos + 1 })))
}

/** 改行の token の、元の書き方と位置。改行でない token なら null。 */
export function lineBreakTokenMeta(token: Token): LineBreakTokenMeta | null {
  return token.type === 'softbreak' || token.type === 'hardbreak' ? (token.meta as LineBreakTokenMeta | null) : null
}

export function trailingSpaces(text: string): string {
  let start = text.length
  while (start > 0 && text.charCodeAt(start - 1) === 0x20) start -= 1
  return text.slice(start)
}

/** `raw` として受け付ける値（半角空白の並び、または `\`）。clipboard から読むときの検査に使う。 */
export function isHardBreakSource(value: unknown): value is string {
  return typeof value === 'string' && /^(?: *|\\)$/.test(value)
}

export function hardBreakSource(node: PMNode): string {
  const raw: unknown = node.attrs.raw
  return isHardBreakSource(raw) ? raw : ''
}

/**
 * `parent` の `index` 番目の改行を保存で書く文字。`\` は、`readsBackslash`（書いた物が `\` ＋改行を「改行の印」と読まれる場所）
 * のときだけ書く。ほかの場所では、開き直すと改行の印でなく、見える文字の `\` になるため。
 */
export function writeHardBreak(parent: PMNode, index: number, readsBackslash: boolean): string {
  const raw = hardBreakSource(parent.child(index))
  return `${raw === '\\' && !readsBackslash ? '' : raw}\n`
}

/** 半角の空白と Tab だけでも、行の中身になる mark（`&nbsp;` などの元の綴り・code・リンク）。 */
const MARKS_WITH_WRITTEN_FORM: ReadonlySet<string> = new Set([SOURCE_SPELLING_MARK_NAME, 'code', 'link'])

/**
 * `index` 番目の改行の次の行に、中身があるか（Markdown の空行でないか）。空行とみなすのは半角の空白と Tab だけの行で、
 * 全角の空白や `&nbsp;` は、段落の最後の行でも中身に数える。
 */
export function hasContentAfterBreak(parent: PMNode, index: number): boolean {
  for (let i = index + 1; i < parent.childCount; i += 1) {
    const child = parent.child(i)
    if (child.type.name === HARD_BREAK_NODE_NAME) return false
    if (!child.isText || /[^ \t]/.test(child.text ?? '') || child.marks.some((mark) => MARKS_WITH_WRITTEN_FORM.has(mark.type.name))) return true
  }
  return false
}

/** 段落・見出しの中の、装飾の終わりのすぐ後ろにある `\` の改行の番号（子の番号）。 */
export function backslashBreaksAfterMark(textblock: PMNode): number[] {
  const found: number[] = []
  textblock.forEach((child, _offset, index) => {
    if (index === 0 || child.type.name !== HARD_BREAK_NODE_NAME || hardBreakSource(child) !== '\\') return
    const previous = textblock.child(index - 1)
    if (previous.type.name !== HARD_BREAK_NODE_NAME && (previous.marks.length > 0 || previous.childCount > 0)) found.push(index)
  })
  return found
}

/** `indexes` 番目の改行を、`\` と同じ意味の「半角空白 2 個」にした段落。 */
export function withSpacesForBreaks(textblock: PMNode, indexes: readonly number[]): PMNode {
  const children: PMNode[] = []
  textblock.forEach((child, _offset, index) => {
    children.push(indexes.includes(index) ? child.type.create({ ...child.attrs, raw: '  ' }, null, child.marks) : child)
  })
  return textblock.copy(Fragment.fromArray(children))
}

/** 文書の中の改行を、すべて通常の改行（`raw` が空）にする。変わらない block は同じ node のまま。 */
export function withPlainHardBreaks(node: PMNode): PMNode {
  if (node.type.name === HARD_BREAK_NODE_NAME) return hardBreakSource(node) === '' ? node : node.type.create({ ...node.attrs, raw: '' }, null, node.marks)
  if (node.isLeaf) return node
  const children: PMNode[] = []
  let changed = false
  node.forEach((child) => {
    const next = withPlainHardBreaks(child)
    changed ||= next !== child
    children.push(next)
  })
  return changed ? node.copy(Fragment.fromArray(children)) : node
}

/**
 * 書いた物と読み直した物を比べる前に、改行の前の文字の半角空白を、改行の `raw` へ移した子の列にする
 * （打った空白は文字、読み直した空白は `raw` にあるため）。変わらなければ同じ配列を返す。
 */
export function moveSpacesIntoHardBreaks(children: PMNode[]): PMNode[] {
  if (!children.some((child, i) => i > 0 && child.type.name === HARD_BREAK_NODE_NAME && trailingSpaces(children[i - 1].text ?? '') !== '')) return children
  const result: PMNode[] = []
  for (const child of children) {
    if (child.type.name !== HARD_BREAK_NODE_NAME) {
      result.push(child)
      continue
    }
    let raw = hardBreakSource(child)
    while (result.length > 0 && result[result.length - 1].isText) {
      const last = result[result.length - 1]
      const text = last.text ?? ''
      const spaces = trailingSpaces(text)
      if (spaces === '') break
      raw = spaces + raw
      result.pop()
      if (spaces.length < text.length) {
        result.push(last.cut(0, text.length - spaces.length))
        break
      }
    }
    result.push(raw === hardBreakSource(child) ? child : child.type.create({ ...child.attrs, raw }, null, child.marks))
  }
  return result
}
