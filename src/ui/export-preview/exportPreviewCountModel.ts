/**
 * PUBLICATION-EXPORT-PV-1d 段階 B: 「正確にする」の画面の形（純粋。依頼文 §3.2、`mock-*.png`、追記 2 §4）。
 *
 * - 番号の枠: 目安（「# 番号は目安 ⓘ ［正確にする］」。押せないときは理由のチップ）、数えている間（「# 番号は目安 数えています…」）、
 *   正確（「✓ 番号は正確 全 720 ページ」。全ページが分からなければ数を出さない）。
 * - 中央の上の帯: 数えている間だけ（「ページ番号を数えています」・進みの棒・「12 / 30 章」・「キャンセル」）。
 */
import type { UiTextKey } from '../i18n/uiTextRegistry'
import type { ExportPreviewCountBlocked, ExportPreviewState } from './exportPreviewProtocol'

export type NumberFrame =
  | { kind: 'estimate'; blocked: Exclude<ExportPreviewCountBlocked, null> | null }
  | { kind: 'counting' }
  | { kind: 'exact'; total: number }

/** 押せない理由のチップの文言。 */
export const COUNT_BLOCKED_KEYS: Record<Exclude<ExportPreviewCountBlocked, null>, UiTextKey> = {
  unreadable: 'exportPreview.countBlockedUnreadable',
  unsupported: 'exportPreview.countBlockedUnsupported',
  pending: 'exportPreview.countBlockedPending',
}

/** Book の番号の枠（単体の文書・見せていないときは `null`）。`numbersExact` はアウトラインの値（今の view の計画）。 */
export function numberFrameOf(state: ExportPreviewState | null): NumberFrame | null {
  if (!state || state.scope !== 'book' || !state.outline) return null
  if (state.counting) return { kind: 'counting' }
  // 追記 5 §3.3: 数えた後は「✓ 全 N ページ」。全ページが分からない間（番号は正確でも、最後の章・扉・目次を数えていない）は、
  // 目安の形（「ページ番号を確定」で残りを数える）。
  if (state.outline.numbersExact && state.totalPages !== null) return { kind: 'exact', total: state.totalPages }
  return { kind: 'estimate', blocked: state.countBlocked }
}

/** 中央の上の帯（数えている間だけ）。`fraction` は進みの棒の割合（0〜1）。 */
export function countBandOf(state: ExportPreviewState | null): { done: number; total: number; fraction: number } | null {
  if (!state || state.scope !== 'book' || !state.counting) return null
  const { done, total } = state.counting
  return { done, total, fraction: total > 0 ? Math.min(1, Math.max(0, done / total)) : 0 }
}
