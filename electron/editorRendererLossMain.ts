/**
 * RECOVERY-RENDERER-GONE1 (R4): 編集の窓の閉じる流れを、reducer（`editorRendererLoss.ts`）へつなぐ（main）。
 *
 * - 窓ごとに reducer の状態を 1 つ持ち、Electron の出来事（`close`・`render-process-gone`・`did-navigate`・`closed`）と、
 *   確認の答え・renderer の答え・15 秒を出来事として渡し、返った「すること」を上から順に行う。
 * - 判断はすべて reducer にある。ここでは判断を足さない（未保存の確認の `response` の意味は `copy.buttonIndex`、
 *   G・L・W は `resolveRendererLossDialogChoice`）。
 * - timer は、頼んだ時の 15 秒の 1 つだけ（`start-timer`）。過ぎても答えの受け口は消さず、reducer へ `timeout` を渡す。
 *   新しい timer を足さない。閉じた・保存した・終わったを時間で推測しない。
 * - 確認（未保存・G・L・W）は親の窓つきで出し、`signal` を渡す。reducer が `dismiss-dialog` と言ったら abort する
 *   （窓を破棄した後の確認は Promise が解決しないので、`closed` でも abort する）。abort で閉じた確認の結果は出来事にしない。
 * - Electron の実物は import しない（型だけ）。窓・`dialog`・終了の意図・未保存の印は、main が deps で渡す。
 */
import type { BrowserWindow, MessageBoxOptions, MessageBoxReturnValue } from "electron";
import type { UiLanguageMode } from "../src/settings/types";
import { buildDirtyCloseDialogCopy, resolveDirtyCloseIntent, type DirtyCloseIntent } from "./appQuitIntent";
import {
  INITIAL_RENDERER_LOSS_STATE,
  reduceRendererLoss,
  type RendererLossCloseChoice,
  type RendererLossDialogRequest,
  type RendererLossEffect,
  type RendererLossEvent,
  type RendererLossState,
} from "./editorRendererLoss";
import {
  buildRendererLossDialogCopy,
  resolveRendererLossDialogChoice,
  type RendererLossSnapshots,
} from "./editorRendererLossDialog";
import type { rendererLossDialogEvent } from "./diagnostics/diagnosticsVocabulary";

/** 頼んでから W を出すまでの時間。今までの「15 秒で失敗」と同じ値（変えない）。 */
export const RENDERER_BEFORE_CLOSE_WAIT_MS = 15000;

/**
 * DOCUMENT-AUTOSAVE1: その窓の閉じる流れが始まった・窓を閉じずに終わったことを、編集画面へ知らせる（一方向。答えを待たない）。
 * 編集画面は、その間は自動保存を始めない。ここは reducer の状態の変わり目を写すだけで、閉じる・終了の判断には使わない。
 */
export const CLOSE_FLOW_CHANNEL = "app:closeFlow";

const isClosingEffect = (effect: RendererLossEffect): boolean =>
  effect.type === "latch-force-close" || effect.type === "close-window" || effect.type === "continue-quit";

const REQUEST_CHANNEL = {
  save: "app:requestSaveBeforeClose",
  discard: "app:requestDiscardBeforeClose",
} as const satisfies Record<RendererLossCloseChoice, string>;

type DirtyDialogButtonIndex = { readonly cancel: number; readonly save: number; readonly discard: number };

