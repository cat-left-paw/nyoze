/**
 * PUBLICATION-EXPORT-PV-CLOSE1: PDF の書き出し中に、窓を閉じる・アプリを終了するときの確認（main だけで完結する）。
 *
 * 作者の決定（設計 §15 の第 44 版）: 書き出し中に窓を閉じる・終了するときは確認を出す。[書き出しを止めて閉じる] [キャンセル]。
 * キャンセルが既定。Space・Esc はキャンセル。
 *
 * この module は 3 つを持つ。
 *
 * 1. **判定**（`decideExportCloseGuard`。純粋）: 「そのまま進める・確認を出す・止めて何もしない」を決める。
 *    - 確認を出すのは、PDF の書き出しの job が「書き出し中」（`isPublicationExportInProgress`。保存先を選んだ後から job が
 *      終わるまで。abort 済みは数えない）で、その close・終了が job を止めるときだけ: 持ち主の窓を閉じる、持ち主がプレビューの窓で
 *      最後の編集の窓を閉じる（従う窓が閉じる）、アプリの終了。持ち主でない編集の窓（ほかに編集の窓が残る）では出さない。
 *    - **聞かない場面**: 終了の試みの間（`appQuitIntent` が `idle` でない）と、force-close の latch で閉じる窓（未保存の確認で、
 *      すでに閉じる・終了すると答えた後）。確認で close・終了を止めると、古い終了の意図・latch が残るため。編集の窓が 1 つも
 *      残っていないときのプレビューの窓の close（従う窓としての close）も同じ場面なので、通す。
 *    - **再入**: 確認が開いている間（「止める」と答えてから job が終わるまでを含む）の、確認の要る close・同じ窓の close・終了は、
 *      2 枚目を出さずに止める。終了は、確認が 1 つでも開いていれば止める（呼び出し側は `quit-requested` を dispatch しない）。
 *    - 未保存の確認が開いている窓には重ねない（その窓が親になる場面は、止めて何もしない）。
 * 2. **文言と並び**（`buildExportCloseDialogCopy`。純粋）: 未保存の確認（`buildDirtyCloseDialogCopy`）と同じ規則。判定はボタンの
 *    index の表（`buttonIndex`）で行い、文字列では判定しない。macOS は `[止める, キャンセル]`（キャンセルが最後。フルキーボード
 *    アクセスの枠が付くのは最後のボタン。`APP-DIRTY-DIALOG-FOCUS1`）、それ以外は `[キャンセル, 止める]`。`defaultId` =
 *    `cancelId` = キャンセル。
 * 3. **調整役**（`createExportCloseGuard`）: 確認を出して答えを待ち、「止める」なら**確認を出したときの job の id だけ**を
 *    abort し、その job が終わるのを待ってから（`whenJobEnded`。timer・polling を使わない）、元の操作（窓をもう一度閉じる・
 *    `app.quit()` をもう一度呼ぶ）をやり直す。やり直した操作は、ふつうの close・終了として今までの判定（未保存の確認、新しく
 *    始まった別の job の確認）を通る。キャンセル・表に無い `response`・dialog の失敗・親の窓が壊れた、は何も変えない
 *    （終了の意図・force-close の latch に触れない）。
 *
 * Electron の実物は import しない（deps で受ける。unit で偽物を渡せる）。renderer・preload・IPC には何も足さない。
 */
import type { AppQuitIntentState, DirtyCloseIntent } from "./appQuitIntent";
import { resolveDirtyCloseIntent } from "./appQuitIntent";
import { isPublicationExportInProgress, type PublicationExportJobSnapshot } from "./publicationExportJobs";

// ─── 判定 ────────────────────────────────────────────────────────────────────────

/** 閉じる対象。 */
export type ExportCloseTarget =
  /** 編集の窓の `close`。`isLastEditor`: 登録された編集の窓がこの 1 つだけ（閉じると従う窓も閉じる）。 */
  | { readonly kind: "editor-window"; readonly windowId: number; readonly webContentsId: number; readonly isLastEditor: boolean }
  /** プレビューの窓の `close`。 */
  | { readonly kind: "preview-window"; readonly windowId: number; readonly webContentsId: number }
  /** アプリの終了（`before-quit`）。 */
  | { readonly kind: "app-quit" };

