import {
  resolveAutoTcyDigitRange,
  resolveAutoTcyNumbersOnly,
} from '../editor-core/io/autoTcy'
import {
  DEFAULT_DOCUMENT_INFO_TITLE_PAGE_LAYOUT,
  DEFAULT_DOCUMENT_INFO_TITLE_PAGE_WRITING_MODE,
  resolveDocumentInfoTitlePageLayout,
  resolveDocumentInfoTitlePageWritingMode,
  type DocumentInfoTitlePageLayout,
  type DocumentInfoTitlePageWritingMode,
} from '../editor-core/export/htmlExportSemantic'
import {
  DEFAULT_EPUB_BLANK_PAGE_MODE, isEpubBlankPageMode, type EpubBlankPageMode,
} from '../editor-core/export/epubBlankPageMode'
import {
  DEFAULT_EPUB_BODY_FONT,
  DEFAULT_EPUB_HEADING_FONT,
  isEpubBodyFont,
  isEpubHeadingFont,
  type EpubBodyFont,
  type EpubHeadingFont,
} from '../editor-core/export/epubFonts'
import { DEFAULT_WEB_BOOK_OUTPUT_PROFILE, type WebBookOutputProfile } from '../editor-core/export/webBookAssetPlan'
import {
  DEFAULT_PDF_RUBY_OVERHANG,
  isPdfPaperSize,
  isPdfRubyOverhang,
  type PdfPaperSize,
  type PdfRubyOverhang,
} from '../editor-core/export/pagedMediaCss'
import {
  DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING,
  DEFAULT_PAGED_MANUSCRIPT_MARGINS,
  DEFAULT_PAGED_PRINT_FORM,
  DEFAULT_PDF_RUBY_SIZE,
  isPagedFontSizePt,
  isPagedManuscriptLineSpacing,
  isPagedManuscriptMargins,
  isPagedOrientation,
  isPagedPrintForm,
  isPdfRubySize,
  parsePagedComposition,
  type PagedComposition,
  type PagedManuscriptLineSpacing,
  type PagedManuscriptMargins,
  type PagedOrientation,
  type PagedPrintForm,
  type PdfRubySize,
} from '../editor-core/export/pagedLayout'
import {
  DEFAULT_PAGED_FURNITURE,
  isPagedPageNumberPosition,
  isPagedRunningHeadContent,
  isPagedRunningHeadPosition,
  type PagedPageNumberPosition,
  type PagedRunningHeadContent,
  type PagedRunningHeadPosition,
} from '../editor-core/export/pagedFurniture'
import {
  DEFAULT_PAGED_TWO_COLUMN,
  isPagedTwoColumnChapterTitle,
  isPagedTwoColumnHeadingBreak,
  type PagedTwoColumnChapterTitle,
  type PagedTwoColumnHeadingBreak,
} from '../editor-core/export/pagedTwoColumn'
import {
  DEFAULT_PAGED_FURNITURE_GAP_CHOICE,
  DEFAULT_PAGED_FURNITURE_SIZE_CHOICE,
  DEFAULT_PAGED_RUNNING_HEAD_ALIGN_CHOICE,
  isPagedFurnitureGapChoice,
  isPagedFurnitureSizeChoice,
  isPagedRunningHeadAlignChoice,
  type PagedFurnitureGapChoice,
  type PagedFurnitureSizeChoice,
  type PagedRunningHeadAlignChoice,
} from '../editor-core/export/pagedFurnitureStyleChoice'
import {
  DEFAULT_PAGED_MANUSCRIPT_FURNITURE,
  isPagedManuscriptPageNumberPosition,
  isPagedManuscriptRunningHeadContent,
  isPagedManuscriptRunningHeadPosition,
  type PagedManuscriptPageNumberPosition,
  type PagedManuscriptRunningHeadContent,
  type PagedManuscriptRunningHeadPosition,
} from '../editor-core/export/pagedManuscript'
import {
  DEFAULT_PUBLICATION_TYPESETTING,
  isPublicationHangingPunctuation,
  isPublicationLineBreak,
  type PublicationHangingPunctuation,
  type PublicationLineBreak,
} from '../editor-core/export/publicationTypesetting'

/** `'epub'` は PUBLICATION-EXPORT-S4b、`'pdf'` は S5b で足した。 */
export type ExternalExportFormat = 'webBook' | 'leme' | 'denden' | 'aozora' | 'epub' | 'pdf'

export type ExternalExportOptionsScope = 'document' | 'book'

/**
 * active document export と Book 全体 export の両方で共有する options。
 * `pageBreak` / `pageBreakBeforeHeading` / `pageBreakBeforeHeadingMaxLevel` は
 * `ExternalExportOptions`（`src/editor-core/export/externalExportOptions.ts`）
 * にそのまま対応する共通 option。
 * `autoTcy` 系は LeME / でんでん向け UI だけで表示するが、selection / defaults
 * の型としては共通に持ち、他 format の slot へ保存しても無害（変換側が無視する）。
 */
