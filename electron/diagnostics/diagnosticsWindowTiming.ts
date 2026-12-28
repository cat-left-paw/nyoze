/**
 * DIAG-LOG1: 窓ごとの「止まっていた時間」と「読み込みの時間」の記録（純粋。Electron に触れない）。
 *
 * - 止まり: Electron は、止まっている間に `unresponsive` を何度も知らせることがある（作者の Mac の確かめで、
 *   同じ窓に 4 回）。止まり 1 回を「最初の `unresponsive` から、`responsive` または窓が閉じるまで」とし、
 *   2 回目からの `unresponsive` は数えない。`responsive` の時間は、最初の `unresponsive` から数える。
 *   `hb` の `editorUnresponsive` に使う数は、止まりの始まりに足し、同じ止まりの終わりに同じだけ引く
 *   （`counted` を止まりごとに覚えるので、ずれない）。
 * - 読み込み: 最初の `did-finish-load` は窓を作った時から数える。その後の読み込み（読み込み直しなど）は、
 *   その読み込みの始まり（main frame の、別の文書への `did-start-navigation`）から数える。
 */

export type DiagnosticsWindowTiming = {
  readonly createdUp: number;
  /** 次の `did-finish-load` の時間を数え始める時刻。 */
  loadStartUp: number;
  loadedOnce: boolean;
  /** 止まり始めた時刻（止まっていなければ null）。 */
  unresponsiveSince: number | null;
  /** 今の止まりを `editorUnresponsive` の数に入れたか。 */
  counted: boolean;
};

export function createDiagnosticsWindowTiming(nowUp: number): DiagnosticsWindowTiming {
  return { createdUp: nowUp, loadStartUp: nowUp, loadedOnce: false, unresponsiveSince: null, counted: false };
}

/** `unresponsive`。止まりの数に足す量（止まり始めで、数える窓なら 1。それ以外は 0）を返す。 */
export function noteWindowUnresponsive(state: DiagnosticsWindowTiming, nowUp: number, countable: boolean): number {
  if (state.unresponsiveSince !== null) return 0;
  state.unresponsiveSince = nowUp;
  state.counted = countable;
  return countable ? 1 : 0;
}

/** `responsive`。止まっていた時間（止まっていなければ undefined）と、止まりの数から引く量を返す。 */
export function noteWindowResponsive(state: DiagnosticsWindowTiming, nowUp: number): { ms: number | undefined; delta: number } {
  if (state.unresponsiveSince === null) return { ms: undefined, delta: 0 };
  const ms = Math.max(0, Math.round(nowUp - state.unresponsiveSince));
  const delta = state.counted ? -1 : 0;
  state.unresponsiveSince = null;
  state.counted = false;
  return { ms, delta };
}

/** 窓が閉じた。止まったまま閉じたら、止まりの数から引く量を返す。 */
export function noteWindowClosed(state: DiagnosticsWindowTiming): number {
  const delta = state.unresponsiveSince !== null && state.counted ? -1 : 0;
  state.unresponsiveSince = null;
  state.counted = false;
  return delta;
}

/** main frame の、別の文書への読み込みが始まった（最初の読み込みが終わった後だけ、数え始めを動かす）。 */
export function noteWindowLoadStart(state: DiagnosticsWindowTiming, nowUp: number): void {
  if (state.loadedOnce) state.loadStartUp = nowUp;
}

/** `did-finish-load`。読み込みの時間を返す。 */
export function noteWindowLoadFinish(state: DiagnosticsWindowTiming, nowUp: number): number {
  const ms = Math.max(0, Math.round(nowUp - state.loadStartUp));
  state.loadedOnce = true;
  return ms;
}