export type ExportCloseGuardInput = {
  readonly job: PublicationExportJobSnapshot | null;
  readonly target: ExportCloseTarget;
  /** 終了の意図（`appQuitIntent` の `kind`）。 */
  readonly quitIntentKind: AppQuitIntentState["kind"];
  /** 対象の窓に force-close の latch が付いているか（終了では `false`）。 */
  readonly forceCloseLatched: boolean;
  /** 開いている書き出しの確認の親の窓の id（無ければ `null`。「止める」の後、job が終わるのを待つ間も含む）。 */
  readonly promptWindowId: number | null;
  /** プレビューの窓の UI の webContents の id（窓が無ければ `null`）。 */
  readonly previewWebContentsId: number | null;
  /** 登録された編集の窓の数。 */
  readonly editorWindowCount: number;
  /** 確認の親になる窓の id（窓の close は対象の窓、終了は持ち主の窓。分からなければ `null`）。 */
  readonly parentWindowId: number | null;
  /** 確認の親になる窓に、未保存の確認が開いているか。 */
  readonly dirtyDialogOpenOnParent: boolean;
};

export type ExportCloseGuardDecision =
  /** そのまま進める（今までの流れ）。 */
  | { readonly kind: "proceed" }
  /** 止めて何もしない（再入など）。 */
  | { readonly kind: "block" }
  /** 止めて、確認を出す。 */
  | { readonly kind: "prompt"; readonly jobId: string; readonly parentWindowId: number };

const PROCEED: ExportCloseGuardDecision = { kind: "proceed" };
const BLOCK: ExportCloseGuardDecision = { kind: "block" };

/** その close・終了が、job を止めるか（持ち主の窓が閉じるか）。 */
function stopsJob(job: PublicationExportJobSnapshot, input: ExportCloseGuardInput): boolean {
  const target = input.target;
  switch (target.kind) {
    case "app-quit":
      return true;
    case "preview-window":
      return job.ownerId === target.webContentsId;
    case "editor-window":
      if (job.ownerId === target.webContentsId) return true;
      // 最後の編集の窓を閉じると、従う窓（プレビュー）も閉じる。
      return target.isLastEditor && input.previewWebContentsId !== null && job.ownerId === input.previewWebContentsId;
  }
}

export function decideExportCloseGuard(input: ExportCloseGuardInput): ExportCloseGuardDecision {
  const target = input.target;
  // 聞かない場面: 終了の試みの間・force-close の latch で閉じる窓（未保存の確認で、すでに答えた後）。
  if (input.quitIntentKind !== "idle") return PROCEED;
  if (target.kind !== "app-quit" && input.forceCloseLatched) return PROCEED;
  // 従う窓としての close（編集の窓がもう無い）は通す。プレビューだけを残さない。
  if (target.kind === "preview-window" && input.editorWindowCount === 0) return PROCEED;
  // 再入: 確認が 1 つでも開いている間の終了、確認が開いている窓そのものの close は、止めて何もしない。
  if (input.promptWindowId !== null) {
    if (target.kind === "app-quit") return BLOCK;
    if (target.windowId === input.promptWindowId) return BLOCK;
  }
  const job = input.job;
  if (!job || !isPublicationExportInProgress(job) || !stopsJob(job, input)) return PROCEED;
  // 確認は同時に 1 つ。
  if (input.promptWindowId !== null) return BLOCK;
  // 親の窓が分からない（持ち主の窓がもう無い）: 出せる所が無い。job は持ち主の窓と一緒に止まるので、今までの流れへ。
  if (input.parentWindowId === null) return PROCEED;
  // 未保存の確認が開いている窓には重ねない（未保存の確認の答えが先）。
  if (input.dirtyDialogOpenOnParent) return BLOCK;
  return { kind: "prompt", jobId: job.jobId, parentWindowId: input.parentWindowId };
}

// ─── 文言と並び ──────────────────────────────────────────────────────────────────

/** 確認の「並びでの index」の表。判定は必ずこの表で行う（文字列で判定しない）。 */
export type ExportCloseDialogButtonIndex = { readonly stop: number; readonly cancel: number };

