/**
 * PUBLICATION-EXPORT-PV-2b-2: プレビューの右の欄のプリセット（組み込み・保存したプリセット）の形（純粋。React・DOM に依存しない）。
 *
 * - 押した形: 入れる key がちょうど同じとき（`pdfPresetMatches`）。組は効く組で比べる（右の欄と同じ `effectivePdfComposition`。
 *   書字方向が分からないときは、組の並びと同じく縦書きで解く）。
 * - 押したときの選択: 入れる key だけを変える（`applyPdfPresetValues`）。本 → 原稿に変わるときは、印刷の形の切り替えと同じく
 *   1 ページの表示へ 1 回切り替える（`viewModeAfterPrintFormChange`）。
 * - 拒否の理由 → 文言の key（編集の窓の答えの知らせも、同じ表を使う）。
 */
import type { ExportWritingMode } from '../../editor-core/export/singleDocumentExportRequest'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import {
  applyPdfPresetValues,
  PDF_BUILTIN_PRESET_IDS,
  pdfBuiltinPresetValues,
  pdfPresetMatches,
  type PdfBuiltinPresetId,
  type PdfEffectiveComposition,
  type PdfPreset,
  type PdfPresetAddRefusal,
} from '../../settings/pdfPresets'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import { effectivePdfComposition, pdfCompositionFormOf } from '../utils/pdfLayoutSelection'
import { viewModeAfterPrintFormChange } from './exportPreviewInspectorModel'

/** 効く組（右の欄の組の欄と同じ計算。書字方向が分からなければ縦書きで解く）。 */
export function presetEffectiveComposition(writingMode: ExportWritingMode | null): PdfEffectiveComposition {
  const listWritingMode: ExportWritingMode = writingMode ?? 'vertical-rl'
  return (selection) => effectivePdfComposition(
    selection.pdfComposition, selection.pdfPaperSize, listWritingMode, selection.pdfOrientation, pdfCompositionFormOf(selection),
  )
}

export const BUILTIN_PRESET_LABEL_KEYS: Record<PdfBuiltinPresetId, UiTextKey> = {
  revision: 'exportPreview.presetRevision',
  submission: 'exportPreview.presetSubmission',
  'sheet-400': 'exportPreview.presetSheet400',
}

/** 今の選択と同じ組み込みのプリセット（書字方向が分からなければ `null`。押せないので押した形も出さない）。 */
export function matchingBuiltinPreset(selection: ExternalExportOptionsSelection, writingMode: ExportWritingMode | null): PdfBuiltinPresetId | null {
  if (!writingMode) return null
  const effective = presetEffectiveComposition(writingMode)
  return PDF_BUILTIN_PRESET_IDS.find((id) => pdfPresetMatches(selection, pdfBuiltinPresetValues(id, writingMode), effective)) ?? null
}

/** 今の選択と同じ保存したプリセット（26 個の値がちょうど同じ）。 */
export function customPresetPressed(selection: ExternalExportOptionsSelection, preset: PdfPreset, writingMode: ExportWritingMode | null): boolean {
  return pdfPresetMatches(selection, preset.values, presetEffectiveComposition(writingMode))
}

/** プリセットを押したときの選択と、1 ページの表示へ切り替えるか（本 → 原稿のときだけ）。 */
export function selectionAfterPreset<K extends keyof ExternalExportOptionsSelection>(
  selection: ExternalExportOptionsSelection,
  values: Pick<ExternalExportOptionsSelection, K>,
): { selection: ExternalExportOptionsSelection; viewMode: 'single' | null } {
  const next = applyPdfPresetValues(selection, values)
  return { selection: next, viewMode: viewModeAfterPrintFormChange(selection.pdfPrintForm, next.pdfPrintForm) }
}

/** 保存の拒否の理由 → 文言（名前の欄の下の文・編集の窓の答えの知らせ）。`invalid-id` は保存できなかった旨。 */
export const PRESET_REFUSAL_KEYS: Record<PdfPresetAddRefusal, UiTextKey> = {
  'empty-name': 'exportPreview.presetNameEmpty',
  'name-too-long': 'exportPreview.presetNameTooLong',
  'duplicate-name': 'exportPreview.presetNameDuplicate',
  limit: 'exportPreview.presetLimit',
  'invalid-name': 'exportPreview.noticePresetSaveFailed',
  'invalid-id': 'exportPreview.noticePresetSaveFailed',
}
