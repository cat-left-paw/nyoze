/**
 * PUBLICATION-EXPORT-S6a-2a: 書き出しの設定の対話の、PDF の版面の項目の状態（判型・用紙の向き・組・文字の大きさ・
 * ルビの大きさ）と、計算の結果。値の扱いと計算は `pdfLayoutSelection.ts`（版面のモデルの関数を呼ぶだけ）。
 *
 * - 選んだ値は、対話の選択（`ExternalExportOptionsSelection`）へ入る（`onChange`）。数字の欄に打っている途中の文字
 *   （範囲の外を含む）だけを、ここが持つ。範囲の外の文字がある間と、版面が紙に収まらない間は、確定のボタンを押せない
 *   （`blocked`）。
 * - 対話を開き直したら（`prompt` が変わったら）、打っている途中の文字と「指定する」の印を捨てる。
 * - PV-2b-1: 既定の組の並びは、印刷の形と原稿の形の行間で決まる（`pdfCompositionFormOf`）。印刷の形・行間・余白の操作は
 *   プレビューの窓だけ（対話は読むだけの 1 行）。印刷の形・行間を変えたら、既定の組の並びから選んでいた組は既定に戻す。
 * - PV-2b-2: プリセットで値をまとめて入れたら、打っている途中の文字と「指定する」の印を捨てる（`clearDrafts`）。
 */
import { useCallback, useState } from 'react'
import {
  pagedManuscriptMarginsSelectable,
  type PagedLayoutResult,
  type PagedManuscriptLineSpacing,
  type PagedManuscriptMargins,
  type PagedOrientation,
  type PagedPaperSize,
  type PagedPrintForm,
  type PdfRubySize,
} from '../../editor-core/export/pagedLayout'
import type { ExportWritingMode } from '../../editor-core/export/singleDocumentExportRequest'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import {
  effectivePdfComposition,
  isPdfLayoutConfirmable,
  parsePdfFontSizeDraft,
  parsePdfIntegerDraft,
  PDF_CHARS_PER_LINE_RANGE,
  PDF_COMPOSITION_CUSTOM,
  PDF_LINES_PER_COLUMN_RANGE,
  pdfCompositionChoiceOf,
  pdfCompositionFormOf,
  pdfCompositionFromChoice,
  pdfCompositionPresets,
  pdfManuscriptLineSpacingPatch,
  pdfOrientationPatch,
  pdfPaperSizePatch,
  pdfPrintFormPatch,
  resolvePdfLayoutPreview,
  type PdfCompositionChoice,
  type PdfCompositionPreset,
} from '../utils/pdfLayoutSelection'

type Patch = Partial<ExternalExportOptionsSelection>

/** 数字の欄。 */
export type PdfLayoutDraftField = 'charsPerLine' | 'linesPerColumn' | 'fontSize'

/** 文字の大きさを「指定する」にしたときの、計算の結果が無いときの値（pt）。 */
const FALLBACK_FONT_SIZE_PT = 9

export type PdfLayoutForm = {
  /** 計算に使う書字方向（main と同じ。分からなければ `null`）。 */
  writingMode: ExportWritingMode | null
  /** 計算の結果（書字方向が分からなければ `null`）。 */
  preview: PagedLayoutResult | null
  presets: PdfCompositionPreset[]
  compositionChoice: PdfCompositionChoice
  /** 欄に出す値（打っている途中の文字か、選択の値）。 */
  fieldText: Record<PdfLayoutDraftField, string>
  /** 範囲の外の文字が入っている欄。 */
  invalid: Record<PdfLayoutDraftField, boolean>
  /** 確定のボタンを押せない（計算できない・収まらない・範囲の外の文字がある）。 */
  blocked: boolean
  setPaperSize: (paperSize: PagedPaperSize) => void
  setOrientation: (orientation: PagedOrientation) => void
  chooseComposition: (choice: string) => void
  setColumns: (columns: 1 | 2) => void
  setDraft: (field: PdfLayoutDraftField, text: string) => void
  setFontSizeMode: (mode: 'auto' | 'custom') => void
  setRubySize: (rubySize: PdfRubySize) => void
  /** PV-2b-1: 印刷の形（既定の組の並びから選んでいた組は、新しい形の既定に戻す）。 */
  setPrintForm: (printForm: PagedPrintForm) => void
  /** PV-2b-1: 原稿の形の行間（同上）。 */
  setManuscriptLineSpacing: (lineSpacing: PagedManuscriptLineSpacing) => void
  /** PV-2b-1: 原稿の形の余白。 */
  setManuscriptMargins: (margins: PagedManuscriptMargins) => void
  /** PV-2b-1: 余白を選べるか（原稿の形で、文字の大きさが自動のときだけ。版面のモデルと同じ関数）。 */
  manuscriptMarginsSelectable: boolean
  /**
   * PV-2b-2: 打っている途中の文字と「指定する」の印を捨てる（プリセットを押して値をまとめて入れたとき。値は変えない。
   * 開き直したときと同じ形にする）。
   */
  clearDrafts: () => void
}

