/**
 * PERF2b-2c1 — 局所 IME 正常確定後の 1 frame 調停の **pure state**。
 *
 * 正本: `docs/local-contenteditable-ime-productization-design-2026-07.md` §15.5、
 * `beta-stability-and-performance-spec.md` §10.5。
 *
 * 目的は「確定後に Typewriter follow と re-arm がそれぞれ dirty な巨大 PM DOM へ
 * full layout を要求する」構造を、**read all → write all** の 1 frame へまとめること。
 * ここには DOM も `requestAnimationFrame` も無い。scheduler / DOM 境界は
 * `localImePostFlushFrameCoordinator.ts` にある。
 *
 * 設計上の制約:
 * - 汎用 layout framework にしない。局所 IME 正常確定後の 2 consumer だけを調停する。
 * - 通常 PM 入力・direct insert・structural / navigation / shortcut / paste は
 *   この境界へ載せない（既存の単独 rAF のまま）。
 * - token（document / session / flush generation）が一致しない要求は捨てる。
 * - 座標・本文・DOM node をここへ持ち込まない。
 */

/**
 * read も write も**この固定順**で回す。
 *
 * 現行の実効順序（Typewriter の rAF が dispatch 中に、re-arm の rAF が
 * `onFlushResult` で予約されるため Typewriter が先）をそのまま保存する。
 * 根拠なく逆転しないこと。
 */
export const POST_FLUSH_FRAME_PARTICIPANTS = [
  'typewriter-follow',
  'local-ime-rearm',
  // CARET1: 既存二者の read / write 順を変えず、最後に表示だけを反映する。
  'pseudo-caret',
] as const

export type PostFlushFrameParticipant =
  (typeof POST_FLUSH_FRAME_PARTICIPANTS)[number]

/** frame の因果元。3 つすべて一致しなければ stale として捨てる。 */
export type PostFlushFrameToken = {
  documentIdentity: string
  sessionGeneration: number
  flushGeneration: number
}

export type PostFlushFrameOutcome = 'ran' | 'cancelled'

export type PostFlushFrameConsumer = {
  participant: PostFlushFrameParticipant
  /**
   * read phase。geometry read と pure plan 生成だけを行い、
   * write を行う closure を返す（不要なら `null`）。
   *
   * 返した closure は write phase でだけ呼ばれる。closure 内から
   * `coordsAtPos()` / `getBoundingClientRect()` へ戻ってはならない。
   */
  prepare: () => (() => void) | null
  /** frame 実行 / cancel / destroy で必ず 1 回だけ呼ばれる（後始末用）。 */
  settle?: (outcome: PostFlushFrameOutcome) => void
}

export type PostFlushFramePhase = 'idle' | 'scheduled' | 'reading' | 'writing'

export function isSamePostFlushFrameToken(
  left: PostFlushFrameToken | null | undefined,
  right: PostFlushFrameToken | null | undefined,
): boolean {
  if (!left || !right) return false
  return (
    left.documentIdentity === right.documentIdentity &&
    left.sessionGeneration === right.sessionGeneration &&
    left.flushGeneration === right.flushGeneration
  )
}

export type PostFlushFrameJoinDecision =
  | { ok: true; kind: 'new-frame' | 'existing-frame' }
  | {
      ok: false
      reason: 'destroyed' | 'no-token' | 'token-mismatch' | 'frame-running'
    }

/**
 * join してよいか（pure）。
 *
 * - `no-token`: 局所 IME 正常確定の窓の外。共有 frame へ載せない。
 * - `token-mismatch`: 別 flush / 別 session / 別文書。**既存 frame を壊さず**拒否し、
 *   呼び出し側は従来の単独 rAF へ fallback する（要求を取りこぼさない）。
 * - `frame-running`: read / write 実行中の再入。
 */
export function evaluatePostFlushFrameJoin(input: {
  destroyed: boolean
  phase: PostFlushFramePhase
  currentToken: PostFlushFrameToken | null
  scheduledToken: PostFlushFrameToken | null
}): PostFlushFrameJoinDecision {
  if (input.destroyed) return { ok: false, reason: 'destroyed' }
  if (input.phase === 'reading' || input.phase === 'writing') {
    return { ok: false, reason: 'frame-running' }
  }
  if (!input.currentToken) return { ok: false, reason: 'no-token' }
  if (input.phase === 'idle' || !input.scheduledToken) {
    return { ok: true, kind: 'new-frame' }
  }
  return isSamePostFlushFrameToken(input.scheduledToken, input.currentToken)
    ? { ok: true, kind: 'existing-frame' }
    : { ok: false, reason: 'token-mismatch' }
}

export type PostFlushFrameRunDecision =
  | { ok: true }
  | {
      ok: false
      reason: 'destroyed' | 'not-scheduled' | 'stale-token' | 'no-consumer'
    }

/** frame 発火時に read / write を実行してよいか（pure）。 */
export function evaluatePostFlushFrameRun(input: {
  destroyed: boolean
  scheduledToken: PostFlushFrameToken | null
  currentToken: PostFlushFrameToken | null
  consumerCount: number
}): PostFlushFrameRunDecision {
  if (input.destroyed) return { ok: false, reason: 'destroyed' }
  if (!input.scheduledToken) return { ok: false, reason: 'not-scheduled' }
  if (input.consumerCount === 0) return { ok: false, reason: 'no-consumer' }
  if (!isSamePostFlushFrameToken(input.scheduledToken, input.currentToken)) {
    return { ok: false, reason: 'stale-token' }
  }
  return { ok: true }
}

/** 固定順（read / write 共通）。未知 participant は載せない。 */
export function orderPostFlushFrameConsumers(
  consumers: readonly PostFlushFrameConsumer[],
): PostFlushFrameConsumer[] {
  const ordered: PostFlushFrameConsumer[] = []
  for (const participant of POST_FLUSH_FRAME_PARTICIPANTS) {
    const found = consumers.find((consumer) => consumer.participant === participant)
    if (found) ordered.push(found)
  }
  return ordered
}
