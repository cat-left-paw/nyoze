/**
 * PUBLICATION-EXPORT-LAYOUT1・WEBBOOK-TCY1: 目次・扉（文書情報・作品情報）・章の情報の縦中横（PDF・EPUB と Web Book の出力。
 * 純粋）。
 *
 * - 目次の見出しの項目は、本文の見出しで縦中横になる字だけを縦中横にする。規則は本文の書き出し（`htmlExportSemantic.ts`
 *   の `serializeInlineNode`・`serializeTextWithOptionalAutoTcy`）と同じ: 明示の縦中横の node は縦中横、字の node は自動の
 *   縦中横（link・code の印の付いた字は除く）、ルビは親文字だけで縦中横にしない、ほかの inline の node の中は同じ規則で
 *   たどり、葉の node は字のまま。見える字は今の目次の項目の字（`node.textContent.trim()`）と同じにする。
 * - 章の題の項目（題・「無題」の字）、扉と章の情報の題・著者・訳者は、文字列に自動の縦中横をかける。
 *
 * ここは区間（字と種類の並び）を作るだけで、HTML の escape・要素は書かない（`htmlExportSemantic.ts` が、その variant の本文と
 * 同じ要素で書く。Web Book の自動の縦中横は `nyoze-web-book-auto-tcy`）。単体の HTML はこの関数を通らない（出力を変えない）。
 */
import type { Node as PMNode } from '@tiptap/pm/model'
import { buildExportAutoTcySegments } from './exportAutoTcy'
import type { WebBookAutoTcySnapshot } from './webBookAutoTcySnapshot'

/** `'tcy'` は明示の縦中横（`nyoze-tcy`）、`'auto-tcy'` は自動の縦中横（publication は `nyoze-auto-tcy`、Web Book は `nyoze-web-book-auto-tcy`）。 */
export type PublicationTcySegment = { kind: 'text' | 'tcy' | 'auto-tcy'; text: string }

function pushSegment(segments: PublicationTcySegment[], kind: PublicationTcySegment['kind'], text: string): void {
  if (!text) return
  const last = segments[segments.length - 1]
  // 字の区間だけを 1 つにまとめる（縦中横の区間は、本文と同じく 1 つずつの要素にする）。
  if (kind === 'text' && last?.kind === 'text') last.text += text
  else segments.push({ kind, text })
}

/** 文字列に自動の縦中横をかけた区間（本文の字の node と同じ分け方）。自動の縦中横が無効なら字だけ。 */
export function stringAutoTcySegments(
  text: string,
  autoTcy: WebBookAutoTcySnapshot | null,
): PublicationTcySegment[] {
  const segments: PublicationTcySegment[] = []
  appendAutoTcyText(segments, text, autoTcy)
  return segments
}

function appendAutoTcyText(
  segments: PublicationTcySegment[],
  text: string,
  autoTcy: WebBookAutoTcySnapshot | null,
): void {
  if (!text) return
  if (!autoTcy || autoTcy.enabled !== true) {
    pushSegment(segments, 'text', text)
    return
  }
  const parts = buildExportAutoTcySegments(text, {
    tcyMinDigits: autoTcy.minDigits,
    tcyMaxDigits: autoTcy.maxDigits,
    tcyNumbersOnly: autoTcy.numbersOnly,
  }, 'caret')
  for (const part of parts) pushSegment(segments, part.kind === 'text' ? 'text' : 'auto-tcy', part.text)
}

function appendInlineContent(
  segments: PublicationTcySegment[],
  node: PMNode,
  autoTcy: WebBookAutoTcySnapshot | null,
): void {
  node.forEach((child) => {
    if (child.isText) {
      const plain = child.marks.some((mark) => mark.type.name === 'link' || mark.type.name === 'code')
      if (plain) pushSegment(segments, 'text', child.text ?? '')
      else appendAutoTcyText(segments, child.text ?? '', autoTcy)
      return
    }
    switch (child.type.name) {
      case 'aozoraTcy':
        pushSegment(segments, 'tcy', child.textContent)
        return
      case 'aozoraRuby':
        // 目次の項目のルビは親文字だけ（作者の決定）。本文でも親文字は自動の縦中横にしない。
        pushSegment(segments, 'text', child.textContent)
        return
      default:
        if (child.isLeaf) pushSegment(segments, 'text', child.textContent)
        else appendInlineContent(segments, child, autoTcy)
    }
  })
}

/** 見出しの中身の区間（前後の空白を除く前。字をつなげると `heading.textContent` と同じ）。 */
export function headingTcySegments(
  heading: PMNode,
  autoTcy: WebBookAutoTcySnapshot | null,
): PublicationTcySegment[] {
  const segments: PublicationTcySegment[] = []
  appendInlineContent(segments, heading, autoTcy)
  return segments
}

/**
 * 区間の並びの前後の空白を、`String.prototype.trim` と同じ字だけ除く（目次の項目の字は `textContent.trim()`）。区間の
 * 種類は保つ（縦中横の区間が削られて空になったら除く）。
 */
export function trimTcySegments(segments: readonly PublicationTcySegment[]): PublicationTcySegment[] {
  const full = segments.map((segment) => segment.text).join('')
  const start = full.length - full.trimStart().length
  const end = full.trimEnd().length
  const result: PublicationTcySegment[] = []
  let offset = 0
  for (const segment of segments) {
    const from = Math.max(start, offset)
    const to = Math.min(end, offset + segment.text.length)
    if (from < to) result.push({ kind: segment.kind, text: segment.text.slice(from - offset, to - offset) })
    offset += segment.text.length
  }
  return result
}
