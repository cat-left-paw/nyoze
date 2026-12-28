/**
 * PUBLICATION-EXPORT-S1: 単体の文書の外部出力の要求（IPC で受けた `unknown`）を、型・大きさ・値の範囲で検査する。
 * 純粋な関数（electron・fs に依存しない）。IPC の handler と preload の入口は、まだ足さない（S4 で使うときに足す）。
 *
 * - plain object（prototype が `Object.prototype` か null）だけを受ける。key は過不足なく、`__proto__`・`constructor`・
 *   `prototype`・symbol の key と、getter（data property でない値）は拒否する（値を読む前に、getter を呼ばない）。
 * - 上限はページビューアの snapshot と同じ値（`src/editor-core/export/singleDocumentExportRequest.ts`）。
 * - 通った値は、新しく作った object と配列で返す（受け取った object を返さない）。
 */
import {
  EXPORT_LANGUAGE_TAG_PATTERN,
  MAX_EXPORT_REQUEST_CREDIT_COUNT,
  MAX_EXPORT_REQUEST_LANGUAGE_LENGTH,
  MAX_EXPORT_REQUEST_MARKDOWN_LENGTH,
  MAX_EXPORT_REQUEST_TEXT_LENGTH,
  SINGLE_DOCUMENT_EXPORT_MARKDOWN_OPTIONS_KEYS,
  SINGLE_DOCUMENT_EXPORT_REQUEST_KEYS,
  type SingleDocumentExportRequest,
} from '../src/editor-core/export/singleDocumentExportRequest'

export type SingleDocumentExportRequestRefusal =
  | 'not-plain-object'
  | 'forbidden-key'
  | 'missing-key'
  | 'unknown-key'
  | 'accessor-property'
  | 'invalid-markdown'
  | 'markdown-too-long'
  | 'invalid-line-break-policy'
  | 'invalid-markdown-options'
  | 'invalid-enable-ruby'
  | 'invalid-writing-mode'
  | 'invalid-title'
  | 'invalid-authors'
  | 'invalid-translators'
  | 'invalid-language'

export type SingleDocumentExportRequestValidation =
  | { ok: true; request: SingleDocumentExportRequest }
  | { ok: false; reason: SingleDocumentExportRequestRefusal }

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

export type RecordRead =
  | { ok: true; values: Record<string, unknown> }
  | { ok: false; reason: 'not-plain-object' | 'forbidden-key' | 'missing-key' | 'unknown-key' | 'accessor-property' }

/** plain object の data property を、決めた key だけ過不足なく読む。getter は呼ばない。 */
export function readExactRecord(value: unknown, keys: readonly string[]): RecordRead {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false, reason: 'not-plain-object' }
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return { ok: false, reason: 'not-plain-object' }
  const ownKeys = Reflect.ownKeys(value)
  for (const key of ownKeys) {
    if (typeof key === 'symbol' || FORBIDDEN_KEYS.has(key)) return { ok: false, reason: 'forbidden-key' }
  }
  const expected = new Set(keys)
  for (const key of ownKeys as string[]) {
    if (!expected.has(key)) return { ok: false, reason: 'unknown-key' }
  }
  const values: Record<string, unknown> = Object.create(null)
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor) return { ok: false, reason: 'missing-key' }
    if (!('value' in descriptor)) return { ok: false, reason: 'accessor-property' }
    values[key] = descriptor.value
  }
  return { ok: true, values }
}

function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength
}

/** 密な配列（穴・getter・余分な key なし）で、要素がすべて上限の中の文字列。 */
function readCreditList(value: unknown): string[] | null {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return null
  if (value.length > MAX_EXPORT_REQUEST_CREDIT_COUNT) return null
  const ownKeys = Reflect.ownKeys(value)
  if (ownKeys.length !== value.length + 1) return null // index の key と `length`
  const out: string[] = []
  for (let index = 0; index < value.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index))
    if (!descriptor || !('value' in descriptor)) return null
    if (!isBoundedString(descriptor.value, MAX_EXPORT_REQUEST_TEXT_LENGTH)) return null
    out.push(descriptor.value)
  }
  return out
}

export function validateSingleDocumentExportRequest(value: unknown): SingleDocumentExportRequestValidation {
  const record = readExactRecord(value, SINGLE_DOCUMENT_EXPORT_REQUEST_KEYS)
  if (!record.ok) return { ok: false, reason: record.reason }
  const raw = record.values

  if (typeof raw.markdown !== 'string') return { ok: false, reason: 'invalid-markdown' }
  if (raw.markdown.length > MAX_EXPORT_REQUEST_MARKDOWN_LENGTH) return { ok: false, reason: 'markdown-too-long' }

  if (raw.lineBreakPolicy !== 'obsidian-paragraph' && raw.lineBreakPolicy !== 'commonmark-strict') {
    return { ok: false, reason: 'invalid-line-break-policy' }
  }

  const options = readExactRecord(raw.markdownOptions, SINGLE_DOCUMENT_EXPORT_MARKDOWN_OPTIONS_KEYS)
  if (!options.ok || typeof options.values.preserveEmptyParagraphs !== 'boolean') {
    return { ok: false, reason: 'invalid-markdown-options' }
  }

  if (typeof raw.enableRuby !== 'boolean') return { ok: false, reason: 'invalid-enable-ruby' }

  if (raw.writingMode !== 'vertical-rl' && raw.writingMode !== 'horizontal-tb') {
    return { ok: false, reason: 'invalid-writing-mode' }
  }

  if (!isBoundedString(raw.title, MAX_EXPORT_REQUEST_TEXT_LENGTH)) return { ok: false, reason: 'invalid-title' }

  const authors = readCreditList(raw.authors)
  if (!authors) return { ok: false, reason: 'invalid-authors' }
  const translators = readCreditList(raw.translators)
  if (!translators) return { ok: false, reason: 'invalid-translators' }

  if (
    typeof raw.language !== 'string' ||
    raw.language.length > MAX_EXPORT_REQUEST_LANGUAGE_LENGTH ||
    !EXPORT_LANGUAGE_TAG_PATTERN.test(raw.language)
  ) {
    return { ok: false, reason: 'invalid-language' }
  }

  return {
    ok: true,
    request: {
      markdown: raw.markdown,
      lineBreakPolicy: raw.lineBreakPolicy,
      markdownOptions: { preserveEmptyParagraphs: options.values.preserveEmptyParagraphs },
      enableRuby: raw.enableRuby,
      writingMode: raw.writingMode,
      title: raw.title,
      authors,
      translators,
      language: raw.language,
    },
  }
}
