/**
 * PUBLICATION-EXPORT-S4a: EPUB の XML（XHTML・OPF・container）を書く・読むための小さな道具（純粋）。
 *
 * - 書く側: 文字と属性値の escape。
 * - 読む側: Nyoze 自身が書いた XML の開始タグと属性を順に取り出す（自己検査と、目次の節のリンクの書き換えに使う）。
 *   汎用の XML parser ではない。前提は「本文の `<` `>` `&` と、属性値の `"` `'` が escape されている」こと
 *   （`htmlExportSemantic.ts` の `escapeHtmlText`・`escapeHtmlAttribute` と、この module の escape）。この前提が
 *   崩れた markup は `malformed` として返し、自己検査が失敗にする。
 */

/** XML の文字の内容の escape（`&` `<` `>`）。 */
export function escapeXmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** XML の属性値の escape（`&` `<` `>` `"` `'`）。 */
export function escapeXmlAttribute(value: string): string {
  return escapeXmlText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
}

/** 属性値の文字参照を戻す（定義済みの 5 つと数値文字参照）。知らない参照はそのまま残す。 */
export function unescapeXmlAttribute(value: string): string {
  if (!value.includes('&')) return value
  return value.replace(/&(#x[0-9A-Fa-f]+|#[0-9]+|[A-Za-z]+);/g, (match, body: string) => {
    if (body[0] === '#') {
      const codePoint = body[1] === 'x' || body[1] === 'X'
        ? Number.parseInt(body.slice(2), 16)
        : Number.parseInt(body.slice(1), 10)
      return Number.isFinite(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match
    }
    return NAMED_ENTITIES[body] ?? match
  })
}

export type XmlStartTag = {
  name: string
  /** 属性（値は文字参照を戻した後）。 */
  attributes: ReadonlyMap<string, string>
}

export type XmlStartTagScan = {
  tags: readonly XmlStartTag[]
  /** 開始タグとして読めない `<…` があった（閉じていない、属性の形が違う、属性が重複している）。 */
  malformed: boolean
}

function isXmlWhitespace(char: string): boolean {
  return char === ' ' || char === '\n' || char === '\t' || char === '\r'
}

/** 開始タグ（空要素タグを含む）を、現れた順に取り出す。終了タグ・宣言・DOCTYPE は読み飛ばす。 */
export function scanXmlStartTags(xml: string): XmlStartTagScan {
  const tags: XmlStartTag[] = []
  let malformed = false
  let index = xml.indexOf('<')
  while (index !== -1) {
    const next = xml[index + 1]
    if (next === '/' || next === '?' || next === '!') {
      const end = xml.indexOf('>', index)
      if (end === -1) {
        malformed = true
        break
      }
      index = xml.indexOf('<', end + 1)
      continue
    }

    let cursor = index + 1
    const nameStart = cursor
    while (cursor < xml.length && !isXmlWhitespace(xml[cursor]) && xml[cursor] !== '/' && xml[cursor] !== '>') cursor += 1
    const name = xml.slice(nameStart, cursor)
    const attributes = new Map<string, string>()
    let closed = false
    let broken = name.length === 0

    while (!broken && cursor < xml.length) {
      while (cursor < xml.length && isXmlWhitespace(xml[cursor])) cursor += 1
      if (xml[cursor] === '>') {
        cursor += 1
        closed = true
        break
      }
      if (xml[cursor] === '/' && xml[cursor + 1] === '>') {
        cursor += 2
        closed = true
        break
      }
      const attributeStart = cursor
      while (cursor < xml.length && xml[cursor] !== '=' && !isXmlWhitespace(xml[cursor]) && xml[cursor] !== '>' && xml[cursor] !== '/') cursor += 1
      const attributeName = xml.slice(attributeStart, cursor)
      const quote = xml[cursor + 1]
      if (attributeName.length === 0 || xml[cursor] !== '=' || (quote !== '"' && quote !== "'")) {
        broken = true
        break
      }
      const valueEnd = xml.indexOf(quote, cursor + 2)
      if (valueEnd === -1 || attributes.has(attributeName)) {
        broken = true
        break
      }
      attributes.set(attributeName, unescapeXmlAttribute(xml.slice(cursor + 2, valueEnd)))
      cursor = valueEnd + 1
    }

    if (broken || !closed) {
      malformed = true
      // 読めなかった `<` の次から続ける（後ろのタグの検査を止めない）。
      index = xml.indexOf('<', index + 1)
      continue
    }
    tags.push({ name, attributes })
    index = xml.indexOf('<', cursor)
  }
  return { tags, malformed }
}