export type EditorRendererLossDeps = {
  readonly platform: NodeJS.Platform;
  /** メニューと同じ言語（`currentMenuUiLanguageMode`）。 */
  uiLanguageMode(): UiLanguageMode;
  now(): Date;
  /** `dialog.showMessageBox`（呼ぶたびに `dialog` から引く。試験が差し替えられるように）。 */
  showMessageBox(parent: BrowserWindow, options: MessageBoxOptions): Promise<MessageBoxReturnValue>;
  /** 終了の意図（`appQuitIntent`。判断は `appQuitIntent.ts` の reducer のまま）。 */
  readonly quit: {
    /** 今が明示の終了の試みなら、その id（`isExplicitQuitAttempt` の時の `currentQuitAttemptId`）。 */
    explicitAttemptId(): number | null;
    /** その試みを捨てる（すでに再開が受理されている試みは捨てない）。 */
    abandon(attemptId: number): void;
    /** `resume-quit` を dispatch し、受理されたか（`isQuitResumingAttempt`）を返す。 */
    resume(attemptId: number): boolean;
    /** 終了の再開が受理されている（`quit-resuming`）。 */
    isResuming(): boolean;
    /** `app.quit()`。 */
    quitApp(): void;
  };
  /** その窓のほかに開いている窓の数（未保存の確認の文の意図を決める）。 */
  otherOpenWindowCount(window: BrowserWindow): number;
  /** main の未保存の印を外す（登録は残す）。 */
  clearDirty(webContentsId: number): void;
  readonly forceClose: { has(windowId: number): boolean; add(windowId: number): void };
  /** 窓の大きさ・位置の記録（`captureMainWindowRuntimeState`）。 */
  captureWindowState(window: BrowserWindow): void;
  /** その窓の今の読み込みの控えの数と時刻（`recoveryMain.summarize`）。 */
  summarize(webContentsId: number): Promise<RendererLossSnapshots>;
  readonly diagnostics: {
    recordDirtyDialogShown(intent: string): void;
    recordDirtyDialogChoice(response: number, buttonIndex: DirtyDialogButtonIndex): void;
    recordRendererLossDialog(input: Parameters<typeof rendererLossDialogEvent>[0]): void;
  };
  warn(message: string): void;
  /** 試験用の差し替え（既定は `setTimeout`・`clearTimeout`）。 */
  readonly timers?: {
    set(callback: () => void, ms: number): unknown;
    clear(handle: unknown): void;
  };
};

export type EditorRendererLossBinding = {
  /**
   * 窓の `close`（force-close の latch と書き出しの確認を通った後）。`true` なら閉じる操作を止める（`preventDefault()`）。
   * `dirty` はその時の main の未保存の印。
   */
  closeRequested(dirty: boolean): boolean;
};

export type EditorRendererLossMain = {
  bind(target: {
    readonly window: BrowserWindow;
    /** その時の main の未保存の印。 */
    isDirty(): boolean;
    /** 控えの「破棄」の印の準備（`recoveryWindow.beginAttempt()`）。返る関数が印を付ける。 */
    beginRecoveryAttempt(): () => void;
    /** 窓を作った時と同じ読み込み。 */
    reload(): void;
  }): EditorRendererLossBinding;
  /** renderer の答え（`app:saveBeforeClose:result`）。受け口が無い番号は何もしない。 */
  answer(requestId: number, ok: boolean): void;
  /**
   * その窓の閉じる流れが、確認を出している・答えを待っている途中か（書き出しの確認を重ねないための読み取り）。
   * W で「閉じずに待つ」を選んだ後（確認も timer も無い）は含めない。
   */
  isCloseFlowOpen(windowId: number): boolean;
  /** 流れが途中の窓の id（試験用の読み取り）。 */
  openCloseFlowWindowIds(): number[];
  /** 答えの受け口をすべて消す（`will-quit`）。 */
  forgetAllRequests(): void;
  /** 試験用の読み取り。 */
  snapshot(): { windows: { windowId: number; flow: string; gone: boolean; dialogs: number; timers: number }[]; requests: number };
};

type OpenDialog = {
  readonly controller: AbortController;
  readonly request: RendererLossDialogRequest;
  /** 利用者に見えた（`showMessageBox` を呼んだ）。 */
  shown: boolean;
  pairs: number;
};

type BoundWindow = {
  readonly windowId: number;
  state(): RendererLossState;
  dialogCount(): number;
  timerCount(): number;
};

