import { Fragment, type Node as PMNode } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { serializeMarkdown } from '../io/serializeMarkdown'

/**
 * RELEASE-FIX1-C C5: 段落・見出しをコードブロックにするときに、文字を失わないための部品。
 *
 * コードブロックは文字しか持てない。ルビ・縦中横・画像・inline HTML を捨てずに、保存と同じ書き方の文字
 * （`｜漢字《かんじ》` など）にしてから変換する。太字などの装飾は今までどおり外れ、文字だけが残る。
 */

/** ルビ・縦中横の中の装飾を外す（コードブロックは装飾を持てない）。 */
function withoutMarks(node: PMNode): PMNode {
  const plain = node.mark([])
  if (plain.isLeaf) return plain
  const children: PMNode[] = []
  plain.forEach((child) => children.push(child.mark([])))
  return plain.copy(Fragment.fromArray(children))
}

/** inline node 1 つを、コードブロックに入れる文字にする。text はその文字、改行は `\n`、ほかは保存と同じ書き方。 */
export function inlineNodeToCodeText(node: PMNode): string {
  if (node.isText) return node.text ?? ''
  const { schema } = node.type
  if (node.type === schema.linebreakReplacement) return '\n'
  const doc = schema.topNodeType.create(null, schema.nodes.paragraph.create(null, withoutMarks(node)))
  return serializeMarkdown(doc, 'obsidian-paragraph').replace(/\n+$/, '')
}

/** 段落・見出しの中身を、コードブロックに入れる文字にする。 */
export function textblockToCodeText(textblock: PMNode): string {
  let text = ''
  textblock.forEach((child) => {
    text += inlineNodeToCodeText(child)
  })
  return text
}

/** `[from, to]` が触る textblock（コードブロックを除く）。 */
function touchedTextblocks(doc: PMNode, from: number, to: number): Array<{ node: PMNode; pos: number }> {
  const blocks: Array<{ node: PMNode; pos: number }> = []
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    if (!node.type.spec.code) blocks.push({ node, pos })
    return false
  })
  return blocks
}

/** `[from, to]` が触る段落・見出しに、付箋のマーカーがあるか（コードブロックにするとマーカーが失われる）。 */
export function textblocksHaveNoteAnchor(doc: PMNode, from: number, to: number): boolean {
  return touchedTextblocks(doc, from, to).some(({ node }) => {
    let found = false
    node.forEach((child) => {
      if (child.type.name === 'noteAnchor') found = true
    })
    return found
  })
}

/**
 * `[from, to]` が触る段落・見出しの、文字でない inline node を文字へ置き換える（右から行うので位置はずれない）。
 * 改行（hardBreak）は、ProseMirror の `setBlockType` が `\n` にするので、そのまま残す。
 */
export function replaceInlineNodesWithCodeText(tr: Transaction, from: number, to: number): void {
  const targets: Array<{ node: PMNode; pos: number }> = []
  for (const block of touchedTextblocks(tr.doc, from, to)) {
    block.node.forEach((child, offset) => {
      if (child.isText || child.type === child.type.schema.linebreakReplacement) return
      targets.push({ node: child, pos: block.pos + 1 + offset })
    })
  }
  for (const { node, pos } of targets.reverse()) {
    const text = inlineNodeToCodeText(node)
    if (text) tr.replaceWith(pos, pos + node.nodeSize, tr.doc.type.schema.text(text))
  }
}
