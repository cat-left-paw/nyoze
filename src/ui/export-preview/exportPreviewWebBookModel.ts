/**
 * PUBLICATION-EXPORT-PV-4a: 出力の形のタブと Web Book のタブの表示の値（純粋。React・DOM・main に触れない）。
 *
 * - タブの並びと押せない理由（Web Book を作る値が無い文書・Book）。PV-4a2: Book の窓でも、開く要求に Web Book を作る値があれば
 *   押せる。PV-4b: EPUB のタブは、開く要求に EPUB の値があれば（単体の文書・Book とも）押せる。
 * - 右の欄の分類（本文・扉・目次・改ページ・ファイル）の要約と上の要約。扉・目次と改ページの要約は、PDF の要約と同じ関数
 *   （`inspectorSectionSummaries`。Book の窓は Book の要約。PDF だけの奇数ページ起こしは出さない）。
 * - 中央の文（組んでいる間・見せられないとき）。
 */
import type { ExternalExportOptionsScope, ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { inspectorSectionSummaries } from './exportPreviewInspectorModel'
import type {
  ExportPreviewFormat,
  ExportPreviewState,
  ExportPreviewWebBookErrorKind,
  ExportPreviewWebBookState,
} from './exportPreviewProtocol'

export type ExportPreviewFormatTabId = ExportPreviewFormat

export type ExportPreviewFormatTab = { id: ExportPreviewFormatTabId; labelKey: UiTextKey; disabledReasonKey: UiTextKey | null }

/** タブの並びと、押せない理由（純粋）。 */
export function exportPreviewFormatTabs(state: Pick<ExportPreviewState, 'scope' | 'webBook' | 'epub'> | null): ExportPreviewFormatTab[] {
  const webBookReason: UiTextKey | null = state?.scope && state.webBook ? null : 'exportPreview.formatWebBookUnavailable'
  const epubReason: UiTextKey | null = state?.scope && state.epub ? null : 'exportPreview.epubUnavailable'
  return [
    { id: 'pdf', labelKey: 'exportPreview.formatPdf', disabledReasonKey: null },
    { id: 'epub', labelKey: 'exportPreview.formatEpub', disabledReasonKey: epubReason },
    { id: 'webBook', labelKey: 'exportPreview.formatWebBook', disabledReasonKey: webBookReason },
  ]
}

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

export type WebBookInspectorSection = 'body' | 'front' | 'breaks' | 'file'

export const WEB_BOOK_INSPECTOR_SECTIONS: readonly WebBookInspectorSection[] = ['body', 'front', 'breaks', 'file']

const SECTION_LABEL_KEYS: Record<WebBookInspectorSection, UiTextKey> = {
  body: 'exportPreview.sectionBody',
  front: 'exportPreview.sectionFront',
  breaks: 'exportPreview.sectionBreaks',
  file: 'exportPreview.sectionFile',
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

/** 縦中横の値の文（表示設定の写し）。 */
export function webBookAutoTcyText(autoTcy: ExportPreviewWebBookState['autoTcy'], t: Text): string {
  if (!autoTcy.enabled) return t('exportPreview.autoTcyOff')
  return fill(t(autoTcy.numbersOnly ? 'exportPreview.autoTcyOnNumbers' : 'exportPreview.autoTcyOn'), { min: autoTcy.minDigits, max: autoTcy.maxDigits })
}

/**
 * 分類ごとの要約（純粋）。扉・目次と改ページは、PDF の要約と同じ関数（PV-4a2: Book の窓は `scope: 'book'`。Web Book に無い奇数
 * ページ起こしは要約に出さない）。
 */
export function webBookSectionSummaries(
  selection: ExternalExportOptionsSelection,
  webBook: ExportPreviewWebBookState,
  t: Text,
  scope: ExternalExportOptionsScope = 'document',
) {
  const pdfSummaries = inspectorSectionSummaries({ ...selection, pdfOddPageStart: false }, scope, '', t, null)
  const summaryOf = (section: 'front' | 'breaks') => pdfSummaries.find((entry) => entry.section === section)?.summary ?? ''
  return WEB_BOOK_INSPECTOR_SECTIONS.map((section) => ({
    section,
    label: t(SECTION_LABEL_KEYS[section]),
    summary: section === 'body'
      ? webBookAutoTcyText(webBook.autoTcy, t)
      : section === 'file'
        ? t(selection.webBookOutputProfile === 'package' ? 'export.webBookOutputProfilePackage' : 'export.webBookOutputProfileSingleHtml')
        : summaryOf(section),
  }))
}

/** 上の要約（「Web Book・縦書き・1 ファイル」）と吹き出しの見出し。 */
export function webBookOverview(selection: ExternalExportOptionsSelection, webBook: ExportPreviewWebBookState, t: Text) {
  const direction = t(webBook.writingMode === 'vertical-rl' ? 'documentSettings.writingMode.vertical' : 'documentSettings.writingMode.horizontal')
  const files = t(selection.webBookOutputProfile === 'package' ? 'exportPreview.webBookSummaryPackage' : 'exportPreview.webBookSummarySingleHtml')
  return {
    text: fill(t('exportPreview.webBookSummary'), { direction, files }),
    heading: fill(t('exportPreview.webBookSummaryHeading'), { direction }),
  }
}


const WEB_BOOK_ERROR_KEYS: Record<ExportPreviewWebBookErrorKind, UiTextKey> = {
  'html-too-large': 'exportPreview.webBookErrorHtmlTooLarge',
  'asset-error': 'exportPreview.errorAsset',
  'source-document-unavailable': 'exportPreview.errorSourceDocument',
  // PV-4a2: Book の読めない章（PDF の Book のタブと同じ文）。
  'missing-chapters': 'exportPreview.errorMissingChapters',
  'script-not-unique': 'exportPreview.webBookErrorScript',
  'render-failed': 'exportPreview.webBookErrorRender',
}

/** PV-4a: Web Book のタブの中央の文（組んでいる間・見せられないとき。見せている間は `null`）。 */
export function webBookCenterText(webBook: ExportPreviewState['webBook'], t: (key: UiTextKey) => string): { text: string; error: ExportPreviewWebBookErrorKind | null } | null {
  if (!webBook) return { text: t('exportPreview.formatWebBookUnavailable'), error: null }
  if (webBook.phase === 'error' && webBook.error) return { text: t(WEB_BOOK_ERROR_KEYS[webBook.error]), error: webBook.error }
  if (webBook.phase === 'ready') return null
  return { text: t('exportPreview.webBookBuilding'), error: null }
}

