/**
 * RECOVERY-RENDERER-GONE1 (R4): 編集の窓の renderer が落ちた・止まった時の、閉じる流れ（pure）。
 *
 * 編集の窓 1 つにつき状態 1 つ。入力は今の状態と出来事、出力は次の状態と「すること」の一覧。
 * Electron・fs・timer を import しない。main は出来事を渡し、返った「すること」を上から順に行う。
 *
 * 守ること（設計 §3）:
 * - 窓を閉じる（`close-window`・`latch-force-close`・`continue-quit`、または閉じる操作を止めない）のは、
 *   未保存が無い／renderer が成功と答えた／利用者が G・L・W で閉じる側を選んだ／renderer が落ちている、の時だけ。
 * - 1 回の閉じる操作で、renderer に頼む（`request`）のは 1 回だけ。W の「待つ」の後に頼み直さない。
 * - 落ちた renderer には頼まない。
 * - G・L・W で閉じる時は、`request`（付箋の後始末を含む）も `mark-recovery-discard`（控えの消去）も出さない。
 * - 終了を続ける（`continue-quit`）のは、`resume-quit` が受理された（`quit-resume-result` の `accepted`）時だけ。
 * - 確認（未保存・G・L・W）は 1 度に 1 つ。
 * - timer を始める（`start-timer`）のは、頼んだ時の 1 つだけ。
 *
 * 番号（`token`・`dialog`）は状態の `seq` から出す。前の読み込み・前の確認の答えは、番号が合わないので何もしない。
 */
import type { DirtyCloseIntent } from "./appQuitIntent";

/** 未保存の確認で選んだ、閉じる前の処理。 */
export type RendererLossCloseChoice = "save" | "discard";

/** 閉じる操作の意図と、明示の終了の試み（無ければ null）。 */
type Attempt = {
  readonly intent: DirtyCloseIntent;
  readonly quitAttemptId: number | null;
};
/** renderer に頼んだ処理。`token` は頼むたびに新しい。 */
type Asked = Attempt & {
  readonly choice: RendererLossCloseChoice;
  readonly token: number;
};

export type RendererLossFlow =
  | { readonly kind: "idle" }
  /** 未保存の確認が出ている。 */
  | ({ readonly kind: "dirty-dialog"; readonly dialog: number } & Attempt)
  /** 保存・破棄を頼んで、答えを待っている（15 秒の timer が動いている）。 */
  | ({ readonly kind: "requesting" } & Asked)
  /** W: 15 秒答えが無い。確認が出ている。答えの受け口は残っている。 */
  | ({ readonly kind: "wait-dialog"; readonly dialog: number } & Asked)
  /** W で「閉じずに待つ」を選んだ。確認も timer も無い。答えの受け口は残っている。 */
  | ({ readonly kind: "waiting" } & Asked)
  /** G: 落ちた（閉じる操作の途中でない）。 */
  | { readonly kind: "gone-dialog"; readonly dialog: number }
  /** L: 閉じる途中で落ちた。 */
  | ({ readonly kind: "lost-dialog"; readonly dialog: number; readonly choice: RendererLossCloseChoice } & Attempt)
  /** 終了の再開（`resume-quit`）を頼み、受理の結果を待っている。 */
  | {
      readonly kind: "resuming";
      readonly attemptId: number;
      readonly via: "answer" | "wait-close" | "lost-close";
      readonly choice: RendererLossCloseChoice;
      /** `wait-close` の時だけ: 受理されなければ「待っている」へ戻る。 */
      readonly asked: Asked | null;
    };

export type RendererLossState = {
  readonly flow: RendererLossFlow;
  /** 今の読み込みの renderer が落ちた。読み込み（`navigated`）で消える。 */
  readonly gone: boolean;
  /** `token`・`dialog` の番号の元。減らない。 */
  readonly seq: number;
};

export const INITIAL_RENDERER_LOSS_STATE: RendererLossState = {
  flow: { kind: "idle" },
  gone: false,
  seq: 0,
};

