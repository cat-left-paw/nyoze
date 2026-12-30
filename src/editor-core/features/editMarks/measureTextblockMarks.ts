import type { EditorView } from '@tiptap/pm/view'
import { HARD_BREAK_NODE_NAME, hardBreakSource } from '../../io/hardBreakSource'
import { findBlockRange, isEmptyRect, type Band, type RectLike } from '../rubyOverlay/blockRange'
import type { EditMark, EditMarkKind } from './markShapes'

/**
 * EDIT-MARKS1: 文字を持つブロック（段落・見出し・コード）1 つの中の、編集記号の位置（ブロックの左上からの px）を測る。
 * DOM を変えない。
 *
 * 空白・タブは本文の文字の矩形、段落の終わりは最後の文字（または要素）の終わりの端、段落の中の改行は `<br>` の矩形から決める。
 * 改行の前の半角空白・`\` は本文の文字でなく改行の node の属性（`raw`）なので、改行の記号と一緒に並べる。
 *
 * 1 つのブロックがとても長い時（空行のない 5,000 行、3,000 行のコード）は、`band` に交わる行だけを測る。
 * 1 つの長い文字列の中の 1 文字の矩形は、読むたびに行の数に比例する時間がかかるので、コードの行の中の位置は行の文字列で覚える。
 */
const MARKED = /[ \t\u3000\n]/g
const KIND_OF: Record<string, EditMarkKind> = { ' ': 'space', '\u3000': 'wideSpace', '\t': 'tab', '\n': 'break' }
/** 縦中横の箱（自動・手動）。中の数字の矩形は、行の中心にない。 */
const TCY_SELECTOR = '.tategaki-md-tcy'
/** `band` で絞る時の、子の数と、改行のない長い文字列を分ける長さ。 */
const SMALL_NODE_COUNT = 32
const TEXT_CHUNK = 256

/** コードの 1 行の記号。`x`・`y` は、行の最初の文字の矩形の左上から。 */
export type CodeLineMarks = ReadonlyMap<string, readonly EditMark[]>
export type TextblockMarks = { marks: EditMark[]; lines: Map<string, readonly EditMark[]> }

