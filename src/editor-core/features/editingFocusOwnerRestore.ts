/**
 * FILE-EXPLORER-CREATE-DELETE-FOCUS1: 「編集可能な文書へ入力できる状態」を
 * 決定的に取り戻すための、live state だけを根拠にする限定 pure 判定。
 *
 * - Search close の focus 復帰（`searchCloseFocusRestore.ts`）とは別物です。
 *   あちらは close 前に epoch / core instance を capture した token を持ちますが、
 *   こちらは token を持たず、呼び出し時点の live state だけを読みます。
 * - 汎用 focus framework ではありません。呼び出し元は「context menu / native
 *   confirm が既に破棄され、削除フローが terminal state に達した」箇所と、
 *   File Explorer からの文書の open の完了だけです。
 * - timer / polling / rAF / synthetic event を持ちません。
 * - 実際の focus は EditorCore 側の既存 public 境界（host PM の `commands.focus()`。
 *   PIS では入力面へ focus する）で行います。
 *
 * LOCAL-WINDOW-RETIRE1（2026-11）: Local Window の root へ戻す枝（session mode・identity・
 * generation の再証明）を撤去した。
 */

/** `document.activeElement` 相当の最小 shape（DOM に依存しない judgment 用）。 */
export type EditingFocusVacancyNode = {
  readonly nodeName?: string
  readonly isConnected?: boolean
} | null

export type EditingFocusRestoreDecision =
  | {
      readonly target: 'skip'
      readonly reason:
        /** 既に誰か（別 UI / host）が focus を持っている。奪わない。 */
        | 'focus-owner-present'
        | 'host-detached'
        | 'composing'
    }
  | {
      readonly target: 'host-editor'
      /** Local Window の撤去の前からの理由の名前（Local Window がない）。 */
      readonly reason: 'local-unavailable'
    }

/**
 * focus が誰にも所有されていない（= 復帰してよい）状態か。
 *
 * 非同期 trash / refresh の完了までにユーザーが設定欄や別 UI へ移動していた場合、
 * terminal callback が focus を奪うと入力途中の文字が本文へ入り得ます。したがって
 * 「activeElement が無い / 切断済み / `BODY`・`HTML`」のときだけ復帰します。
 * 接続済みの foreign UI・host・local が既に focus を持っていれば何もしません。
 */
export function isEditingFocusVacant(active: EditingFocusVacancyNode): boolean {
  if (!active) return true
  if (active.isConnected === false) return true
  const name = active.nodeName
  return name === 'BODY' || name === 'HTML'
}

/**
 * 文書 open / tab activation の完了時に、editor へ focus を渡してよいかを判定する。
 *
 * - `handoffFrom` を渡さない場合は {@link isEditingFocusVacant} と同じ。削除フローの
 *   「誰も持っていないときだけ復帰する」契約はそのまま変わらない。
 * - `handoffFrom` を渡した場合は、**その open を始めた時点の focus owner が今も
 *   focus を持っている**ときだけ handoff を許す。File Explorer の行 button のように
 *   「開く操作そのもの」から editor へ渡すのが目的で、load 待ちの間に検索欄 /
 *   設定 UI / 外部アプリへ移っていれば owner が変わるので奪わない。
 * - 開始時 owner が既に切断されていれば handoff 対象にしない（vacancy 判定へ委ねる）。
 * - `windowFocused === false`（= ユーザーが外部アプリ / 別ウィンドウへ移動した）なら
 *   一切 handoff しない。`document.activeElement` は window blur 後も直前の要素の
 *   ままで、`BODY` へ落ちることもあるため、**activeElement だけでは外部アプリへの
 *   移動を判別できない**。同一ウィンドウ内の focus 移動（検索欄 / 設定 UI）は
 *   参照比較で、ウィンドウ外への移動はこの引数で分ける。
 *
 * 参照比較と boolean だけで判定し、DOM を探索しない・時間を推測しない。
 */
export function isEditingFocusHandoffAllowed(
  active: EditingFocusVacancyNode,
  handoffFrom: EditingFocusVacancyNode = null,
  /**
   * 呼び出し元ウィンドウが OS focus を持っているか。文書 open の handoff では実測値
   * （`document.hasFocus()`）を必ず渡す。既定 `true` は、この引数を持たない従来
   * 呼び出し（削除フローの復帰契約）を変えないための後方互換。
   */
  windowFocused = true,
): boolean {
  if (!windowFocused) return false
  if (isEditingFocusVacant(active)) return true
  if (!handoffFrom) return false
  if (handoffFrom.isConnected === false) return false
  return active === handoffFrom
}

/**
 * 復帰先を決める。
 *
 * - 既に focus owner がいる / host root が切断されている / composition 中は何もしない。
 * - それ以外は host editor（PIS では入力面）へ戻す。
 */
export function resolveEditingFocusRestore(input: {
  readonly focusVacant: boolean
  readonly hostRootConnected: boolean
  readonly hostComposing: boolean
}): EditingFocusRestoreDecision {
  if (!input.focusVacant) return { target: 'skip', reason: 'focus-owner-present' }
  if (!input.hostRootConnected) return { target: 'skip', reason: 'host-detached' }
  if (input.hostComposing) return { target: 'skip', reason: 'composing' }
  return { target: 'host-editor', reason: 'local-unavailable' }
}