export function createEditorRendererLossMain(deps: EditorRendererLossDeps): EditorRendererLossMain {
  const setTimer = deps.timers?.set ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimer = deps.timers?.clear ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  /** 答えの受け口。save-before-close と破棄の後始末が同じ表・同じ番号を使う（第二の仕組みを作らない）。 */
  const pendingRequests = new Map<number, (ok: boolean) => void>();
  let requestSeq = 1;
  const bound = new Map<number, BoundWindow>();

  const isOpen = (state: RendererLossState) => state.flow.kind !== "idle" && state.flow.kind !== "waiting";

  function bind(target: Parameters<EditorRendererLossMain["bind"]>[0]): EditorRendererLossBinding {
    const { window } = target;
    const windowId = window.id;
    const contents = window.webContents;
    const webContentsId = contents.id;
    let state = INITIAL_RENDERER_LOSS_STATE;
    let markRecoveryDiscard: (() => void) | null = null;
    const dialogs = new Map<number, OpenDialog>();
    const timers = new Map<number, unknown>();
    /** token → 答えの受け口の番号。 */
    const requestIds = new Map<number, number>();
    const queue: { effect: RendererLossEffect; cause: RendererLossEvent }[] = [];
    let running = false;

    /**
     * 出来事を渡す。状態はその場で進め、「すること」は順番に行う（「すること」の途中で次の出来事が来ても、
     * 前の出来事の「すること」が終わってから行う）。`prevent-close` があったかを返す。
     */
    function dispatch(event: RendererLossEvent): boolean {
      const wasInFlow = state.flow.kind !== "idle";
      const result = reduceRendererLoss(state, event);
      state = result.state;
      // DOCUMENT-AUTOSAVE1: 流れの始まりは、確認を出す（「すること」を行う）前に送る。終わりは、窓を閉じずに
      // 終わった時だけ送る（閉じる側へ進む時に送ると、破棄を選んだ内容を、閉じる直前の自動保存が書き得る）。
      const inFlow = state.flow.kind !== "idle";
      if (!wasInFlow && inFlow) notifyCloseFlow(true);
      else if (wasInFlow && !inFlow && event.type !== "closed" && !result.effects.some(isClosingEffect)) notifyCloseFlow(false);
      let prevent = false;
      for (const effect of result.effects) {
        if (effect.type === "prevent-close") prevent = true;
        else queue.push({ effect, cause: event });
      }
      if (running) return prevent;
      running = true;
      try {
        for (let next = queue.shift(); next; next = queue.shift()) {
          try {
            run(next.effect, next.cause);
          } catch (error) {
            deps.warn(`renderer loss effect failed (${next.effect.type}): ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      } finally {
        running = false;
      }
      return prevent;
    }

    /** 送るだけ。送れない（窓・編集画面がもう無い・落ちている）時は何もしない。 */
    function notifyCloseFlow(open: boolean): void {
      if (window.isDestroyed() || contents.isDestroyed()) return;
      try {
        contents.send(CLOSE_FLOW_CHANNEL, { open });
      } catch {
        // 知らせの失敗で、閉じる流れを変えない。
      }
    }

    function forgetRequest(token: number): void {
      const requestId = requestIds.get(token);
      requestIds.delete(token);
      if (requestId !== undefined) pendingRequests.delete(requestId);
    }

    function showDirtyDialog(dialog: number, open: OpenDialog, intent: DirtyCloseIntent): void {
      const copy = buildDirtyCloseDialogCopy(intent, deps.platform, deps.uiLanguageMode());
      deps.diagnostics.recordDirtyDialogShown(intent);
      open.shown = true;
      deps
        .showMessageBox(window, {
          type: "warning",
          buttons: [...copy.buttons],
          defaultId: copy.defaultId,
          cancelId: copy.cancelId,
          title: copy.title,
          message: copy.message,
          detail: copy.detail,
          signal: open.controller.signal,
        })
        .then((result) => {
          // reducer が閉じた確認（窓が閉じた・読み込んだ）は、利用者の選択ではない。
          if (open.controller.signal.aborted) return;
          dialogs.delete(dialog);
          deps.diagnostics.recordDirtyDialogChoice(result.response, copy.buttonIndex);
          // APP-DIRTY-DIALOG-FOCUS1: `response` の意味は platform ごとの並び（copy.buttonIndex）で決める。
          // 文字列では判定せず、save / discard のどちらにも当たらない値は、破棄として扱わずキャンセルへ倒す（fail-closed）。
          const choice =
            result.response === copy.buttonIndex.save
              ? "save"
              : result.response === copy.buttonIndex.discard
                ? "discard"
                : "cancel";
          dispatch({ type: "dirty-choice", dialog, choice });
        })
        .catch((error: unknown) => failDialog(dialog, open, error));
    }

    async function showLossDialog(
      dialog: number,
      open: OpenDialog,
      request: Exclude<RendererLossDialogRequest, { kind: "dirty" }>,
    ): Promise<void> {
      try {
        // 待つのは main の手元のファイルの処理だけ（時間の上限は付けない。新しい timer を足さない）。
        const snapshots = await deps.summarize(webContentsId);
        if (open.controller.signal.aborted || window.isDestroyed()) return;
        const copy = buildRendererLossDialogCopy({
          request,
          platform: deps.platform,
          language: deps.uiLanguageMode(),
          snapshots,
          now: deps.now(),
        });
        open.pairs = snapshots.count;
        open.shown = true;
        recordLossDialog(open, "shown", undefined);
        const result = await deps.showMessageBox(window, {
          type: "warning",
          buttons: [...copy.buttons],
          defaultId: copy.defaultId,
          cancelId: copy.cancelId,
          title: copy.title,
          message: copy.message,
          detail: copy.detail,
          signal: open.controller.signal,
        });
        const choice = resolveRendererLossDialogChoice(copy, result?.response, open.controller.signal.aborted);
        // `signal` で閉じた確認の結果は出来事にしない（記録は `dismiss-dialog` の時に済んでいる）。
        if (choice === null) return;
        dialogs.delete(dialog);
        recordLossDialog(open, "choice", choice);
        if (choice === "wait") dispatch({ type: "wait-choice", dialog, choice: "wait" });
        else if (request.kind === "wait") dispatch({ type: "wait-choice", dialog, choice: "close" });
        else dispatch({ type: "loss-choice", dialog, choice });
      } catch (error) {
        failDialog(dialog, open, error);
      }
    }

    function failDialog(dialog: number, open: OpenDialog, error: unknown): void {
      if (open.controller.signal.aborted) return;
      dialogs.delete(dialog);
      // fail-closed: reducer が、窓も未保存の内容も残し、終了の意図を残さない側へ倒す。
      deps.warn(`close dialog failed: ${error instanceof Error ? error.message : String(error)}`);
      dispatch({ type: "dialog-failed", dialog });
    }

    function recordLossDialog(open: OpenDialog, phase: "shown" | "choice", choice: string | undefined): void {
      const request = open.request;
      if (request.kind === "dirty") return;
      if (request.kind === "wait") {
        deps.diagnostics.recordRendererLossDialog({ ev: "renderer-wait-dialog", phase, choice, intent: request.intent });
      } else {
        deps.diagnostics.recordRendererLossDialog({
          ev: "renderer-lost-dialog",
          phase,
          kind: request.kind === "gone" ? "gone" : "close",
          choice,
          pairs: open.pairs,
        });
      }
    }

    /** reducer が確認を閉じた時の記録。W は理由（答え・落ちた）、G・L は `other`。 */
    function recordDismissed(open: OpenDialog, cause: RendererLossEvent): void {
      if (!open.shown) return;
      if (open.request.kind === "wait") {
        if (cause.type === "answer") recordLossDialog(open, "choice", cause.ok ? "answered-ok" : "answered-fail");
        else if (cause.type === "gone") recordLossDialog(open, "choice", "gone");
      } else if (open.request.kind !== "dirty") {
        recordLossDialog(open, "choice", "other");
      }
    }

    function run(effect: RendererLossEffect, cause: RendererLossEvent): void {
      switch (effect.type) {
        case "prevent-close":
          return;
        case "show-dialog": {
          const open: OpenDialog = { controller: new AbortController(), request: effect.request, shown: false, pairs: 0 };
          dialogs.set(effect.dialog, open);
          if (window.isDestroyed()) {
            failDialog(effect.dialog, open, new Error("window is gone"));
            return;
          }
          if (effect.request.kind === "dirty") showDirtyDialog(effect.dialog, open, effect.request.intent);
          else void showLossDialog(effect.dialog, open, effect.request);
          return;
        }
        case "dismiss-dialog": {
          const open = dialogs.get(effect.dialog);
          if (!open) return;
          dialogs.delete(effect.dialog);
          recordDismissed(open, cause);
          open.controller.abort();
          return;
        }
        case "begin-recovery-attempt":
          markRecoveryDiscard = target.beginRecoveryAttempt();
          return;
        case "request": {
          const { token } = effect;
          // 送れない（窓・webContents がもう無い）時は、今までと同じく失敗の答え（fail-closed）。
          if (window.isDestroyed() || contents.isDestroyed()) {
            dispatch({ type: "answer", token, ok: false });
            return;
          }
          const requestId = requestSeq++;
          requestIds.set(token, requestId);
          pendingRequests.set(requestId, (ok) => {
            forgetRequest(token);
            dispatch({ type: "answer", token, ok });
          });
          try {
            contents.send(REQUEST_CHANNEL[effect.choice], { requestId });
          } catch {
            forgetRequest(token);
            dispatch({ type: "answer", token, ok: false });
          }
          return;
        }
        case "start-timer": {
          const { token } = effect;
          // 15 秒が過ぎても失敗にしない。答えの受け口は残したまま、reducer へ渡す（W を出す）。
          const handle = setTimer(() => {
            timers.delete(token);
            dispatch({ type: "timeout", token });
          }, RENDERER_BEFORE_CLOSE_WAIT_MS);
          timers.set(token, handle);
          return;
        }
        case "cancel-timer": {
          const handle = timers.get(effect.token);
          timers.delete(effect.token);
          if (handle !== undefined) clearTimer(handle);
          return;
        }
        case "forget-request":
          forgetRequest(effect.token);
          return;
        case "mark-recovery-discard":
          markRecoveryDiscard?.();
          return;
        case "latch-force-close":
          deps.forceClose.add(windowId);
          return;
        case "close-window":
          if (window.isDestroyed()) return;
          if (effect.how === "destroy") {
            // 止まった renderer の窓。`close()` は renderer の `beforeunload` を待つので、`destroy()`。
            // `destroy()` は `close` を出さないので、窓の大きさ・位置をここで記録する。
            deps.captureWindowState(window);
            window.destroy();
          } else {
            window.close();
          }
          return;
        case "resume-quit": {
          // 受理された（同じ試みが再開の段階に入った）時だけ、reducer が latch・終了へ進む。
          const accepted = deps.quit.resume(effect.attemptId);
          dispatch({ type: "quit-resume-result", attemptId: effect.attemptId, accepted });
          return;
        }
        case "continue-quit":
          deps.quit.quitApp();
          return;
        case "abandon-attempt":
          deps.quit.abandon(effect.attemptId);
          return;
        case "reload":
          if (!window.isDestroyed()) target.reload();
          return;
        case "clear-dirty":
          deps.clearDirty(webContentsId);
          return;
      }
    }

    // 落ちた（`clean-exit` は、普通に終わった renderer）。
    contents.on("render-process-gone", (_event, details) => {
      if (details.reason === "clean-exit") return;
      // 破棄した窓（止まった renderer を `destroy()` した後など）は、確認を出す所が無い。
      if (window.isDestroyed()) return;
      dispatch({
        type: "gone",
        dirty: target.isDirty(),
        closing: deps.forceClose.has(windowId) || deps.quit.isResuming(),
      });
    });
    // main frame の読み込み。落ちた印・流れ・答えの受け口を消す。
    // DOCUMENT-AUTOSAVE1: 閉じる側へ進んだ後、編集画面の `beforeunload` が閉じるのを止めた（窓は残る）。
    // 流れはもう終わっているので、編集画面へ「閉じずに終わった」を送る（送るだけ。判断は変えない）。
    contents.on("will-prevent-unload", () => {
      if (state.flow.kind === "idle") notifyCloseFlow(false);
    });
    contents.on("did-navigate", () => {
      dispatch({ type: "navigated" });
    });
    window.once("closed", () => {
      dispatch({ type: "closed" });
      // 念のための片づけ（reducer の「すること」で、すでに空のはず）。
      for (const open of dialogs.values()) open.controller.abort();
      dialogs.clear();
      for (const handle of timers.values()) clearTimer(handle);
      timers.clear();
      for (const token of [...requestIds.keys()]) forgetRequest(token);
      bound.delete(windowId);
    });

    bound.set(windowId, {
      windowId,
      state: () => state,
      dialogCount: () => dialogs.size,
      timerCount: () => timers.size,
    });

    return {
      closeRequested(dirty) {
        const quitAttemptId = deps.quit.explicitAttemptId();
        const intent = resolveDirtyCloseIntent({
          explicitQuitRequested: quitAttemptId !== null,
          platform: deps.platform,
          otherOpenWindowCount: deps.otherOpenWindowCount(window),
        });
        return dispatch({ type: "close-requested", dirty, intent, quitAttemptId });
      },
    };
  }

  return {
    bind,
    answer(requestId, ok) {
      pendingRequests.get(requestId)?.(ok);
    },
    isCloseFlowOpen: (windowId) => {
      const entry = bound.get(windowId);
      return entry !== undefined && isOpen(entry.state());
    },
    openCloseFlowWindowIds: () => [...bound.values()].filter((entry) => isOpen(entry.state())).map((entry) => entry.windowId),
    forgetAllRequests() {
      pendingRequests.clear();
    },
    snapshot: () => ({
      windows: [...bound.values()].map((entry) => ({
        windowId: entry.windowId,
        flow: entry.state().flow.kind,
        gone: entry.state().gone,
        dialogs: entry.dialogCount(),
        timers: entry.timerCount(),
      })),
      requests: pendingRequests.size,
    }),
  };
}
