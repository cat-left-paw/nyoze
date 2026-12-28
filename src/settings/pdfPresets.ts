/**
 * PUBLICATION-EXPORT-PV-2b-2: PDF のプリセット（純粋。React・DOM・Electron に依存しない）。設計 §16 の 4〜7。
 *
 * - 自分のプリセット: `settings.json` の `pdfPresets`（`[{ id, name, values }]`。保存した順、上限 20）。`values` は「紙面と
 *   体裁」の 26 個の key だけ（`PDF_PRESET_KEYS`。この一覧が唯一の定義）。目次・文書情報などの「何を入れるか」と書字方向は
 *   入れない。
 * - 正規化（`normalizePdfPresets`）は、設定の読み込み（編集の窓）・main の sanitizer・プレビューへ渡すときの検査（main）が
 *   同じ関数を使う（第二の検査を書かない）。値の検査は書き出しの設定と同じ `normalizeExternalExportOptionsSelection`。
 *   自分の data property だけを読み、getter を呼ばない（読む前に 26 個の key の data property だけを新しい object へ写す）。
 * - 組み込みのプリセット（推敲用・公募用・400 字詰め）は原稿の形だけ。10 個の key を入れる（`PDF_BUILTIN_PRESET_KEYS`）。
 *   用紙の向きは書字方向で決める（縦書き → 横長、横書き → 縦長）。
 * - 押した形（一致）は、入れる key がちょうど同じとき。組は効く組（`'default'` を書字方向・判型などで解いた組）で比べる
 *   （効く組の計算は呼び出し側が渡す。右の欄は `effectivePdfComposition`）。
 */
import type { PagedComposition } from '../editor-core/export/pagedLayout'
import {
  DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  normalizeExternalExportOptionsSelection,
  type ExternalExportOptionsSelection,
} from './externalExportOptionsDefaults'

// ─── key の一覧 ────────────────────────────────────────────────────────────────────

/**
 * 自分のプリセットに入れる 26 個の key（分類の順。紙面・本文・ノンブル・柱・体裁・2 段組）。PV-2b-5 で、章の始まりのページの
 * 柱（本の形・原稿の形）を柱の分類に足した（前に保存したプリセットには無いので、既定の値で読む）。
 */
export const PDF_PRESET_KEYS = [
  // 紙面
  'pdfPaperSize', 'pdfOrientation', 'pdfPrintForm', 'pdfManuscriptMargins',
  // 本文
  'pdfComposition', 'pdfFontSize', 'pdfRubySize', 'pdfManuscriptLineSpacing', 'pdfRubyOverhang',
  'publicationHangingPunctuation', 'publicationLineBreak',
  // ノンブル
  'pdfPageNumbers', 'pdfPageNumberPosition', 'pdfManuscriptPageNumberPosition',
  // 柱
  'pdfRunningHeadPosition', 'pdfRunningHeadEven', 'pdfRunningHeadOdd', 'pdfRunningHeadOnChapterStart',
  'pdfManuscriptRunningHeadPosition', 'pdfManuscriptRunningHeadContent', 'pdfManuscriptRunningHeadOnChapterStart',
  // 体裁
  'pdfFurnitureSize', 'pdfFurnitureGap', 'pdfRunningHeadAlign',
  // 2 段組
  'pdfTwoColumnChapterTitle', 'pdfTwoColumnHeadingBreak',
] as const satisfies readonly (keyof ExternalExportOptionsSelection)[]

export type PdfPresetKey = (typeof PDF_PRESET_KEYS)[number]
export type PdfPresetValues = Pick<ExternalExportOptionsSelection, PdfPresetKey>

export type PdfPreset = { id: string; name: string; values: PdfPresetValues }

/** 自分のプリセットの数の上限。 */
export const PDF_PRESET_MAX_COUNT = 20
/** 名前の長さの上限（前後の空白を除いた後のコードポイントの数）。 */
export const PDF_PRESET_NAME_MAX_LENGTH = 30
/** id の形（1〜64 字の英数字・`_`・`-`）。 */
const PRESET_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
// 制御文字（改行・タブを含む）と行・段落の区切り。
// eslint-disable-next-line no-control-regex
const NAME_CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/
/** 対になっていないサロゲート（文字として読めない）。 */
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/

// ─── 名前と id ─────────────────────────────────────────────────────────────────────

export type PdfPresetNameRefusal = 'invalid-name' | 'empty-name' | 'name-too-long'
export type PdfPresetNameCheck = { ok: true; name: string } | { ok: false; reason: PdfPresetNameRefusal }

