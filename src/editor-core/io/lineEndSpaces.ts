import MarkdownIt from 'markdown-it'
import { splitDirectiveSegments } from './customBlockDirective'
import { lineBreakTokenMeta, registerHardBreakSource, trailingSpaces } from './hardBreakSource'

/**
 * LINE-END-SPACES1: 行末の半角空白の一括の追加・削除の、文字列の規則（エディタの状態・schema に触れない）。
 *
 * 目的は、ほかの Markdown の環境で改行を意図どおりに見せることなので、対象の行は Nyoze の改行の方式ではなく、
 * 標準の Markdown（CommonMark ＋ 表 ＋ 取り消し線）の読み方で決める。小説・記事のどちらも同じ規則になる。
 *
 * - 追加: 段落の中の改行になる行だけ（リスト・引用・装飾の中も同じ）。段落の最後の行・見出し・空行・コード・表・HTML・
 *   `:::` の行には付けない。すでに 2 個以上ある行、`\` か `<br>` で改行している行も変えない。
 * - 削除: 段落の中の改行と、段落・見出しの最後の行の半角空白。空白だけの行（既定の改行モードのリストでは、空行と意味が
 *   違う）と、`\` の直後の空白（消すと `\` が改行の印になる）は変えない。
 * 記号だけの行（`- `・`1. `・`# `）は、空白がないと別のものに読まれるので、どちらも変えない。
 * 全角の空白と Tab は、どちらも変えない。`|` で囲んだ行が続く所は、標準の表でなくても（区切りの行がない）表と同じく変えない
 * （Nyoze は 1 つのまとまりとして読み、行末の空白の有無でまとまりが変わる）。
 */
export type LineEndSpacesMode = 'add' | 'remove'

const ADDED_SPACES = '  '
const HTML_BREAK_AT_END = /<br\s*\/?>$/i
/** 引用・リストの記号の後ろに中身がない行（空の項目・空の見出し）。全角の空白で始まる行は、記号ではなく文字の行。 */
const MARKER_ONLY = /^[ \t>]*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)*(?:(?:[-+*]|\d{1,9}[.)])(?:[ \t]+\[[ xX]\])?|#{1,6})$/
const TABLE_ROW = /^\s*\|.*\| *$/

const md = MarkdownIt('commonmark', { html: true }).enable(['strikethrough', 'table'])
registerHardBreakSource(md)

/** 行末の種類。`break` = 段落の中の改行、`backslash` = `\` による改行、`end` = 段落・見出しの最後の行。 */
type LineEndKind = 'break' | 'backslash' | 'end'

/** 本文の行（`offset` から）を読み、行末を変えてよい行の種類を `out` へ入れる。入れない行は変えない。 */
function classifyLineEnds(lines: string[], offset: number, out: Map<number, LineEndKind>): void {
  for (const segment of splitDirectiveSegments(lines)) {
    const start = offset + segment.startLine
    if (segment.type === 'directive') classifyLineEnds(segment.inner, start + 1, out)
    if (segment.type !== 'plain') continue
    let tableDepth = 0
    for (const token of md.parse(segment.lines.join('\n'), {})) {
      if (token.type === 'table_open') tableDepth += 1
      else if (token.type === 'table_close') tableDepth -= 1
      if (tableDepth > 0 || token.type !== 'inline' || !token.map) continue
      const lineOf = new Map<number, number>()
      for (let at = token.content.indexOf('\n'); at !== -1; at = token.content.indexOf('\n', at + 1)) lineOf.set(at, start + token.map[0] + lineOf.size)
      for (const child of token.children ?? []) {
        const meta = lineBreakTokenMeta(child)
        const line = meta === null ? undefined : lineOf.get(meta.at)
        if (line !== undefined) out.set(line, meta?.raw === '\\' ? 'backslash' : 'break')
      }
      out.set(start + token.map[0] + lineOf.size, 'end')
    }
  }
}

function convertLine(line: string, kind: LineEndKind, mode: LineEndSpacesMode): string {
  const spaces = trailingSpaces(line).length
  const body = line.slice(0, line.length - spaces)
  if (kind === 'backslash' || body.trim() === '' || MARKER_ONLY.test(body)) return line
  if (mode === 'add') return kind === 'break' && spaces < ADDED_SPACES.length && !HTML_BREAK_AT_END.test(body) ? body + ADDED_SPACES : line
  const backslashes = /\\*$/.exec(body)?.[0].length ?? 0
  return backslashes % 2 === 0 ? body : line
}

/** 本文の Markdown（frontmatter を除いたもの）の行末の半角空白を足す・消す。`changed` は変えた行の数。 */
export function convertLineEndSpaces(markdown: string, mode: LineEndSpacesMode): { text: string; changed: number } {
  const lines = markdown.split('\n')
  const kinds = new Map<number, LineEndKind>()
  classifyLineEnds(lines, 0, kinds)
  let changed = 0
  const isTableRow = (index: number): boolean => TABLE_ROW.test(lines[index] ?? '')
  for (const [index, kind] of kinds) {
    if (isTableRow(index) && (isTableRow(index - 1) || isTableRow(index + 1))) continue
    const next = convertLine(lines[index], kind, mode)
    if (next === lines[index]) continue
    lines[index] = next
    changed += 1
  }
  return { text: changed === 0 ? markdown : lines.join('\n'), changed }
}
