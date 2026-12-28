/**
 * PUBLICATION-EXPORT-S4a: XML 1.0 で使えない文字の検査（純粋）。
 *
 * XML 1.0 の `Char` は `#x9 | #xA | #xD | [#x20-#xD7FF] | [#xE000-#xFFFD] | [#x10000-#x10FFFF]`。
 * これに入らない文字（C0 の制御文字、`U+FFFE`・`U+FFFF`、対になっていないサロゲート）は、escape しても
 * XML の文書に書けない（数値文字参照でも不可）。EPUB の XHTML・OPF へ入れる文字列に、zip へ入れる前に当てる。
 *
 * 見つけるだけで、消さない・置き換えない（黙って原稿の文字を変えない）。見つかったら、呼び出し側が
 * 書き出しを止める。
 */

export type XmlInvalidCharacter = {
  /** 文字列の中の位置（UTF-16 の code unit）。 */
  index: number
  /** 使えない文字のコードポイント（対になっていないサロゲートは、その code unit の値）。 */
  codePoint: number
  /** `U+0001` の形。 */
  label: string
  /** 前後の数文字。使えない文字は `U+0001` の形に置き換えてある（そのまま表示できる）。 */
  context: string
}

const CONTEXT_RADIUS = 12

/** コードポイントを `U+0001` の形にする（4 桁以上の 16 進の大文字）。 */
export function formatCodePointLabel(codePoint: number): string {
  return 'U+' + codePoint.toString(16).toUpperCase().padStart(4, '0')
}

function isXmlBmpChar(unit: number): boolean {
  return unit === 0x9 || unit === 0xa || unit === 0xd ||
    (unit >= 0x20 && unit <= 0xd7ff) ||
    (unit >= 0xe000 && unit <= 0xfffd)
}

/** `index` から始まる 1 文字が XML 1.0 の `Char` なら、その長さ（1 か 2）。使えない文字なら 0。 */
function xmlCharLengthAt(text: string, index: number): 0 | 1 | 2 {
  const unit = text.charCodeAt(index)
  if (unit >= 0xd800 && unit <= 0xdbff) {
    const next = index + 1 < text.length ? text.charCodeAt(index + 1) : 0
    // 正しい対（U+10000〜U+10FFFF）は、すべて Char に入る。
    return next >= 0xdc00 && next <= 0xdfff ? 2 : 0
  }
  if (unit >= 0xdc00 && unit <= 0xdfff) return 0
  return isXmlBmpChar(unit) ? 1 : 0
}

/**
 * 使えない文字を `U+0001` の形に置き換えた、表示用の文字列を返す（失敗の報告・題名の表示に使う）。
 * 使える文字は変えない。
 */
export function describeXmlText(text: string): string {
  let result = ''
  let index = 0
  while (index < text.length) {
    const length = xmlCharLengthAt(text, index)
    if (length === 0) {
      result += formatCodePointLabel(text.charCodeAt(index))
      index += 1
    } else {
      result += text.slice(index, index + length)
      index += length
    }
  }
  return result
}

/** 文字の境界（サロゲートの対の途中でない位置）へ寄せる。 */
function alignToCharacterStart(text: string, index: number): number {
  if (index <= 0 || index >= text.length) return Math.max(0, Math.min(index, text.length))
  const unit = text.charCodeAt(index)
  const previous = text.charCodeAt(index - 1)
  const splitsPair = unit >= 0xdc00 && unit <= 0xdfff && previous >= 0xd800 && previous <= 0xdbff
  return splitsPair ? index - 1 : index
}

/** XML 1.0 で使えない文字のうち、最初の 1 件を返す。無ければ `null`。 */
export function findFirstInvalidXmlCharacter(text: string): XmlInvalidCharacter | null {
  let index = 0
  while (index < text.length) {
    const length = xmlCharLengthAt(text, index)
    if (length === 0) {
      const codePoint = text.charCodeAt(index)
      const start = alignToCharacterStart(text, index - CONTEXT_RADIUS)
      const end = alignToCharacterStart(text, index + 1 + CONTEXT_RADIUS)
      return {
        index,
        codePoint,
        label: formatCodePointLabel(codePoint),
        context: describeXmlText(text.slice(start, index)) +
          formatCodePointLabel(codePoint) +
          describeXmlText(text.slice(index + 1, end)),
      }
    }
    index += length
  }
  return null
}
