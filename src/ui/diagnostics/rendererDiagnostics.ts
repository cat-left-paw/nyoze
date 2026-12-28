/**
 * DIAG-LOG1: renderer（編集の窓）から main の診断ログへ出来事を送る。
 *
 * 送るのは `display-settings`（開いた・閉じた）、`renderer-error`（`error`・`unhandledrejection`）、
 * `autosave-paused`（DOCUMENT-AUTOSAVE1: 自動保存を止めた理由）だけ。
 * main が許可の一覧で確かめ、例外の文とスタックは main が伏せてから書く（ここでは書く形を決めない）。
 * 送れなくても、renderer の動きを変えない（例外を投げない・既定の動きを止めない）。
 */

type DiagnosticsBridge = { record: (event: string, fields?: Record<string, unknown>) => void };

function bridge(): DiagnosticsBridge | undefined {
  return typeof window === "undefined" ? undefined : window.nyozeBridge?.diagnostics;
}

export function recordRendererDiagnostics(event: "display-settings" | "renderer-error" | "autosave-paused", fields: Record<string, unknown>): void {
  try {
    bridge()?.record(event, fields);
  } catch {
    // 記録の失敗で動きを変えない。
  }
}

function errorFields(value: unknown): Record<string, unknown> {
  if (value instanceof Error) {
    const code = (value as { code?: unknown }).code;
    return {
      name: value.name,
      ...(typeof code === "string" ? { code } : {}),
      message: value.message,
      stack: value.stack,
    };
  }
  return { message: typeof value === "string" ? value : "" };
}

let installed = false;

/** 編集の窓だけで 1 回呼ぶ。既定の動き（コンソールへの出力など）は止めない。 */
export function installRendererErrorDiagnostics(target: Window = window): void {
  if (installed) return;
  installed = true;
  target.addEventListener("error", (event: ErrorEvent) => {
    const fields = event.error !== undefined && event.error !== null ? errorFields(event.error) : { message: event.message };
    recordRendererDiagnostics("renderer-error", {
      kind: "error",
      ...fields,
      ...(typeof fields.message === "string" && fields.message !== "" ? {} : { message: event.message }),
      line: event.lineno,
      col: event.colno,
    });
  });
  target.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    recordRendererDiagnostics("renderer-error", { kind: "unhandledrejection", ...errorFields(event.reason) });
  });
}