export type RendererLossEvent =
  /**
   * 窓の `close`（force-close の latch と書き出しの確認を通った後）。
   * `dirty` はその時の main の未保存の印、`quitAttemptId` は明示の終了の試み（無ければ null）。
   */
  | ({ readonly type: "close-requested"; readonly dirty: boolean } & Attempt)
  /** 未保存の確認の選択。 */
  | { readonly type: "dirty-choice"; readonly dialog: number; readonly choice: RendererLossCloseChoice | "cancel" }
  /** renderer の答え。 */
  | { readonly type: "answer"; readonly token: number; readonly ok: boolean }
  /** 頼んでから 15 秒。 */
  | { readonly type: "timeout"; readonly token: number }
  /**
   * `render-process-gone`（`clean-exit` を除く）。`dirty` はその時の未保存の印。
   * `closing` は、その窓を閉じている途中（force-close の latch がある・終了の再開が受理されている）。
   */
  | { readonly type: "gone"; readonly dirty: boolean; readonly closing: boolean }
  /** G・L の選択。 */
  | { readonly type: "loss-choice"; readonly dialog: number; readonly choice: "reload" | "close" }
  /** W の選択。答えが来て自動で閉じた時は、この出来事を出さない（`answer` が先に確認を閉じる）。 */
  | { readonly type: "wait-choice"; readonly dialog: number; readonly choice: "wait" | "close" }
  /** 確認を出せなかった（`showMessageBox` が失敗した）。 */
  | { readonly type: "dialog-failed"; readonly dialog: number }
  /** `resume-quit` を dispatch した結果（`isQuitResumingAttempt`）。 */
  | { readonly type: "quit-resume-result"; readonly attemptId: number; readonly accepted: boolean }
  /** main frame の読み込み（`did-navigate`）。 */
  | { readonly type: "navigated" }
  /** 窓の `closed`。 */
  | { readonly type: "closed" };

export type RendererLossDialogRequest =
  | ({ readonly kind: "dirty" } & Pick<Attempt, "intent">)
  /** G。`hadUnsaved` は落ちた時に未保存があったか。 */
  | { readonly kind: "gone"; readonly hadUnsaved: boolean }
  /** L。未保存があった時だけ出る。 */
  | ({ readonly kind: "lost" } & Pick<Attempt, "intent">)
  /** W。`choice` は元の選択。 */
  | ({ readonly kind: "wait"; readonly choice: RendererLossCloseChoice } & Pick<Attempt, "intent">);

export type RendererLossEffect =
  /** 閉じる操作を止める（`event.preventDefault()`）。これが無い `close-requested` は、そのまま閉じる。 */
  | { readonly type: "prevent-close" }
  /** 確認を出す。結果は `dialog` の番号つきの出来事で返す。 */
  | { readonly type: "show-dialog"; readonly dialog: number; readonly request: RendererLossDialogRequest }
  /** 出ている確認を閉じる（AbortSignal）。閉じた確認の結果は出来事にしない。 */
  | { readonly type: "dismiss-dialog"; readonly dialog: number }
  /** 控えの「破棄」の印の準備（`recoveryWindow.beginAttempt()`）。未保存の確認を出す時に 1 回。 */
  | { readonly type: "begin-recovery-attempt" }
  /** renderer に保存・破棄を頼む。 */
  | { readonly type: "request"; readonly token: number; readonly choice: RendererLossCloseChoice }
  /** 15 秒の timer を始める。`request` と同じ時にだけ出る。 */
  | { readonly type: "start-timer"; readonly token: number }
  | { readonly type: "cancel-timer"; readonly token: number }
  /** 答えの受け口を消す。 */
  | { readonly type: "forget-request"; readonly token: number }
  /** 控えの「破棄」の印を付ける（`markRecoveryDiscard`）。renderer が破棄に成功と答えた時だけ。 */
  | { readonly type: "mark-recovery-discard" }
  /** `forceCloseWindowIds` に入れる（次の `close` を止めない）。 */
  | { readonly type: "latch-force-close" }
  /** 窓を閉じる。`destroy` の前に、窓の大きさ・位置を記録する。 */
  | { readonly type: "close-window"; readonly how: "close" | "destroy" }
  /** `resume-quit` を dispatch し、結果を `quit-resume-result` で返す。 */
  | { readonly type: "resume-quit"; readonly attemptId: number }
  /** `app.quit()`。 */
  | { readonly type: "continue-quit" }
  /** 終了の試みを捨てる（`attempt-abandoned`）。 */
  | { readonly type: "abandon-attempt"; readonly attemptId: number }
  /** 窓を作った時と同じ読み込みをやり直す。 */
  | { readonly type: "reload" }
  /** main の未保存の印を外す。 */
  | { readonly type: "clear-dirty" };