/**
 * 名前を検査する。文字列で、制御文字（改行・タブを含む）・対になっていないサロゲートを含まず、前後の空白を除いた後
 * 1〜30 コードポイント。通れば前後の空白を除いた名前（保存する形・重なりを比べる形。大小・全角半角は区別する）。
 */
export function checkPdfPresetName(raw: unknown): PdfPresetNameCheck {
  if (typeof raw !== 'string' || NAME_CONTROL_CHARACTERS.test(raw) || LONE_SURROGATE.test(raw)) {
    return { ok: false, reason: 'invalid-name' }
  }
  const name = raw.trim()
  const length = [...name].length
  if (length === 0) return { ok: false, reason: 'empty-name' }
  if (length > PDF_PRESET_NAME_MAX_LENGTH) return { ok: false, reason: 'name-too-long' }
  return { ok: true, name }
}

export function isPdfPresetId(value: unknown): value is string {
  return typeof value === 'string' && PRESET_ID_PATTERN.test(value)
}

// ─── 値 ──────────────────────────────────────────────────────────────────────────

function readOwnData(raw: object, key: PropertyKey): { found: true; value: unknown } | { found: false } {
  const descriptor = Object.getOwnPropertyDescriptor(raw, key)
  return descriptor && 'value' in descriptor ? { found: true, value: descriptor.value } : { found: false }
}

/** prototype が `Object.prototype` か `null` の object（配列・class の instance を受けない）。 */
function isPlainRecord(value: unknown): value is object {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/** 選択から 26 個の値を取り出す（新しい object。組は写す）。 */
export function pdfPresetValuesOf(selection: ExternalExportOptionsSelection): PdfPresetValues {
  const out: Partial<Record<PdfPresetKey, unknown>> = {}
  for (const key of PDF_PRESET_KEYS) {
    const value = selection[key]
    out[key] = typeof value === 'object' && value !== null ? { ...value } : value
  }
  return out as PdfPresetValues
}

/**
 * プリセットの値を正規化する。plain object でなければ `null`。26 個の key の自分の data property だけを読み（getter を
 * 呼ばない・prototype の値を読まない）、書き出しの設定と同じ正規化を通して 26 個だけを返す（知らない・欠けた値は、その
 * key だけ既定）。26 個のほかの key は捨てる。
 */
export function normalizePdfPresetValues(raw: unknown): PdfPresetValues | null {
  if (!isPlainRecord(raw)) return null
  // prototype の無い object へ写す（書き出しの設定の正規化は一部の key を `raw[key]` で読むので、`Object.prototype` に足された
  // 値を読ませない）。
  const copy = Object.create(null) as Record<string, unknown>
  for (const key of PDF_PRESET_KEYS) {
    const read = readOwnData(raw, key)
    if (read.found) copy[key] = read.value
  }
  return pdfPresetValuesOf(normalizeExternalExportOptionsSelection(copy))
}

/** 選択へプリセットの値を入れる（入れる key だけを変える。ほかの key はそのまま）。 */
export function applyPdfPresetValues<K extends keyof ExternalExportOptionsSelection>(
  selection: ExternalExportOptionsSelection,
  values: Pick<ExternalExportOptionsSelection, K>,
): ExternalExportOptionsSelection {
  const next = { ...selection } as Record<string, unknown>
  for (const key of Object.keys(values) as K[]) {
    const value = values[key]
    next[key] = typeof value === 'object' && value !== null ? { ...value } : value
  }
  return next as ExternalExportOptionsSelection
}

/** 値が同じか（組は数を比べる。`'default'` は `'default'` とだけ同じ）。 */
export function samePdfSelectionValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const left = a as Partial<PagedComposition>
  const right = b as Partial<PagedComposition>
  return left.columns === right.columns && left.charsPerLine === right.charsPerLine && left.linesPerColumn === right.linesPerColumn
}

/** 26 個の値が同じか（組は数を比べる。効く組ではなく、保存してある形のまま）。 */
export function samePdfPresetValues(a: PdfPresetValues, b: PdfPresetValues): boolean {
  return PDF_PRESET_KEYS.every((key) => samePdfSelectionValue(a[key], b[key]))
}

// ─── 一覧 ─────────────────────────────────────────────────────────────────────────

