import type { Node, Schema } from '@tiptap/pm/model'
import { NYOZE_BLANK_PAGE_NODE_NAME, NYOZE_PAGE_BREAK_NODE_NAME } from '../io/customBlockDirective'
import { countVisibleText, isVisibleCodeBlock, visibleInlineKind } from '../io/visibleCharacterCount'
import { parseExportSource, type ExportSource, type ParsedExportSource } from './exportSource'

const CHARACTERS_PER_LINE = 20
const LINES_PER_SHEET = 20

export type ManuscriptSheetTotals = { characters: number; lines: number; sheets: number }
export type ManuscriptSheetChapter = ManuscriptSheetTotals & { id: string }
export type ManuscriptSheetCountResult =
  | { kind: 'ok'; chapters: ManuscriptSheetChapter[]; total: ManuscriptSheetTotals }
  | Extract<ParsedExportSource, { kind: 'missing-chapters' }>

function manuscriptLines(characters: number): number {
  return Math.max(1, Math.ceil(characters / CHARACTERS_PER_LINE))
}

function countTextblock(node: Node): { characters: number; lines: number } {
  let characters = 0
  let lines = 0
  let segment = 0
  // 字の数え方は選択範囲の文字数と共有する（io/visibleCharacterCount.ts）。
  node.descendants((inline) => {
    const kind = visibleInlineKind(inline)
    if (kind === 'text') segment += countVisibleText(inline.text ?? '', false)
    else if (kind === 'one') segment += 1
    else if (inline.type.name === 'hardBreak') {
      characters += segment
      lines += manuscriptLines(segment)
      segment = 0
    }
    // ルビは親文字の子ノードだけを読む。読みと見えない atom は数えない。
    return kind === 'children'
  })
  return { characters: characters + segment, lines: lines + manuscriptLines(segment) }
}

function countChapter(doc: Node): ManuscriptSheetTotals {
  let characters = 0
  let lines = 0
  let pendingEmptyLines = 0
  const addLines = (count: number) => {
    lines += pendingEmptyLines + count
    pendingEmptyLines = 0
  }

  doc.descendants((block) => {
    if (isVisibleCodeBlock(block)) {
      for (const line of block.textContent.split('\n')) {
        const count = countVisibleText(line, true)
        characters += count
        addLines(manuscriptLines(count))
      }
      return false
    }
    switch (block.type.name) {
      case 'horizontalRule':
        addLines(1)
        return false
      case NYOZE_PAGE_BREAK_NODE_NAME:
      case NYOZE_BLANK_PAGE_NODE_NAME:
        addLines(0)
        lines = Math.ceil(lines / LINES_PER_SHEET) * LINES_PER_SHEET
        if (block.type.name === NYOZE_BLANK_PAGE_NODE_NAME) lines += LINES_PER_SHEET * block.attrs.count
        return false
    }
    if (!block.isTextblock) return true
    const count = countTextblock(block)
    characters += count.characters
    // 後ろに数えるブロックが出てきたときだけ空段落を確定する。
    if (count.characters === 0) pendingEmptyLines += count.lines
    else addLines(count.lines)
    return false
  })

  return { characters, lines, sheets: Math.ceil(lines / LINES_PER_SHEET) }
}

/** 章を独立して換算し、Book は章ごとに次の枚から始める。 */
export function countManuscriptSheets(schema: Schema, source: ExportSource): ManuscriptSheetCountResult {
  const parsed = parseExportSource(schema, source)
  if (parsed.kind !== 'ok') return parsed
  const total = { characters: 0, lines: 0, sheets: 0 }
  const chapters = parsed.chapters.map(({ chapter, doc }) => {
    const count = countChapter(doc)
    total.characters += count.characters
    total.lines += count.lines
    total.sheets += count.sheets
    return { id: chapter.id, ...count }
  })
  return { kind: 'ok', chapters, total }
}