export type RendererLossResult = {
  readonly state: RendererLossState;
  readonly effects: readonly RendererLossEffect[];
};

const IDLE: RendererLossFlow = { kind: "idle" };
const NOTHING: readonly RendererLossEffect[] = [];

/** 何もしない（状態の object も変えない）。 */
function ignore(state: RendererLossState): RendererLossResult {
  return { state, effects: NOTHING };
}

function abandon(attempt: { readonly quitAttemptId: number | null }): RendererLossEffect[] {
  return attempt.quitAttemptId === null
    ? []
    : [{ type: "abandon-attempt", attemptId: attempt.quitAttemptId }];
}

/** 今の流れが出している確認の番号（無ければ null）。 */
export function openRendererLossDialog(flow: RendererLossFlow): number | null {
  switch (flow.kind) {
    case "dirty-dialog":
    case "wait-dialog":
    case "gone-dialog":
    case "lost-dialog":
      return flow.dialog;
    default:
      return null;
  }
}

/** 今の流れが待っている答えの番号（無ければ null）。 */
export function pendingRendererLossToken(flow: RendererLossFlow): number | null {
  switch (flow.kind) {
    case "requesting":
    case "wait-dialog":
    case "waiting":
      return flow.token;
    case "resuming":
      return flow.asked?.token ?? null;
    default:
      return null;
  }
}

/** 流れを終わらせる時の片づけ（確認・timer・答えの受け口）。終了の試みはここでは捨てない。 */
function teardown(flow: RendererLossFlow): RendererLossEffect[] {
  const effects: RendererLossEffect[] = [];
  const dialog = openRendererLossDialog(flow);
  if (dialog !== null) effects.push({ type: "dismiss-dialog", dialog });
  if (flow.kind === "requesting") effects.push({ type: "cancel-timer", token: flow.token });
  const token = pendingRendererLossToken(flow);
  if (token !== null) effects.push({ type: "forget-request", token });
  return effects;
}

/** 流れが持っている終了の試み（無ければ null）。 */
function flowAttemptId(flow: RendererLossFlow): number | null {
  switch (flow.kind) {
    case "idle":
    case "gone-dialog":
      return null;
    case "resuming":
      return flow.attemptId;
    default:
      return flow.quitAttemptId;
  }
}

/** G を出す（流れが窓を閉じずに終わり、renderer が落ちている時）。 */
function showGone(state: RendererLossState, hadUnsaved: boolean, before: RendererLossEffect[]): RendererLossResult {
  const dialog = state.seq + 1;
  return {
    state: { flow: { kind: "gone-dialog", dialog }, gone: true, seq: dialog },
    effects: [...before, { type: "show-dialog", dialog, request: { kind: "gone", hadUnsaved } }],
  };
}

/** L を出す。 */
function showLost(
  state: RendererLossState,
  attempt: Attempt & { readonly choice: RendererLossCloseChoice },
  before: RendererLossEffect[],
): RendererLossResult {
  const dialog = state.seq + 1;
  return {
    state: {
      flow: { kind: "lost-dialog", dialog, intent: attempt.intent, quitAttemptId: attempt.quitAttemptId, choice: attempt.choice },
      gone: true,
      seq: dialog,
    },
    effects: [...before, { type: "show-dialog", dialog, request: { kind: "lost", intent: attempt.intent } }],
  };
}

