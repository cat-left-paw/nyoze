/**
 * LINE-END-SPACES1: 行末の半角空白を、文書全体で一括して足す・消すコマンド。
 *
 * 1. 保存と同じ文字列を書き、文字列の規則（`io/lineEndSpaces.ts`）で行末だけを変えて、ファイルを開くときと同じ手順で読む。
 * 2. 読んだ文書の行を、いまの文書の行へ順に対応させ（空の行は数えない。行の数が違えば、見える文字で探す）、いまの文書の行末の空白だけを直す。見える文字・
 *    ブロックの形・空の段落（Enter を押したばかりの所）・caret は変わらない。
 * 3. 違うブロックだけを 1 つの transaction で置き換える。Undo 1 回で戻る（`closeHistory` で直前の入力と分ける）。
 *
 * 置き換えた後に保存される文字列が、変換した文字列と完全に同じときだけ適用する。既定の改行モードでは、直したブロックの
 * 元の文字列の記録が切れて書き方（`*` の箇条書き・空行の数など）が変わることがあるので、そのときは、形が同じブロックを
 * 読んだ方（新しい記録つき）に替えて、もう一度確かめる。それでも合わなければ、何もしない（`refused`）。
 */
import { closeHistory } from '@tiptap/pm/history'
import { Fragment, type Node as PMNode, type ResolvedPos } from '@tiptap/pm/model'
import { AllSelection, NodeSelection, Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { keepFoldedHeadings } from '../extensions/headingFold'
import { HARD_BREAK_NODE_NAME, hardBreakSource, trailingSpaces } from '../io/hardBreakSource'
import { convertLineEndSpaces, type LineEndSpacesMode } from '../io/lineEndSpaces'
import { SOURCE_SPELLING_MARK_NAME } from '../io/sourceSpelling'

export type LineEndSpacesResult =
  | { kind: 'applied'; lines: number }
  /** 対象の行がない。 */
  | { kind: 'nothing' }
  /** 行末の空白だけを変えられない書き方がある（文書は変えていない）。 */
  | { kind: 'refused' }
  /** 使えない場面（変換中・段落プレーン編集・ソースモード・読み取り専用）。 */
  | { kind: 'unavailable' }

export type LineEndSpacesPort = {
  canRunNow(): boolean
  /** 保存と同じ書き出し（frontmatter を除く）。 */
  serialize(doc: PMNode): string
  /** ファイルを開くときと同じ読み込み（元の文字列の記録つき）。 */
  load(markdown: string): PMNode
}

// --- 行の対応 ---------------------------------------------------------------------------------------------------------

const isHardBreak = (node: PMNode): boolean => node.type.name === HARD_BREAK_NODE_NAME
/** 行に分けない block（コード・HTML・区切り線・改ページなど）。行末は直さない。 */
const isWholeBlock = (node: PMNode): boolean => node.type.spec.code === true || (node.isBlock && node.isLeaf && !node.isTextblock)

/** 改行で区切った 1 行。`lineBreak` は行の終わりの改行（段落の最後の行は null）。 */
type Line = { children: PMNode[]; lineBreak: PMNode | null }

function linesOf(textblock: PMNode): Line[] {
  const lines: Line[] = [{ children: [], lineBreak: null }]
  textblock.forEach((child) => {
    const line = lines[lines.length - 1]
    if (!isHardBreak(child)) line.children.push(child)
    else {
      line.lineBreak = child
      lines.push({ children: [], lineBreak: null })
    }
  })
  return lines
}

const isBlankLine = (line: Line): boolean => line.children.every((child) => child.isText && /^[ \t]*$/.test(child.text ?? ''))

/** 行末の半角空白（文字として持つものと、改行の元の書き方）。`\` の改行は `\`。 */
function lineEndOf({ children, lineBreak }: Line): string {
  const raw = lineBreak === null ? '' : hardBreakSource(lineBreak)
  if (raw === '\\') return raw
  let spaces = ''
  for (let i = children.length - 1; i >= 0 && children[i].isText; i -= 1) {
    const text = children[i].text ?? ''
    const found = trailingSpaces(text)
    spaces = found + spaces
    if (found.length < text.length) break
  }
  return spaces + raw
}

function withLineEnd({ children, lineBreak }: Line, end: string): PMNode[] {
  const result = [...children]
  while (result.length > 0 && result[result.length - 1].isText) {
    const last = result.pop()!
    const text = last.text ?? ''
    const spaces = trailingSpaces(text)
    if (spaces.length < text.length) {
      result.push(spaces === '' ? last : last.cut(0, text.length - spaces.length))
      break
    }
  }
  if (lineBreak !== null) return [...result, lineBreak.type.create({ ...lineBreak.attrs, raw: end }, null, lineBreak.marks)]
  return end === '' || children.length === 0 ? result : [...result, children[0].type.schema.text(end)]
}

/** 空でない 1 行の、見える文字（空白を除く。対応を取るため）と、行末の空白。 */
type LineEnd = { text: string; end: string }

/**
 * 空でない行を、文書の順に集める。行に分けない block（コード・HTML など）は、中身の文字列の行を入れる（同じ原稿が、
 * 片方では段落、片方では HTML になっていることがある）。中身がなければ 1 行と数える。
 */
function collectLines(node: PMNode, out: LineEnd[]): void {
  if (isWholeBlock(node)) {
    const lines = String(node.attrs.raw ?? node.textContent).split('\n').filter((line) => !/^[ \t]*$/.test(line))
    for (const line of lines.length > 0 ? lines : ['']) out.push({ text: line.replace(/[ \t]/g, ''), end: trailingSpaces(line) })
  } else if (node.isTextblock) {
    for (const line of linesOf(node)) {
      if (isBlankLine(line)) continue
      out.push({ text: line.children.map((child) => (child.text ?? child.textContent).replace(/[ \t]/g, '')).join(''), end: lineEndOf(line) })
    }
  } else node.forEach((child) => collectLines(child, out))
}

/** 対応する行を先に探す範囲（開き直すと行の数が変わる書き方は、ふつう 1・2 行の違い）。 */
const ALIGN_LOOKAHEAD = 40

/**
 * いまの文書の行ごとの、読んだ文書の行の番号（なければ -1）。行の数が同じなら順に対応する。違うのは、打った `1.` だけの
 * 段落のように、開き直すと別のものに読まれる行があるときで、見える文字が同じ行を前から順に探す。
 */
function alignLines(own: readonly LineEnd[], next: readonly LineEnd[]): number[] {
  if (own.length === next.length) return own.map((_, i) => i)
  let at = 0
  return own.map(({ text }) => {
    for (let i = at; i < Math.min(next.length, at + ALIGN_LOOKAHEAD); i += 1) {
      if (next[i].text !== text) continue
      at = i + 1
      return i
    }
    return -1
  })
}

/** `node` の行末を、`ends`（対応する行の行末。`cursor.at` から順に使う）に合わせた node。変わらなければ同じ node。 */
function withLineEnds(node: PMNode, ends: ReadonlyArray<string | null>, cursor: { at: number }, mode: LineEndSpacesMode): PMNode {
  if (isWholeBlock(node)) {
    const own: LineEnd[] = []
    collectLines(node, own)
    cursor.at += own.length
    return node
  }
  let changed = false
  const children: PMNode[] = []
  if (node.isTextblock) {
    for (const line of linesOf(node)) {
      let written = line.lineBreak === null ? line.children : [...line.children, line.lineBreak]
      if (!isBlankLine(line)) {
        const current = lineEndOf(line)
        const wanted = ends[cursor.at]
        cursor.at += 1
        // 追加は短い行末だけを伸ばす（段落の最後に打った空白のように、開き直すと読まれないものを消さない）。
        const applies = wanted !== null && current !== '\\' && wanted !== '\\' && (mode === 'add' ? wanted.length > current.length : wanted !== current)
        if (applies) {
          written = withLineEnd(line, wanted)
          changed = true
        }
      }
      for (const child of written) children.push(child)
    }
  } else {
    node.forEach((child) => {
      const next = withLineEnds(child, ends, cursor, mode)
      changed ||= next !== child
      children.push(next)
    })
  }
  return changed ? node.copy(Fragment.from(children)) : node
}

// --- 読んだ文書のブロックとの対応（元の文字列の記録を引き継ぐため） -----------------------------------------------------------------

/** 書き方だけの違い（ルビの「｜」・改行の元の書き方・元の綴りの印・HTML の行末の空白）を除いた、属性と mark。 */
function describe(node: PMNode): string {
  const attrs: Record<string, unknown> = isHardBreak(node) ? {} : { ...node.attrs, hasDelimiter: undefined }
  // `<br>` のすぐ下の行のように、標準の Markdown では段落の行でも、Nyoze が HTML のまとまりとして読む所がある。
  if (node.type.name === 'html_block_atom') attrs.raw = String(attrs.raw ?? '').replace(/ +(?=\n|$)/g, '')
  const marks = node.marks.filter((mark) => mark.type.name !== SOURCE_SPELLING_MARK_NAME)
  return `${node.type.name}${JSON.stringify(attrs)}${JSON.stringify(marks)}`
}

/** 行末の半角空白と書き方だけの違いを除いた、block の形。同じなら、中の block・行・行の中の位置が 1 対 1 に対応する。 */
function shapeWithoutLineEndSpaces(node: PMNode): string {
  if (node.isText) return `\u0001${describe(node)}\u0001${node.text}`
  const parts: string[] = []
  if (node.isTextblock && !isWholeBlock(node)) {
    for (const line of linesOf(node)) {
      const written = Fragment.from(withLineEnd({ children: line.children, lineBreak: null }, ''))
      let kind = ''
      written.forEach((child) => {
        const next = child.isText ? describe(child) : ''
        parts.push(next !== '' && next === kind ? child.text ?? '' : shapeWithoutLineEndSpaces(child))
        kind = next
      })
      if (line.lineBreak !== null) parts.push('\n')
    }
  } else node.forEach((child) => { parts.push(shapeWithoutLineEndSpaces(child)) })
  return `\u0002${describe(node)}(${parts.join('')}\u0002)`
}

type NumberedBlock = { node: PMNode; from: number; to: number }

/** 子と、その中の行の番号の範囲（`collectLines` と同じ数え方）。 */
function numberBlocks(doc: PMNode): NumberedBlock[] {
  const blocks: NumberedBlock[] = []
  let at = 0
  doc.forEach((node) => {
    const lines: LineEnd[] = []
    collectLines(node, lines)
    blocks.push({ node, from: at, to: at + lines.length })
    at += lines.length
  })
  return blocks
}

/** いまの文書の子ごとの、読んだ文書の、対応する行を持つ同じ形の子（なければ null）。空の段落は、続きの空の段落と組にする。 */
function pairBlocks(doc: PMNode, next: PMNode, aligned: readonly number[]): Array<PMNode | null> {
  const candidates = numberBlocks(next)
  let at = 0
  return numberBlocks(doc).map((block) => {
    const blank = block.to === block.from
    if (!blank) {
      const from = aligned[block.from]
      if (from < 0) return null
      while (at < candidates.length && (candidates[at].from < from || candidates[at].to === candidates[at].from)) at += 1
      if (at >= candidates.length || candidates[at].from !== from) return null
    }
    const candidate = candidates[at]
    if (candidate === undefined || candidate.to - candidate.from !== block.to - block.from) return null
    if (shapeWithoutLineEndSpaces(candidate.node) !== shapeWithoutLineEndSpaces(block.node)) return null
    at += 1
    return candidate.node
  })
}

// --- 置き換え -------------------------------------------------------------------------------------------------------

/** 置き換える子の範囲（`to` は含まない）。 */
type BlockRun = { from: number; to: number }

/**
 * 違う block の範囲。変わらない見出しの所で分ける（見出しを置き換えると、Undo で折りたたみが開くため）。
 * 間の、変わらない段落は一緒に置き換える（元の文字列の記録が続くので、間の空行の数がそのまま残る）。
 */
function changedRuns(doc: PMNode, blocks: readonly PMNode[]): BlockRun[] {
  const runs: BlockRun[] = []
  let open: BlockRun | null = null
  blocks.forEach((block, i) => {
    if (doc.child(i) === block) {
      if (block.type.name === 'heading') open = null
      return
    }
    if (open === null) runs.push(open = { from: i, to: i + 1 })
    else open.to = i + 1
  })
  return runs
}

/** textblock の中の、行（改行で区切った列）の始まりの位置。 */
function lineStarts(textblock: PMNode): number[] {
  const starts = [0]
  textblock.forEach((child, offset) => {
    if (isHardBreak(child)) starts.push(offset + child.nodeSize)
  })
  return starts
}

/** 同じ block の、同じ行・同じ桁の位置。行の終わりの空白が消えたときは、行の終わり。形は 1 対 1 に対応している。 */
function mapPosition($pos: ResolvedPos, next: PMNode): number {
  let parent = next
  let start = 0
  for (let depth = 0; ; depth += 1) {
    const current = $pos.node(depth)
    if (current.isTextblock) {
      const offset = $pos.pos - $pos.start(depth)
      const before = lineStarts(current)
      const after = lineStarts(parent)
      let line = before.length - 1
      while (before[line] > offset) line -= 1
      const lineEnd = line + 1 < after.length ? after[line + 1] - 1 : parent.content.size
      return start + Math.min(after[line] + offset - before[line], lineEnd)
    }
    const index = $pos.index(depth)
    for (let i = 0; i < index; i += 1) start += parent.child(i).nodeSize
    if (depth === $pos.depth) return start
    start += 1
    parent = parent.child(index)
  }
}

function mapSelection({ selection }: EditorState, doc: PMNode): Selection {
  if (selection instanceof AllSelection) return new AllSelection(doc)
  const anchor = mapPosition(selection.$anchor, doc)
  if (selection instanceof NodeSelection) return NodeSelection.create(doc, anchor)
  return TextSelection.between(doc.resolve(anchor), doc.resolve(mapPosition(selection.$head, doc)))
}

function buildTransaction(state: EditorState, blocks: readonly PMNode[], runs: readonly BlockRun[]): Transaction {
  const tr = state.tr
  const offsets = [0]
  state.doc.forEach((child, offset) => offsets.push(offset + child.nodeSize))
  // 後ろから置き換える（前の範囲の位置が動かない）。
  for (const run of [...runs].reverse()) tr.replaceWith(offsets[run.from], offsets[run.to], blocks.slice(run.from, run.to))
  return closeHistory(keepFoldedHeadings(state, tr.setSelection(mapSelection(state, tr.doc))))
}

export function buildLineEndSpacesTransaction(
  state: EditorState,
  mode: LineEndSpacesMode,
  port: Pick<LineEndSpacesPort, 'serialize' | 'load'>,
): { kind: 'applied'; lines: number; tr: Transaction } | { kind: 'nothing' } | { kind: 'refused' } {
  const before = port.serialize(state.doc)
  const { text, changed } = convertLineEndSpaces(before, mode)
  if (changed === 0) return { kind: 'nothing' }
  const next = port.load(text)
  const own: LineEnd[] = []
  const read: LineEnd[] = []
  collectLines(state.doc, own)
  collectLines(next, read)
  const aligned = alignLines(own, read)
  const ends = aligned.map((line) => (line < 0 ? null : read[line].end))
  const cursor = { at: 0 }
  const current = childrenOf(state.doc)
  const edited = current.map((child) => withLineEnds(child, ends, cursor, mode))
  const accept = (blocks: readonly PMNode[]): Transaction | null => {
    const runs = changedRuns(state.doc, blocks)
    if (runs.length === 0) return null
    const tr = buildTransaction(state, blocks, runs)
    return port.serialize(tr.doc) === text ? tr : null
  }
  let tr = accept(edited)
  if (tr === null) {
    const pairs = pairBlocks(state.doc, next, aligned)
    tr = accept(edited.map((block, i) => (block !== current[i] || !pairs[i]?.eq(block) ? pairs[i] ?? block : block))) ??
      accept(edited.map((block, i) => pairs[i] ?? block))
  }
  return tr === null ? { kind: 'refused' } : { kind: 'applied', lines: changed, tr }
}

function childrenOf(doc: PMNode): PMNode[] {
  const children: PMNode[] = []
  doc.forEach((child) => children.push(child))
  return children
}

export function runLineEndSpacesCommand(view: EditorView, mode: LineEndSpacesMode, port: LineEndSpacesPort): LineEndSpacesResult {
  if (!port.canRunNow()) return { kind: 'unavailable' }
  const before = view.state.doc
  const built = buildLineEndSpacesTransaction(view.state, mode, port)
  if (built.kind !== 'applied') return built
  view.dispatch(built.tr)
  // 付箋の保護などの filter が断ったときは、文書は変わっていない。
  return view.state.doc !== before ? { kind: 'applied', lines: built.lines } : { kind: 'refused' }
}