/** macOS 以外: `[キャンセル, 止める]`。 */
export const EXPORT_CLOSE_DIALOG_BUTTON_INDEX_STANDARD: ExportCloseDialogButtonIndex = { cancel: 0, stop: 1 };
/** macOS: `[止める, キャンセル]`。キャンセルが最後（フォーカスの枠が付くボタン。Space 1 回で押される）。 */
export const EXPORT_CLOSE_DIALOG_BUTTON_INDEX_DARWIN: ExportCloseDialogButtonIndex = { stop: 0, cancel: 1 };

export function resolveExportCloseDialogButtonIndex(platform: NodeJS.Platform): ExportCloseDialogButtonIndex {
  return platform === "darwin" ? EXPORT_CLOSE_DIALOG_BUTTON_INDEX_DARWIN : EXPORT_CLOSE_DIALOG_BUTTON_INDEX_STANDARD;
}

export type ExportCloseDialogLanguage = "ja" | "en";

export type ExportCloseDialogCopy = {
  readonly title: string;
  readonly message: string;
  readonly detail: string;
  readonly buttons: readonly string[];
  readonly defaultId: number;
  readonly cancelId: number;
  /** `response`（`buttons` の index）から意味を決める表。 */
  readonly buttonIndex: ExportCloseDialogButtonIndex;
};

const EXPORT_CLOSE_DIALOG_TEXT = {
  ja: {
    title: "書き出し中です",
    cancel: "キャンセル",
    "window-close": {
      message: "PDF を書き出しています。ウインドウを閉じますか？",
      detail: "閉じると、書き出しを止めます。",
      stop: "書き出しを止めて閉じる",
    },
    "app-quit": {
      message: "PDF を書き出しています。終了しますか？",
      detail: "終了すると、書き出しを止めます。",
      stop: "書き出しを止めて終了",
    },
  },
  en: {
    title: "Export in progress",
    cancel: "Cancel",
    "window-close": {
      message: "A PDF is being exported. Close the window?",
      detail: "Closing will stop the export.",
      stop: "Stop Export and Close",
    },
    "app-quit": {
      message: "A PDF is being exported. Quit Nyoze?",
      detail: "Quitting will stop the export.",
      stop: "Stop Export and Quit",
    },
  },
} as const;

/** メニューの言語（`ja`・`en`・`mixed`）から、確認の言語。英語は `en` のときだけ（`mixed` は日本語）。 */
export function resolveExportCloseDialogLanguage(uiLanguageMode: string): ExportCloseDialogLanguage {
  return uiLanguageMode === "en" ? "en" : "ja";
}

/**
 * 語彙（閉じる・終了）・platform・言語ごとの文言と並び。`title` は語彙・platform に依らず同じ（言語ごとに 1 つ）。
 * `defaultId` = `cancelId` = キャンセル（macOS では既定の青いボタンが無く、Return は何も起きない。Space・Esc はキャンセル）。
 */
export function buildExportCloseDialogCopy(
  intent: DirtyCloseIntent,
  platform: NodeJS.Platform,
  language: ExportCloseDialogLanguage,
): ExportCloseDialogCopy {
  const buttonIndex = resolveExportCloseDialogButtonIndex(platform);
  const text = EXPORT_CLOSE_DIALOG_TEXT[language];
  const variant = text[intent];
  const buttons: string[] = [];
  buttons[buttonIndex.stop] = variant.stop;
  buttons[buttonIndex.cancel] = text.cancel;
  return {
    title: text.title,
    message: variant.message,
    detail: variant.detail,
    buttons,
    defaultId: buttonIndex.cancel,
    cancelId: buttonIndex.cancel,
    buttonIndex,
  };
}

export type ExportCloseDialogAnswer = "stop" | "cancel";

/** `response` の意味。「止める」の index だけが止める。表に無い値・数でない値はキャンセル（止めない）。 */
export function resolveExportCloseDialogAnswer(copy: ExportCloseDialogCopy, response: unknown): ExportCloseDialogAnswer {
  return response === copy.buttonIndex.stop ? "stop" : "cancel";
}

// ─── 調整役 ──────────────────────────────────────────────────────────────────────

export type ExportCloseGuardMessageBoxOptions = {
  type: "warning";
  buttons: string[];
  defaultId: number;
  cancelId: number;
  title: string;
  message: string;
  detail: string;
};

