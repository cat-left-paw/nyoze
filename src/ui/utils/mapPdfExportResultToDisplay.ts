/**
 * PUBLICATION-EXPORT-S5b: PDF の書き出しの結果を、表示用の値にする。純粋な関数（fs・electron・React に依存しない）。
 * 文言は呼び出し側が `t` で渡す。
 *
 * - 警告（`PublicationPdfWarning`）→ 結果の詳細の対話の「変換の警告」の項目。
 * - XML 1.0 で使えない文字 → 同じ項目（EPUB と同じ形の報告。文言は PDF のもの）。
 * - 書体の検査（`PdfFontSummary`）→ 「書体の検査（情報）」の節の値（警告にしない）。
 * - 失敗の種類 → 進み具合の枠に出す 1 文。版面が紙に収まらない（S6a-2a。main の守り）は、設定の対話と同じ文
 *   （`describePdfLayoutDoesNotFit`。足りない余白の mm）。
 */
import type { PdfFontEntry, PdfSuspiciousMapping } from '../../../electron/pdfPostprocess'
import type { PdfCopyTextMapping } from '../../../electron/pdfToUnicodeFix'
import type { EpubInvalidCharacterReport } from '../../../electron/publicationExportOperation'
import type { PublicationPdfWarning } from '../../../electron/publicationPdfBuild'
import type { PdfExportIpcResult, PdfFontSummary } from '../../../electron/publicationPdfExportOperation'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import type { BookExportConversionWarningDisplayItem } from './mapBookExportWarningsToDisplayItems'
import { EPUB_UNLINKED_LINK_DISPLAY_LIMIT } from './mapEpubExportResultToDisplayItems'
import { describePdfLayoutDoesNotFit } from './pdfLayoutSelection'
import { conversionWarningText } from './conversionWarningText'

type TextGetter = (key: UiTextKey) => string

function fill(template: string, values: Record<string, string | number>): string {
  let text = template
  for (const [key, value] of Object.entries(values)) text = text.split('{' + key + '}').join(String(value))
  return text
}

export function mapPdfWarningsToDisplayItems(
  warnings: readonly PublicationPdfWarning[],
  t: TextGetter,
): BookExportConversionWarningDisplayItem[] {
  const items: BookExportConversionWarningDisplayItem[] = []
  const push = (code: string, message: string, extra: Partial<BookExportConversionWarningDisplayItem> = {}): void => {
    items.push({ source: 'conversion', id: 'pdf-' + items.length + '-' + code, code, message, ...extra })
  }
  for (const entry of warnings) {
    switch (entry.source) {
      case 'document': {
        const warning = entry.warning
        push(warning.code, fill(t('export.pdfWarningUnlinked'), { count: warning.count }))
        for (const link of warning.links.slice(0, EPUB_UNLINKED_LINK_DISPLAY_LIMIT)) {
          push('unlinked-link', fill(t('export.epubWarningUnlinkedItem'), {
            chapter: link.chapterNumber, title: link.chapterTitle, href: link.href,
          }))
        }
        const rest = warning.count - Math.min(warning.links.length, EPUB_UNLINKED_LINK_DISPLAY_LIMIT)
        if (rest > 0) push('unlinked-link', fill(t('export.epubWarningUnlinkedMore'), { count: rest }))
        break
      }
      case 'style':
        push(entry.code, fill(t('export.epubWarningUndefinedStyle'), { ids: entry.styleIds.join(', ') }))
        break
      case 'html':
        push(entry.warning.code, conversionWarningText(entry.warning.message), {
          nodeType: entry.warning.nodeType, markType: entry.warning.markType, directive: entry.warning.directive,
        })
        break
      case 'image':
        push('large-image', fill(t('export.epubWarningLargeImage'), {
          size: (entry.warning.byteLength / (1024 * 1024)).toFixed(1), src: entry.warning.rawSrc,
        }))
        break
      case 'metadata':
        push(entry.code, fill(t('export.pdfWarningInvalidLanguage'), { language: entry.fallback }))
        break
      case 'render':
        if (entry.code === 'readiness-timeout') push(entry.code, t('export.pdfWarningReadinessTimeout'))
        else push(entry.code, fill(t('export.pdfWarningImageDecodeFailed'), { count: entry.count }))
        break
      case 'postprocess':
        push(entry.code, t(entry.code === 'navigation-failed' ? 'export.pdfWarningNavigationFailed' : 'export.pdfWarningToUnicodeFixFailed'))
        break
    }
  }
  return items
}

const INVALID_CHARACTER_KEYS = {
  chapter: 'export.pdfInvalidCharacterChapter',
  'front-title': 'export.pdfInvalidCharacterTitlePage',
  'front-toc': 'export.pdfInvalidCharacterToc',
  metadata: 'export.pdfInvalidCharacterMetadata',
} as const satisfies Record<EpubInvalidCharacterReport['place'], UiTextKey>