/** 1 つのプリセットを正規化する（形が違えば `null`）。 */
function normalizePdfPreset(raw: unknown): PdfPreset | null {
  if (!isPlainRecord(raw)) return null
  const id = readOwnData(raw, 'id')
  const name = readOwnData(raw, 'name')
  const values = readOwnData(raw, 'values')
  if (!id.found || !name.found || !values.found || !isPdfPresetId(id.value)) return null
  const checked = checkPdfPresetName(name.value)
  if (!checked.ok) return null
  const normalized = normalizePdfPresetValues(values.value)
  return normalized ? { id: id.value, name: checked.name, values: normalized } : null
}

/**
 * プリセットの一覧を正規化する。配列でなければ空。項目は前から読み、形の違う項目と、先の項目と id か名前が重なる項目は
 * 捨てる。21 個目以降の（正しい）項目は捨てる。配列の要素も自分の data property だけを読む。冪等。
 */
export function normalizePdfPresets(raw: unknown): PdfPreset[] {
  if (!Array.isArray(raw)) return []
  const out: PdfPreset[] = []
  const ids = new Set<string>()
  const names = new Set<string>()
  const length = readOwnData(raw, 'length')
  const count = length.found && typeof length.value === 'number' ? length.value : 0
  for (let index = 0; index < count && out.length < PDF_PRESET_MAX_COUNT; index += 1) {
    const item = readOwnData(raw, String(index))
    if (!item.found) continue
    const preset = normalizePdfPreset(item.value)
    if (!preset || ids.has(preset.id) || names.has(preset.name)) continue
    ids.add(preset.id)
    names.add(preset.name)
    out.push(preset)
  }
  return out
}

/** 一覧が同じか（id・名前・26 個の値。並びも）。 */
export function samePdfPresets(a: readonly PdfPreset[], b: readonly PdfPreset[]): boolean {
  return a.length === b.length && a.every((preset, index) =>
    preset.id === b[index].id && preset.name === b[index].name && samePdfPresetValues(preset.values, b[index].values))
}

export type PdfPresetAddRefusal = 'limit' | PdfPresetNameRefusal | 'duplicate-name' | 'invalid-id'
export type PdfPresetAddResult =
  | { ok: true; presets: PdfPreset[]; preset: PdfPreset }
  | { ok: false; reason: PdfPresetAddRefusal }

/**
 * 今の選択を名前を付けて一覧の最後に足す（新しい配列）。拒否: 20 個ある（`limit`）・名前が規則に合わない・同じ名前がある
 * （前後の空白を除いた形で比べる）・id が形に合わないか重なる。
 */
export function addPdfPreset(
  presets: readonly PdfPreset[],
  input: { id: string; name: unknown; selection: ExternalExportOptionsSelection },
): PdfPresetAddResult {
  if (presets.length >= PDF_PRESET_MAX_COUNT) return { ok: false, reason: 'limit' }
  const checked = checkPdfPresetName(input.name)
  if (!checked.ok) return checked
  if (presets.some((preset) => preset.name === checked.name)) return { ok: false, reason: 'duplicate-name' }
  if (!isPdfPresetId(input.id) || presets.some((preset) => preset.id === input.id)) return { ok: false, reason: 'invalid-id' }
  const preset: PdfPreset = { id: input.id, name: checked.name, values: pdfPresetValuesOf(input.selection) }
  return { ok: true, presets: [...presets, preset], preset }
}

/** id のプリセットを消す（新しい配列）。無い id なら何もしない（`deleted: false`、同じ並び）。 */
export function deletePdfPreset(presets: readonly PdfPreset[], id: string): { presets: PdfPreset[]; deleted: boolean } {
  const next = presets.filter((preset) => preset.id !== id)
  return { presets: next, deleted: next.length !== presets.length }
}

/**
 * 「今の設定を保存」を押せるか（20 個あるときは押せない）と、保存する名前の検査（欄に入れた名前。重なりは今の一覧と比べる）。
 * 編集の窓の `addPdfPreset` と同じ規則（id の検査を除く）。
 */
export function checkPdfPresetSave(presets: readonly PdfPreset[], name: unknown): { ok: true; name: string } | { ok: false; reason: Exclude<PdfPresetAddRefusal, 'invalid-id'> } {
  if (presets.length >= PDF_PRESET_MAX_COUNT) return { ok: false, reason: 'limit' }
  const checked = checkPdfPresetName(name)
  if (!checked.ok) return checked
  if (presets.some((preset) => preset.name === checked.name)) return { ok: false, reason: 'duplicate-name' }
  return checked
}

// ─── 組み込みのプリセット ────────────────────────────────────────────────────────────

