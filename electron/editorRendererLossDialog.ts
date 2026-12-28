/**
 * RECOVERY-RENDERER-GONE1 (R4): 編集画面が落ちた・止まった時の確認（G・L・W）の文と並び（pure）。
 *
 * - `response`（`buttons` の index）の意味は、必ず `buttonIndex` で決める（文字列で判定しない）。
 * - 安全な側（G・L は「読み込み直す」、W は「閉じずに待つ」）が既定と Esc。
 * - macOS では安全な側を最後に置く（APP-DIRTY-DIALOG-FOCUS1: フルキーボードアクセスの focus の枠は、
 *   `buttons` の最後のボタンに付き、Space 1 回でそのボタンを押す）。ほかの platform では最初に置く
 *   （未保存の確認の「キャンセル」と同じ位置）。
 * - 文は `uiTextRegistry.ts` の `rendererLoss.*`。言語はメニューと同じ（`getUiText` の label）。
 */
import type { UiLanguageMode } from "../src/settings/types";
import { getUiText, resolveUiTextLocale, type UiTextKey, type UiTextLocale } from "../src/ui/i18n/uiText";
import type { RendererLossDialogRequest } from "./editorRendererLoss";

/** 控えの数と、そのうち一番新しい時刻（`recoveryStore` の `summary()`）。 */
export type RendererLossSnapshots = {
  readonly count: number;
  readonly latestSavedAt: string | null;
};

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/**
 * 控えの時刻の書き方（設計 §5）。その PC の時刻で、同じ日なら「14:05」、違う日なら「12月17日 23:58」
 * （英語は `Dec 17, 23:58`）。時刻として読めなければ null。
 */
export function formatRendererLossSavedAt(savedAt: string | null, now: Date, locale: UiTextLocale): string | null {
  if (savedAt === null) return null;
  const at = new Date(savedAt);
  if (!Number.isFinite(at.getTime()) || !Number.isFinite(now.getTime())) return null;
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`;
  const sameDay =
    at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
  if (sameDay) return time;
  return locale === "ja"
    ? `${at.getMonth() + 1}月${at.getDate()}日 ${time}`
    : `${EN_MONTHS[at.getMonth()]} ${at.getDate()}, ${time}`;
}

/** G・L・W のどれか（未保存の確認は `buildDirtyCloseDialogCopy`）。 */
export type RendererLossDialogCopyRequest = Exclude<RendererLossDialogRequest, { kind: "dirty" }>;

export type RendererLossDialogCopyInput = {
  readonly request: RendererLossDialogCopyRequest;
  readonly platform: NodeJS.Platform;
  readonly language: UiLanguageMode;
  readonly snapshots: RendererLossSnapshots;
  /** 時刻の「同じ日」を決める今。 */
  readonly now: Date;
};

/** 安全な側（`safe`）と閉じる側（`close`）の、`buttons` の中の番号。 */
export type RendererLossDialogButtonIndex = {
  readonly safe: number;
  readonly close: number;
};

export type RendererLossDialogCopy = {
  readonly title: string;
  readonly message: string;
  readonly detail: string;
  readonly buttons: readonly string[];
  readonly defaultId: number;
  readonly cancelId: number;
  /** 安全な側の意味。G・L は `reload`、W は `wait`。 */
  readonly safeChoice: "reload" | "wait";
  readonly buttonIndex: RendererLossDialogButtonIndex;
};

export function resolveRendererLossDialogButtonIndex(platform: NodeJS.Platform): RendererLossDialogButtonIndex {
  return platform === "darwin" ? { close: 0, safe: 1 } : { safe: 0, close: 1 };
}

/**
 * `response` の意味。閉じる側の番号にちょうど当たった時だけ `close`、ほかは安全な側（fail-closed）。
 * 確認を `signal` で閉じた時（`aborted`）は、利用者の選択ではないので null。
 */
export function resolveRendererLossDialogChoice(
  copy: Pick<RendererLossDialogCopy, "buttonIndex" | "safeChoice">,
  response: unknown,
  aborted: boolean,
): "reload" | "wait" | "close" | null {
  if (aborted) return null;
  return response === copy.buttonIndex.close ? "close" : copy.safeChoice;
}

function withTime(text: string, time: string): string {
  return text.split("{time}").join(time);
}

export function buildRendererLossDialogCopy(input: RendererLossDialogCopyInput): RendererLossDialogCopy {
  const { request, platform, language, snapshots, now } = input;
  const t = (key: UiTextKey) => getUiText(language, key);
  const kept = snapshots.count > 0;
  const time = kept ? formatRendererLossSavedAt(snapshots.latestSavedAt, now, resolveUiTextLocale(language, "label")) : null;
  const quit = request.kind !== "gone" && request.intent === "app-quit";
  const buttonIndex = resolveRendererLossDialogButtonIndex(platform);

  let title: string, message: string, detail: string, safe: string, close: string;
  if (request.kind === "wait") {
    title = t("rendererLoss.wait.title");
    message = t("rendererLoss.wait.message");
    const first = !kept
      ? t("rendererLoss.wait.detail.none")
      : time === null
        ? t("rendererLoss.wait.detail.snapshotNoTime")
        : withTime(t("rendererLoss.wait.detail.snapshot"), time);
    const then =
      request.choice === "save"
        ? t(quit ? "rendererLoss.wait.then.saveQuit" : "rendererLoss.wait.then.saveClose")
        : t(quit ? "rendererLoss.wait.then.discardQuit" : "rendererLoss.wait.then.discardClose");
    detail = `${first}${resolveUiTextLocale(language, "label") === "ja" ? "" : " "}${then}`;
    safe = t("rendererLoss.button.wait");
    close = kept
      ? t(quit ? "rendererLoss.button.keepAndQuit" : "rendererLoss.button.keepAndClose")
      : t(quit ? "rendererLoss.button.quitWithoutSaving" : "rendererLoss.button.closeWithoutSaving");
  } else {
    title = t("rendererLoss.gone.title");
    message = t("rendererLoss.gone.message");
    // L は、未保存があった時だけ出る。
    const hadUnsaved = request.kind === "lost" || request.hadUnsaved;
    detail = !hadUnsaved
      ? t("rendererLoss.gone.detail.clean")
      : !kept
        ? t("rendererLoss.gone.detail.lost")
        : time === null
          ? t("rendererLoss.gone.detail.snapshotNoTime")
          : withTime(t("rendererLoss.gone.detail.snapshot"), time);
    safe = t("rendererLoss.button.reload");
    close =
      request.kind === "gone"
        ? t("rendererLoss.button.closeWindow")
        : kept
          ? t(quit ? "rendererLoss.button.keepAndQuit" : "rendererLoss.button.keepAndClose")
          : t(quit ? "rendererLoss.button.quit" : "rendererLoss.button.close");
  }

  const buttons: string[] = [];
  buttons[buttonIndex.safe] = safe;
  buttons[buttonIndex.close] = close;
  return {
    title,
    message,
    detail,
    buttons,
    defaultId: buttonIndex.safe,
    cancelId: buttonIndex.safe,
    safeChoice: request.kind === "wait" ? "wait" : "reload",
    buttonIndex,
  };
}
