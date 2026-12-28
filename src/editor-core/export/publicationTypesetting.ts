/**
 * PUBLICATION-EXPORT-S5a 追記 1: 書き出し（PDF・EPUB）の組版の設定（純粋）。
 *
 * - 句読点のぶら下げ（行末の 、。 を本文の領域の外へ出す）と、禁則の強さ（CSS の `line-break`）。
 * - ぶら下げは「なし・標準・強制」の 3 つ（`none`・`allow-end`・`force-end`。S5b、設計 §15 の第 24 版）。
 *   `allow-end` は、句読点を半分に詰めても行に入らないときだけ行の外へ出す。`force-end` は、行末に来た 、。 を
 *   収まる場合でもいつも行の外へ出す。値は `'paged'`・`'reflow'` の `hanging-punctuation` へそのまま出す。
 * - 表示設定の写し（`PublicationTypography`）とは別の型（エディタの表示ではなく、書き出しの設定のため）。
 * - 既定は「ぶら下げない」「禁則は強い（`strict`。エディタと同じ）」。
 * - **段落の先頭の開き括弧を行の外へ出す指定（`hanging-punctuation` の `first`）は、どの値でも出さない**
 *   （作者の決定、2026-11-19。Vivliostyle と WebKit が実行し、括弧が行の外へ 1 字ぶん出る）。
 * - 設定の画面・IPC の key・`settings.json` の枠は S5b（`externalExportOptionsDefaults.ts`・`epubExportOptions.ts`・
 *   `pdfExportOptions.ts`）。値の判定は、ここの `isPublicationHangingPunctuation`・`isPublicationLineBreak` の 1 つずつ。
 */
export type PublicationHangingPunctuation = 'none' | 'allow-end' | 'force-end'
export type PublicationLineBreak = 'strict' | 'normal' | 'loose'

export type PublicationTypesetting = {
  hangingPunctuation: PublicationHangingPunctuation
  lineBreak: PublicationLineBreak
}

export const PUBLICATION_HANGING_PUNCTUATION_VALUES: readonly PublicationHangingPunctuation[] = ['none', 'allow-end', 'force-end']
export const PUBLICATION_LINE_BREAK_VALUES: readonly PublicationLineBreak[] = ['strict', 'normal', 'loose']

export const DEFAULT_PUBLICATION_TYPESETTING: PublicationTypesetting = { hangingPunctuation: 'none', lineBreak: 'strict' }

export function isPublicationHangingPunctuation(value: unknown): value is PublicationHangingPunctuation {
  return typeof value === 'string' && (PUBLICATION_HANGING_PUNCTUATION_VALUES as readonly string[]).includes(value)
}

export function isPublicationLineBreak(value: unknown): value is PublicationLineBreak {
  return typeof value === 'string' && (PUBLICATION_LINE_BREAK_VALUES as readonly string[]).includes(value)
}

/**
 * 外から来た値（IPC・設定のファイル）を検査する。決めた 2 つの key を過不足なく持つ plain object だけを受ける。
 * 合わなければ `null`（既定で埋めない。埋めるかどうかは呼び出し側が決める）。
 */
export function parsePublicationTypesetting(value: unknown): PublicationTypesetting | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return null
  const keys = Object.keys(value)
  if (keys.length !== 2 || !keys.includes('hangingPunctuation') || !keys.includes('lineBreak')) return null
  const hanging = Object.getOwnPropertyDescriptor(value, 'hangingPunctuation')
  const lineBreak = Object.getOwnPropertyDescriptor(value, 'lineBreak')
  if (!hanging || !lineBreak || !('value' in hanging) || !('value' in lineBreak)) return null
  if (!isPublicationHangingPunctuation(hanging.value) || !isPublicationLineBreak(lineBreak.value)) return null
  return { hangingPunctuation: hanging.value, lineBreak: lineBreak.value }
}
