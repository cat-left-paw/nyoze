/**
 * PUBLICATION-EXPORT-S6a-2b: 書き出しの設定の対話の、PDF の柱・ノンブルの位置・奇数ページ起こしの項目の状態。値の扱いは
 * `pdfFurnitureSelection.ts`（純粋）。プレビュー画面（PV）も、この hook を使い回す（PV-4c から、対話の部品 `PdfFurnitureOptions` は消した。使うのはプレビュー画面だけ）。
 *
 * - 選んだ値は、対話の選択（`ExternalExportOptionsSelection`）へ入る（`onChange`）。この hook は、打っている途中の値を
 *   持たない（どの欄も選ぶだけ）。
 * - 効かない欄（ノンブルを出さないときの位置、柱の位置が「なし」のときの偶数・奇数ページの柱）は無効にし、値は残す。
 * - 柱・ノンブルを置く余白が足りないときの知らせと確定のボタンは、版面の項目（`usePdfLayoutForm`。版面のモデルに
 *   ノンブルの位置と柱を渡す）が持つ。
 * - PV-2b-5: 章の始まりのページの柱（本の形 `value.runningHeadOnChapterStart`、原稿の形 `manuscript.value.…`）。柱を出さない
 *   とき押せない（値は残す）。
 * - PV-2b-1: 原稿の形の柱・ノンブル（`manuscript`）。本の形の 5 項目とは別の値。効く・効かないと柱の効く位置は
 *   `pdfFurnitureSelection.ts`（紙面の CSS と同じ `effectivePagedManuscriptRunningHeadPosition`）。原稿の形では、体裁の
 *   「左右の位置」は効かない（柱はいつも中央）。
 */
