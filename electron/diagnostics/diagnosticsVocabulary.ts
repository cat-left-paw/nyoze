/**
 * DIAG-LOG1: 診断ログの語彙（純粋）。
 *
 * 診断ログに書く文字列は、ここで決めた語と、数・真偽だけにする（例外の文とスタックは
 * `diagnosticsRedaction.ts` で伏せてから書く）。renderer から届く出来事は、ここの
 * 許可の一覧（`RENDERER_EVENT_SPECS`）で main が確かめる。名前が一覧にない出来事は丸ごと
 * 捨て、一覧にない項目・型の合わない値は捨てる。
 */

import { CLEAR_CAUSES, RECOVERY_ERRORS, WRITE_CAUSES } from "../../src/ui/recovery/recoverySnapshot";
import { RECOVERY_ITEM_STATES, RECOVERY_RESTORE_ERRORS } from "../../src/ui/recovery/recoveryRestore";
import { normalizeErrorCode, normalizeErrorName, redactErrorMessage, redactStack } from "./diagnosticsRedaction";

/** どの process の出来事か（`p`）。 */
export const DIAGNOSTICS_PROCESS_KINDS = [
  "main",
  "renderer",
  "page-viewer",
  "export-preview",
  "print",
  "other",
  "gpu",
  "utility",
  "zygote",
  "sandbox-helper",
  "pepper-plugin",
  "pepper-plugin-broker",
  "browser",
  "tab",
  "unknown",
] as const;
export type DiagnosticsProcessKind = (typeof DIAGNOSTICS_PROCESS_KINDS)[number];

const PROCESS_KIND_SET: ReadonlySet<string> = new Set(DIAGNOSTICS_PROCESS_KINDS);

/**
 * Electron の process の種類（`child-process-gone` の `type`、`getAppMetrics()` の `type`）を、
 * 小文字・空白を `-` にした語へ。一覧にない値は `unknown`。
 */
export function childProcessKind(type: unknown): DiagnosticsProcessKind {
  if (typeof type !== "string") return "unknown";
  const normalized = type.trim().toLowerCase().replace(/\s+/g, "-");
  return PROCESS_KIND_SET.has(normalized) ? (normalized as DiagnosticsProcessKind) : "unknown";
}

/** main と renderer の出来事の名前（書く名前の全部）。前回の終わり方の `lastEv` もこの一覧で確かめる。 */
export const DIAGNOSTICS_EVENT_NAMES = [
  "run-start",
  "run-env",
  "run-end",
  "log-resumed",
  "dropped",
  "render-process-gone",
  "child-process-gone",
  "unresponsive",
  "responsive",
  "main-stall",
  "main-error",
  "renderer-error",
  "hb",
  "window-created",
  "did-finish-load",
  "focus",
  "blur",
  "close-requested",
  "dirty-dialog",
  "renderer-lost-dialog",
  "renderer-wait-dialog",
  "before-quit",
  "will-quit",
  "session-end",
  "suspend",
  "resume",
  "settings-write",
  "menu-rebuild",
  "doc-open",
  "doc-save",
  "autosave-paused",
  "recovery-write",
  "recovery-clear",
  "recovery-error",
  "recovery-scan",
  "recovery-restore",
  "recovery-trash",
  "display-settings",
  "wer-summary",
] as const;
export type DiagnosticsEventName = (typeof DIAGNOSTICS_EVENT_NAMES)[number];

const EVENT_NAME_SET: ReadonlySet<string> = new Set(DIAGNOSTICS_EVENT_NAMES);

export function isDiagnosticsEventName(value: unknown): value is DiagnosticsEventName {
  return typeof value === "string" && EVENT_NAME_SET.has(value);
}

/** `render-process-gone`・`child-process-gone` の `reason`（Electron の値）。一覧にない値は `other`。 */
export const PROCESS_GONE_REASONS = [
  "clean-exit",
  "abnormal-exit",
  "killed",
  "crashed",
  "oom",
  "launch-failed",
  "integrity-failure",
  "memory-eviction",
] as const;

export function processGoneReason(reason: unknown): string {
  return typeof reason === "string" && (PROCESS_GONE_REASONS as readonly string[]).includes(reason) ? reason : "other";
}

/** 拡張子の語（文書の名前は書かない。拡張子もこの一覧に当たらなければ `other`）。 */
export function documentExtensionKind(filePath: string): "md" | "markdown" | "txt" | "text" | "other" | "none" {
  const base = filePath.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "none";
  const ext = base.slice(dot + 1).toLowerCase();
  if (ext === "md" || ext === "markdown" || ext === "txt" || ext === "text") return ext;
  return "other";
}

