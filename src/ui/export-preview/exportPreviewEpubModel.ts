/**
 * PUBLICATION-EXPORT-PV-4b: EPUB のタブの表示の値（純粋。React・DOM・main に触れない）。
 *
 * - 右の欄の分類（本文・扉・目次・改ページ・表紙）の要約と上の要約。扉・目次と改ページの要約は、PDF の要約と同じ関数
 *   （`inspectorSectionSummaries`。PDF だけの奇数ページ起こしは出さない。Web Book のタブと同じ使い方）。改ページの要約には白紙の
 *   ページの扱いを足す（EPUB だけの項目）。
 * - 左の欄の章の一覧の名前と、表示中の項目。
 * - 上の帯の位置（本全体のページの番号。PV-4b2 追記の直し 2）。
 * - 上の帯の文字の大きさの 1 段の上げ下げ。
 * - 中央の文（組んでいる間・見せられないとき）。
 * - 表紙を選べなかった理由の文言（今の EPUB の対話と同じ文言 `export.epubOptionsCover*`）。
 */
import type { ExternalExportOptionsScope, ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { EpubBodyFont, EpubHeadingFont } from '../../editor-core/export/epubFonts'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { inspectorSectionSummaries } from './exportPreviewInspectorModel'
import {
  EXPORT_PREVIEW_EPUB_FONT_SCALES,
  type ExportPreviewEpubCoverChoiceFailure,
  type ExportPreviewEpubErrorKind,
  type ExportPreviewEpubFontScale,
  type ExportPreviewEpubItem,
  type ExportPreviewEpubState,
  type ExportPreviewState,
} from './exportPreviewProtocol'
import { webBookAutoTcyText } from './exportPreviewWebBookModel'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

export type EpubInspectorSection = 'body' | 'front' | 'breaks' | 'cover'

export const EPUB_INSPECTOR_SECTIONS: readonly EpubInspectorSection[] = ['body', 'front', 'breaks', 'cover']

const SECTION_LABEL_KEYS: Record<EpubInspectorSection, UiTextKey> = {
  body: 'exportPreview.sectionBody',
  front: 'exportPreview.sectionFront',
  breaks: 'exportPreview.sectionBreaks',
  cover: 'exportPreview.sectionCover',
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

/** 表紙を選べなかった理由の文言（今の EPUB の対話の `COVER_FAILURE_KEYS` と同じ対応）。 */
export const EPUB_COVER_FAILURE_KEYS: Record<ExportPreviewEpubCoverChoiceFailure, UiTextKey> = {
  'unsupported-format': 'export.epubOptionsCoverInvalidFormat',
  'too-large': 'export.epubOptionsCoverTooLarge',
  'pixel-limit-exceeded': 'export.epubOptionsCoverPixelLimit',
  'unreadable-header': 'export.epubOptionsCoverUnreadable',
  unreadable: 'export.epubOptionsCoverUnreadable',
}

/** 書体の選択の文言（本文・見出しで共通）。 */
export const EPUB_FONT_LABEL_KEYS: Record<EpubBodyFont | EpubHeadingFont, UiTextKey> = {
  display: 'exportPreview.epubFontDisplay',
  'same-as-body': 'exportPreview.epubFontSameAsBody',
  mincho: 'exportPreview.epubFontMincho',
  gothic: 'exportPreview.epubFontGothic',
}

/** 書体の要約（既定の「表示設定に合わせる」は出さない）。 */
function epubFontSummaries(selection: ExternalExportOptionsSelection, t: Text): string[] {
  return ([
    ['exportPreview.itemEpubBodyFont', selection.epubBodyFont],
    ['exportPreview.itemEpubHeadingFont', selection.epubHeadingFont],
  ] as const).flatMap(([label, font]) => (font === 'display' ? [] : [t(label) + ': ' + t(EPUB_FONT_LABEL_KEYS[font])]))
}

/** 表紙の行の文（「表紙: なし」「表紙: 名前」。今の対話と同じ文言）。 */
export function epubCoverText(cover: ExportPreviewEpubState['cover'], t: Text): string {
  return cover ? fill(t('export.epubOptionsCoverSelected'), { name: cover.fileName }) : t('export.epubOptionsCoverNone')
}

/** 分類ごとの要約（純粋）。扉・目次と改ページは PDF の要約と同じ関数（奇数ページ起こしは出さない）。 */
export function epubSectionSummaries(
  selection: ExternalExportOptionsSelection,
  epub: ExportPreviewEpubState,
  t: Text,
  scope: ExternalExportOptionsScope = 'document',
) {
  const pdfSummaries = inspectorSectionSummaries({ ...selection, pdfOddPageStart: false }, scope, '', t, null)
  const summaryOf = (section: 'front' | 'breaks') => pdfSummaries.find((entry) => entry.section === section)?.summary ?? ''
  const blankPages = t(selection.epubBlankPageMode === 'include' ? 'export.epubOptionsBlankPagesInclude' : 'export.epubOptionsBlankPagesAsBreak')
  return EPUB_INSPECTOR_SECTIONS.map((section) => ({
    section,
    label: t(SECTION_LABEL_KEYS[section]),
    summary: section === 'body'
      ? [webBookAutoTcyText(epub.autoTcy, t), ...epubFontSummaries(selection, t)].join(t('exportPreview.summarySeparator'))
      : section === 'cover'
        ? epubCoverText(epub.cover, t)
        : section === 'breaks'
          ? [summaryOf('breaks'), blankPages].filter((part) => part.length > 0).join(t('exportPreview.summarySeparator'))
          : summaryOf(section),
  }))
}

/** 上の要約（「EPUB・縦書き」）と吹き出しの見出し。 */
export function epubOverview(epub: ExportPreviewEpubState, t: Text) {
  const direction = t(epub.writingMode === 'vertical-rl' ? 'documentSettings.writingMode.vertical' : 'documentSettings.writingMode.horizontal')
  const text = fill(t('exportPreview.epubSummary'), { direction })
  return { text, heading: text }
}

/** 左の欄の項目の名前（表紙・扉・目次・章。題の無い章は「第 n 章」、単体の文書の題の無い本文は「本文」）。 */
export function epubItemLabel(item: ExportPreviewEpubItem, t: Text): string {
  switch (item.kind) {
    case 'cover':
      return t('exportPreview.epubItemCover')
    case 'title':
      return t('exportPreview.epubItemTitle')
    case 'toc':
      return t('exportPreview.epubItemToc')
    case 'chapter':
      if (item.title.length > 0) return item.title
      return item.chapterNumber !== null
        ? fill(t('exportPreview.epubItemChapter'), { number: item.chapterNumber })
        : t('exportPreview.epubItemBody')
  }
}

/**
 * PV-4b2 追記（作者の確認の後の直し 2、12/14）: 上の帯の位置は、本全体のページの番号だけ（「3 / 120」。見出しの名前は出さない。
 * 表紙・扉・目次のページも数える）。ページの表示で数え終えたときだけ（数える前・数え直している間・スクロールの表示は空）。
 */
export function epubPageNumbers(epub: ExportPreviewEpubState | null, t: Text): string {
  const page = epub?.display.kind === 'page' ? epub.location?.bookPage ?? null : null
  return page ? fill(t('exportPreview.epubPageNumbers'), { page: page.index + 1, pages: page.count }) : ''
}

/** 直し 2: 位置の説明（説明（tooltip）と読み上げ）。「{n} / {全部} ページ」（英語は「page {n} of {count}」）。番号が無ければ空。 */
export function epubLocationDescription(epub: ExportPreviewEpubState | null, t: Text): string {
  const page = epub?.display.kind === 'page' ? epub.location?.bookPage ?? null : null
  return page ? fill(t('exportPreview.epubPageLocation'), { page: page.index + 1, pages: page.count }) : ''
}

/** 文字の大きさを 1 段上げる・下げる（端なら `null`）。 */
export function stepEpubFontScale(current: ExportPreviewEpubFontScale, direction: 'smaller' | 'larger'): ExportPreviewEpubFontScale | null {
  const index = EXPORT_PREVIEW_EPUB_FONT_SCALES.indexOf(current)
  const next = direction === 'larger' ? index + 1 : index - 1
  return next >= 0 && next < EXPORT_PREVIEW_EPUB_FONT_SCALES.length ? EXPORT_PREVIEW_EPUB_FONT_SCALES[next] : null
}

/** 前・次のファイルがあるか（左の欄・上の帯の押せる・押せない）。 */
export function epubStepAvailability(epub: ExportPreviewEpubState | null): { previous: boolean; next: boolean } {
  const location = epub?.phase === 'ready' ? epub.location : null
  if (!location) return { previous: false, next: false }
  return { previous: location.file > 0, next: location.file < location.fileCount - 1 }
}

const EPUB_ERROR_KEYS: Record<Exclude<ExportPreviewEpubErrorKind, 'cover-invalid'>, UiTextKey> = {
  'missing-chapters': 'exportPreview.errorMissingChapters',
  'asset-error': 'exportPreview.errorAsset',
  'source-document-unavailable': 'exportPreview.errorSourceDocument',
  'cover-unavailable': 'exportPreview.epubErrorCoverUnavailable',
  'invalid-characters': 'exportPreview.epubErrorInvalidCharacters',
  'internal-error': 'exportPreview.errorInternal',
  'render-failed': 'exportPreview.epubErrorRender',
}

/** PV-4b: EPUB のタブの中央の文（組んでいる間・見せられないとき。見せている間は `null`）。 */
export function epubCenterText(epub: ExportPreviewState['epub'], t: (key: UiTextKey) => string): { text: string; error: ExportPreviewEpubErrorKind | null } | null {
  if (!epub) return { text: t('exportPreview.epubUnavailable'), error: null }
  if (epub.phase === 'error' && epub.error) {
    if (epub.error === 'cover-invalid') {
      // 表紙を使えない: 理由ごとの文（今の対話と同じ）の前に、表紙を選び直す案内を付ける。
      const reason = epub.coverInvalidReason ? t(EPUB_COVER_FAILURE_KEYS[epub.coverInvalidReason]) : ''
      return { text: [t('exportPreview.epubErrorCoverInvalid'), reason].filter((part) => part.length > 0).join(' '), error: 'cover-invalid' }
    }
    return { text: t(EPUB_ERROR_KEYS[epub.error]), error: epub.error }
  }
  if (epub.phase === 'ready') return null
  return { text: t('exportPreview.epubBuilding'), error: null }
}
