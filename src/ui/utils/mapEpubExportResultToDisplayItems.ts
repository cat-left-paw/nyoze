/**
 * PUBLICATION-EXPORT-S4b: EPUB の書き出しの警告・失敗を、結果の詳細の対話（`BookExportResultDetailsModal`）の
 * 表示用の値にする。純粋な関数（fs・electron・React に依存しない）。文言は呼び出し側が `t` で渡す。
 */
import type { EpubInvalidCharacterReport } from '../../../electron/publicationExportOperation'
import type { PublicationEpubWarning } from '../../../electron/publicationEpubBuild'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import type { BookExportConversionWarningDisplayItem } from './mapBookExportWarningsToDisplayItems'
import { conversionWarningText } from './conversionWarningText'

type TextGetter = (key: UiTextKey) => string

/** 外したリンクのうち、結果の表示で見せる件数（残りは「ほか N 件」）。 */
export const EPUB_UNLINKED_LINK_DISPLAY_LIMIT = 5

function fill(template: string, values: Record<string, string | number>): string {
  let text = template
  for (const [key, value] of Object.entries(values)) text = text.split('{' + key + '}').join(String(value))
  return text
}

export function mapEpubWarningsToDisplayItems(
  warnings: readonly PublicationEpubWarning[],
  t: TextGetter,
): BookExportConversionWarningDisplayItem[] {
  const items: BookExportConversionWarningDisplayItem[] = []
  const push = (code: string, message: string, extra: Partial<BookExportConversionWarningDisplayItem> = {}): void => {
    items.push({ source: 'conversion', id: 'epub-' + items.length + '-' + code, code, message, ...extra })
  }
  for (const entry of warnings) {
    if (entry.source === 'epub') {
      const warning = entry.warning
      if (warning.code === 'blank-page-as-page-break') {
        push(warning.code, t('export.epubWarningBlankPage'))
      } else if (warning.code === 'nested-blank-pages-as-page-break') {
        push(warning.code, fill(t('export.epubWarningNestedBlankPages'), { count: warning.count }))
      } else if (warning.code === 'undefined-style') {
        push(warning.code, fill(t('export.epubWarningUndefinedStyle'), { ids: warning.styleIds.join(', ') }))
      } else {
        push(warning.code, fill(t('export.epubWarningUnlinked'), { count: warning.count }))
        for (const link of warning.links.slice(0, EPUB_UNLINKED_LINK_DISPLAY_LIMIT)) {
          push('unlinked-link', fill(t('export.epubWarningUnlinkedItem'), {
            chapter: link.chapterNumber, title: link.chapterTitle, href: link.href,
          }))
        }
        const rest = warning.count - Math.min(warning.links.length, EPUB_UNLINKED_LINK_DISPLAY_LIMIT)
        if (rest > 0) push('unlinked-link', fill(t('export.epubWarningUnlinkedMore'), { count: rest }))
      }
    } else if (entry.source === 'html') {
      const warning = entry.warning
      push(warning.code, conversionWarningText(warning.message), {
        nodeType: warning.nodeType, markType: warning.markType, directive: warning.directive,
      })
    } else if (entry.source === 'image') {
      push('large-image', fill(t('export.epubWarningLargeImage'), {
        size: (entry.warning.byteLength / (1024 * 1024)).toFixed(1), src: entry.warning.rawSrc,
      }))
    } else {
      push(entry.code, fill(t('export.epubWarningInvalidLanguage'), { language: entry.fallback }))
    }
  }
  return items
}

const INVALID_CHARACTER_KEYS = {
  chapter: 'export.epubInvalidCharacterChapter',
  'front-title': 'export.epubInvalidCharacterTitlePage',
  'front-toc': 'export.epubInvalidCharacterToc',
  metadata: 'export.epubInvalidCharacterMetadata',
} as const satisfies Record<EpubInvalidCharacterReport['place'], UiTextKey>

export function mapEpubInvalidCharactersToDisplayItems(
  reports: readonly EpubInvalidCharacterReport[],
  t: TextGetter,
): BookExportConversionWarningDisplayItem[] {
  return reports.map((report, index) => ({
    source: 'conversion',
    id: 'epub-invalid-character-' + index,
    code: report.label,
    message: fill(t(INVALID_CHARACTER_KEYS[report.place]), {
      chapter: report.chapterNumber ?? '',
      title: report.sectionTitle ?? '',
      label: report.label,
      context: report.context,
    }),
  }))
}