export function mapPdfInvalidCharactersToDisplayItems(
  reports: readonly EpubInvalidCharacterReport[],
  t: TextGetter,
): BookExportConversionWarningDisplayItem[] {
  return reports.map((report, index) => ({
    source: 'conversion',
    id: 'pdf-invalid-character-' + index,
    code: report.label,
    message: fill(t(INVALID_CHARACTER_KEYS[report.place]), {
      chapter: report.chapterNumber ?? '',
      title: report.sectionTitle ?? '',
      label: report.label,
      context: report.context,
    }),
  }))
}

/** コピー・検索で別の文字になる字のうち、例として見せる数。 */
export const PDF_SUSPICIOUS_EXAMPLE_LIMIT = 8

/** 書体の検査の表示用の値（結果の詳細の「書体の検査（情報）」の節）。 */
export type PdfFontReportDisplay =
  | {
      kind: 'inspected'
      type3FontCount: number
      /** TOUNICODE1: コピー・検索の文字を直した字の数（直す処理が無かった報告では `null`）。 */
      copyFixedCount: number | null
      /** コピー・検索で別の文字になる字の数（直した後に残ったもの）。 */
      suspiciousCount: number
      /** 「戸→⼾（U+2F3E）」（原稿の字が分かったとき）か「⼗（U+2F17）」の形の例。 */
      suspiciousExamples: readonly string[]
      fonts: readonly Pick<PdfFontEntry, 'name' | 'family' | 'subtype' | 'embedded' | 'count' | 'match'>[]
      absentCustomFontNames: readonly string[]
      unusedFontNames: readonly string[]
    }
  | { kind: 'unavailable'; unusedFontNames: readonly string[] }

/** 表に出せる字か（制御文字・空白は、U+ の形だけを出す）。 */
function isVisibleCharacter(char: string): boolean {
  return !/^[\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}]+$/u.test(char)
}

function describeCopyText(mapping: PdfCopyTextMapping): string {
  const shown = isVisibleCharacter(mapping.char) ? mapping.char : ''
  const source = mapping.source !== null && isVisibleCharacter(mapping.source) ? mapping.source + '→' : ''
  return source + shown + '（' + mapping.label + '）'
}

/** 直す処理が無かった報告（書体の検査だけ）の例。原稿の字は推さない（NFKC で推すと誤る字がある）。 */
function describeSuspicious(mapping: PdfSuspiciousMapping): string {
  return mapping.char + '（' + mapping.label + '）'
}

export function mapPdfFontSummaryToDisplay(summary: PdfFontSummary): PdfFontReportDisplay {
  const { report } = summary
  if (report.kind !== 'inspected') return { kind: 'unavailable', unusedFontNames: [...report.unusedFontNames] }
  return {
    kind: 'inspected',
    type3FontCount: report.type3FontCount,
    copyFixedCount: report.copyText ? report.copyText.fixedCount : null,
    suspiciousCount: report.copyText ? report.copyText.remaining.length : report.suspiciousMappings.length,
    suspiciousExamples: report.copyText
      ? report.copyText.remaining.slice(0, PDF_SUSPICIOUS_EXAMPLE_LIMIT).map(describeCopyText)
      : report.suspiciousMappings.slice(0, PDF_SUSPICIOUS_EXAMPLE_LIMIT).map(describeSuspicious),
    fonts: report.fonts.map(({ name, family, subtype, embedded, count, match }) => ({ name, family, subtype, embedded, count, match })),
    absentCustomFontNames: [...(summary.absentCustomFontNames ?? [])],
    unusedFontNames: [...report.unusedFontNames],
  }
}

/**
 * 組版の失敗・キャンセルなど、詳細の一覧を持たない結果の 1 文（進み具合の枠に出す）。詳細を持つ失敗（画像・文字・
 * 章の欠け）と成功は `null`。
 */
export function describePdfExportFailure(result: PdfExportIpcResult, t: TextGetter): string | null {
  switch (result.kind) {
    case 'pagination-failed':
      return t('export.pdfFailurePagination')
    case 'pagination-stalled':
      return fill(t('export.pdfFailureStalled'), {
        pages: result.pages,
        images: result.pendingImages === null ? t('export.pdfFailureStalledUnknown') : result.pendingImages,
      })
    case 'timeout':
      return fill(t('export.pdfFailureTimeout'), { pages: result.pages })
    case 'print-failed':
      return t('export.pdfFailurePrint')
    case 'internal-error':
      return t('export.pdfFailureInternal')
    case 'canceled':
      return result.stage === 'job' ? t('export.pdfCanceled') : null
    case 'write-failed':
      return fill(t('export.pdfFailureWrite'), { message: result.errorMessage })
    case 'validation-failed':
      return t('export.pdfFailureValidation')
    case 'source-document-unavailable':
      return t('export.pdfFailureSourceUnavailable')
    case 'layout-does-not-fit':
      return describePdfLayoutDoesNotFit(result, t)
    default:
      return null
  }
}
