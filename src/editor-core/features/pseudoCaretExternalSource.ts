import type { InputSurfacePseudoCaretGeometrySource } from './inputSurface/pseudoCaretSource'

/**
 * 擬似キャレットの外部geometry source。いまはPersistent Input Surfaceの入力面だけ。
 *
 * 外部sourceは「liveなsourceがちょうど1件のときだけ使う」（2件以上・0件ならnative caretへ戻す）。
 * LOCAL-WINDOW-RETIRE1（2026-11）でLocal Windowのsource（local `EditorView`のidentityの証明）を撤去した。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImePseudoCaretGeometrySource.ts`）。
 */
export type PseudoCaretExternalSource = InputSurfacePseudoCaretGeometrySource

export function selectSinglePseudoCaretExternalGeometrySource(
  sources: readonly (PseudoCaretExternalSource | null)[],
): PseudoCaretExternalSource | null {
  const live = sources.filter((source): source is PseudoCaretExternalSource => source !== null)
  return live.length === 1 ? live[0] : null
}