export function measureTextblockMarks(view: EditorView, textblock: Element, origin: DOMRect, band: Band | null, knownLines: CodeLineMarks | null): TextblockMarks {
  const doc = textblock.ownerDocument
  const style = doc.defaultView!.getComputedStyle(textblock)
  const em = parseFloat(style.fontSize)
  const vertical = style.writingMode.startsWith('vertical')
  const marks: EditMark[] = []
  const lines = new Map<string, readonly EditMark[]>()
  const range = doc.createRange()

  /** 行の中の 1 点（`edge` は行の進む向きの座標、`cross` は行の太さの中心）から、`ahead` em 進めた所へ置く。 */
  const push = (kind: EditMarkKind, edge: number, cross: number, ahead: number, advance = em) => {
    const inline = edge + ahead * em
    marks.push({ kind, x: (vertical ? cross : inline) - origin.left, y: (vertical ? inline : cross) - origin.top, em, advance, vertical })
  }
  const startOf = (rect: RectLike) => (vertical ? rect.top : rect.left)
  const endOf = (rect: RectLike) => (vertical ? rect.bottom : rect.right)
  const crossOf = (rect: RectLike) => (vertical ? (rect.left + rect.right) / 2 : (rect.top + rect.bottom) / 2)
  const contains = (rect: RectLike, cross: number) => (vertical ? cross >= rect.left && cross <= rect.right : cross >= rect.top && cross <= rect.bottom)
  const rectOfText = (node: Node, from: number, to: number): DOMRect | undefined => {
    range.setStart(node, from)
    range.setEnd(node, to)
    const rects = range.getClientRects()
    return rects[rects.length - 1]
  }

  // 最後に見つかった、行の中の端（段落の終わりの記号を置く所）。
  let last = null as { edge: number; cross: number } | null
  let lastText = null as DOMRect | null
  let reachedEnd = true
  let breakSources: ((br: Element) => string) | null = null

  const visitBreak = (el: Element) => {
    const rect = el.getBoundingClientRect()
    // ProseMirror が段落の最後に足す `<br>`（空の段落、最後が文字でない段落）は、文字の行の位置を持つ。
    if (el.classList.contains('ProseMirror-trailingBreak')) { last = { edge: endOf(rect), cross: crossOf(rect) }; return }
    breakSources ??= readBreakSources(view, textblock)
    let ahead = 0
    for (const char of breakSources(el)) { push(char === '\\' ? 'backslash' : 'space', endOf(rect), crossOf(rect), ahead + 0.16); ahead += 0.32 }
    push('break', endOf(rect), crossOf(rect), ahead + 0.4)
    last = null
    lastText = null
  }

  const measureText = (node: Node, text: string, from: number, to: number) => {
    MARKED.lastIndex = from
    for (let match = MARKED.exec(text); match && match.index < to; match = MARKED.exec(text)) {
      const rect = rectOfText(node, match.index, match.index + 1)
      if (!rect) continue
      const advance = endOf(rect) - startOf(rect)
      if (match[0] === '\n') push('break', startOf(rect), crossOf(rect), 0.4)
      else push(KIND_OF[match[0]]!, startOf(rect) + advance / 2, crossOf(rect), 0, advance)
    }
  }
  /**
   * コードの 1 行（改行の文字まで）。折り返していない行の中の位置は、文字列だけで決まるので覚える。
   * 折り返す行は覚えない（同じ文字列・同じ幅でも、変換や編集で文字の node が分かれると、折り返す位置が変わることがある）。
   */
  const measureCodeLine = (node: Node, text: string, from: number, to: number) => {
    const line = text.slice(from, to)
    // 文字列の先頭・終わりの行（色分けで行の途中で分かれることがある）は、前後の文字でも位置が変わるので覚えない。
    const head = from > 0 && line.endsWith('\n') ? rectOfText(node, from, from + 1) : undefined
    const tail = head && rectOfText(node, to - 1, to)
    if (!head || !tail || Math.abs(crossOf(head) - crossOf(tail)) > 1) { measureText(node, text, from, to); return }
    const x = (vertical ? crossOf(head) : head.left) - origin.left
    const y = (vertical ? head.top : crossOf(head)) - origin.top
    let known = lines.get(line) ?? knownLines?.get(line)
    if (known) for (const mark of known) marks.push({ ...mark, x: mark.x + x, y: mark.y + y })
    else {
      const at = marks.length
      measureText(node, text, from, to)
      known = marks.slice(at).map((mark) => ({ ...mark, x: mark.x - x, y: mark.y - y }))
    }
    lines.set(line, known)
  }

  /** 帯に交わる範囲。後ろに、帯の外の中身が残れば、終わりの記号は描かない（残りが空の矩形だけなら、終わりまで見たのと同じ）。 */
  const inBand = (count: number, rectOf: (index: number) => RectLike, limits: Band): [number, number] => {
    const [start, end] = findBlockRange(count, rectOf, limits, vertical)
    for (let i = end; i < count && reachedEnd; i += 1) if (!isEmptyRect(rectOf(i))) reachedEnd = false
    return [start, end]
  }

  const visitText = (node: Node) => {
    const text = node.nodeValue ?? ''
    if (!text) return
    const isCode = text.includes('\n')
    const pieces = isCode || band ? splitText(text, isCode) : [0, text.length]
    let [start, end] = [0, pieces.length - 1]
    if (band && end > 1) {
      [start, end] = inBand(end, (index) => { range.setStart(node, pieces[index]!); range.setEnd(node, pieces[index + 1]!); return range.getBoundingClientRect() }, band)
    }
    for (let i = start; i < end; i += 1) (isCode ? measureCodeLine : measureText)(node, text, pieces[i]!, pieces[i + 1]!)
    if (!reachedEnd) return
    // コードの最後の空行: 終わりの記号は、改行の後ろ（ProseMirror の `<br>`）に置く。
    if (text.endsWith('\n')) { last = null; lastText = null; return }
    const tcy = node.parentElement?.closest(TCY_SELECTOR)
    const rect = tcy ? tcy.getBoundingClientRect() : rectOfText(node, text.length - 1, text.length)
    if (rect && !isEmptyRect(rect)) { last = { edge: endOf(rect), cross: crossOf(rect) }; lastText = rect }
  }

  const visit = (node: Node) => {
    if (node.nodeType === 3) { visitText(node); return }
    if (node.nodeType !== 1) return
    const el = node as Element
    if (el.nodeName === 'BR') { visitBreak(el); return }
    if (el.nodeName !== 'IMG' && el.getAttribute('contenteditable') !== 'false') { visitChildren(el); return }
    const rects = el.getClientRects()
    const rect = rects[rects.length - 1]
    // 文字でない要素（ルビ・付箋・画像・折りたたみの印）は、同じ行の文字の中心にそろえる。
    if (rect && !isEmptyRect(rect)) last = { edge: endOf(rect), cross: crossOf(lastText && contains(lastText, crossOf(rect)) ? lastText : rect) }
  }
  const visitChildren = (parent: Element) => {
    const nodes = Array.from(parent.childNodes)
    let [start, end] = [0, nodes.length]
    if (band && end > SMALL_NODE_COUNT) {
      [start, end] = inBand(end, (index) => {
        const node = nodes[index]!
        if (node.nodeType === 1) return (node as Element).getBoundingClientRect()
        range.selectNode(node)
        return range.getBoundingClientRect()
      }, band)
    }
    for (let i = start; i < end; i += 1) visit(nodes[i]!)
  }

  visitChildren(textblock)
  if (last && reachedEnd) push('end', last.edge, last.cross, 0.45)
  return { marks, lines }
}