export type CommonExternalExportOptionsSelection = {
  pageBreak: boolean
  pageBreakBeforeHeading: boolean
  pageBreakBeforeHeadingMaxLevel: number
  autoTcy: boolean
  tcyMinDigits: number
  tcyMaxDigits: number
  tcyNumbersOnly: boolean
}

/**
 * `insertPageBreakBetweenChapters` は Book 全体 export 専用、
 * `includeDocumentInfo` は単独文書 export 専用、
 * `includeBookInfo` / `includeChapterInfo` は Book 全体 export 専用。
 * UI は scope / format に応じて表示 field だけを使い、payload に不要 field を混ぜない。
 */
export type ExternalExportOptionsSelection = CommonExternalExportOptionsSelection & {
  /** Web Book only. Stored independently in document.webBook / book.webBook slots. */
  webBookOutputProfile: WebBookOutputProfile
  epubBlankPageMode: EpubBlankPageMode
  /** SMALL-FIXES2: EPUB だけ。本文・見出しの書体（既定は表示設定に合わせる）。 */
  epubBodyFont: EpubBodyFont
  epubHeadingFont: EpubHeadingFont
  insertPageBreakBetweenChapters: boolean
  includeDocumentInfo: boolean
  includeTableOfContents: boolean
  /** HTML系 export 専用。目次に含める見出しの最大レベル (1〜6)。UI 既定 `6`。 */
  tableOfContentsMaxLevel: number
  showRoleLabels: boolean
  includeBookInfo: boolean
  includeChapterInfo: boolean
  /**
   * Web Book 専用。文書情報（Book では作品情報）の後ろで改ページするか。
   * UI 既定 `false`。`document.webBook` / `book.webBook` slot にだけ永続化する。
   */
  breakAfterDocumentInfo: boolean
  /**
   * Web Book 専用（WB-R9）。文書情報（Book では作品情報）を簡易表紙として
   * 表示するか。UI 既定 `false`。ON の間、UI は `breakAfterDocumentInfo` を
   * 必ず ON にする（簡易表紙は常に独立ページ）。
   * `document.webBook` / `book.webBook` slot にだけ永続化する。
   */
  documentInfoTitlePage: boolean
  /**
   * Web Book 専用（WB-R9）。簡易表紙の metadata group の書字方向。
   * UI 既定 `'inherit'`。webBook slot にだけ永続化する。
   */
  documentInfoTitlePageWritingMode: DocumentInfoTitlePageWritingMode
  /**
   * Web Book 専用（WB-R9）。簡易表紙のレイアウト（Tategaki の frontmatter
   * 独立ページと同じ `normal` / `center`）。UI 既定 `'normal'`。
   * webBook slot にだけ永続化する。
   */
  documentInfoTitlePageLayout: DocumentInfoTitlePageLayout
  /**
   * PUBLICATION-EXPORT-S5b: PDF・EPUB の組版の設定。ぶら下げ（既定「なし」）と禁則の強さ（既定「強い」）。
   * `pdf` / `epub` の slot にだけ永続化する。
   */
  publicationHangingPunctuation: PublicationHangingPunctuation
  publicationLineBreak: PublicationLineBreak
  /** PUBLICATION-EXPORT-S5b: PDF だけ。判型（既定 A5。S6a-2a から新書・四六判を足した 7 つ）。`pdf` の slot にだけ永続化する。 */
  pdfPaperSize: PdfPaperSize
  /** PUBLICATION-EXPORT-S6a-2a: PDF だけ。用紙の向き（既定 縦長）。 */
  pdfOrientation: PagedOrientation
  /**
   * PUBLICATION-EXPORT-S6a-2a: PDF だけ。組（段数・1 行の字数・1 段の行数）。`'default'`（既定）は、判型と書字方向の
   * 既定の組（`DEFAULT_PAGED_COMPOSITIONS` の並びの最初）で、書字方向が変われば、それに付いていく。
   */
  pdfComposition: 'default' | PagedComposition
  /** PUBLICATION-EXPORT-S6a-2a: PDF だけ。文字の大きさ（`'auto'`（既定）か pt。0.25pt 単位）。 */
  pdfFontSize: 'auto' | number
  /** PUBLICATION-EXPORT-S6a-2a: PDF だけ。ルビの大きさ（本文に対する比。既定 0.5。表示設定のルビの大きさとは別）。 */
  pdfRubySize: PdfRubySize
  /** PUBLICATION-EXPORT-S5b: PDF だけ。ノンブルを出すか（既定 出す）。 */
  pdfPageNumbers: boolean
  /** PUBLICATION-EXPORT-S6a-2b: PDF だけ。ノンブルの位置（既定 地の中央）。 */
  pdfPageNumberPosition: PagedPageNumberPosition
  /** PUBLICATION-EXPORT-S6a-2b: PDF だけ。柱の位置（既定 なし）。 */
  pdfRunningHeadPosition: PagedRunningHeadPosition
  /** PUBLICATION-EXPORT-S6a-2b: PDF だけ。偶数ページの柱（既定 書名）。 */
  pdfRunningHeadEven: PagedRunningHeadContent
  /** PUBLICATION-EXPORT-S6a-2b: PDF だけ。奇数ページの柱（既定 章の題名）。 */
  pdfRunningHeadOdd: PagedRunningHeadContent
  /**
   * PUBLICATION-EXPORT-PV-2b-5: PDF だけ。本の形で、章の始まりのページ（改ページで始まる見出しのページ）にも柱を出すか（既定
   * 出さない）。原稿の形の値（`pdfManuscriptRunningHeadOnChapterStart`）とは別の値（形を行き来しても残る）。
   */
  pdfRunningHeadOnChapterStart: boolean
  /** PUBLICATION-EXPORT-S6a-2b: PDF だけ。奇数ページ起こし（既定 しない）。 */
  pdfOddPageStart: boolean
  /** PUBLICATION-EXPORT-S5b: PDF だけ。ルビの掛け方（既定「かける」= `'auto'`）。 */
  pdfRubyOverhang: PdfRubyOverhang
  /**
   * PUBLICATION-EXPORT-LAYOUT1: PDF だけ。2 段組のときの章の始まりの題の置き方（既定 段抜き）。1 段組の間は効かない
   * （値は保つ）。
   */
  pdfTwoColumnChapterTitle: PagedTwoColumnChapterTitle
  /** PUBLICATION-EXPORT-LAYOUT1: PDF だけ。2 段組のときの「見出しの前で改ページ」の区切り（既定 改ページ）。 */
  pdfTwoColumnHeadingBreak: PagedTwoColumnHeadingBreak
  /** PUBLICATION-EXPORT-PV-2: PDF だけ。柱・ノンブルの大きさ（既定 標準 = 本文の 8 割）。 */
  pdfFurnitureSize: PagedFurnitureSizeChoice
  /** PUBLICATION-EXPORT-PV-2: PDF だけ。柱・ノンブルと本文の間（既定 標準 = 本文の字 1.5 字）。 */
  pdfFurnitureGap: PagedFurnitureGapChoice
  /** PUBLICATION-EXPORT-PV-2: PDF だけ。天・地の柱の左右の位置（既定 小口寄り）。 */
  pdfRunningHeadAlign: PagedRunningHeadAlignChoice
  /**
   * PUBLICATION-EXPORT-PV-2b-1: PDF だけ。印刷の形（既定 本（見開き））。原稿（片面）は左右の余白が同じで、ノンブル・柱は
   * どのページも同じ位置。本の形の柱・ノンブルの 5 項目と、原稿の形の 3 項目は別の値（形を行き来しても残る）。
   */
  pdfPrintForm: PagedPrintForm
  /** PUBLICATION-EXPORT-PV-2b-1: PDF だけ。原稿の形の行間（既定 標準）。 */
  pdfManuscriptLineSpacing: PagedManuscriptLineSpacing
  /** PUBLICATION-EXPORT-PV-2b-1: PDF だけ。原稿の形の余白（既定 標準。文字の大きさが数字のときは効かない）。 */
  pdfManuscriptMargins: PagedManuscriptMargins
  /** PUBLICATION-EXPORT-PV-2b-1: PDF だけ。原稿の形のノンブルの位置（既定 地の中央）。 */
  pdfManuscriptPageNumberPosition: PagedManuscriptPageNumberPosition
  /** PUBLICATION-EXPORT-PV-2b-1: PDF だけ。原稿の形の柱の位置（既定 なし）。 */
  pdfManuscriptRunningHeadPosition: PagedManuscriptRunningHeadPosition
  /** PUBLICATION-EXPORT-PV-2b-1: PDF だけ。原稿の形の柱の中身（既定 作品名）。 */
  pdfManuscriptRunningHeadContent: PagedManuscriptRunningHeadContent
  /** PUBLICATION-EXPORT-PV-2b-5: PDF だけ。原稿の形で、章の始まりのページにも柱を出すか（既定 出す）。 */
  pdfManuscriptRunningHeadOnChapterStart: boolean
}