export type ExportCloseGuardDeps = {
  platform: NodeJS.Platform;
  /** メニューの言語（`currentMenuUiLanguageMode`）。 */
  uiLanguageMode: () => string;
  /** 今の job（`publicationExportJobs.current()`）。 */
  currentJob: () => PublicationExportJobSnapshot | null;
  /** job を止める（id が今の job と一致するときだけ）。 */
  abortJob: (jobId: string) => boolean;
  /** job の終わりを待つ（今の job でなければ、すぐ）。 */
  whenJobEnded: (jobId: string) => Promise<void>;
  /** 終了の意図の `kind`。 */
  quitIntentKind: () => AppQuitIntentState["kind"];
  isForceCloseLatched: (windowId: number) => boolean;
  /** その窓に未保存の確認が開いているか。 */
  isDirtyDialogOpen: (windowId: number) => boolean;
  /** 登録された編集の窓の数。 */
  editorWindowCount: () => number;
  /** プレビューの窓の UI の webContents の id（無ければ `null`）。 */
  previewWebContentsId: () => number | null;
  /** webContents の id から、その窓の id（窓が無い・壊れていれば `null`）。終了の確認の親（持ち主の窓）を決める。 */
  windowIdOfWebContents: (webContentsId: number) => number | null;
  /** 語彙の決め方（`resolveDirtyCloseIntent`）に渡す、その窓のほかに開いている窓の数。 */
  otherOpenWindowCount: (windowId: number) => number;
  isWindowDestroyed: (windowId: number) => boolean;
  /** 窓を前に出す（終了の確認の前。最小化していれば戻す）。 */
  revealWindow: (windowId: number) => void;
  /** 親の窓に確認を出す。窓が無ければ reject してよい（キャンセルになる）。 */
  showMessageBox: (parentWindowId: number, options: ExportCloseGuardMessageBoxOptions) => Promise<{ response: number }>;
  /** 元の操作のやり直し: 窓をもう一度閉じる（壊れていれば何もしない）。 */
  closeWindow: (windowId: number) => void;
  /** 元の操作のやり直し: `app.quit()` をもう一度呼ぶ。 */
  quitApp: () => void;
  warn?: (message: string) => void;
};

export type ExportCloseGuardPromptState = {
  /** 確認の親の窓。 */
  readonly windowId: number;
  /** 確認の対象の job。 */
  readonly jobId: string;
  readonly target: ExportCloseTarget["kind"];
  /** `open`: 確認が開いている。`stopping`: 「止める」と答えて、job が終わるのを待っている。 */
  readonly phase: "open" | "stopping";
};

export type ExportCloseGuard = {
  /** 編集の窓の `close`。`true` なら、呼び出し側が `preventDefault()` して戻る（未保存の確かめへ進まない）。 */
  interceptEditorWindowClose: (window: { windowId: number; webContentsId: number }) => boolean;
  /** プレビューの窓の `close`。`true` なら `preventDefault()`。 */
  interceptPreviewWindowClose: (window: { windowId: number; webContentsId: number }) => boolean;
  /** `before-quit`。`true` なら、呼び出し側が `preventDefault()` して、**`quit-requested` を dispatch しないで**戻る。 */
  interceptBeforeQuit: () => boolean;
  /** 開いている確認（試験・診断）。 */
  promptState: () => ExportCloseGuardPromptState | null;
};