/** W を出す。 */
function showWait(state: RendererLossState, asked: Asked, before: RendererLossEffect[]): RendererLossResult {
  const dialog = state.seq + 1;
  return {
    state: {
      flow: { kind: "wait-dialog", dialog, intent: asked.intent, quitAttemptId: asked.quitAttemptId, choice: asked.choice, token: asked.token },
      gone: state.gone,
      seq: dialog,
    },
    effects: [
      ...before,
      { type: "show-dialog", dialog, request: { kind: "wait", intent: asked.intent, choice: asked.choice } },
    ],
  };
}

/** 成功の答えの後: 元の選択のとおりに閉じる（今の成功の時と同じ）。 */
function closeAfterAnswer(state: RendererLossState, asked: Asked, before: RendererLossEffect[]): RendererLossResult {
  if (asked.quitAttemptId !== null) {
    return {
      state: {
        ...state,
        flow: { kind: "resuming", attemptId: asked.quitAttemptId, via: "answer", choice: asked.choice, asked: null },
      },
      effects: [...before, { type: "resume-quit", attemptId: asked.quitAttemptId }],
    };
  }
  return {
    state: { ...state, flow: IDLE },
    effects: [
      ...before,
      ...(asked.choice === "discard" ? [{ type: "mark-recovery-discard" } as const] : []),
      { type: "latch-force-close" },
      { type: "close-window", how: "close" },
    ],
  };
}

function onAnswer(state: RendererLossState, asked: Asked, ok: boolean, before: RendererLossEffect[]): RendererLossResult {
  if (ok) return closeAfterAnswer(state, asked, before);
  // 保存の失敗・Save As のキャンセルなど。今と同じく、その終了の試みを捨てる。
  return { state: { ...state, flow: IDLE }, effects: [...before, ...abandon(asked)] };
}

function onCloseRequested(
  state: RendererLossState,
  event: Extract<RendererLossEvent, { type: "close-requested" }>,
): RendererLossResult {
  // 未保存が無い・落ちている窓は、確認を出さず、頼まずに閉じる（今の `if (!isDirty) return` と同じ位置）。
  if (state.gone || !event.dirty) return ignore(state);
  const { flow } = state;
  if (flow.kind === "idle") {
    const dialog = state.seq + 1;
    return {
      state: {
        flow: { kind: "dirty-dialog", dialog, intent: event.intent, quitAttemptId: event.quitAttemptId },
        gone: false,
        seq: dialog,
      },
      effects: [
        { type: "prevent-close" },
        { type: "begin-recovery-attempt" },
        { type: "show-dialog", dialog, request: { kind: "dirty", intent: event.intent } },
      ],
    };
  }
  if (flow.kind === "waiting") {
    // 待っている間にもう一度閉じた: 頼み直さずに W をもう一度。意図と終了の試みは、新しい閉じる操作のものにする。
    return showWait(
      state,
      { intent: event.intent, quitAttemptId: event.quitAttemptId, choice: flow.choice, token: flow.token },
      [{ type: "prevent-close" }],
    );
  }
  // 確認が出ている・頼んでいる間の再入: 今と同じ（2 つ目の確認を出さず、この close で立った終了の試みを捨てる）。
  return { state, effects: [{ type: "prevent-close" }, ...abandon(event)] };
}

function onGone(state: RendererLossState, event: Extract<RendererLossEvent, { type: "gone" }>): RendererLossResult {
  if (state.gone) return ignore(state);
  const gone: RendererLossState = { ...state, gone: true };
  const clear: RendererLossEffect[] = [{ type: "clear-dirty" }];
  const { flow } = state;
  switch (flow.kind) {
    case "idle":
      // 閉じている途中なら、確認を出さない。
      return event.closing ? { state: gone, effects: clear } : showGone(gone, event.dirty, clear);
    case "dirty-dialog":
      // 覚えておく（確認はそのまま）。
      return { state: gone, effects: clear };
    case "resuming":
      // 受理の結果を待つ間に落ちた: 覚えておき、答えの受け口は消す（落ちた renderer は答えない）。
      return flow.asked
        ? { state: { ...gone, flow: { ...flow, asked: null } }, effects: [...clear, { type: "forget-request", token: flow.asked.token }] }
        : { state: gone, effects: clear };
    case "requesting":
    case "wait-dialog":
    case "waiting":
      // 頼んでいる途中で落ちた: 15 秒を待たずに L。
      return showLost(gone, flow, [...clear, ...teardown(flow)]);
    case "gone-dialog":
    case "lost-dialog":
      // `gone` が立っていない G・L は無い。
      return { state: gone, effects: clear };
  }
}