/**
 * options 確認 UI 自体の初期選択。`pageBreakBeforeHeadingMaxLevel: 1` は
 * UI 上の既定（H1のみ）で、pure converter 側の後方互換 default `6` とは独立。
 * auto TCY は既定 OFF（Display Settings とは独立）。
 */
export const DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION: ExternalExportOptionsSelection = {
  webBookOutputProfile: DEFAULT_WEB_BOOK_OUTPUT_PROFILE,
  epubBlankPageMode: DEFAULT_EPUB_BLANK_PAGE_MODE,
  epubBodyFont: DEFAULT_EPUB_BODY_FONT,
  epubHeadingFont: DEFAULT_EPUB_HEADING_FONT,
  pageBreak: true,
  pageBreakBeforeHeading: false,
  pageBreakBeforeHeadingMaxLevel: 1,
  autoTcy: false,
  tcyMinDigits: 2,
  tcyMaxDigits: 4,
  tcyNumbersOnly: false,
  insertPageBreakBetweenChapters: true,
  includeDocumentInfo: false,
  includeTableOfContents: false,
  tableOfContentsMaxLevel: 6,
  showRoleLabels: true,
  includeBookInfo: false,
  includeChapterInfo: false,
  breakAfterDocumentInfo: false,
  documentInfoTitlePage: false,
  documentInfoTitlePageWritingMode: DEFAULT_DOCUMENT_INFO_TITLE_PAGE_WRITING_MODE,
  documentInfoTitlePageLayout: DEFAULT_DOCUMENT_INFO_TITLE_PAGE_LAYOUT,
  publicationHangingPunctuation: DEFAULT_PUBLICATION_TYPESETTING.hangingPunctuation,
  publicationLineBreak: DEFAULT_PUBLICATION_TYPESETTING.lineBreak,
  pdfPaperSize: 'A5',
  pdfOrientation: 'portrait',
  pdfComposition: 'default',
  pdfFontSize: 'auto',
  pdfRubySize: DEFAULT_PDF_RUBY_SIZE,
  pdfPageNumbers: true,
  pdfPageNumberPosition: DEFAULT_PAGED_FURNITURE.pageNumberPosition,
  pdfRunningHeadPosition: DEFAULT_PAGED_FURNITURE.runningHeadPosition,
  pdfRunningHeadEven: DEFAULT_PAGED_FURNITURE.runningHeadEven,
  pdfRunningHeadOdd: DEFAULT_PAGED_FURNITURE.runningHeadOdd,
  pdfRunningHeadOnChapterStart: DEFAULT_PAGED_FURNITURE.runningHeadOnChapterStart,
  pdfOddPageStart: DEFAULT_PAGED_FURNITURE.oddPageStart,
  pdfRubyOverhang: DEFAULT_PDF_RUBY_OVERHANG,
  pdfTwoColumnChapterTitle: DEFAULT_PAGED_TWO_COLUMN.chapterTitle,
  pdfTwoColumnHeadingBreak: DEFAULT_PAGED_TWO_COLUMN.headingBreak,
  pdfFurnitureSize: DEFAULT_PAGED_FURNITURE_SIZE_CHOICE,
  pdfFurnitureGap: DEFAULT_PAGED_FURNITURE_GAP_CHOICE,
  pdfRunningHeadAlign: DEFAULT_PAGED_RUNNING_HEAD_ALIGN_CHOICE,
  pdfPrintForm: DEFAULT_PAGED_PRINT_FORM,
  pdfManuscriptLineSpacing: DEFAULT_PAGED_MANUSCRIPT_LINE_SPACING,
  pdfManuscriptMargins: DEFAULT_PAGED_MANUSCRIPT_MARGINS,
  pdfManuscriptPageNumberPosition: DEFAULT_PAGED_MANUSCRIPT_FURNITURE.pageNumberPosition,
  pdfManuscriptRunningHeadPosition: DEFAULT_PAGED_MANUSCRIPT_FURNITURE.runningHeadPosition,
  pdfManuscriptRunningHeadContent: DEFAULT_PAGED_MANUSCRIPT_FURNITURE.runningHeadContent,
  pdfManuscriptRunningHeadOnChapterStart: DEFAULT_PAGED_MANUSCRIPT_FURNITURE.runningHeadOnChapterStart,
}