/** 組み込みのプリセットが入れる 10 個の key。 */
export const PDF_BUILTIN_PRESET_KEYS = [
  'pdfPrintForm', 'pdfPaperSize', 'pdfOrientation', 'pdfComposition', 'pdfFontSize', 'pdfManuscriptLineSpacing',
  'pdfManuscriptMargins', 'pdfPageNumbers', 'pdfManuscriptPageNumberPosition', 'pdfManuscriptRunningHeadPosition',
] as const satisfies readonly (keyof ExternalExportOptionsSelection)[]

export type PdfBuiltinPresetKey = (typeof PDF_BUILTIN_PRESET_KEYS)[number]
export type PdfBuiltinPresetValues = Pick<ExternalExportOptionsSelection, PdfBuiltinPresetKey>

export type PdfBuiltinPresetId = 'revision' | 'submission' | 'sheet-400'
export const PDF_BUILTIN_PRESET_IDS: readonly PdfBuiltinPresetId[] = ['revision', 'submission', 'sheet-400']

const BUILTIN_SHAPES: Record<PdfBuiltinPresetId, {
  charsPerLine: number
  linesPerColumn: number
  lineSpacing: ExternalExportOptionsSelection['pdfManuscriptLineSpacing']
  margins: ExternalExportOptionsSelection['pdfManuscriptMargins']
}> = {
  // 推敲用: A4・1 段・40 字×30 行・行間 広め・余白 狭め。
  revision: { charsPerLine: 40, linesPerColumn: 30, lineSpacing: 'wide', margins: 'narrow' },
  // 公募用: A4・1 段・40 字×30 行・行間 標準・余白 標準。
  submission: { charsPerLine: 40, linesPerColumn: 30, lineSpacing: 'standard', margins: 'standard' },
  // 400 字詰め: A4・1 段・20 字×20 行・行間 標準・余白 標準。
  'sheet-400': { charsPerLine: 20, linesPerColumn: 20, lineSpacing: 'standard', margins: 'standard' },
}

/**
 * 組み込みのプリセットの 10 個の値（新しい object）。共通: 原稿の形・A4・文字の大きさ 自動・ノンブル 出す（地の中央）・柱 なし。
 * 用紙の向きは書字方向で決める（縦書き → 横長、横書き → 縦長）。組は数の組（`'default'` にしない）。
 */
export function pdfBuiltinPresetValues(id: PdfBuiltinPresetId, writingMode: 'vertical-rl' | 'horizontal-tb'): PdfBuiltinPresetValues {
  const shape = BUILTIN_SHAPES[id]
  return {
    pdfPrintForm: 'manuscript',
    pdfPaperSize: 'A4',
    pdfOrientation: writingMode === 'vertical-rl' ? 'landscape' : 'portrait',
    pdfComposition: { columns: 1, charsPerLine: shape.charsPerLine, linesPerColumn: shape.linesPerColumn },
    pdfFontSize: 'auto',
    pdfManuscriptLineSpacing: shape.lineSpacing,
    pdfManuscriptMargins: shape.margins,
    pdfPageNumbers: true,
    pdfManuscriptPageNumberPosition: 'bottom-center',
    pdfManuscriptRunningHeadPosition: 'none',
  }
}

// ─── 押した形 ──────────────────────────────────────────────────────────────────────

/** 効く組（`'default'` を判型・向き・印刷の形・行間・書字方向で解いた組）を返す関数（右の欄は `effectivePdfComposition`）。 */
export type PdfEffectiveComposition = (selection: ExternalExportOptionsSelection) => PagedComposition

/**
 * 選択がプリセットの値とちょうど同じか（入れる key だけを比べる）。組は効く組で比べる（今の選択の効く組と、プリセットを
 * 入れた選択の効く組）。
 */
export function pdfPresetMatches<K extends keyof ExternalExportOptionsSelection>(
  selection: ExternalExportOptionsSelection,
  values: Pick<ExternalExportOptionsSelection, K>,
  effectiveComposition: PdfEffectiveComposition,
): boolean {
  for (const key of Object.keys(values) as K[]) {
    if (key === 'pdfComposition') continue
    if (!samePdfSelectionValue(selection[key], values[key])) return false
  }
  if (!Object.prototype.hasOwnProperty.call(values, 'pdfComposition')) return true
  return samePdfSelectionValue(effectiveComposition(selection), effectiveComposition(applyPdfPresetValues<K>(selection, values)))
}

/** 既定の 26 個の値（試験・比べる元）。 */
export const DEFAULT_PDF_PRESET_VALUES: PdfPresetValues = pdfPresetValuesOf(DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION)
