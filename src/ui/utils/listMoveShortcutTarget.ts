/**
 * list-move shortcut（`Cmd/Ctrl+ArrowUp/Down/Left/Right`）の focused target 分類（pure）。
 *
 * 正本: `docs/local-contenteditable-ime-productization-design-2026-07.md` §11
 * Product Slice P2-G2c2。
 *
 * 通常PMは`isProseMirrorFocused()`を再利用し、PISの入力面は`isInputSurfaceFocusOwner()`で判定する。
 * それ以外（native input / button / Explorer / dialog 等）はすべて `'other'` に落とし、
 * 既存の「編集領域外では shortcut を奪わない」契約を維持する。
 * LOCAL-WINDOW-RETIRE1（2026-11）でLocal Windowのrootの判定（`'local-window'`）を撤去した。
 */

import { isProseMirrorFocused } from './selectAllShortcutRouting'
import { isInputSurfaceFocusOwner } from '../../editor-core/features/inputSurface/focusOwner'
export type ListMoveShortcutTargetKind = 'prosemirror' | 'other'

export function classifyListMoveShortcutTarget(
  target: Element | null,
): ListMoveShortcutTargetKind {
  if (isProseMirrorFocused(target) || isInputSurfaceFocusOwner(target)) return 'prosemirror'
  return 'other'
}