/** EPUB だけの項目（ほかの形式の枠には保存しない）。 */
const EPUB_ONLY_FIELDS = ['epubBlankPageMode', 'epubBodyFont', 'epubHeadingFont'] as const
/** PDF・EPUB の組版の設定（`pdf` / `epub` の slot にだけ保存する）。 */
const PUBLICATION_TYPESETTING_FIELDS = ['publicationHangingPunctuation', 'publicationLineBreak'] as const
/** PDF だけの項目（`pdf` の slot にだけ保存する）。 */
const PDF_ONLY_FIELDS = [
  'pdfPaperSize', 'pdfOrientation', 'pdfComposition', 'pdfFontSize', 'pdfRubySize', 'pdfPageNumbers', 'pdfRubyOverhang',
  'pdfPageNumberPosition', 'pdfRunningHeadPosition', 'pdfRunningHeadEven', 'pdfRunningHeadOdd', 'pdfRunningHeadOnChapterStart', 'pdfOddPageStart',
  'pdfTwoColumnChapterTitle', 'pdfTwoColumnHeadingBreak', 'pdfFurnitureSize', 'pdfFurnitureGap', 'pdfRunningHeadAlign',
  'pdfPrintForm', 'pdfManuscriptLineSpacing', 'pdfManuscriptMargins', 'pdfManuscriptPageNumberPosition',
  'pdfManuscriptRunningHeadPosition', 'pdfManuscriptRunningHeadContent', 'pdfManuscriptRunningHeadOnChapterStart',
] as const

type SelectionField = keyof ExternalExportOptionsSelection

function omitFields(
  selection: StoredExternalExportOptionsSelection,
  fields: readonly SelectionField[],
): StoredExternalExportOptionsSelection {
  const out: StoredExternalExportOptionsSelection = { ...selection }
  for (const field of fields) delete out[field]
  return out
}

/** `settings.json` の `externalExportOptionsDefaults` に保存する 1 slot 分。 */
export type StoredExternalExportOptionsSelection = Partial<ExternalExportOptionsSelection>

