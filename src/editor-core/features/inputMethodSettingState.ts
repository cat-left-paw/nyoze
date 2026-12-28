/**
 * 入力の方式の設定の入口（`src/ui/hooks/inputMethodSettingView.ts`）のviewが使う型。
 *
 * LOCAL-WINDOW-PUBLIC-ENTRY1でLocal Windowの製品の入口のpure policyとして作った。
 * LOCAL-WINDOW-RETIRE1（2026-11）でLocal Windowを撤去し、viewの型の形を変えないために、viewが使う
 * この2つの型だけを残した（PISの入口は常に`inactive`と、すべてfalseの操作を返す）。viewを縮めるのは別のスライス。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeExperimentalPreviewState.ts`）。
 */

/**
 * 製品UIへ出してよい状態だけの粗い enum。
 *
 * 固定 enum の生値・内部 counter・retained payload 長は製品UIへ出さないため、
 * この 4 値だけを表示語彙にする。
 */
export type InputMethodSettingProductStatus =
  /** 実効 OFF、または session を持っていない。 */
  | 'inactive'
  /** 局所入力中（arm / composing / 確定処理中）。 */
  | 'active'
  /** 未確定入力を保持して止まっている（retry / Force reset が必要）。 */
  | 'attention'
  /** この起動では Preview を停止した（circuit breaker / Kill）。 */
  | 'halted'

/** 製品UIに出す操作の可否（判定は既存 runtime gate、ここは表示可否だけ）。 */
export type InputMethodSettingControls = {
  /** 「安全に停止」を出すか。 */
  showStop: boolean
  /** 「やり直す」（recovery retry）を出すか。 */
  showRetry: boolean
  /** 「強制リセット」を出すか（確認必須）。 */
  showForceReset: boolean
  /** 異常状態の説明を出すか。 */
  showAttentionNotice: boolean
  /** recoveryがForce resetで破棄し得るretained payloadを持つか。 */
  recoveryHasRetainedPayload: boolean
  /** この起動で Preview が止まったことを出すか。 */
  showHaltedNotice: boolean
}
