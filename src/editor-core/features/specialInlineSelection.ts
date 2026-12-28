import type { Selection } from '@tiptap/pm/state'
import { SPECIAL_INLINE_NODE_TYPES } from './specialInlineBoundaryDiagnostics'

/**
 * 選択がRuby / TCYの内側（annotation内部・TCY内部）にあるか。
 *
 * LOCAL-WINDOW-SPECIALINLINE1で、Local Windowの開始位置の判定として作った述語のうち、
 * PISの文字の移動（`inputSurface/navigation/characterNavigation.ts`）が使うこの1つだけを残した。
 * LOCAL-WINDOW-RETIRE1（2026-11）で、Local Windowのcaret capabilityのほかの判定と、
 * 判定に使っていた`localImeLocalWindowCapability.ts`を撤去した。special inlineのnodeの種類は、
 * 以前と同じ`SPECIAL_INLINE_NODE_TYPES`（Ruby・TCY）。PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeLocalWindowCaretCapability.ts`）。
 */
const SPECIAL_INLINE_NODE_NAMES: ReadonlySet<string> = new Set(SPECIAL_INLINE_NODE_TYPES)

/** selectionの祖先にRuby / TCYが居るか（annotation内部・TCY内部）。 */
export function isSelectionInsideSpecialInline(selection: Selection): boolean {
  for (const $pos of [selection.$anchor, selection.$head]) {
    for (let depth = $pos.depth; depth > 0; depth -= 1) {
      if (SPECIAL_INLINE_NODE_NAMES.has($pos.node(depth).type.name)) return true
    }
  }
  return false
}