export type ExternalExportOptionsDefaultsFormatStore = Partial<
  Record<ExternalExportFormat, StoredExternalExportOptionsSelection>
>

/** scope × format ごとの保存済み options 確認 UI 初期値。 */
export type ExternalExportOptionsDefaultsStore = {
  document?: ExternalExportOptionsDefaultsFormatStore
  book?: ExternalExportOptionsDefaultsFormatStore
}

const VALID_SCOPES = new Set<ExternalExportOptionsScope>(['document', 'book'])
const VALID_FORMATS = new Set<ExternalExportFormat>(['webBook', 'leme', 'denden', 'aozora', 'epub', 'pdf'])

const HEADING_LEVEL_MIN = 1
const HEADING_LEVEL_MAX = 6

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 自分の data property だけを読む（getter・setter は呼ばずに `undefined`。prototype の値も読まない）。S6a-2a で足した
 * 版面の項目に使う。
 */
function readOwnData(raw: Record<string, unknown>, key: keyof ExternalExportOptionsSelection): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(raw, key)
  return descriptor && 'value' in descriptor ? descriptor.value : undefined
}

function readBoolean(
  raw: Record<string, unknown>,
  key: keyof ExternalExportOptionsSelection,
): boolean | undefined {
  const value = raw[key]
  return typeof value === 'boolean' ? value : undefined
}

/**
 * `pageBreakBeforeHeadingMaxLevel` を options 確認 UI 用に正規化する。
 * 非数値は UI 既定 `1` へ。有限値は round して 1〜6 にクランプする。
 */
export function normalizeExternalExportOptionsHeadingMaxLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION.pageBreakBeforeHeadingMaxLevel
  }
  const rounded = Math.round(value)
  return Math.min(
    Math.max(rounded, HEADING_LEVEL_MIN),
    HEADING_LEVEL_MAX,
  )
}

/**
 * `tableOfContentsMaxLevel` を HTML export 目次用に正規化する。
 * 非数値は UI 既定 `6` へ。有限値は round して 1〜6 にクランプする。
 */
export function normalizeTableOfContentsMaxLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION.tableOfContentsMaxLevel
  }
  const rounded = Math.round(value)
  return Math.min(
    Math.max(rounded, HEADING_LEVEL_MIN),
    HEADING_LEVEL_MAX,
  )
}

/**
 * 部分オブジェクトを既知 field だけ取り出し、欠損は
 * `DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION` で埋める。
 */