function onQuitResumeResult(
  state: RendererLossState,
  flow: Extract<RendererLossFlow, { kind: "resuming" }>,
  accepted: boolean,
): RendererLossResult {
  const done: RendererLossState = { ...state, flow: IDLE };
  if (accepted) {
    switch (flow.via) {
      case "answer":
        // 窓は `app.quit()` が閉じ、latch が未保存の確認を通す。
        return {
          state: done,
          effects: [
            ...(flow.choice === "discard" ? [{ type: "mark-recovery-discard" } as const] : []),
            { type: "latch-force-close" },
            { type: "continue-quit" },
          ],
        };
      case "wait-close":
        return {
          state: done,
          effects: [
            ...(flow.asked ? [{ type: "forget-request", token: flow.asked.token } as const] : []),
            { type: "close-window", how: "destroy" },
            { type: "continue-quit" },
          ],
        };
      case "lost-close":
        return { state: done, effects: [{ type: "latch-force-close" }, { type: "continue-quit" }] };
    }
  }
  // 受理されなかった（試みが失効した）: 窓を閉じない。
  if (state.gone) {
    // 流れが窓を閉じずに終わり、renderer は落ちている（設計 §4.1）。
    return showGone(state, true, []);
  }
  if (flow.via === "wait-close" && flow.asked) {
    // 答えの受け口は残っている。後で成功の答えが来ても、失効した試みは受理されないので、窓は閉じない（今と同じ）。
    // 利用者がもう一度閉じれば、新しい閉じる操作の意図で W をもう一度出す。
    return { state: { ...state, flow: { ...flow.asked, kind: "waiting" } }, effects: NOTHING };
  }
  return { state: done, effects: NOTHING };
}

/** 読み込み・窓が閉じた: 流れ・答えの受け口・確認を消し、流れが持っていた終了の試みを捨てる。 */
function reset(state: RendererLossState): RendererLossResult {
  const { flow } = state;
  if (flow.kind === "idle" && !state.gone) return ignore(state);
  const attemptId = flowAttemptId(flow);
  return {
    state: { flow: IDLE, gone: false, seq: state.seq },
    effects: [...teardown(flow), ...(attemptId === null ? [] : [{ type: "abandon-attempt", attemptId } as const])],
  };
}