/** 文字列を分ける位置（0 と終わりを含む）。コードは行ごと、ほかは一定の長さごと。 */
function splitText(text: string, byLine: boolean): number[] {
  const at = [0]
  if (byLine) for (let i = text.indexOf('\n'); i !== -1 && i + 1 < text.length; i = text.indexOf('\n', i + 1)) at.push(i + 1)
  else for (let i = TEXT_CHUNK; i < text.length; i += TEXT_CHUNK) at.push(i)
  at.push(text.length)
  return at
}

/**
 * 段落の中の `<br>` に対応する改行の node の、ファイルでの書き方（行末の半角空白、または `\`）を引く関数。
 * DOM と node の改行の数が合う時は順番で対応させる（改行ごとに文書の位置を引くと、行の数の 2 乗の時間がかかる）。
 */
function readBreakSources(view: EditorView, textblock: Element): (br: Element) => string {
  const elements = Array.from(textblock.querySelectorAll('br:not(.ProseMirror-trailingBreak)')).filter((br) => {
    const locked = br.closest('[contenteditable="false"]')
    return !locked || !textblock.contains(locked)
  })
  const sources: string[] = []
  try {
    view.state.doc.resolve(view.posAtDOM(textblock, 0)).parent.forEach((node) => {
      if (node.type.name === HARD_BREAK_NODE_NAME) sources.push(hardBreakSource(node))
    })
  } catch {
    // 変換中など、DOM が node より先に変わっている間。下の 1 つずつの対応へ落とす。
  }
  if (sources.length === elements.length) {
    const bySource = new Map(elements.map((el, index) => [el, sources[index]!]))
    return (br) => bySource.get(br) ?? ''
  }
  return (br) => readBreakSource(view, br)
}

function readBreakSource(view: EditorView, br: Element): string {
  const parent = br.parentNode
  if (!parent) return ''
  try {
    const pos = view.posAtDOM(parent, Array.prototype.indexOf.call(parent.childNodes, br))
    const node = view.state.doc.nodeAt(pos)
    return node?.type.name === HARD_BREAK_NODE_NAME ? hardBreakSource(node) : ''
  } catch {
    return ''
  }
}