type Session = {
  prompt: unknown
  /** 「指定する」を選んだ（数字が既定の組と同じでも「指定する」のまま出す）。 */
  forceCustom: boolean
  drafts: Partial<Record<PdfLayoutDraftField, string>>
}

export function usePdfLayoutForm(input: {
  /** 対話の要求（変わったら、打っている途中の文字を捨てる）。 */
  prompt: unknown
  selection: ExternalExportOptionsSelection
  writingMode: ExportWritingMode | null | undefined
  onChange: (patch: Patch) => void
}): PdfLayoutForm {
  const { prompt, selection, onChange } = input
  const writingMode = input.writingMode === 'vertical-rl' || input.writingMode === 'horizontal-tb' ? input.writingMode : null
  const [session, setSession] = useState<Session>({ prompt, forceCustom: false, drafts: {} })
  // 対話を開き直したら、前の対話の途中の値を捨てる（描画の中で 1 回だけ置き直す）。
  const current: Session = session.prompt === prompt ? session : { prompt, forceCustom: false, drafts: {} }
  if (current !== session) setSession(current)

  const paperSize = selection.pdfPaperSize
  const orientation = selection.pdfOrientation
  // 組の並びの書字方向が分からないときは、縦書きの並びを出す（計算はしない。`blocked`）。
  const listWritingMode: ExportWritingMode = writingMode ?? 'vertical-rl'
  const compositionForm = pdfCompositionFormOf(selection)
  const presets = pdfCompositionPresets(paperSize, listWritingMode, orientation, compositionForm)
  const derivedChoice = pdfCompositionChoiceOf(selection.pdfComposition, paperSize, listWritingMode, orientation, compositionForm)
  const compositionChoice: PdfCompositionChoice = current.forceCustom ? PDF_COMPOSITION_CUSTOM : derivedChoice
  const composition = effectivePdfComposition(selection.pdfComposition, paperSize, listWritingMode, orientation, compositionForm)
  const preview = resolvePdfLayoutPreview(selection, writingMode)

  const fieldText: Record<PdfLayoutDraftField, string> = {
    charsPerLine: current.drafts.charsPerLine ?? String(composition.charsPerLine),
    linesPerColumn: current.drafts.linesPerColumn ?? String(composition.linesPerColumn),
    fontSize: current.drafts.fontSize ?? (selection.pdfFontSize === 'auto' ? '' : String(selection.pdfFontSize)),
  }
  const invalid: Record<PdfLayoutDraftField, boolean> = {
    charsPerLine: compositionChoice === PDF_COMPOSITION_CUSTOM && current.drafts.charsPerLine !== undefined &&
      parsePdfIntegerDraft(current.drafts.charsPerLine, PDF_CHARS_PER_LINE_RANGE) === null,
    linesPerColumn: compositionChoice === PDF_COMPOSITION_CUSTOM && current.drafts.linesPerColumn !== undefined &&
      parsePdfIntegerDraft(current.drafts.linesPerColumn, PDF_LINES_PER_COLUMN_RANGE) === null,
    fontSize: selection.pdfFontSize !== 'auto' && current.drafts.fontSize !== undefined &&
      parsePdfFontSizeDraft(current.drafts.fontSize) === null,
  }
  const blocked = !isPdfLayoutConfirmable(preview, !invalid.charsPerLine && !invalid.linesPerColumn && !invalid.fontSize)

  const update = useCallback((next: (previous: Session) => Session) => {
    setSession((previous) => next(previous.prompt === prompt ? previous : { prompt, forceCustom: false, drafts: {} }))
  }, [prompt])

  const withoutDrafts = (drafts: Session['drafts'], fields: readonly PdfLayoutDraftField[]): Session['drafts'] => {
    const next = { ...drafts }
    for (const field of fields) delete next[field]
    return next
  }

  const setPaperSize = (next: PagedPaperSize) => {
    // 判型を変えたら、組はその判型の既定に戻す（判型ごとの標準の組を出すため）。
    update((previous) => ({ ...previous, forceCustom: false, drafts: withoutDrafts(previous.drafts, ['charsPerLine', 'linesPerColumn']) }))
    onChange(pdfPaperSizePatch(next))
  }

  const chooseComposition = (choice: string) => {
    if (!writingMode && choice !== PDF_COMPOSITION_CUSTOM) return
    const next = pdfCompositionFromChoice(choice, selection.pdfComposition, paperSize, listWritingMode, orientation, compositionForm)
    if (next === null) return
    update((previous) => ({
      ...previous,
      forceCustom: choice === PDF_COMPOSITION_CUSTOM,
      drafts: withoutDrafts(previous.drafts, ['charsPerLine', 'linesPerColumn']),
    }))
    onChange({ pdfComposition: next })
  }

  const setColumns = (columns: 1 | 2) => {
    update((previous) => ({ ...previous, forceCustom: true }))
    onChange({ pdfComposition: { ...composition, columns } })
  }

  const setDraft = (field: PdfLayoutDraftField, text: string) => {
    update((previous) => ({ ...previous, forceCustom: previous.forceCustom || field !== 'fontSize', drafts: { ...previous.drafts, [field]: text } }))
    if (field === 'fontSize') {
      const value = parsePdfFontSizeDraft(text)
      if (value !== null) onChange({ pdfFontSize: value })
      return
    }
    const value = parsePdfIntegerDraft(text, field === 'charsPerLine' ? PDF_CHARS_PER_LINE_RANGE : PDF_LINES_PER_COLUMN_RANGE)
    if (value !== null) onChange({ pdfComposition: { ...composition, [field]: value } })
  }

  const setFontSizeMode = (mode: 'auto' | 'custom') => {
    update((previous) => ({ ...previous, drafts: withoutDrafts(previous.drafts, ['fontSize']) }))
    if (mode === 'auto') {
      onChange({ pdfFontSize: 'auto' })
      return
    }
    if (selection.pdfFontSize !== 'auto') return
    // 「指定する」は、今の計算の結果の大きさから始める。
    const start = preview && (preview.kind === 'ok' ? preview.layout.fontSizePt : preview.kind === 'layout-does-not-fit' ? preview.fontSizePt : null)
    onChange({ pdfFontSize: start ?? FALLBACK_FONT_SIZE_PT })
  }

  return {
    writingMode,
    preview,
    presets,
    compositionChoice,
    fieldText,
    invalid,
    blocked,
    setPaperSize,
    // 用紙の向きを変えたら、既定の組の並びから選んでいた組は、新しい向きの既定に戻す（S6a-2b）。
    setOrientation: (next) => onChange(pdfOrientationPatch(next, compositionChoice)),
    chooseComposition,
    setColumns,
    setDraft,
    setFontSizeMode,
    setRubySize: (rubySize) => onChange({ pdfRubySize: rubySize }),
    setPrintForm: (next) => {
      if (next !== selection.pdfPrintForm) onChange(pdfPrintFormPatch(next, compositionChoice))
    },
    setManuscriptLineSpacing: (next) => {
      if (next !== selection.pdfManuscriptLineSpacing) onChange(pdfManuscriptLineSpacingPatch(next, compositionChoice))
    },
    setManuscriptMargins: (margins) => onChange({ pdfManuscriptMargins: margins }),
    manuscriptMarginsSelectable: pagedManuscriptMarginsSelectable({ printForm: selection.pdfPrintForm, fontSize: selection.pdfFontSize }),
    clearDrafts: () => update((previous) => ({ ...previous, forceCustom: false, drafts: {} })),
  }
}