export function reduceRendererLoss(state: RendererLossState, event: RendererLossEvent): RendererLossResult {
  const { flow } = state;
  switch (event.type) {
    case "close-requested":
      return onCloseRequested(state, event);
    case "gone":
      return onGone(state, event);
    case "navigated":
    case "closed":
      return reset(state);
    case "dirty-choice": {
      if (flow.kind !== "dirty-dialog" || flow.dialog !== event.dialog) return ignore(state);
      if (event.choice === "cancel") {
        const effects = abandon(flow);
        return state.gone ? showGone(state, true, effects) : { state: { ...state, flow: IDLE }, effects };
      }
      // 落ちた後は頼まない。
      if (state.gone) return showLost(state, { ...flow, choice: event.choice }, []);
      const token = state.seq + 1;
      return {
        state: {
          flow: { kind: "requesting", intent: flow.intent, quitAttemptId: flow.quitAttemptId, choice: event.choice, token },
          gone: false,
          seq: token,
        },
        effects: [
          { type: "request", token, choice: event.choice },
          { type: "start-timer", token },
        ],
      };
    }
    case "answer": {
      if (state.gone) return ignore(state);
      switch (flow.kind) {
        case "requesting":
          return flow.token === event.token
            ? onAnswer(state, flow, event.ok, [{ type: "cancel-timer", token: flow.token }])
            : ignore(state);
        case "wait-dialog":
          // 確認を自動で閉じ、元の選択のとおりにする。
          return flow.token === event.token
            ? onAnswer(state, flow, event.ok, [{ type: "dismiss-dialog", dialog: flow.dialog }])
            : ignore(state);
        case "waiting":
          return flow.token === event.token ? onAnswer(state, flow, event.ok, []) : ignore(state);
        case "resuming":
          // W の閉じる側の受理を待つ間に答えが来た（main は結果をすぐ返すので、実際には起きない）。
          // 答えを失わない: 成功なら元の選択のとおりの終了に変え、失敗ならその試みを捨てる。
          if (flow.via !== "wait-close" || flow.asked?.token !== event.token) return ignore(state);
          return event.ok
            ? { state: { ...state, flow: { ...flow, via: "answer", asked: null } }, effects: NOTHING }
            : { state: { ...state, flow: IDLE }, effects: [{ type: "abandon-attempt", attemptId: flow.attemptId }] };
        default:
          return ignore(state);
      }
    }
    case "timeout":
      // 答えの受け口は消さない。
      return flow.kind === "requesting" && flow.token === event.token ? showWait(state, flow, []) : ignore(state);
    case "wait-choice": {
      if (flow.kind !== "wait-dialog" || flow.dialog !== event.dialog) return ignore(state);
      const asked: Asked = { intent: flow.intent, quitAttemptId: flow.quitAttemptId, choice: flow.choice, token: flow.token };
      if (event.choice === "wait") return { state: { ...state, flow: { ...asked, kind: "waiting" } }, effects: NOTHING };
      if (asked.quitAttemptId !== null) {
        return {
          state: {
            ...state,
            flow: { kind: "resuming", attemptId: asked.quitAttemptId, via: "wait-close", choice: asked.choice, asked },
          },
          effects: [{ type: "resume-quit", attemptId: asked.quitAttemptId }],
        };
      }
      // 止まった renderer の窓は destroy（`close()` は `beforeunload` を待つ）。
      return {
        state: { ...state, flow: IDLE },
        effects: [
          { type: "forget-request", token: asked.token },
          { type: "close-window", how: "destroy" },
        ],
      };
    }
    case "loss-choice": {
      if ((flow.kind !== "gone-dialog" && flow.kind !== "lost-dialog") || flow.dialog !== event.dialog) return ignore(state);
      const done: RendererLossState = { ...state, flow: IDLE };
      if (event.choice === "reload") {
        // その終了の試みを捨て、読み込み直す。`gone` は読み込み（`navigated`）で消える。
        return { state: done, effects: [...(flow.kind === "lost-dialog" ? abandon(flow) : []), { type: "reload" }] };
      }
      if (flow.kind === "lost-dialog" && flow.quitAttemptId !== null) {
        return {
          state: {
            ...state,
            flow: { kind: "resuming", attemptId: flow.quitAttemptId, via: "lost-close", choice: flow.choice, asked: null },
          },
          effects: [{ type: "resume-quit", attemptId: flow.quitAttemptId }],
        };
      }
      return { state: done, effects: [{ type: "latch-force-close" }, { type: "close-window", how: "close" }] };
    }
    case "dialog-failed": {
      if (openRendererLossDialog(flow) !== event.dialog) return ignore(state);
      switch (flow.kind) {
        case "wait-dialog":
          // 安全な側（閉じずに待つ）。
          return {
            state: {
              ...state,
              flow: { kind: "waiting", intent: flow.intent, quitAttemptId: flow.quitAttemptId, choice: flow.choice, token: flow.token },
            },
            effects: NOTHING,
          };
        case "dirty-dialog":
        case "lost-dialog":
          // 今の未保存の確認の失敗と同じ: 窓を残し、終了の試みを捨てる。確認を出し直さない。
          return { state: { ...state, flow: IDLE }, effects: abandon(flow) };
        default:
          return { state: { ...state, flow: IDLE }, effects: NOTHING };
      }
    }
    case "quit-resume-result":
      return flow.kind === "resuming" && flow.attemptId === event.attemptId
        ? onQuitResumeResult(state, flow, event.accepted)
        : ignore(state);
  }
}
