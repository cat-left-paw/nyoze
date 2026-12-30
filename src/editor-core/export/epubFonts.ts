/**
 * SMALL-FIXES2: EPUB の書体の選択（純粋）。
 *
 * 表示設定で登録した書体を使っていると、EPUB には書体を何も書かない（書体の名前を書かない決まり。PUBLICATION-EXPORT-S4d）ので、
 * 読むアプリの既定の書体になる。本文・見出しを、明朝・ゴシックから選べるようにする。既定（`display`）は、表示設定の写しをそのまま
 * 使う（出力は選択を足す前とバイト単位で同じ）。CSS へ書く並びは、今までの `epubGenericFontFamily` の 1 つ。
 */
import type { PublicationTypography } from './publicationTypography'

export const EPUB_BODY_FONTS = ['display', 'mincho', 'gothic'] as const
export const EPUB_HEADING_FONTS = ['display', 'same-as-body', 'mincho', 'gothic'] as const

export type EpubBodyFont = (typeof EPUB_BODY_FONTS)[number]
export type EpubHeadingFont = (typeof EPUB_HEADING_FONTS)[number]

export const DEFAULT_EPUB_BODY_FONT: EpubBodyFont = 'display'
export const DEFAULT_EPUB_HEADING_FONT: EpubHeadingFont = 'display'

export function isEpubBodyFont(value: unknown): value is EpubBodyFont {
  return (EPUB_BODY_FONTS as readonly unknown[]).includes(value)
}

export function isEpubHeadingFont(value: unknown): value is EpubHeadingFont {
  return (EPUB_HEADING_FONTS as readonly unknown[]).includes(value)
}

/** 表示設定の写しへ、EPUB の書体の選択を当てる（どちらも `display`・省略なら同じ object）。 */
export function applyEpubFonts(
  typography: PublicationTypography,
  fonts: { bodyFont?: EpubBodyFont; headingFont?: EpubHeadingFont },
): PublicationTypography {
  const bodyFont = fonts.bodyFont ?? DEFAULT_EPUB_BODY_FONT
  const headingFont = fonts.headingFont ?? DEFAULT_EPUB_HEADING_FONT
  if (bodyFont === 'display' && headingFont === 'display') return typography
  return {
    ...typography,
    ...(bodyFont === 'display' ? {} : { bodyFont: { kind: bodyFont } }),
    ...(headingFont === 'display' ? {} : { headingFont: { kind: headingFont } }),
  }
}