/** 大きさの段階（D-13）。 */
export function sizeBucket(bytes: number): "<10KB" | "<100KB" | "<1MB" | "<5MB" | ">=5MB" {
  if (!Number.isFinite(bytes) || bytes < 10 * 1024) return "<10KB";
  if (bytes < 100 * 1024) return "<100KB";
  if (bytes < 1024 * 1024) return "<1MB";
  if (bytes < 5 * 1024 * 1024) return "<5MB";
  return ">=5MB";
}

/** 文書を開いた結果の語（`DocumentReadIpcResult` の `errorKind`）。 */
export const DOC_OPEN_RESULTS = ["ok", "validation", "too-large", "decode-failed", "not-file", "read-failed", "other"] as const;
/** 保存の結果の語（`classifySaveError` の `errorKind` と、競合・取り消し）。 */
export const DOC_SAVE_RESULTS = ["ok", "conflict", "disk-full", "permission", "parent-missing", "write-failed", "other"] as const;

export function vocabularyValue<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
  return typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** STORE-DATA-LOCATION1: 見出しに書く `userData` の場所の種類と、Store 版で専用の場所にしなかった理由。パスは入れない。 */
export const STORAGE_KINDS = ["default", "dedicated", "fallback"] as const;
export const STORAGE_FALLBACK_REASONS = ["no-path", "locked", "unusable", "carry-failed"] as const;
export type StorageFallbackReason = (typeof STORAGE_FALLBACK_REASONS)[number];
export type StorageLocation =
  | { storage: "default" | "dedicated" }
  | { storage: "fallback"; storageReason: StorageFallbackReason };

export function storageHeader(location: StorageLocation): Record<string, string> {
  if (location.storage !== "fallback") return { storage: vocabularyValue(STORAGE_KINDS, location.storage, "default") };
  return { storage: "fallback", storageReason: vocabularyValue([...STORAGE_FALLBACK_REASONS, "other"], location.storageReason, "other") };
}

/** renderer の出来事の項目の型。 */
export type RendererFieldSpec =
  | { kind: "enum"; values: readonly string[] }
  | { kind: "int"; min: number; max: number }
  | { kind: "bool" }
  | { kind: "error-name" }
  | { kind: "error-code" }
  | { kind: "error-message" }
  | { kind: "error-stack" };

/**
 * renderer から受ける出来事の許可の一覧。`p` は main が送り手の窓から決めるので、ここには無い。
 * `t`・`up`・`ev`・`p` は共通の項目なので、renderer から来ても捨てる（一覧に無い）。
 */
export const RENDERER_EVENT_SPECS: ReadonlyMap<string, Readonly<Record<string, RendererFieldSpec>>> = new Map<
  string,
  Readonly<Record<string, RendererFieldSpec>>
>([
  ["display-settings", { phase: { kind: "enum", values: ["open", "close"] } }],
  // DOCUMENT-AUTOSAVE1: 自動保存を止めた（外で変更された・書けなかった）。文書の名前・パスは入れない。
  ["autosave-paused", { reason: { kind: "enum", values: ["conflict", "failed"] } }],
  [
    "renderer-error",
    {
      kind: { kind: "enum", values: ["error", "unhandledrejection"] },
      name: { kind: "error-name" },
      code: { kind: "error-code" },
      message: { kind: "error-message" },
      stack: { kind: "error-stack" },
      line: { kind: "int", min: 0, max: 10_000_000 },
      col: { kind: "int", min: 0, max: 10_000_000 },
    },
  ],
]);

