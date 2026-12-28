/**
 * PUBLICATION-EXPORT-PV-1c 追記 1: PDF のプレビューの上の帯のチップを描く透明な view の preload。
 *
 * - `contextBridge` で何も公開しない（ページの script に口を作らない。ページは script を持たない固定の HTML）。
 * - main から `exportPreviewTooltip:render` で受けた値を、ページの要素へ入れるだけ。チップの文字（ボタンの名前。対象の名前の
 *   ときはファイル名・Book の名前を含む）は `textContent` で入れる（HTML・式として解釈しない）。色は検査済みのテーマの値を
 *   CSS の変数（色の longhand にだけ使う）に、矢印の位置は数で入れる。PV-1d 追記 9: 向き（`below`・`above`）は、その 2 つの
 *   値のときだけ吹き出しの `data-side` に入れる。
 * - main へ何も送らない。
 */
import { ipcRenderer } from 'electron'

const RENDER_CHANNEL = 'exportPreviewTooltip:render'

type RenderMessage =
  | { kind: 'show'; text: string; arrowX: number; side: 'below' | 'above'; colors: { background: string; border: string; text: string } }
  | { kind: 'hide' }

function isRenderMessage(value: unknown): value is RenderMessage {
  if (typeof value !== 'object' || value === null) return false
  const message = value as Record<string, unknown>
  if (message.kind === 'hide') return true
  if (message.kind !== 'show' || typeof message.text !== 'string' || typeof message.arrowX !== 'number' || !Number.isFinite(message.arrowX)) return false
  if (message.side !== 'below' && message.side !== 'above') return false
  const colors = message.colors as Record<string, unknown> | null
  return typeof colors === 'object' && colors !== null &&
    typeof colors.background === 'string' && typeof colors.border === 'string' && typeof colors.text === 'string'
}

ipcRenderer.on(RENDER_CHANNEL, (_event, value: unknown) => {
  if (!isRenderMessage(value)) return
  const tip = document.getElementById('tip')
  const text = document.getElementById('text')
  const arrow = document.getElementById('arrow')
  if (!tip || !text || !arrow) return
  // 出し直すたびに、見えない状態から fade する（CSS の 0.12s。timer は使わない）。
  tip.classList.remove('shown')
  if (value.kind === 'hide') return
  const root = document.documentElement.style
  root.setProperty('--tip-bg', value.colors.background)
  root.setProperty('--tip-border', value.colors.border)
  root.setProperty('--tip-text', value.colors.text)
  text.textContent = value.text
  tip.dataset.side = value.side
  arrow.style.left = Math.round(value.arrowX) + 'px'
  void tip.offsetWidth
  tip.classList.add('shown')
})
