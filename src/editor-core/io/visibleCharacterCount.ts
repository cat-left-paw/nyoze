import type { Node } from '@tiptap/pm/model'
import { countGraphemeSteps, isVariationSelectorCodePoint } from './graphemeStep'

/**
 * EDITOR-SELECTION-CHARCOUNT1: 見える字の数え方。原稿用紙換算（`export/manuscriptSheetCount.ts` の `characters`）と、
 * 左ペインの選択範囲の文字数が共有する（規則を 2 か所に書かない。出力の層は features/ を import しないので io に置く）。
 *
 * 数える単位:
 * - text の 1 字: 異体字セレクタでないコードポイント 1 つ（`countGraphemeSteps` と同じ。半角・全角の空白も数える）。
 *   コードブロックの中の改行（`\n`）は数えない。
 * - 縦中横（`aozoraTcy`）: 中身の長さに依らず 1 字。
 * - ルビ（`aozoraRuby`）: 親文字（子の text）だけ。読み（属性）は数えない。
 * - ほか（段落の区切り、`hardBreak`、画像、付箋のマーカー、行の中・ブロックの HTML、水平線、改ページ、白紙）は数えない。
 *
 * 範囲の数え方（加法的）: 単位ごとに文書の中の位置を 1 つ決め、`[from, to)` に入る単位の数を数える。
 * text の 1 字の位置はそのコードポイントの最初の UTF-16 の位置、縦中横の位置は node の始まりの位置。
 * このため `count(a, b) + count(b, c) = count(a, c)` が成り立つ（範囲の端が縦中横・サロゲートペアの中にあっても）。
 */

/** inline の node の扱い。`text` はその字、`one` は 1 字、`children` は子だけを数える、`none` は数えない。 */
export type VisibleInlineKind = 'text' | 'one' | 'children' | 'none'

export function visibleInlineKind(node: Node): VisibleInlineKind {
  if (node.isText) return 'text'
  if (node.type.name === 'aozoraTcy') return 'one'
  if (node.type.name === 'aozoraRuby') return 'children'
  return 'none'
}

/** 子の text の改行を数えない block（コードブロック）。 */
export function isVisibleCodeBlock(node: Node): boolean {
  return node.type.name === 'codeBlock'
}

const LINE_FEED = 0x0a

/** text の字の数。コードブロックの中では改行を数えない。 */
export function countVisibleText(text: string, inCodeBlock: boolean): number {
  const count = countGraphemeSteps(text)
  if (!inCodeBlock) return count
  let lineFeeds = 0
  for (let index = text.indexOf('\n'); index >= 0; index = text.indexOf('\n', index + 1)) lineFeeds += 1
  return count - lineFeeds
}

const isHighSurrogate = (unit: number): boolean => unit >= 0xd800 && unit <= 0xdbff
const isLowSurrogate = (unit: number): boolean => unit >= 0xdc00 && unit <= 0xdfff

/** `text` の中で、最初の UTF-16 の位置が `[start, end)` に入る単位の数。 */
function countVisibleTextBetween(text: string, start: number, end: number, inCodeBlock: boolean): number {
  let index = start
  // サロゲートペアの後ろ半分から始まる範囲では、その字は範囲の前で始まっている。
  if (index > 0 && isLowSurrogate(text.charCodeAt(index)) && isHighSurrogate(text.charCodeAt(index - 1))) index += 1
  let count = 0
  while (index < end) {
    const codePoint = text.codePointAt(index) as number
    if (!isVariationSelectorCodePoint(codePoint) && !(inCodeBlock && codePoint === LINE_FEED)) count += 1
    index += codePoint > 0xffff ? 2 : 1
  }
  return count
}

/**
 * node 全体の数。text 以外の node の数は node の object ごとに覚える（PM の node は変わらないので、編集の後も
 * 変わっていない block はそのまま使える。長い文書で大きな範囲を選んだまま端を動かしても、端の block だけを数え直す）。
 */
const wholeCounts = new WeakMap<Node, number>()

function countWhole(node: Node, inCodeBlock: boolean): number {
  if (node.isText) return countVisibleText(node.text ?? '', inCodeBlock)
  if (node.isInline) {
    const kind = visibleInlineKind(node)
    if (kind === 'one') return 1
    if (kind === 'none') return 0
  }
  if (node.childCount === 0) return 0
  const cached = wholeCounts.get(node)
  if (cached !== undefined) return cached
  const childInCodeBlock = inCodeBlock || isVisibleCodeBlock(node)
  let total = 0
  for (let index = 0; index < node.childCount; index += 1) total += countWhole(node.child(index), childInCodeBlock)
  wholeCounts.set(node, total)
  return total
}

/** `node` の中身（絶対の始まり `contentStart`）のうち `[from, to)` に入る単位の数。 */
function countBetween(node: Node, contentStart: number, from: number, to: number, inCodeBlock: boolean): number {
  const childInCodeBlock = inCodeBlock || isVisibleCodeBlock(node)
  let total = 0
  let pos = contentStart
  for (let index = 0; index < node.childCount && pos < to; index += 1) {
    const child = node.child(index)
    const end = pos + child.nodeSize
    if (end > from) {
      if (from <= pos && end <= to) total += countWhole(child, childInCodeBlock)
      else if (child.isText) {
        total += countVisibleTextBetween(child.text ?? '', Math.max(from, pos) - pos, Math.min(to, end) - pos, childInCodeBlock)
      } else {
        const kind = child.isInline ? visibleInlineKind(child) : 'children'
        if (kind === 'one') total += from <= pos ? 1 : 0
        else if (kind === 'children') total += countBetween(child, pos + 1, from, to, childInCodeBlock)
      }
    }
    pos = end
  }
  return total
}

/** 文書の `[from, to)` に入る見える字の数（`from >= to` なら 0）。文書全体は原稿用紙換算の `characters` と同じ。 */
export function countVisibleCharacters(doc: Node, from: number, to: number): number {
  const start = Math.max(0, from)
  const end = Math.min(doc.content.size, to)
  if (start >= end) return 0
  if (start === 0 && end === doc.content.size) return countWhole(doc, false)
  return countBetween(doc, 0, start, end, false)
}
