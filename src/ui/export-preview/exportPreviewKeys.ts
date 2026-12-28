/**
 * PUBLICATION-EXPORT-PV-1b: プレビューのページの移動のキー（純粋。DOM・Electron に依存しない）。
 *
 * 窓の UI の `onKeyDown` と、main が中身の webContents の `before-input-event` で受けるキーの両方が、この 1 つの関数を
 * 使う（作者の要望: ページの上をクリックした後もキーボードで移れる）。
 *
 * - `PageDown`・`PageUp`・Space・Shift+Space・← → は、ページビューアの `resolvePageMoveDirectionForKey`（書字方向で
 *   ← → を決める）に任せる（第二の定義を書かない）。`Home`・`End` は最初・最後のページ。
 * - 修飾キー（Cmd・Ctrl・Alt）付きと、`keyDown` でない事象は受けない（メニューの accelerator を奪わない）。
 * - PV-1d: ↑ ↓ は、「画面に合わせる」の間（`fitToScreen`）だけ、修飾キー（Shift を含む）なしの ↑ を前・↓ を次にする（縦書き・
 *   横書きとも）。拡大している間は受けない（中の scroll のまま）。
 */
import { resolvePageMoveDirectionForKey } from '../page-viewer/pageViewerPageNavigation'
import type { ExportPreviewPageAction } from './exportPreviewProtocol'

export type ExportPreviewKeyInput = {
  /** `keyDown`・`keyUp` など（Electron の `input.type`。DOM の `keydown` は `keyDown` として渡す）。 */
  type: string
  key: string
  shift: boolean
  control: boolean
  alt: boolean
  meta: boolean
}

/**
 * PV-1c 追記 1: 目立たせる枠を消すキー（修飾キーなしの Esc の `keyDown`）。窓の UI と中身の view（main の `before-input-event`）の
 * 両方が使う。消すだけで `preventDefault` しない。
 */
export function isExportPreviewDismissKey(input: ExportPreviewKeyInput): boolean {
  return input.type === 'keyDown' && input.key === 'Escape' && !input.shift && !input.control && !input.alt && !input.meta
}

/** キーをページの操作に変える。受けないキーは `null`（呼び出し側は `preventDefault` しない）。 */
export function resolveExportPreviewKeyAction(
  input: ExportPreviewKeyInput,
  writingMode: 'vertical-rl' | 'horizontal-tb',
  view: { fitToScreen: boolean },
): ExportPreviewPageAction | null {
  if (input.type !== 'keyDown' || input.control || input.alt || input.meta) return null
  if (input.key === 'Home') return 'first'
  if (input.key === 'End') return 'last'
  if (input.key === 'ArrowUp' || input.key === 'ArrowDown') {
    if (!view.fitToScreen || input.shift) return null
    return input.key === 'ArrowUp' ? 'previous' : 'next'
  }
  const direction = resolvePageMoveDirectionForKey(input.key, input.shift, writingMode)
  if (direction === 'next') return 'next'
  if (direction === 'prev') return 'previous'
  return null
}
