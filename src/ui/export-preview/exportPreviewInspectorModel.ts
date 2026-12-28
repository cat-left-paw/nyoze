/**
 * PUBLICATION-EXPORT-PV-1c: プレビューの窓の右の欄（設定の欄）の形（純粋。React・DOM に依存しない）。設計 §14。
 *
 * - 6 つの分類（紙面・本文・柱・ノンブル・扉と目次・改ページ）と、分類ごとの項目（`inspectorItems`）。Book でないときは、
 *   作品情報・章の情報・章の間の改ページ・奇数ページ起こしを出さない（今の対話と同じ出し分け。文書情報は出す）。柱と
 *   ノンブルの体裁の 3 項目（大きさ・版面との間・左右の位置）は PV-2 で足す（ここには無い）。
 * - ページの場所（紙面・本文・柱・ノンブル）と分類の対応（ページを押すと、その分類が開く）。
 * - 分類の行の要約（今の値。選択から作る）・判型の絵の大きさ（`PAGED_PAPER_DIMENSIONS_MM` から作る。mm の表を第二に書かない）・
 *   小さなページの図の形（判型・向き・柱とノンブルの位置で変わる）。
 * - 版面が収まらないときに開く分類（ノンブル・柱の余白が足りなければその分類、ほかは本文）。
 * - PV-2b-1: 印刷の形（本・原稿）で項目・要約・小さなページの図が変わる。原稿の形の柱の効く位置・余白の効く値・奇数ページ
 *   起こしの効く値は、紙面の CSS と同じ関数（`pagedManuscript.ts`・`pagedLayout.ts`）を通す。本の形の項目と要約は今と同じ
 *   （印刷の形の項目が「紙面」の一番上に足されるだけ）。
 */
