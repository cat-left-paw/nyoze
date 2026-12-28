import type { PublicationTypography } from '../src/editor-core/export/publicationTypography'
import {
  normalizeWebBookTypographySnapshot,
  WEB_BOOK_HEADING_MARGIN_AFTER_MAX,
  WEB_BOOK_HEADING_MARGIN_AFTER_MIN,
} from '../src/editor-core/export/webBookTypographySnapshot'
import { MAX_CUSTOM_FONT_LENGTH } from './settingsSanitizer'
import { readExactRecord } from './singleDocumentExportRequestValidation'

const TYPOGRAPHY_KEYS = [
  'bodyFont', 'headingFont', 'headingAlignHorizontal', 'headingAlignVertical',
  'headingMarginAfter', 'headingFontScale', 'headingDividerLevels',
] as const satisfies readonly (keyof PublicationTypography)[]

const DIVIDER_KEYS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const

function parseFontChoice(raw: unknown): PublicationTypography['headingFont'] | null {
  const preset = readExactRecord(raw, ['kind'])
  if (preset.ok) {
    const { kind } = preset.values
    return kind === 'mincho' || kind === 'gothic' || kind === 'same-as-body' ? { kind } : null
  }
  const custom = readExactRecord(raw, ['kind', 'name'])
  if (!custom.ok || custom.values.kind !== 'custom') return null
  const { name } = custom.values
  return typeof name === 'string' && name.length <= MAX_CUSTOM_FONT_LENGTH && name.trim().length > 0
    ? { kind: 'custom', name }
    : null
}

/** 表示設定の写しは、全階層で決めた data property だけを受け取る。 */
export function parsePublicationTypography(raw: unknown): PublicationTypography | null {
  const record = readExactRecord(raw, TYPOGRAPHY_KEYS)
  if (!record.ok) return null
  const { values } = record
  const bodyFont = parseFontChoice(values.bodyFont)
  const headingFont = parseFontChoice(values.headingFont)
  if (!bodyFont || bodyFont.kind === 'same-as-body' || !headingFont) return null

  const dividers = readExactRecord(values.headingDividerLevels, DIVIDER_KEYS)
  if (!dividers.ok) return null
  const margin = values.headingMarginAfter
  if (typeof margin !== 'number' || !Number.isFinite(margin) ||
      margin < WEB_BOOK_HEADING_MARGIN_AFTER_MIN || margin > WEB_BOOK_HEADING_MARGIN_AFTER_MAX) return null
  try {
    const heading = normalizeWebBookTypographySnapshot({
      headingFont: 'same-as-body',
      headingAlignHorizontal: values.headingAlignHorizontal,
      headingAlignVertical: values.headingAlignVertical,
      headingMarginAfter: margin,
      headingFontScale: values.headingFontScale,
      headingDividerLevels: dividers.values,
    })
    return { ...heading, bodyFont, headingFont }
  } catch {
    return null
  }
}