export function normalizeExternalExportOptionsSelection(
  raw: unknown,
): ExternalExportOptionsSelection {
  const base = { ...DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION }
  if (!isPlainObject(raw)) return base

  if (isEpubBlankPageMode(raw.epubBlankPageMode)) base.epubBlankPageMode = raw.epubBlankPageMode
  if (isEpubBodyFont(raw.epubBodyFont)) base.epubBodyFont = raw.epubBodyFont
  if (isEpubHeadingFont(raw.epubHeadingFont)) base.epubHeadingFont = raw.epubHeadingFont

  const pageBreak = readBoolean(raw, 'pageBreak')
  if (pageBreak !== undefined) base.pageBreak = pageBreak

  if (raw.webBookOutputProfile === 'package' || raw.webBookOutputProfile === 'singleHtml') {
    base.webBookOutputProfile = raw.webBookOutputProfile
  }

  const pageBreakBeforeHeading = readBoolean(raw, 'pageBreakBeforeHeading')
  if (pageBreakBeforeHeading !== undefined) base.pageBreakBeforeHeading = pageBreakBeforeHeading

  if ('pageBreakBeforeHeadingMaxLevel' in raw) {
    base.pageBreakBeforeHeadingMaxLevel = normalizeExternalExportOptionsHeadingMaxLevel(
      raw.pageBreakBeforeHeadingMaxLevel,
    )
  }

  const autoTcy = readBoolean(raw, 'autoTcy')
  if (autoTcy !== undefined) base.autoTcy = autoTcy

  const tcyNumbersOnly = readBoolean(raw, 'tcyNumbersOnly')
  if (tcyNumbersOnly !== undefined) {
    base.tcyNumbersOnly = resolveAutoTcyNumbersOnly({ numbersOnly: tcyNumbersOnly })
  }

  if ('tcyMinDigits' in raw || 'tcyMaxDigits' in raw) {
    const digitRange = resolveAutoTcyDigitRange({
      minDigits: 'tcyMinDigits' in raw ? raw.tcyMinDigits : base.tcyMinDigits,
      maxDigits: 'tcyMaxDigits' in raw ? raw.tcyMaxDigits : base.tcyMaxDigits,
    })
    base.tcyMinDigits = digitRange.minDigits
    base.tcyMaxDigits = digitRange.maxDigits
  }

  const insertPageBreakBetweenChapters = readBoolean(raw, 'insertPageBreakBetweenChapters')
  if (insertPageBreakBetweenChapters !== undefined) {
    base.insertPageBreakBetweenChapters = insertPageBreakBetweenChapters
  }

  const includeDocumentInfo = readBoolean(raw, 'includeDocumentInfo')
  if (includeDocumentInfo !== undefined) base.includeDocumentInfo = includeDocumentInfo

  const includeTableOfContents = readBoolean(raw, 'includeTableOfContents')
  if (includeTableOfContents !== undefined) base.includeTableOfContents = includeTableOfContents

  if ('tableOfContentsMaxLevel' in raw) {
    base.tableOfContentsMaxLevel = normalizeTableOfContentsMaxLevel(raw.tableOfContentsMaxLevel)
  }

  const showRoleLabels = readBoolean(raw, 'showRoleLabels')
  if (showRoleLabels !== undefined) base.showRoleLabels = showRoleLabels

  const includeBookInfo = readBoolean(raw, 'includeBookInfo')
  if (includeBookInfo !== undefined) base.includeBookInfo = includeBookInfo

  const includeChapterInfo = readBoolean(raw, 'includeChapterInfo')
  if (includeChapterInfo !== undefined) base.includeChapterInfo = includeChapterInfo

  const breakAfterDocumentInfo = readBoolean(raw, 'breakAfterDocumentInfo')
  if (breakAfterDocumentInfo !== undefined) base.breakAfterDocumentInfo = breakAfterDocumentInfo

  const documentInfoTitlePage = readBoolean(raw, 'documentInfoTitlePage')
  if (documentInfoTitlePage !== undefined) base.documentInfoTitlePage = documentInfoTitlePage

  if ('documentInfoTitlePageWritingMode' in raw) {
    base.documentInfoTitlePageWritingMode = resolveDocumentInfoTitlePageWritingMode(
      raw.documentInfoTitlePageWritingMode,
    )
  }

  if ('documentInfoTitlePageLayout' in raw) {
    base.documentInfoTitlePageLayout = resolveDocumentInfoTitlePageLayout(
      raw.documentInfoTitlePageLayout,
    )
  } else if ('documentInfoTitlePagePlacement' in raw) {
    // 開発中 build の settings.json にだけ残り得る旧 temporary key の read-time 互換。
    // 旧 `center` → 新 `center`、旧 `top` / `bottom`（および不正値）→ 新 `normal`。
    // 保存時は normalize 済み selection（新 key のみ）を書くため、旧 key は残らない。
    // export API / Book IPC ではこの旧 key を受理しない。
    base.documentInfoTitlePageLayout =
      raw.documentInfoTitlePagePlacement === 'center' ? 'center' : 'normal'
  }

  // PUBLICATION-EXPORT-S5b: 知らない値は既定に倒す（main の sanitizer も、この関数を通す）。
  if (isPublicationHangingPunctuation(raw.publicationHangingPunctuation)) {
    base.publicationHangingPunctuation = raw.publicationHangingPunctuation
  }
  if (isPublicationLineBreak(raw.publicationLineBreak)) base.publicationLineBreak = raw.publicationLineBreak
  if (isPdfPaperSize(raw.pdfPaperSize)) base.pdfPaperSize = raw.pdfPaperSize
  const pdfPageNumbers = readBoolean(raw, 'pdfPageNumbers')
  if (pdfPageNumbers !== undefined) base.pdfPageNumbers = pdfPageNumbers
  if (isPdfRubyOverhang(raw.pdfRubyOverhang)) base.pdfRubyOverhang = raw.pdfRubyOverhang

  // PUBLICATION-EXPORT-S6a-2a: 版面の項目。検査は版面のモデルの関数（第二の定義を書かない）。組は data property だけを
  // 持つ plain object で key がちょうど 3 つのときだけ受ける（`parsePagedComposition`）。合わない値は、その項目を既定へ戻す。
  const pdfOrientation = readOwnData(raw, 'pdfOrientation')
  if (isPagedOrientation(pdfOrientation)) base.pdfOrientation = pdfOrientation
  const pdfComposition = readOwnData(raw, 'pdfComposition')
  if (pdfComposition === 'default') base.pdfComposition = 'default'
  else {
    const composition = parsePagedComposition(pdfComposition)
    if (composition) base.pdfComposition = composition
  }
  const pdfFontSize = readOwnData(raw, 'pdfFontSize')
  if (pdfFontSize === 'auto' || isPagedFontSizePt(pdfFontSize)) base.pdfFontSize = pdfFontSize
  const pdfRubySize = readOwnData(raw, 'pdfRubySize')
  if (isPdfRubySize(pdfRubySize)) base.pdfRubySize = pdfRubySize

  // PUBLICATION-EXPORT-S6a-2b: 柱・ノンブルの位置・奇数ページ起こし。検査は `pagedFurniture.ts` の関数（第二の定義を
  // 書かない）。data property だけを読み、合わない値は、その項目を既定へ戻す。
  const pdfPageNumberPosition = readOwnData(raw, 'pdfPageNumberPosition')
  if (isPagedPageNumberPosition(pdfPageNumberPosition)) base.pdfPageNumberPosition = pdfPageNumberPosition
  const pdfRunningHeadPosition = readOwnData(raw, 'pdfRunningHeadPosition')
  if (isPagedRunningHeadPosition(pdfRunningHeadPosition)) base.pdfRunningHeadPosition = pdfRunningHeadPosition
  const pdfRunningHeadEven = readOwnData(raw, 'pdfRunningHeadEven')
  if (isPagedRunningHeadContent(pdfRunningHeadEven)) base.pdfRunningHeadEven = pdfRunningHeadEven
  const pdfRunningHeadOdd = readOwnData(raw, 'pdfRunningHeadOdd')
  if (isPagedRunningHeadContent(pdfRunningHeadOdd)) base.pdfRunningHeadOdd = pdfRunningHeadOdd
  // PUBLICATION-EXPORT-PV-2b-5: 章の始まりのページの柱（本の形）。前の設定には無いので既定（出さない）で読む（移し替えはしない）。
  const pdfRunningHeadOnChapterStart = readOwnData(raw, 'pdfRunningHeadOnChapterStart')
  if (typeof pdfRunningHeadOnChapterStart === 'boolean') base.pdfRunningHeadOnChapterStart = pdfRunningHeadOnChapterStart
  const pdfOddPageStart = readOwnData(raw, 'pdfOddPageStart')
  if (typeof pdfOddPageStart === 'boolean') base.pdfOddPageStart = pdfOddPageStart

  // PUBLICATION-EXPORT-LAYOUT1: 2 段組の 2 つ。検査は `pagedTwoColumn.ts` の関数（第二の定義を書かない）。data property
  // だけを読み、合わない値は、その項目を既定へ戻す。
  const pdfTwoColumnChapterTitle = readOwnData(raw, 'pdfTwoColumnChapterTitle')
  if (isPagedTwoColumnChapterTitle(pdfTwoColumnChapterTitle)) base.pdfTwoColumnChapterTitle = pdfTwoColumnChapterTitle
  const pdfTwoColumnHeadingBreak = readOwnData(raw, 'pdfTwoColumnHeadingBreak')
  if (isPagedTwoColumnHeadingBreak(pdfTwoColumnHeadingBreak)) base.pdfTwoColumnHeadingBreak = pdfTwoColumnHeadingBreak

  // PUBLICATION-EXPORT-PV-2: 柱・ノンブルの体裁の 3 つ。検査は `pagedFurnitureStyleChoice.ts` の関数（第二の定義を書かない）。
  // data property だけを読み、合わない値は、その項目を既定へ戻す。
  const pdfFurnitureSize = readOwnData(raw, 'pdfFurnitureSize')
  if (isPagedFurnitureSizeChoice(pdfFurnitureSize)) base.pdfFurnitureSize = pdfFurnitureSize
  const pdfFurnitureGap = readOwnData(raw, 'pdfFurnitureGap')
  if (isPagedFurnitureGapChoice(pdfFurnitureGap)) base.pdfFurnitureGap = pdfFurnitureGap
  const pdfRunningHeadAlign = readOwnData(raw, 'pdfRunningHeadAlign')
  if (isPagedRunningHeadAlignChoice(pdfRunningHeadAlign)) base.pdfRunningHeadAlign = pdfRunningHeadAlign

  // PUBLICATION-EXPORT-PV-2b-1: 印刷の形と原稿の形の 6 つ。検査は `pagedLayout.ts`（版面の 3 つ）と `pagedManuscript.ts`
  // （柱・ノンブルの 3 つ）の関数（第二の定義を書かない）。data property だけを読み、合わない値は、その項目を既定へ戻す。
  const pdfPrintForm = readOwnData(raw, 'pdfPrintForm')
  if (isPagedPrintForm(pdfPrintForm)) base.pdfPrintForm = pdfPrintForm
  const pdfManuscriptLineSpacing = readOwnData(raw, 'pdfManuscriptLineSpacing')
  if (isPagedManuscriptLineSpacing(pdfManuscriptLineSpacing)) base.pdfManuscriptLineSpacing = pdfManuscriptLineSpacing
  const pdfManuscriptMargins = readOwnData(raw, 'pdfManuscriptMargins')
  if (isPagedManuscriptMargins(pdfManuscriptMargins)) base.pdfManuscriptMargins = pdfManuscriptMargins
  const pdfManuscriptPageNumberPosition = readOwnData(raw, 'pdfManuscriptPageNumberPosition')
  if (isPagedManuscriptPageNumberPosition(pdfManuscriptPageNumberPosition)) base.pdfManuscriptPageNumberPosition = pdfManuscriptPageNumberPosition
  const pdfManuscriptRunningHeadPosition = readOwnData(raw, 'pdfManuscriptRunningHeadPosition')
  if (isPagedManuscriptRunningHeadPosition(pdfManuscriptRunningHeadPosition)) base.pdfManuscriptRunningHeadPosition = pdfManuscriptRunningHeadPosition
  const pdfManuscriptRunningHeadContent = readOwnData(raw, 'pdfManuscriptRunningHeadContent')
  if (isPagedManuscriptRunningHeadContent(pdfManuscriptRunningHeadContent)) base.pdfManuscriptRunningHeadContent = pdfManuscriptRunningHeadContent
  // PUBLICATION-EXPORT-PV-2b-5: 章の始まりのページの柱（原稿の形）。前の設定には無いので既定（出す）で読む（移し替えはしない）。
  const pdfManuscriptRunningHeadOnChapterStart = readOwnData(raw, 'pdfManuscriptRunningHeadOnChapterStart')
  if (typeof pdfManuscriptRunningHeadOnChapterStart === 'boolean') base.pdfManuscriptRunningHeadOnChapterStart = pdfManuscriptRunningHeadOnChapterStart

  return base
}

