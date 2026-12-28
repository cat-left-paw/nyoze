import {
  DEFAULT_WEB_BOOK_TYPOGRAPHY_SNAPSHOT,
  resolveWebBookTypographySnapshotFromDisplay,
  WEB_BOOK_HEADING_MARGIN_AFTER_MAX,
  WEB_BOOK_HEADING_MARGIN_AFTER_MIN,
  type WebBookTypographySnapshot,
} from './webBookTypographySnapshot'

export type PublicationFontChoice = { kind: 'mincho' } | { kind: 'gothic' } | { kind: 'custom'; name: string }

export type PublicationTypography = Omit<WebBookTypographySnapshot, 'headingFont'> & {
  bodyFont: PublicationFontChoice
  headingFont: PublicationFontChoice | { kind: 'same-as-body' }
}

export const DEFAULT_PUBLICATION_TYPOGRAPHY: PublicationTypography = {
  ...DEFAULT_WEB_BOOK_TYPOGRAPHY_SNAPSHOT,
  bodyFont: { kind: 'mincho' },
  headingFont: { kind: 'same-as-body' },
}

function fontChoice(value: unknown): PublicationFontChoice | null {
  if (value === 'mincho') return { kind: 'mincho' }
  if (value === 'gothic') return { kind: 'gothic' }
  if (typeof value !== 'string' || !value.startsWith('custom:')) return null
  const name = value.slice('custom:'.length).trim()
  return name ? { kind: 'custom', name } : null
}

/** アプリ全体の表示設定から、単体の文書と Book で共通に使う写しを作る。 */
export function resolvePublicationTypographyFromDisplay(input: {
  docFontPreset?: unknown
  selectedFont?: string | null
  docHeadingFont?: unknown
  displaySettings?: Parameters<typeof resolveWebBookTypographySnapshotFromDisplay>[0]['displaySettings']
}): PublicationTypography {
  const { docFontPreset, selectedFont, docHeadingFont, displaySettings } = input
  const margin = displaySettings?.headingMarginAfter
  const headingMarginAfter = typeof margin === 'number' &&
    margin >= WEB_BOOK_HEADING_MARGIN_AFTER_MIN && margin <= WEB_BOOK_HEADING_MARGIN_AFTER_MAX
    ? margin
    : undefined
  const heading = resolveWebBookTypographySnapshotFromDisplay({
    displaySettings: { ...displaySettings, headingMarginAfter },
  })
  return {
    ...heading,
    bodyFont: fontChoice(docFontPreset) ??
      (docFontPreset === 'ui-linked' && selectedFont?.trim()
        ? { kind: 'custom', name: selectedFont }
        : { kind: 'mincho' }),
    headingFont: fontChoice(docHeadingFont) ?? { kind: 'same-as-body' },
  }
}