import { effectivePagedRunningHeadAlign } from '../../editor-core/export/pagedFurnitureStyleChoice'
import {
  effectivePagedManuscriptMargins,
  PAGED_PAPER_DIMENSIONS_MM,
  PAGED_PAPER_SIZES,
  pagedManuscriptMarginsSelectable,
  type PagedLayoutResult,
  type PagedComposition,
  type PagedOrientation,
  type PagedPaperSize,
  type PagedPrintForm,
} from '../../editor-core/export/pagedLayout'
import {
  effectivePagedManuscriptRunningHeadPosition,
  effectivePagedPagination,
  pagedManuscriptPosition,
  PAGED_MANUSCRIPT_PAGE_NUMBER_POSITIONS,
  PAGED_MANUSCRIPT_RUNNING_HEAD_POSITIONS,
  type PagedManuscriptPageNumberPosition,
  type PagedManuscriptRunningHeadPosition,
} from '../../editor-core/export/pagedManuscript'
import type { ExternalExportOptionsScope, ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import {
  isDefaultPdfFurnitureStyle,
  isDefaultPdfManuscriptFurnitureStyle,
  pdfFurnitureFromSelection,
  pdfManuscriptFurnitureFromSelection,
  pdfManuscriptPositionKey,
  pdfManuscriptRunningHeadOnChapterStartEnabled,
  pdfRunningHeadOnChapterStartEnabled,
  type PdfFurnitureSelection,
  type PdfManuscriptFurnitureSelection,
} from '../utils/pdfFurnitureSelection'
import type { ExportPreviewPageTarget } from './exportPreviewProtocol'

export type InspectorSection = 'paper' | 'body' | 'running-head' | 'page-number' | 'front' | 'breaks'

export const INSPECTOR_SECTIONS: readonly InspectorSection[] = ['paper', 'body', 'running-head', 'page-number', 'front', 'breaks']
export const SAVED_PRESETS_POPUP_ID = 'export-preview-saved-presets'
export const SAVED_PRESETS_TRIGGER_ID = 'export-preview-saved-presets-trigger'

/** 右の欄の項目（`ExternalExportOptionsSelection` のどの値を変えるか）。 */
export type InspectorItem =
  | 'paperSize'
  | 'orientation'
  | 'composition'
  | 'fontSize'
  | 'rubySize'
  | 'rubyOverhang'
  | 'hanging'
  | 'lineBreak'
  | 'runningHeadPosition'
  | 'runningHeadOdd'
  | 'runningHeadEven'
  /** PV-2b-5: 本の形の、章の始まりのページの柱（偶数・奇数の柱の中身の後、体裁の前）。 */
  | 'runningHeadOnChapterStart'
  | 'pageNumbers'
  | 'pageNumberPosition'
  | 'documentInfo'
  | 'bookInfo'
  | 'titlePage'
  | 'breakAfterInfo'
  | 'tableOfContents'
  | 'chapterInfo'
  | 'roleLabels'
  | 'pageBreak'
  | 'pageBreakBeforeHeading'
  | 'chapterBreak'
  | 'oddPageStart'
  /** LAYOUT1: 2 段組のときだけ（`inspectorItems` の `twoColumns`）。 */
  | 'twoColumnChapterTitle'
  | 'twoColumnHeadingBreak'
  /** PV-2: 「柱」「ノンブル」の分類の最後の、柱・ノンブルの体裁（大きさ・本文との間・柱の左右の位置）。 */
  | 'furnitureSize'
  | 'furnitureGap'
  | 'furnitureAlign'
  /** PV-2b-1: 「紙面」の一番上の印刷の形（本・原稿。どちらの形でも出す）。 */
  | 'printForm'
  /** PV-2b-1: 原稿の形のときだけ出す項目（余白・行間・柱の位置と中身・ノンブルの位置）。 */
  | 'manuscriptMargins'
  | 'manuscriptLineSpacing'
  | 'manuscriptRunningHeadPosition'
  | 'manuscriptRunningHeadContent'
  /** PV-2b-5: 原稿の形の、章の始まりのページの柱（柱の中身の後、体裁の前）。 */
  | 'manuscriptRunningHeadOnChapterStart'
  | 'manuscriptPageNumberPosition'

/** LAYOUT1: 「改ページ」の分類の最後に、2 段組のときだけ「2 段組のとき」の見出しでまとめて出す項目。 */
export const TWO_COLUMN_INSPECTOR_ITEMS: readonly InspectorItem[] = ['twoColumnChapterTitle', 'twoColumnHeadingBreak']

/**
 * PV-2: 柱・ノンブルの体裁の項目（「柱」「ノンブル」の分類の最後に、小さな見出しでまとめて出す）。柱の分類は 3 つ全部、
 * ノンブルの分類は大きさと本文との間だけ（左右の位置は柱の項目）。2 つの分類の大きさ・本文との間は同じ値を操作する。
 */
export const FURNITURE_STYLE_INSPECTOR_ITEMS: readonly InspectorItem[] = ['furnitureSize', 'furnitureGap', 'furnitureAlign']

/**
 * 分類ごとの項目（並びは画面の並び）。Book だけの項目は `scope` で出し分ける。2 段組のときだけの項目は `twoColumns`
 * （版面の計算の結果が 2 段。`pdfLayoutColumns`）で出し分ける（1 段組の間は隠し、値は選択に残す）。
 *
 * PV-2b-1: 印刷の形（`printForm`）。「紙面」の一番上に印刷の形（どちらの形でも）。原稿の形では、「紙面」の向きの下に余白、
 * 「本文」の文字の大きさの下に行間、「柱」は位置・中身・大きさ・本文との間（偶数・奇数の中身と左右の位置は出さない）、
 * 「ノンブル」は出すか・位置（原稿の 4 つ）・大きさ・本文との間。奇数ページ起こしは出したまま、押せない
 * （`inspectorItemEnabled`）。
 *
 * PV-2b-5: 「柱」に、柱の中身の後・体裁の前で、章の始まりのページの柱（本の形・原稿の形で別の項目。値も別）。
 */
export function inspectorItems(
  section: InspectorSection,
  scope: ExternalExportOptionsScope,
  twoColumns = false,
  printForm: PagedPrintForm = 'book',
): readonly InspectorItem[] {
  const book = scope === 'book'
  const manuscript = printForm === 'manuscript'
  switch (section) {
    case 'paper':
      return manuscript ? ['printForm', 'paperSize', 'orientation', 'manuscriptMargins'] : ['printForm', 'paperSize', 'orientation']
    case 'body':
      return manuscript
        ? ['composition', 'fontSize', 'manuscriptLineSpacing', 'rubySize', 'rubyOverhang', 'hanging', 'lineBreak']
        : ['composition', 'fontSize', 'rubySize', 'rubyOverhang', 'hanging', 'lineBreak']
    case 'running-head':
      return manuscript
        ? ['manuscriptRunningHeadPosition', 'manuscriptRunningHeadContent', 'manuscriptRunningHeadOnChapterStart', 'furnitureSize', 'furnitureGap']
        : ['runningHeadPosition', 'runningHeadOdd', 'runningHeadEven', 'runningHeadOnChapterStart', 'furnitureSize', 'furnitureGap', 'furnitureAlign']
    case 'page-number':
      return manuscript
        ? ['pageNumbers', 'manuscriptPageNumberPosition', 'furnitureSize', 'furnitureGap']
        : ['pageNumbers', 'pageNumberPosition', 'furnitureSize', 'furnitureGap']
    case 'front':
      return book
        ? ['bookInfo', 'titlePage', 'breakAfterInfo', 'tableOfContents', 'chapterInfo', 'roleLabels']
        : ['documentInfo', 'titlePage', 'breakAfterInfo', 'tableOfContents', 'roleLabels']
    case 'breaks':
      return [
        ...(book ? ['pageBreak', 'pageBreakBeforeHeading', 'chapterBreak', 'oddPageStart'] as const : ['pageBreak', 'pageBreakBeforeHeading'] as const),
        ...(twoColumns ? TWO_COLUMN_INSPECTOR_ITEMS : []),
      ]
  }
}

/** 説明（ⓘ）を持つ項目。 */
export const INSPECTOR_INFO_ITEMS: readonly InspectorItem[] = [
  'composition', 'fontSize', 'rubyOverhang', 'hanging', 'lineBreak', 'twoColumnChapterTitle', 'twoColumnHeadingBreak',
  'furnitureSize', 'furnitureGap', 'furnitureAlign', 'printForm', 'manuscriptMargins', 'manuscriptLineSpacing',
  'runningHeadOnChapterStart', 'manuscriptRunningHeadOnChapterStart',
]

/**
 * PV-2b-1: 印刷の形で押せなくなる項目（値は保つ）。余白は原稿の形で文字の大きさが自動のときだけ（版面のモデルと同じ
 * `pagedManuscriptMarginsSelectable`）、奇数ページ起こしは本の形のときだけ（改ページの効く値 `effectivePagedPagination`）。
 * ほかの項目の押せる・押せないは、今までどおり各 hook（`usePdfLayoutForm`・`usePdfFurnitureForm`）が決める。
 *
 * PV-2b-5: 章の始まりのページの柱は、柱を出すときだけ押せる（本の形は `hasRunningHead`、原稿の形は柱の効く位置が「なし」で
 * ないとき。紙面の CSS と同じ関数。値は保つ）。
 */
export function inspectorItemEnabled(
  item: InspectorItem,
  selection: Pick<ExternalExportOptionsSelection, 'pdfPrintForm' | 'pdfFontSize'> & InspectorRunningHeadSelection,
): boolean {
  if (item === 'manuscriptMargins') return pagedManuscriptMarginsSelectable({ printForm: selection.pdfPrintForm, fontSize: selection.pdfFontSize })
  if (item === 'oddPageStart') return effectivePagedPagination({ printForm: selection.pdfPrintForm, oddPageStart: true }).oddPageStart
  if (item === 'runningHeadOnChapterStart') return pdfRunningHeadOnChapterStartEnabled(selection)
  if (item === 'manuscriptRunningHeadOnChapterStart') return pdfManuscriptRunningHeadOnChapterStartEnabled(selection)
  return true
}

/** PV-2b-5: 章の始まりのページの柱が押せるかを決める選択の項目（本の形・原稿の形の柱・ノンブル）。 */
type InspectorRunningHeadSelection = PdfFurnitureSelection & PdfManuscriptFurnitureSelection

/** ノンブルが使っている位置を柱の欄で押せないようにする。 */
export function manuscriptRunningHeadPositionEnabled(
  position: PagedManuscriptRunningHeadPosition,
  selection: Pick<ExternalExportOptionsSelection, 'pdfManuscriptPageNumberPosition' | 'pdfPageNumbers'>,
): boolean {
  return effectivePagedManuscriptRunningHeadPosition({
    runningHeadPosition: position,
    pageNumberPosition: selection.pdfManuscriptPageNumberPosition,
  }, selection.pdfPageNumbers) === position
}

/** 柱が実際に使っている位置をノンブルの欄で押せないようにする。 */
export function manuscriptPageNumberPositionEnabled(
  position: PagedManuscriptPageNumberPosition,
  selection: Pick<ExternalExportOptionsSelection, 'pdfManuscriptPageNumberPosition' | 'pdfManuscriptRunningHeadPosition' | 'pdfPageNumbers'>,
): boolean {
  const head = pagedManuscriptPosition(effectivePagedManuscriptRunningHeadPosition({
    runningHeadPosition: selection.pdfManuscriptRunningHeadPosition,
    pageNumberPosition: selection.pdfManuscriptPageNumberPosition,
  }, selection.pdfPageNumbers))
  const number = pagedManuscriptPosition(position)
  return head?.margin !== number.margin || head.column !== number.column
}

/**
 * PV-2b-1: 印刷の形を変えたときに、プレビューの表示を 1 ページにするか（本 → 原稿のときだけ。今の表示の切り替えと同じ経路で
 * 1 回だけ送り、その後の見開きの選択は自由）。
 */
export function viewModeAfterPrintFormChange(previous: PagedPrintForm, next: PagedPrintForm): 'single' | null {
  return previous !== 'manuscript' && next === 'manuscript' ? 'single' : null
}

/** ページの場所 → 開く分類（同じ名前）。 */
export function sectionOfPageTarget(target: ExportPreviewPageTarget): InspectorSection {
  return target
}

/** 分類 → ページの場所（ページの場所の分類でなければ `null`。ページの上で目立たせる場所）。 */
export function pageTargetOfSection(section: InspectorSection | null): ExportPreviewPageTarget | null {
  return section === 'paper' || section === 'body' || section === 'running-head' || section === 'page-number' ? section : null
}

export const INSPECTOR_SECTION_LABEL_KEYS: Record<InspectorSection, UiTextKey> = {
  paper: 'exportPreview.sectionPaper',
  body: 'exportPreview.sectionBody',
  'running-head': 'exportPreview.sectionRunningHead',
  'page-number': 'exportPreview.sectionPageNumber',
  front: 'exportPreview.sectionFront',
  breaks: 'exportPreview.sectionBreaks',
}

export const PAPER_SIZE_SHORT_LABEL_KEYS: Record<PagedPaperSize, UiTextKey> = {
  A6: 'exportPreview.paperA6',
  shinsho: 'exportPreview.paperShinsho',
  B6: 'exportPreview.paperB6',
  shiroku: 'exportPreview.paperShiroku',
  A5: 'exportPreview.paperA5',
  B5: 'exportPreview.paperB5',
  A4: 'exportPreview.paperA4',
}

// ─── 判型の絵・小さなページの図 ───────────────────────────────────────────────────────

/** 判型の絵の縮尺（px / mm。A4 で 32 × 45 px）。 */
export const PAPER_PICTURE_SCALE = 0.15

/** 判型の絵の大きさ（px。実際の縦横の比。`PAGED_PAPER_DIMENSIONS_MM` の縦長の値から作る）。 */
export function paperPictureSize(paperSize: PagedPaperSize, orientation: PagedOrientation = 'portrait'): { width: number; height: number } {
  const { widthMm, heightMm } = PAGED_PAPER_DIMENSIONS_MM[paperSize]
  const width = Math.round(widthMm * PAPER_PICTURE_SCALE)
  const height = Math.round(heightMm * PAPER_PICTURE_SCALE)
  return orientation === 'landscape' ? { width: height, height: width } : { width, height }
}

/** 判型の絵の並び（`PAGED_PAPER_SIZES` の順）。 */
export function paperPictures(orientation: PagedOrientation = 'portrait'): readonly { paperSize: PagedPaperSize; width: number; height: number }[] {
  return PAGED_PAPER_SIZES.map((paperSize) => ({ paperSize, ...paperPictureSize(paperSize, orientation) }))
}

export type MiniRect = { left: number; top: number; width: number; height: number }

/** 小さなページの図（右の欄の上）の形（px）。紙の向きと比で大きさが変わり、柱・ノンブルの位置で印の場所が変わる。 */
export type MiniPageGeometry = { width: number; height: number; head: MiniRect | null; body: MiniRect; pageNumber: MiniRect | null }

/** 小さなページの図の大きさの上限（縦長で 62 × 88 px。決定案の図と同じ）。 */
export const MINI_PAGE_BOX = { width: 62, height: 88 }

/** PV-2b-1: 原稿の形の小さなページの図に使う値（省くと本の形）。 */
type MiniPageManuscriptSelection = Partial<Pick<
  ExternalExportOptionsSelection,
  'pdfPrintForm' | 'pdfManuscriptPageNumberPosition' | 'pdfManuscriptRunningHeadPosition' | 'pdfManuscriptRunningHeadContent'
>>

export function miniPageGeometry(
  selection: Pick<ExternalExportOptionsSelection, 'pdfPaperSize' | 'pdfOrientation' | 'pdfRunningHeadPosition' | 'pdfPageNumbers' | 'pdfPageNumberPosition'>
    & MiniPageManuscriptSelection,
): MiniPageGeometry {
  const { widthMm, heightMm } = PAGED_PAPER_DIMENSIONS_MM[selection.pdfPaperSize]
  const [w, h] = selection.pdfOrientation === 'landscape' ? [heightMm, widthMm] : [widthMm, heightMm]
  const box = selection.pdfOrientation === 'landscape' ? { width: MINI_PAGE_BOX.height, height: MINI_PAGE_BOX.width } : MINI_PAGE_BOX
  const scale = Math.min(box.width / w, box.height / h)
  const width = Math.round(w * scale)
  const height = Math.round(h * scale)
  if (selection.pdfPrintForm === 'manuscript') return manuscriptMiniPageGeometry(selection, width, height)
  const headPosition = selection.pdfRunningHeadPosition
  const numberPosition = selection.pdfPageNumbers ? selection.pdfPageNumberPosition : null
  const margin = { top: 15, bottom: 15, side: 7 }
  const foreEdgeHead = headPosition === 'fore-edge'
  const body: MiniRect = {
    left: foreEdgeHead ? 12 : margin.side,
    top: margin.top,
    width: Math.max(8, width - (foreEdgeHead ? 12 : margin.side) - margin.side),
    height: Math.max(8, height - margin.top - margin.bottom),
  }
  const head: MiniRect | null = headPosition === 'none' ? null
    : headPosition === 'fore-edge' ? { left: 4, top: margin.top, width: 4, height: Math.min(22, body.height) }
      : { left: numberPosition === 'top-fore-edge' && headPosition === 'top' ? 16 : 6, top: headPosition === 'top' ? 5 : height - 10, width: 20, height: 5 }
  const pageNumber: MiniRect | null = numberPosition === null ? null
    : numberPosition === 'bottom-center' ? { left: Math.round(width / 2 - 4), top: height - 10, width: 8, height: 5 }
      : numberPosition === 'bottom-fore-edge'
        ? { left: headPosition === 'bottom' ? 28 : 5, top: height - 10, width: 8, height: 5 }
        : { left: 5, top: 5, width: 8, height: 5 }
  return { width, height, head, body, pageNumber }
}

/**
 * PV-2b-1: 原稿の形の小さなページの図。左右の余白が同じで、柱は中央（効く位置）、ノンブルは原稿の 4 つの位置（どのページも
 * 同じ）。
 */
function manuscriptMiniPageGeometry(selection: MiniPageManuscriptSelection & Pick<ExternalExportOptionsSelection, 'pdfPageNumbers'>, width: number, height: number): MiniPageGeometry {
  const margin = { top: 15, bottom: 15, side: 7 }
  const body: MiniRect = { left: margin.side, top: margin.top, width: Math.max(8, width - 2 * margin.side), height: Math.max(8, height - margin.top - margin.bottom) }
  const headPosition = effectivePagedManuscriptRunningHeadPosition({
    runningHeadPosition: selection.pdfManuscriptRunningHeadPosition ?? 'none',
    pageNumberPosition: selection.pdfManuscriptPageNumberPosition ?? 'bottom-center',
  }, selection.pdfPageNumbers)
  const headSlot = pagedManuscriptPosition(headPosition)
  const numberSlot = selection.pdfPageNumbers ? pagedManuscriptPosition(selection.pdfManuscriptPageNumberPosition ?? 'bottom-center') : null
  const head = headSlot && manuscriptMark(headSlot, width, height, headSlot.column === 'center' ? 20 : 16, 5, 5, 5, 5)
  const pageNumber = numberSlot && manuscriptMark(numberSlot, width, height, 8, 5, 5, 5, 5)
  return { width, height, head, body, pageNumber }
}

function manuscriptMark(
  slot: NonNullable<ReturnType<typeof pagedManuscriptPosition>>,
  pageWidth: number, pageHeight: number, width: number, height: number,
  sideInset: number, topInset: number, bottomInset: number,
): MiniRect {
  const left = slot.column === 'left' ? sideInset : slot.column === 'right' ? pageWidth - sideInset - width : Math.round((pageWidth - width) / 2)
  const top = slot.margin === 'top' ? topInset : pageHeight - bottomInset - height
  return { left, top, width, height }
}

/** 原稿の形のボタンの印（紙 24 × 34）。 */
export const MANUSCRIPT_PAGE_NUMBER_MARKS: Readonly<Record<PagedManuscriptPageNumberPosition, MiniRect>> = Object.fromEntries(
  PAGED_MANUSCRIPT_PAGE_NUMBER_POSITIONS.map((position) => [position, manuscriptMark(pagedManuscriptPosition(position), 24, 34, 6, 3, 3, 3, 4)]),
) as Record<PagedManuscriptPageNumberPosition, MiniRect>

export const MANUSCRIPT_RUNNING_HEAD_MARKS: Readonly<Record<PagedManuscriptRunningHeadPosition, MiniRect | null>> = Object.fromEntries(
  PAGED_MANUSCRIPT_RUNNING_HEAD_POSITIONS.map((position) => {
    const slot = pagedManuscriptPosition(position)
    return [position, slot && manuscriptMark(slot, 24, 34, 10, 3, 3, 3, 4)]
  }),
) as Record<PagedManuscriptRunningHeadPosition, MiniRect | null>

export const HEAD_MARKS: Readonly<Record<ExternalExportOptionsSelection['pdfRunningHeadPosition'], MiniRect | null>> = {
  none: null,
  top: { left: 4, top: 3, width: 10, height: 3 },
  bottom: { left: 4, top: 27, width: 10, height: 3 },
  'fore-edge': { left: 2, top: 8, width: 3, height: 12 },
}

export const NUMBER_MARKS: Readonly<Record<ExternalExportOptionsSelection['pdfPageNumberPosition'], MiniRect>> = {
  'bottom-center': { left: 9, top: 27, width: 6, height: 3 },
  'bottom-fore-edge': { left: 3, top: 27, width: 6, height: 3 },
  'top-fore-edge': { left: 3, top: 3, width: 6, height: 3 },
}

const PORTRAIT_MARK_PAPER = { width: 24, height: 34 }
const LANDSCAPE_MARK_PAPER = { width: 34, height: 24 }
const MARK_PICTURE_BOX = { width: 34, height: 34 }

export function markPictureGeometry(mark: MiniRect | null, orientation: PagedOrientation) {
  if (orientation === 'portrait') return { box: MARK_PICTURE_BOX, paper: PORTRAIT_MARK_PAPER, mark }
  const paper = LANDSCAPE_MARK_PAPER
  return {
    box: MARK_PICTURE_BOX,
    paper,
    // 印自身を除いた移動範囲で位置を写し、中央と小口側・天・地の関係を保つ。
    mark: mark && {
      ...mark,
      left: Math.round(mark.left * (paper.width - mark.width) / (PORTRAIT_MARK_PAPER.width - mark.width)),
      top: Math.round(mark.top * (paper.height - mark.height) / (PORTRAIT_MARK_PAPER.height - mark.height)),
    },
  }
}

/**
 * PV-2b-1: 印刷の形の絵。本は見開き（左右 2 ページが綴じ目で接する）、原稿は片面の紙を重ねた形（後ろの紙を少しずらす）。
 * 紙は `sheets`（後ろから順）。絵の大きさは `PRINT_FORM_PICTURE_SIZE`。
 */
export const PRINT_FORM_PICTURE_SIZE = { width: 40, height: 30 }

export function printFormPictureSheets(form: PagedPrintForm, orientation: PagedOrientation = 'portrait'): MiniRect[] {
  if (orientation === 'landscape') {
    return form === 'manuscript'
      ? [{ left: 10, top: 5, width: 25, height: 18 }, { left: 6, top: 7, width: 25, height: 18 }]
      : [{ left: 2, top: 9, width: 18, height: 13 }, { left: 20, top: 9, width: 18, height: 13 }]
  }
  return form === 'manuscript'
    ? [{ left: 15, top: 2, width: 18, height: 25 }, { left: 11, top: 4, width: 18, height: 25 }]
    : [{ left: 2, top: 3, width: 18, height: 25 }, { left: 20, top: 3, width: 18, height: 25 }]
}

// ─── 分類の行の要約 ───────────────────────────────────────────────────────────────────

type Text = (key: UiTextKey) => string

export function inspectorOverview(
  selection: Pick<ExternalExportOptionsSelection, 'pdfPrintForm' | 'pdfPaperSize'>,
  writingMode: 'vertical-rl' | 'horizontal-tb',
  composition: PagedComposition,
  t: Text,
) {
  const form = t(selection.pdfPrintForm === 'book' ? 'exportPreview.summaryBook' : 'exportPreview.summaryManuscript')
  const direction = t(writingMode === 'vertical-rl' ? 'documentSettings.writingMode.vertical' : 'documentSettings.writingMode.horizontal')
  const layout = t(composition.columns === 2 ? 'exportPreview.summaryTwoColumnGrid' : 'exportPreview.summaryGrid')
    .replace('{chars}', String(composition.charsPerLine))
    .replace('{lines}', String(composition.linesPerColumn))
  return {
    text: join([form, t(PAPER_SIZE_SHORT_LABEL_KEYS[selection.pdfPaperSize]), direction, layout], t),
    heading: join([form, direction], t),
  }
}

export function inspectorSectionSummaries(
  selection: ExternalExportOptionsSelection,
  scope: ExternalExportOptionsScope,
  bodySummary: string,
  t: Text,
  twoColumn: { writingMode: 'vertical-rl' | 'horizontal-tb' } | null,
) {
  return INSPECTOR_SECTIONS.map((section) => ({
    section,
    label: t(INSPECTOR_SECTION_LABEL_KEYS[section]),
    summary: sectionSummary(section, selection, scope, bodySummary, t, twoColumn),
  }))
}

const HEAD_POSITION_KEYS = {
  none: 'export.pdfOptionsRunningHeadPositionNone',
  top: 'export.pdfOptionsRunningHeadPositionTop',
  bottom: 'export.pdfOptionsRunningHeadPositionBottom',
  'fore-edge': 'export.pdfOptionsRunningHeadPositionForeEdge',
} as const satisfies Record<ExternalExportOptionsSelection['pdfRunningHeadPosition'], UiTextKey>

const HEAD_CONTENT_KEYS = {
  'book-title': 'export.pdfOptionsRunningHeadContentBookTitle',
  'chapter-title': 'export.pdfOptionsRunningHeadContentChapterTitle',
  none: 'export.pdfOptionsRunningHeadContentNone',
} as const satisfies Record<ExternalExportOptionsSelection['pdfRunningHeadOdd'], UiTextKey>

const NUMBER_POSITION_KEYS = {
  'bottom-center': 'export.pdfOptionsPageNumberPositionBottomCenter',
  'bottom-fore-edge': 'export.pdfOptionsPageNumberPositionBottomForeEdge',
  'top-fore-edge': 'export.pdfOptionsPageNumberPositionTopForeEdge',
} as const satisfies Record<ExternalExportOptionsSelection['pdfPageNumberPosition'], UiTextKey>

const MANUSCRIPT_HEAD_CONTENT_KEYS = {
  'book-title': 'exportPreview.manuscriptRunningHeadBookTitle',
  'chapter-title': 'exportPreview.manuscriptRunningHeadChapterTitle',
} as const satisfies Record<ExternalExportOptionsSelection['pdfManuscriptRunningHeadContent'], UiTextKey>

/**
 * PV-2: 分類の行の要約に足す、既定と違う体裁の語（なければ空）。大きさ・本文との間は、柱かノンブルが出ているときだけ。
 * PV-2b-1: 原稿の形では、左右の位置は効かないので出さない（既定かの判定も大きさ・本文との間だけ）。
 */
function furnitureStyleSummaryWords(
  selection: ExternalExportOptionsSelection,
  section: 'running-head' | 'page-number',
): UiTextKey[] {
  const manuscript = selection.pdfPrintForm === 'manuscript'
  if (manuscript ? isDefaultPdfManuscriptFurnitureStyle(selection) : isDefaultPdfFurnitureStyle(selection)) return []
  const words: UiTextKey[] = []
  if (selection.pdfFurnitureSize === 'small') words.push('exportPreview.summaryFurnitureSizeSmall')
  if (selection.pdfFurnitureSize === 'large') words.push('exportPreview.summaryFurnitureSizeLarge')
  if (selection.pdfFurnitureGap === 'narrow') words.push('exportPreview.summaryFurnitureGapNarrow')
  if (selection.pdfFurnitureGap === 'wide') words.push('exportPreview.summaryFurnitureGapWide')
  // 中央は、実際に効くときだけ（柱が小口・地でノンブルが地の中央のときは、選んでいても効かない）。
  if (!manuscript && section === 'running-head' && selection.pdfRunningHeadAlign === 'center'
    && effectivePagedRunningHeadAlign(pdfFurnitureFromSelection(selection), selection.pdfPageNumbers, 'center') === 'center') {
    words.push('exportPreview.summaryRunningHeadAlignCenter')
  }
  return words
}

/**
 * PV-2: 柱の左右の位置の絵（小さなページ。天の柱の印の位置）。小口寄りは左寄り、中央は真ん中（紙の幅 24px の中で
 * 柱の印は幅 10px）。
 */
export function runningHeadAlignMark(align: ExternalExportOptionsSelection['pdfRunningHeadAlign']): MiniRect {
  return align === 'center' ? { left: 7, top: 3, width: 10, height: 3 } : { left: 4, top: 3, width: 10, height: 3 }
}

// ─── 段の絵（PV-1c 追記 1） ─────────────────────────────────────────────────────────

/** 段の絵の紙の大きさ（区切ったボタンの中。縮小しないで描く）。 */
export const COLUMNS_PICTURE_SIZE = { width: 20, height: 26 }
const COLUMNS_PICTURE_INSET = 3
/** 行の線の間（中心から中心）。 */
const COLUMNS_PICTURE_LINE_PITCH = 3
/** 2 段のまとまりの間。 */
const COLUMNS_PICTURE_COLUMN_GAP = 4

/**
 * 段の絵の行の線（紙の左上からの位置。線の太さは 1px）。1 段と 2 段の違いを、区切りの線 1 本ではなく行の並びで見せる。
 * - 縦書き: 縦の細い線。1 段は上から下まで。2 段は上と下の 2 つのまとまりで、間を空ける。
 * - 横書き: 横の細い線。2 段は左と右の 2 つのまとまり。
 */
export function columnsPictureLines(writingMode: 'vertical-rl' | 'horizontal-tb', columns: 1 | 2): MiniRect[] {
  const { width, height } = COLUMNS_PICTURE_SIZE
  const inset = COLUMNS_PICTURE_INSET
  const lines: MiniRect[] = []
  if (writingMode === 'vertical-rl') {
    const top = inset + 1
    const span = height - 2 * top
    const blocks = columns === 2
      ? [{ top, height: (span - COLUMNS_PICTURE_COLUMN_GAP) / 2 }, { top: top + (span + COLUMNS_PICTURE_COLUMN_GAP) / 2, height: (span - COLUMNS_PICTURE_COLUMN_GAP) / 2 }]
      : [{ top, height: span }]
    for (let x = width - inset - 3; x >= inset + 1; x -= COLUMNS_PICTURE_LINE_PITCH) {
      for (const block of blocks) lines.push({ left: x, top: block.top, width: 1, height: block.height })
    }
    return lines
  }
  const left = inset
  const span = width - 2 * left
  const blocks = columns === 2
    ? [{ left, width: (span - COLUMNS_PICTURE_COLUMN_GAP + 2) / 2 }, { left: left + (span + COLUMNS_PICTURE_COLUMN_GAP - 2) / 2, width: (span - COLUMNS_PICTURE_COLUMN_GAP + 2) / 2 }]
    : [{ left, width: span }]
  for (let y = inset + 2; y <= height - inset - 2; y += COLUMNS_PICTURE_LINE_PITCH) {
    for (const block of blocks) lines.push({ left: block.left, top: y, width: block.width, height: 1 })
  }
  return lines
}

// ─── 2 段組の 2 つの項目の絵（LAYOUT1） ──────────────────────────────────────────────

/** 2 段組の項目の絵。行の細い線（`lines`）と、題・見出しの太い印（`marks`。押したときはアクセントの色）。紙は縦長 24 × 34。 */
export type TwoColumnPicture = { lines: MiniRect[]; marks: MiniRect[] }

export const TWO_COLUMN_PICTURE_SIZE = { width: 24, height: 34 }
const TWO_COLUMN_PICTURE_INSET = 3
const TWO_COLUMN_PICTURE_LINE_PITCH = 3
const TWO_COLUMN_PICTURE_GAP = 4

type TwoColumnBlock = { start: number; length: number }

/**
 * 段のまとまり（縦書きは上段・下段の top と高さ、横書きは左段・右段の left と幅）。行の方向の軸の長さを 2 つに分ける。
 */
function twoColumnBlocks(writingMode: 'vertical-rl' | 'horizontal-tb'): [TwoColumnBlock, TwoColumnBlock] {
  const { width, height } = TWO_COLUMN_PICTURE_SIZE
  const inset = TWO_COLUMN_PICTURE_INSET
  const axis = writingMode === 'vertical-rl' ? height : width
  const length = (axis - 2 * inset - TWO_COLUMN_PICTURE_GAP) / 2
  return [{ start: inset, length }, { start: inset + length + TWO_COLUMN_PICTURE_GAP, length }]
}

/** 行の位置の並び（縦書きは右から左への x、横書きは上から下への y）。 */
function twoColumnLinePositions(writingMode: 'vertical-rl' | 'horizontal-tb'): number[] {
  const { width, height } = TWO_COLUMN_PICTURE_SIZE
  const inset = TWO_COLUMN_PICTURE_INSET
  const positions: number[] = []
  if (writingMode === 'vertical-rl') {
    for (let x = width - inset - 2; x >= inset + 1; x -= TWO_COLUMN_PICTURE_LINE_PITCH) positions.push(x)
  } else {
    for (let y = inset + 1; y <= height - inset - 2; y += TWO_COLUMN_PICTURE_LINE_PITCH) positions.push(y)
  }
  return positions
}

function twoColumnLine(writingMode: 'vertical-rl' | 'horizontal-tb', position: number, block: TwoColumnBlock, thick = false): MiniRect {
  const size = thick ? 2 : 1
  return writingMode === 'vertical-rl'
    ? { left: position - (thick ? 1 : 0), top: block.start, width: size, height: block.length }
    : { left: block.start, top: position, width: block.length, height: size }
}

/**
 * 章の題の置き方の絵。段抜きは、題（太い印）が両方の段にまたがり、その後に 2 つの段の行。上段だけ（横書きは左段だけ）は、
 * 題が 1 つの段の中にあり、その段の続きと次の段に行がある。
 */
export function twoColumnChapterTitlePicture(
  writingMode: 'vertical-rl' | 'horizontal-tb',
  choice: ExternalExportOptionsSelection['pdfTwoColumnChapterTitle'],
): TwoColumnPicture {
  const blocks = twoColumnBlocks(writingMode)
  const positions = twoColumnLinePositions(writingMode)
  const whole: TwoColumnBlock = { start: blocks[0].start, length: blocks[1].start + blocks[1].length - blocks[0].start }
  if (choice === 'span') {
    return {
      marks: [twoColumnLine(writingMode, positions[0], whole, true)],
      lines: positions.slice(2).flatMap((position) => blocks.map((block) => twoColumnLine(writingMode, position, block))),
    }
  }
  return {
    marks: [twoColumnLine(writingMode, positions[0], blocks[0], true)],
    lines: [
      ...positions.slice(2).map((position) => twoColumnLine(writingMode, position, blocks[0])),
      ...positions.map((position) => twoColumnLine(writingMode, position, blocks[1])),
    ],
  }
}

/**
 * 見出しの前の区切りの絵。改ページは、見出し（太い印）がページの頭（最初の段の最初の行）にある。改段は、最初の段の行が
 * 途中で終わり、見出しが次の段の頭にある。
 */
export function twoColumnHeadingBreakPicture(
  writingMode: 'vertical-rl' | 'horizontal-tb',
  choice: ExternalExportOptionsSelection['pdfTwoColumnHeadingBreak'],
): TwoColumnPicture {
  const blocks = twoColumnBlocks(writingMode)
  const positions = twoColumnLinePositions(writingMode)
  if (choice === 'page') {
    return {
      marks: [twoColumnLine(writingMode, positions[0], blocks[0], true)],
      lines: [
        ...positions.slice(2).map((position) => twoColumnLine(writingMode, position, blocks[0])),
        ...positions.map((position) => twoColumnLine(writingMode, position, blocks[1])),
      ],
    }
  }
  const half = Math.ceil(positions.length / 2)
  return {
    marks: [twoColumnLine(writingMode, positions[0], blocks[1], true)],
    lines: [
      ...positions.slice(0, half).map((position) => twoColumnLine(writingMode, position, blocks[0])),
      ...positions.slice(2).map((position) => twoColumnLine(writingMode, position, blocks[1])),
    ],
  }
}

export function runningHeadPositionKey(position: ExternalExportOptionsSelection['pdfRunningHeadPosition']): UiTextKey {
  return HEAD_POSITION_KEYS[position]
}

export function runningHeadContentKey(content: ExternalExportOptionsSelection['pdfRunningHeadOdd']): UiTextKey {
  return HEAD_CONTENT_KEYS[content]
}

export function pageNumberPositionKey(position: ExternalExportOptionsSelection['pdfPageNumberPosition']): UiTextKey {
  return NUMBER_POSITION_KEYS[position]
}

function join(parts: readonly (string | false | null)[], t: Text): string {
  const kept = parts.filter((part): part is string => typeof part === 'string' && part.length > 0)
  return kept.length > 0 ? kept.join(t('exportPreview.summarySeparator')) : t('exportPreview.summaryNone')
}

/**
 * 分類の行の要約（今の値）。本文は `bodySummary`（版面の計算の結果から作った「1 段・31 字 × 25 行・10.75 pt」）を受ける。
 * LAYOUT1: `twoColumn`（版面が 2 段組のときだけ。書字方向つき）を渡すと、改ページの分類に、既定と違う値の 2 段組の
 * 項目だけを短く足す（「題は上段だけ」。「見出しの前」は、改段のとき「見出しの前は改段」に置き換える）。
 * PV-2b-1: 原稿の形では、原稿の形の値を出す（`manuscriptSectionSummary`）。本の形の要約は今と同じ文字列。
 */
export function sectionSummary(
  section: InspectorSection,
  selection: ExternalExportOptionsSelection,
  scope: ExternalExportOptionsScope,
  bodySummary: string,
  t: Text,
  twoColumn: { writingMode: 'vertical-rl' | 'horizontal-tb' } | null = null,
): string {
  if (selection.pdfPrintForm === 'manuscript') {
    const summary = manuscriptSectionSummary(section, selection, bodySummary, t)
    if (summary !== null) return summary
  }
  const book = scope === 'book'
  switch (section) {
    case 'paper':
      return t(PAPER_SIZE_SHORT_LABEL_KEYS[selection.pdfPaperSize]) + t('exportPreview.summarySeparator') +
        t(selection.pdfOrientation === 'landscape' ? 'export.pdfOptionsOrientationLandscape' : 'export.pdfOptionsOrientationPortrait')
    case 'body':
      return bodySummary
    case 'running-head':
      return selection.pdfRunningHeadPosition === 'none'
        ? t('exportPreview.summaryNone')
        : [
          t(HEAD_POSITION_KEYS[selection.pdfRunningHeadPosition]),
          t(HEAD_CONTENT_KEYS[selection.pdfRunningHeadOdd]),
          // PV-2b-5: 既定（出さない）と違い、柱を出すときだけ。
          ...(selection.pdfRunningHeadOnChapterStart && pdfRunningHeadOnChapterStartEnabled(selection)
            ? [t('exportPreview.summaryRunningHeadOnChapterStart')] : []),
          ...furnitureStyleSummaryWords(selection, 'running-head').map((key) => t(key)),
        ].join(t('exportPreview.summarySeparator'))
    case 'page-number':
      return selection.pdfPageNumbers
        ? [t(NUMBER_POSITION_KEYS[selection.pdfPageNumberPosition]), ...furnitureStyleSummaryWords(selection, 'page-number').map((key) => t(key))]
          .join(t('exportPreview.summarySeparator'))
        : t('exportPreview.summaryPageNumbersOff')
    case 'front': {
      const info = book ? selection.includeBookInfo : selection.includeDocumentInfo
      return join([
        info && (selection.documentInfoTitlePage ? t('exportPreview.summaryTitlePage') : t(book ? 'exportPreview.summaryBookInfo' : 'exportPreview.summaryDocumentInfo')),
        selection.includeTableOfContents && t('exportPreview.summaryToc'),
      ], t)
    }
    case 'breaks': {
      const headingBreak = selection.pageBreak && selection.pageBreakBeforeHeading
      const columnBreak = twoColumn !== null && headingBreak && selection.pdfTwoColumnHeadingBreak === 'column'
      return join([
        selection.pageBreak && t('exportPreview.summaryPageBreak'),
        headingBreak && t(columnBreak ? 'exportPreview.summaryHeadingBreakColumn' : 'exportPreview.summaryBreakBeforeHeading'),
        book && selection.insertPageBreakBetweenChapters && t('exportPreview.summaryChapterBreak'),
        book && effectivePagedPagination({ printForm: selection.pdfPrintForm, oddPageStart: selection.pdfOddPageStart }).oddPageStart &&
          t('exportPreview.summaryOddPageStart'),
        twoColumn !== null && selection.pdfTwoColumnChapterTitle === 'first-column' && t(twoColumn.writingMode === 'vertical-rl'
          ? 'exportPreview.summaryTitleFirstColumnVertical'
          : 'exportPreview.summaryTitleFirstColumnHorizontal'),
      ], t)
    }
  }
}

/**
 * PV-2b-1: 原稿の形の要約（紙面・本文・柱・ノンブル）。扉と目次・改ページは本の形と同じ（`null`。改ページの奇数ページ起こしは
 * 効く値で出し分ける）。余白・柱の位置は効く値（紙面の CSS と同じ関数）。
 */
function manuscriptSectionSummary(
  section: InspectorSection,
  selection: ExternalExportOptionsSelection,
  bodySummary: string,
  t: Text,
): string | null {
  const separator = t('exportPreview.summarySeparator')
  switch (section) {
    case 'paper': {
      const narrow = effectivePagedManuscriptMargins({
        printForm: selection.pdfPrintForm, fontSize: selection.pdfFontSize, manuscriptMargins: selection.pdfManuscriptMargins,
      }) === 'narrow'
      return [
        t('exportPreview.summaryManuscript'),
        t(PAPER_SIZE_SHORT_LABEL_KEYS[selection.pdfPaperSize]),
        t(selection.pdfOrientation === 'landscape' ? 'export.pdfOptionsOrientationLandscape' : 'export.pdfOptionsOrientationPortrait'),
        ...(narrow ? [t('exportPreview.summaryManuscriptMarginsNarrow')] : []),
      ].join(separator)
    }
    case 'body':
      return selection.pdfManuscriptLineSpacing === 'wide' ? bodySummary + separator + t('exportPreview.summaryManuscriptLineSpacingWide') : bodySummary
    case 'running-head': {
      const furniture = pdfManuscriptFurnitureFromSelection(selection)
      const position = effectivePagedManuscriptRunningHeadPosition(furniture, selection.pdfPageNumbers)
      return position === 'none'
        ? t('exportPreview.summaryNone')
        : [
          t(pdfManuscriptPositionKey(position)),
          t(MANUSCRIPT_HEAD_CONTENT_KEYS[furniture.runningHeadContent]),
          // PV-2b-5: 既定（出す）と違うときだけ（柱の効く位置が「なし」なら、この行は「なし」だけ）。
          ...(furniture.runningHeadOnChapterStart ? [] : [t('exportPreview.summaryRunningHeadOffChapterStart')]),
          ...furnitureStyleSummaryWords(selection, 'running-head').map((key) => t(key)),
        ].join(separator)
    }
    case 'page-number':
      return selection.pdfPageNumbers
        ? [t(pdfManuscriptPositionKey(selection.pdfManuscriptPageNumberPosition)), ...furnitureStyleSummaryWords(selection, 'page-number').map((key) => t(key))]
          .join(separator)
        : t('exportPreview.summaryPageNumbersOff')
    case 'front':
    case 'breaks':
      return null
  }
}

/** 版面が収まらないときに開く分類（ノンブル・柱を置く余白が足りなければその分類、ほかは本文）。 */
export function sectionOfLayoutFailure(preview: PagedLayoutResult | null): InspectorSection | null {
  if (!preview || preview.kind !== 'layout-does-not-fit') return null
  if (preview.reason === 'page-number') return 'page-number'
  if (preview.reason === 'running-head') return 'running-head'
  return 'body'
}

// ─── 右の欄の開閉の状態（PV-1c 追記 1。`useExportPreviewInspector.ts` が使う純粋な遷移） ──────────────────────

/** 右の欄の開閉の状態（開くたび `id` が変わる）。 */
export type InspectorSession = {
  id: number
  openSection: InspectorSection | null
  visible: boolean
  /** 開いている ⓘ の説明。 */
  info: string | null
  /** 目立たせる枠を消している（分類は開いたまま）。 */
  dismissed: boolean
}

export type InspectorEvent =
  /** 分類を開く（行・小さなページの図・ページの場所を押した。版面が収まらなくなった。`null` で閉じる）。 */
  | { kind: 'open'; section: InspectorSection | null }
  /** 分類の行を押した（開いていれば閉じる）。 */
  | { kind: 'toggle'; section: InspectorSection }
  | { kind: 'visible'; visible: boolean }
  | { kind: 'info'; id: string | null }
  /** ページの外を押した・Esc を押した: 目立たせる枠だけを消す。 */
  | { kind: 'dismiss' }

export function freshInspectorSession(id: number): InspectorSession {
  return { id, openSection: null, visible: true, info: null, dismissed: false }
}

/**
 * 遷移。分類を開くとき（同じ分類をもう一度開いた場合も）は、消していた枠を戻し、右の欄を出す。閉じる・隠す・ⓘ では枠の
 * 状態を変えない。ページの外・Esc は枠だけを消す（分類は開いたまま）。設定の変更・作り直し・ページの移動はこの状態を通らない
 * （枠は戻らない）。
 */
export function reduceInspector(session: InspectorSession, event: InspectorEvent): InspectorSession {
  switch (event.kind) {
    case 'open':
      return event.section
        ? { ...session, openSection: event.section, info: null, visible: true, dismissed: false }
        : { ...session, openSection: null, info: null }
    case 'toggle':
      return session.openSection === event.section
        ? { ...session, openSection: null, info: null }
        : { ...session, openSection: event.section, info: null, dismissed: false }
    case 'visible':
      return { ...session, visible: event.visible, info: null }
    case 'info':
      return { ...session, info: event.id }
    case 'dismiss':
      return { ...session, dismissed: true }
  }
}

/** main へ送るページの場所（右の欄が見えていて、枠を消していない間だけ、開いている分類の場所）。 */
export function inspectorPageTarget(session: InspectorSession): ExportPreviewPageTarget | null {
  return session.visible && !session.dismissed ? pageTargetOfSection(session.openSection) : null
}