export function createExportCloseGuard(deps: ExportCloseGuardDeps): ExportCloseGuard {
  type PromptRecord = { -readonly [K in keyof ExportCloseGuardPromptState]: ExportCloseGuardPromptState[K] };
  let prompt: PromptRecord | null = null;

  /**
   * 開いている確認の親の窓。親の窓がもう壊れていれば、その確認は無いものとして扱う（dialog はキャンセルで返る途中）。
   * 窓が 1 つも無くなった後の終了（Windows・Linux の `window-all-closed` → `app.quit()`）を、壊れた窓の確認で止めないため。
   */
  const activePromptWindowId = (): number | null =>
    prompt !== null && !deps.isWindowDestroyed(prompt.windowId) ? prompt.windowId : null;

  const decide = (target: ExportCloseTarget): { decision: ExportCloseGuardDecision; job: PublicationExportJobSnapshot | null } => {
    const job = deps.currentJob();
    const parentWindowId = target.kind === "app-quit" ? (job ? deps.windowIdOfWebContents(job.ownerId) : null) : target.windowId;
    const decision = decideExportCloseGuard({
      job,
      target,
      quitIntentKind: deps.quitIntentKind(),
      forceCloseLatched: target.kind === "app-quit" ? false : deps.isForceCloseLatched(target.windowId),
      promptWindowId: activePromptWindowId(),
      previewWebContentsId: deps.previewWebContentsId(),
      editorWindowCount: deps.editorWindowCount(),
      parentWindowId,
      dirtyDialogOpenOnParent: parentWindowId !== null && deps.isDirtyDialogOpen(parentWindowId),
    });
    return { decision, job };
  };

  /** 確認を出す。答えの後、「止める」なら job を止め、終わるのを待ってから `retry`。 */
  const open = (target: ExportCloseTarget, jobId: string, parentWindowId: number, retry: () => void): void => {
    const intent = resolveDirtyCloseIntent({
      explicitQuitRequested: target.kind === "app-quit",
      platform: deps.platform,
      otherOpenWindowCount: deps.otherOpenWindowCount(parentWindowId),
    });
    const copy = buildExportCloseDialogCopy(intent, deps.platform, resolveExportCloseDialogLanguage(deps.uiLanguageMode()));
    const state: PromptRecord = { windowId: parentWindowId, jobId, target: target.kind, phase: "open" };
    prompt = state;
    const settle = (): void => {
      if (prompt === state) prompt = null;
    };
    let shown: Promise<{ response: number }>;
    try {
      shown = deps.showMessageBox(parentWindowId, {
        type: "warning",
        buttons: [...copy.buttons],
        defaultId: copy.defaultId,
        cancelId: copy.cancelId,
        title: copy.title,
        message: copy.message,
        detail: copy.detail,
      });
    } catch (error) {
      shown = Promise.reject(error);
    }
    void shown
      .then(async (result) => {
        // 親の窓が壊れた・表に無い `response` はキャンセル（止めない・やり直さない）。
        if (deps.isWindowDestroyed(parentWindowId)) return;
        if (resolveExportCloseDialogAnswer(copy, result?.response) !== "stop") return;
        state.phase = "stopping";
        // 確認を出したときの job の id だけを止める（もう終わっていれば何もしない。別の job は止めない）。
        deps.abortJob(jobId);
        await deps.whenJobEnded(jobId);
        settle();
        retry();
      })
      .catch((error: unknown) => {
        // dialog の失敗は fail-closed（何も止めない・閉じない）。
        deps.warn?.("export close dialog failed: " + (error instanceof Error ? error.message : String(error)));
      })
      .finally(settle);
  };

  const interceptWindow = (target: Extract<ExportCloseTarget, { windowId: number }>): boolean => {
    const { decision } = decide(target);
    if (decision.kind === "proceed") return false;
    if (decision.kind === "prompt") {
      const windowId = target.windowId;
      open(target, decision.jobId, decision.parentWindowId, () => {
        if (!deps.isWindowDestroyed(windowId)) deps.closeWindow(windowId);
      });
    }
    return true;
  };

  return {
    interceptEditorWindowClose: ({ windowId, webContentsId }) =>
      interceptWindow({ kind: "editor-window", windowId, webContentsId, isLastEditor: deps.editorWindowCount() <= 1 }),
    interceptPreviewWindowClose: ({ windowId, webContentsId }) =>
      interceptWindow({ kind: "preview-window", windowId, webContentsId }),
    interceptBeforeQuit: () => {
      const target: ExportCloseTarget = { kind: "app-quit" };
      const { decision } = decide(target);
      if (decision.kind === "proceed") return false;
      if (decision.kind === "prompt") {
        // 窓を 1 つも閉じる前に、持ち主の窓を前に出して、その窓に出す。
        try {
          deps.revealWindow(decision.parentWindowId);
        } catch {
          // 前に出せなくても、確認は出す。
        }
        open(target, decision.jobId, decision.parentWindowId, () => deps.quitApp());
      }
      return true;
    },
    promptState: () => (prompt ? { ...prompt } : null),
  };
}