function normalizeFormatStore(raw: unknown): ExternalExportOptionsDefaultsFormatStore | undefined {
  if (!isPlainObject(raw)) return undefined

  const out: ExternalExportOptionsDefaultsFormatStore = {}
  for (const format of VALID_FORMATS) {
    if (!(format in raw)) continue
    if (!isPlainObject(raw[format])) continue
    const normalized = normalizeExternalExportOptionsSelection(raw[format])
    if (format === 'epub') {
      out[format] = omitFields(normalized, PDF_ONLY_FIELDS)
    } else if (format === 'pdf') {
      out[format] = omitFields(normalized, [...EPUB_ONLY_FIELDS, 'webBookOutputProfile'])
    } else {
      out[format] = omitFields(normalized, [...EPUB_ONLY_FIELDS, ...PUBLICATION_TYPESETTING_FIELDS, ...PDF_ONLY_FIELDS])
    }
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * `settings.json` から読んだ `externalExportOptionsDefaults` を正規化する。
 * 不正 scope / format / field は無視する。
 */
export function normalizeExternalExportOptionsDefaults(
  raw: unknown,
): ExternalExportOptionsDefaultsStore {
  if (!isPlainObject(raw)) return {}

  const out: ExternalExportOptionsDefaultsStore = {}
  for (const scope of VALID_SCOPES) {
    if (!(scope in raw)) continue
    const formatStore = normalizeFormatStore(raw[scope])
    if (formatStore) out[scope] = formatStore
  }
  return out
}

/** 未設定 slot は `DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION` を返す。 */
export function getExternalExportOptionsInitialSelection(
  store: ExternalExportOptionsDefaultsStore,
  scope: ExternalExportOptionsScope,
  format: ExternalExportFormat,
): ExternalExportOptionsSelection {
  const stored = store[scope]?.[format]
  if (!stored) return { ...DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION }
  return normalizeExternalExportOptionsSelection(stored)
}

/** 該当 scope + format のみ上書きし、他 slot は保持する。 */
export function setExternalExportOptionsDefault(
  store: ExternalExportOptionsDefaultsStore,
  scope: ExternalExportOptionsScope,
  format: ExternalExportFormat,
  selection: ExternalExportOptionsSelection,
): ExternalExportOptionsDefaultsStore {
  const normalized = normalizeExternalExportOptionsSelection(selection)
  // WB-R7 / WB-R9: breakAfterDocumentInfo と title page 系は webBook・epub の slot にだけ永続化する。
  // EPUB（PUBLICATION-EXPORT-S4b）は Web Book と同じ共通の項目を持つが、出力の形（webBookOutputProfile）は持たない。
  // 表紙の画像は保存しない（選んだ token は、その起動の間だけ renderer が覚える。D14）。
  let stored: StoredExternalExportOptionsSelection = normalized
  if (format === 'epub') {
    const { webBookOutputProfile: _ignoredWebBookOutputProfile, ...withoutOutputProfile } = normalized
    void _ignoredWebBookOutputProfile
    stored = omitFields(withoutOutputProfile, PDF_ONLY_FIELDS)
  } else if (format === 'pdf') {
    // PUBLICATION-EXPORT-S5b: PDF は EPUB と同じ共通の項目と組版の設定、PDF だけの項目を持つ。出力の形と白紙の
    // ページの出し方は持たない。
    stored = omitFields(normalized, ['webBookOutputProfile', ...EPUB_ONLY_FIELDS])
  } else if (format === 'webBook') {
    stored = omitFields(normalized, [...EPUB_ONLY_FIELDS, ...PUBLICATION_TYPESETTING_FIELDS, ...PDF_ONLY_FIELDS])
  } else {
    const {
      breakAfterDocumentInfo: _ignoredBreakAfterDocumentInfo,
      documentInfoTitlePage: _ignoredDocumentInfoTitlePage,
      documentInfoTitlePageWritingMode: _ignoredDocumentInfoTitlePageWritingMode,
      documentInfoTitlePageLayout: _ignoredDocumentInfoTitlePageLayout,
      webBookOutputProfile: _ignoredWebBookOutputProfile,
      ...withoutWebBookOnly
    } = normalized
    void _ignoredBreakAfterDocumentInfo
    void _ignoredDocumentInfoTitlePage
    void _ignoredDocumentInfoTitlePageWritingMode
    void _ignoredDocumentInfoTitlePageLayout
    void _ignoredWebBookOutputProfile
    stored = omitFields(withoutWebBookOnly, [...EPUB_ONLY_FIELDS, ...PUBLICATION_TYPESETTING_FIELDS, ...PDF_ONLY_FIELDS])
  }
  return {
    ...store,
    [scope]: {
      ...store[scope],
      [format]: stored,
    },
  }
}
