/**
 * DIAG-LOG1: 出来事ごとの頻度の上限（純粋）。
 *
 * 出来事の名前ごとに、時間の窓（最初に受けた出来事の時刻から `windowMs`）の中で `max` 件まで書く。
 * 超えた分は書かずに数だけ数え（`ms` の項目があれば、その最大も）、次にその出来事を書くときに
 * `dropped`（と `droppedMaxMs`）として添える。窓が過ぎても次の出来事が来ない場合に備えて、
 * `flush` で `dropped` の出来事として出せる（`hb` と `run-end` の前に呼ぶ）。
 *
 * 時刻は main の起動からの単調な時刻（ミリ秒）を使う。時刻が戻ったら、新しい窓として扱う。
 */

export type RateLimitRule = { windowMs: number; max: number };

/**
 * 依頼文の §2 の 6。`main-error`・`main-stall` は依頼文に無いが、同じ形の洪水（例外の繰り返し、macOS の App Nap で
 * 背後の時計が遅れる場合など）を避けるため、`renderer-error` と同じ 1 分に 10 件にした。
 */
export const DIAGNOSTICS_RATE_LIMITS: Readonly<Record<string, RateLimitRule>> = {
  focus: { windowMs: 1000, max: 1 },
  blur: { windowMs: 1000, max: 1 },
  "settings-write": { windowMs: 1000, max: 5 },
  "menu-rebuild": { windowMs: 1000, max: 5 },
  "renderer-error": { windowMs: 60_000, max: 10 },
  "main-error": { windowMs: 60_000, max: 10 },
  "main-stall": { windowMs: 60_000, max: 10 },
};

type RateState = { windowStart: number; count: number; dropped: number; droppedMaxMs: number | null };

export type RateDecision =
  | { write: true; extra: { dropped?: number; droppedMaxMs?: number } }
  | { write: false };

export type PendingDropped = { of: string; n: number; maxMs?: number };

export type RateLimiter = {
  admit: (ev: string, now: number, ms?: number) => RateDecision;
  /** 窓が過ぎた（`force` なら窓に依らず）数えただけの分を取り出して、数え直す。 */
  flush: (now: number, force: boolean) => PendingDropped[];
};

export function createRateLimiter(rules: Readonly<Record<string, RateLimitRule>> = DIAGNOSTICS_RATE_LIMITS): RateLimiter {
  const states = new Map<string, RateState>();
  const ruleFor = (ev: string): RateLimitRule | undefined =>
    Object.prototype.hasOwnProperty.call(rules, ev) ? rules[ev] : undefined;

  const admit = (ev: string, now: number, ms?: number): RateDecision => {
    const rule = ruleFor(ev);
    if (!rule) return { write: true, extra: {} };
    const state = states.get(ev);
    if (!state || now < state.windowStart || now - state.windowStart >= rule.windowMs) {
      const extra: { dropped?: number; droppedMaxMs?: number } = {};
      if (state && state.dropped > 0) {
        extra.dropped = state.dropped;
        if (state.droppedMaxMs !== null) extra.droppedMaxMs = state.droppedMaxMs;
      }
      states.set(ev, { windowStart: now, count: 1, dropped: 0, droppedMaxMs: null });
      return { write: true, extra };
    }
    if (state.count < rule.max) {
      state.count += 1;
      return { write: true, extra: {} };
    }
    state.dropped += 1;
    if (typeof ms === "number" && Number.isFinite(ms)) {
      state.droppedMaxMs = state.droppedMaxMs === null ? ms : Math.max(state.droppedMaxMs, ms);
    }
    return { write: false };
  };

  const flush = (now: number, force: boolean): PendingDropped[] => {
    const out: PendingDropped[] = [];
    for (const [ev, state] of states) {
      if (state.dropped === 0) continue;
      const rule = ruleFor(ev);
      if (!rule) continue;
      const expired = now < state.windowStart || now - state.windowStart >= rule.windowMs;
      if (!force && !expired) continue;
      out.push({ of: ev, n: state.dropped, ...(state.droppedMaxMs !== null ? { maxMs: state.droppedMaxMs } : {}) });
      state.dropped = 0;
      state.droppedMaxMs = null;
    }
    return out;
  };

  return { admit, flush };
}