function readOwn(fields: unknown, key: string): unknown {
  if (fields === null || typeof fields !== "object" || Array.isArray(fields)) return undefined;
  if (!Object.prototype.hasOwnProperty.call(fields, key)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(fields, key);
  // getter は呼ばない（値だけを読む）。
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

function validateField(spec: RendererFieldSpec, value: unknown): unknown {
  switch (spec.kind) {
    case "enum":
      return typeof value === "string" && spec.values.includes(value) ? value : undefined;
    case "int":
      return typeof value === "number" && Number.isInteger(value) && value >= spec.min && value <= spec.max
        ? value
        : undefined;
    case "bool":
      return typeof value === "boolean" ? value : undefined;
    case "error-name":
      return value === undefined ? undefined : normalizeErrorName(value);
    case "error-code":
      return normalizeErrorCode(value) ?? undefined;
    case "error-message":
      return typeof value === "string" ? redactErrorMessage(value) : undefined;
    case "error-stack": {
      if (typeof value !== "string") return undefined;
      const frames = redactStack(value);
      return frames.length > 0 ? frames : undefined;
    }
  }
}

export type ValidatedRendererEvent = { ev: string; fields: Record<string, unknown> };

/**
 * renderer から届いた出来事を確かめる。名前が一覧に無ければ `null`（丸ごと捨てる）。
 * 一覧にある項目だけを、型が合うときだけ写す（文字列は決めた語か、伏せた例外の文・スタック）。
 */
export function validateRendererEvent(name: unknown, fields: unknown): ValidatedRendererEvent | null {
  if (typeof name !== "string") return null;
  const spec = RENDERER_EVENT_SPECS.get(name);
  if (!spec) return null;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(spec)) {
    const fieldSpec = spec[key];
    const value = validateField(fieldSpec, readOwn(fields, key));
    if (value !== undefined) out[key] = value;
  }
  return { ev: name, fields: out };
}

/** Main only. Build fresh fields even when given a complete recovery request. */
export function recoveryEvent(input:
  | { ev: "recovery-write"; ms: number; bytes: number; ok: boolean; cause: unknown }
  | { ev: "recovery-clear"; cause: unknown }
  | { ev: "recovery-error"; code: unknown }
  | { ev: "recovery-scan"; ok: boolean; found: number; removed: number; unreadable: number; ms: number }
  | { ev: "recovery-restore"; phase: unknown; state: unknown; ok: boolean; code: unknown }
  | { ev: "recovery-trash"; ok: boolean; code: unknown }
) {
  // RECOVERY-RESTORE1: counts, vocabulary words and a duration only. Never a title, path, key or id.
  const count = (value: number) => Number.isFinite(value) ? Math.min(100_000, Math.max(0, Math.round(value))) : 0;
  const restoreCode = (ok: boolean, code: unknown) => ok === true ? "none" : vocabularyValue(RECOVERY_RESTORE_ERRORS, code, "other");
  switch (input.ev) {
    case "recovery-write":
      return { ev: input.ev, fields: {
        ms: Number.isFinite(input.ms) ? Math.max(0, Math.round(input.ms)) : 0,
        size: sizeBucket(input.bytes), ok: input.ok === true,
        cause: vocabularyValue(WRITE_CAUSES, input.cause, "other"),
      } };
    case "recovery-clear":
      return { ev: input.ev, fields: { cause: vocabularyValue([...CLEAR_CAUSES, "window-discard", "empty"], input.cause, "other") } };
    case "recovery-error":
      return { ev: input.ev, fields: { code: vocabularyValue(RECOVERY_ERRORS, input.code, "other") } };
    case "recovery-scan":
      return { ev: input.ev, fields: {
        ok: input.ok === true, found: count(input.found), removed: count(input.removed),
        unreadable: count(input.unreadable), ms: count(input.ms),
      } };
    case "recovery-restore":
      return { ev: input.ev, fields: {
        phase: vocabularyValue(["open", "adopt", "adopt-skipped"], input.phase, "other"),
        state: vocabularyValue([...RECOVERY_ITEM_STATES, "none"], input.state, "other"),
        ok: input.ok === true, code: restoreCode(input.ok, input.code),
      } };
    case "recovery-trash":
      return { ev: input.ev, fields: { ok: input.ok === true, code: restoreCode(input.ok, input.code) } };
  }
}

/**
 * RECOVERY-RENDERER-GONE1: 編集画面が落ちた・止まった時の確認（G・L・W）の出来事（main だけ）。
 * 決めた語と、控えの数の区分（0／1 以上）だけ。本文・名前・パス・時刻は入れない。
 */
export const RENDERER_LOST_DIALOG_KINDS = ["gone", "close"] as const;
export const RENDERER_LOST_DIALOG_CHOICES = ["reload", "close", "other"] as const;
export const RENDERER_WAIT_DIALOG_CHOICES = ["close", "wait", "answered-ok", "answered-fail", "gone"] as const;

export function rendererLossDialogEvent(input:
  | { ev: "renderer-lost-dialog"; phase: "shown" | "choice"; kind: unknown; choice: unknown; pairs: number }
  | { ev: "renderer-wait-dialog"; phase: "shown" | "choice"; choice: unknown; intent: unknown }
) {
  const phase = input.phase === "choice" ? "choice" : "shown";
  if (input.ev === "renderer-wait-dialog") {
    return { ev: input.ev, fields: {
      phase,
      ...(phase === "choice" ? { choice: vocabularyValue([...RENDERER_WAIT_DIALOG_CHOICES, "other"], input.choice, "other") } : {}),
      intent: input.intent === "app-quit" ? "app-quit" : "window-close",
    } };
  }
  return { ev: input.ev, fields: {
    phase,
    kind: vocabularyValue(RENDERER_LOST_DIALOG_KINDS, input.kind, "gone"),
    ...(phase === "choice" ? { choice: vocabularyValue(RENDERER_LOST_DIALOG_CHOICES, input.choice, "other") } : {}),
    pairs: Number.isFinite(input.pairs) && input.pairs > 0 ? "1+" : "0",
  } };
}