import type { PagedFurniture, PagedPageNumberPosition, PagedRunningHeadContent, PagedRunningHeadPosition } from '../../editor-core/export/pagedFurniture'
import {
  effectivePagedManuscriptMargins,
  type PagedManuscriptLineSpacing,
  type PagedManuscriptMargins,
  type PagedPrintForm,
} from '../../editor-core/export/pagedLayout'
import {
  type PagedManuscriptFurniture,
  type PagedManuscriptPageNumberPosition,
  type PagedManuscriptRunningHeadContent,
  type PagedManuscriptRunningHeadPosition,
} from '../../editor-core/export/pagedManuscript'
import type { ExternalExportOptionsScope, ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type {
  PagedFurnitureGapChoice,
  PagedFurnitureSizeChoice,
  PagedFurnitureStyleChoice,
  PagedRunningHeadAlignChoice,
} from '../../editor-core/export/pagedFurnitureStyleChoice'
import {
  isDefaultPdfFurnitureStyle,
  isDefaultPdfManuscriptFurnitureStyle,
  pdfFurnitureFieldsEnabled,
  pdfFurnitureFromSelection,
  pdfFurnitureStyleChoiceFromSelection,
  pdfFurnitureStyleFieldsEnabled,
  pdfManuscriptEffectiveRunningHeadPosition,
  pdfManuscriptFieldsEnabled,
  pdfManuscriptFurnitureFromSelection,
  pdfManuscriptRunningHeadOnChapterStartEnabled,
  pdfRunningHeadOnChapterStartEnabled,
} from '../utils/pdfFurnitureSelection'

type Patch = Partial<ExternalExportOptionsSelection>

export type PdfFurnitureForm = {
  /** 単体の文書か Book か（奇数ページ起こしの説明が変わる）。 */
  scope: ExternalExportOptionsScope
  value: PagedFurniture
  /** PV-2b-5: `runningHeadOnChapterStart` は柱を出すときだけ（`pdfRunningHeadOnChapterStartEnabled`）。 */
  enabled: { pageNumberPosition: boolean; runningHeadContents: boolean; runningHeadOnChapterStart: boolean }
  setPageNumberPosition: (position: PagedPageNumberPosition) => void
  setRunningHeadPosition: (position: PagedRunningHeadPosition) => void
  setRunningHeadEven: (content: PagedRunningHeadContent) => void
  setRunningHeadOdd: (content: PagedRunningHeadContent) => void
  setOddPageStart: (oddPageStart: boolean) => void
  /** PV-2b-5: 本の形の、章の始まりのページの柱。 */
  setRunningHeadOnChapterStart: (on: boolean) => void
  /**
   * PV-2: 柱・ノンブルの体裁（大きさ・本文との間・柱の左右の位置）。操作はプレビューの窓だけ（対話は、既定と違うときに
   * 読むだけの 1 行を出す）。効く・効かないは `pdfFurnitureStyleFieldsEnabled`（紙面の CSS と同じ関数を通る）。
   */
  style: {
    value: PagedFurnitureStyleChoice
    /** PV-2b-1: 原稿の形では、大きさ・本文との間だけを見る。 */
    isDefault: boolean
    enabled: { sizeAndGap: boolean; runningHeadAlign: boolean }
    setSize: (size: PagedFurnitureSizeChoice) => void
    setGap: (gap: PagedFurnitureGapChoice) => void
    setRunningHeadAlign: (align: PagedRunningHeadAlignChoice) => void
  }
  /** PV-2b-1: 印刷の形（原稿の形では、本の形の柱・ノンブルの欄を出さない）。 */
  printForm: PagedPrintForm
  /** PV-2b-1: ノンブルを出すか（対話の読むだけの 1 行に使う）。 */
  pageNumbers: boolean
  /** PV-2b-1: 原稿の形の柱・ノンブル（操作はプレビューの窓だけ）。 */
  manuscript: {
    value: PagedManuscriptFurniture
    /** 対話の読むだけの 1 行に出す、版面の 2 つ（行間と、効く余白。文字の大きさが数字なら標準）。 */
    lineSpacing: PagedManuscriptLineSpacing
    effectiveMargins: PagedManuscriptMargins
    /** 柱の効く位置（地でノンブルが地の中央なら天）。 */
    effectiveRunningHeadPosition: PagedManuscriptRunningHeadPosition
    /** PV-2b-5: `runningHeadOnChapterStart` は柱の効く位置が「なし」でないときだけ。 */
    enabled: { pageNumberPosition: boolean; runningHeadContent: boolean; sizeAndGap: boolean; runningHeadOnChapterStart: boolean }
    /** 柱の「地」を押せるか（値は保つ）。 */
    setPageNumberPosition: (position: PagedManuscriptPageNumberPosition) => void
    setRunningHeadPosition: (position: PagedManuscriptRunningHeadPosition) => void
    setRunningHeadContent: (content: PagedManuscriptRunningHeadContent) => void
    /** PV-2b-5: 原稿の形の、章の始まりのページの柱。 */
    setRunningHeadOnChapterStart: (on: boolean) => void
  }
}

export function usePdfFurnitureForm(input: {
  selection: ExternalExportOptionsSelection
  scope: ExternalExportOptionsScope
  onChange: (patch: Patch) => void
}): PdfFurnitureForm {
  const { selection, onChange } = input
  const manuscriptForm = selection.pdfPrintForm === 'manuscript'
  const manuscriptEnabled = pdfManuscriptFieldsEnabled(selection)
  return {
    scope: input.scope,
    value: pdfFurnitureFromSelection(selection),
    enabled: { ...pdfFurnitureFieldsEnabled(selection), runningHeadOnChapterStart: pdfRunningHeadOnChapterStartEnabled(selection) },
    setPageNumberPosition: (position) => onChange({ pdfPageNumberPosition: position }),
    setRunningHeadPosition: (position) => onChange({ pdfRunningHeadPosition: position }),
    setRunningHeadEven: (content) => onChange({ pdfRunningHeadEven: content }),
    setRunningHeadOdd: (content) => onChange({ pdfRunningHeadOdd: content }),
    setOddPageStart: (oddPageStart) => onChange({ pdfOddPageStart: oddPageStart }),
    setRunningHeadOnChapterStart: (on) => onChange({ pdfRunningHeadOnChapterStart: on }),
    style: {
      value: pdfFurnitureStyleChoiceFromSelection(selection),
      isDefault: manuscriptForm ? isDefaultPdfManuscriptFurnitureStyle(selection) : isDefaultPdfFurnitureStyle(selection),
      // PV-2b-1: 原稿の形では、大きさ・本文との間は原稿の柱・ノンブルで決まり、左右の位置は効かない（柱はいつも中央）。
      enabled: manuscriptForm ? { sizeAndGap: manuscriptEnabled.sizeAndGap, runningHeadAlign: false } : pdfFurnitureStyleFieldsEnabled(selection),
      setSize: (size) => onChange({ pdfFurnitureSize: size }),
      setGap: (gap) => onChange({ pdfFurnitureGap: gap }),
      setRunningHeadAlign: (align) => onChange({ pdfRunningHeadAlign: align }),
    },
    printForm: selection.pdfPrintForm,
    pageNumbers: selection.pdfPageNumbers,
    manuscript: {
      value: pdfManuscriptFurnitureFromSelection(selection),
      lineSpacing: selection.pdfManuscriptLineSpacing,
      effectiveMargins: effectivePagedManuscriptMargins({
        printForm: selection.pdfPrintForm, fontSize: selection.pdfFontSize, manuscriptMargins: selection.pdfManuscriptMargins,
      }),
      effectiveRunningHeadPosition: pdfManuscriptEffectiveRunningHeadPosition(selection),
      enabled: { ...manuscriptEnabled, runningHeadOnChapterStart: pdfManuscriptRunningHeadOnChapterStartEnabled(selection) },
      setPageNumberPosition: (position) => onChange({ pdfManuscriptPageNumberPosition: position }),
      setRunningHeadPosition: (position) => onChange({ pdfManuscriptRunningHeadPosition: position }),
      setRunningHeadContent: (content) => onChange({ pdfManuscriptRunningHeadContent: content }),
      setRunningHeadOnChapterStart: (on) => onChange({ pdfManuscriptRunningHeadOnChapterStart: on }),
    },
  }
}
