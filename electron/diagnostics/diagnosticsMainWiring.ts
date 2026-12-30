/**
 * DIAG-LOG1: 診断ログを、main の process・app・ウインドウ・powerMonitor の受け口へつなぐ。
 *
 * `main.ts` に足すのは、`createDiagnosticsMain(...)` と、ここが返す関数の呼び出しだけにする（処理はここに置く）。
 *
 * 守ること（依頼文 §2）:
 * - 書くのは、決めた語・数・真偽と、伏せた例外の文だけ。文書は起動の中の通し番号（`doc#1`…）で、番号とパスの
 *   対応は memory の中だけに置く。大きさは段階。
 * - 記録のせいで動きを変えない。main の例外は `uncaughtExceptionMonitor`（`uncaughtException` の受け口を足すと、
 *   Electron の既定のエラーの画面が出なくなる）。処理されなかった Promise の拒否は、`unhandledRejection` の受け口を
 *   足すと stderr の警告が出なくなるので、Node の `warning` の出来事（既定の出力はそのまま）で見る。
 * - timer は `hb`（60 秒）と `main-stall`（1 秒おきの時計）だけ（どちらも `unref()`）。`Report.wer` を探す時間の上限
 *   （2 秒）にも 1 つ使う（探し終われば取り消す）。
 * - 書けない時は、黙ってその起動の記録を止める（`diagnosticsLog.ts`）。
 */

import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import fsPromises from "node:fs/promises";
import type { BrowserWindow, IpcMainEvent, IpcMainInvokeEvent, WebContents } from "electron";
import type { SettingsJson } from "../../src/settings/types";
import { classifySaveError } from "../atomicSave";
import { createNodeDiagnosticsFs, createRunId, DIAGNOSTICS_DIR_NAME, type DiagnosticsFs } from "./diagnosticsFs";
import type { DiagnosticsClock, DiagnosticsLog } from "./diagnosticsLog";
import { describeErrorForDiagnostics, describeWarningTextForDiagnostics } from "./diagnosticsRedaction";
import { beginDiagnosticsRun, endDiagnosticsRun } from "./diagnosticsRun";
import type { PreviousEnd } from "./diagnosticsRunMarker";
import { readDiagnosticsStartupSettings } from "./diagnosticsStartupSettings";
import {
  recoveryEvent,
  rendererLossDialogEvent,
  childProcessKind,
  DOC_OPEN_RESULTS,
  DOC_SAVE_RESULTS,
  documentExtensionKind,
  processGoneReason,
  sizeBucket,
  storageHeader,
  validateRendererEvent,
  vocabularyValue,
  type DiagnosticsEventName,
  type DiagnosticsProcessKind,
  type StorageLocation,
} from "./diagnosticsVocabulary";
import { defaultWerArchiveDir, findWerReportSummaries, type WerFs } from "./werReportSummary";
import {
  createDiagnosticsWindowTiming,
  noteWindowClosed,
  noteWindowLoadFinish,
  noteWindowLoadStart,
  noteWindowResponsive,
  noteWindowUnresponsive,
  type DiagnosticsWindowTiming,
} from "./diagnosticsWindowTiming";

export const DIAGNOSTICS_RECORD_CHANNEL = "diagnostics:record";
export const DIAGNOSTICS_CLEAR_CHANNEL = "diagnostics:clear";
export const DIAGNOSTICS_E2E_ENTRY_NAME = "__nyozeDiagnosticsE2e";

export const HEARTBEAT_INTERVAL_MS = 60_000;
export const STALL_CLOCK_INTERVAL_MS = 1000;
/** `main-stall` を書く遅れ（1 秒おきの時計が、これより遅れたとき）。 */
export const MAIN_STALL_THRESHOLD_MS = 1000;

export type DiagnosticsMainDeps = {
  electron: typeof import("electron");
  userDataPath: string;
  settingsJsonPath: string;
  /** STORE-DATA-LOCATION1: `userData` の場所の種類（見出しに、決めた語だけで書く）。 */
  storage: StorageLocation;
  /** 非 packaged の E2E だけ: 試験の入口を main の global に置く。 */
  e2e: boolean;
  /** 起動スイッチの名前（`--disable-renderer-accessibility`）。付いたかを見出しに書く。 */
  disableRendererAccessibilitySwitch: string;
  /** どの process の出来事か（`p`）を、送り手の webContents・窓から決める。 */
  classify: {
    isEditorWebContents: (webContents: WebContents) => boolean;
    isPageViewerWebContents: (webContents: WebContents) => boolean;
    isExportPreviewWebContents: (webContents: WebContents) => boolean;
    isPrintWindow: (window: BrowserWindow) => boolean;
  };
  /** renderer の出来事を受けてよい送り手（編集の窓の main frame）。 */
  isEditorSender: (event: IpcMainEvent | IpcMainInvokeEvent) => boolean;
  /** STORE-USERDATA-FOLDER1: 診断のフォルダを作って開き、開けなければ知らせる（`userDataFolderOpen.ts`）。 */
  openFolder: (dir: string) => Promise<boolean>;
  /** 試験用の差し替え。 */
  fs?: DiagnosticsFs;
  clock?: DiagnosticsClock;
  werFs?: WerFs;
};

export type DirtyDialogButtonIndex = { readonly cancel: number; readonly save: number; readonly discard: number };

export type DiagnosticsMain = {
  getRunId(): string | null;
  recordRecovery(input: Parameters<typeof recoveryEvent>[0]): void;
  readonly dir: string;
  /** 多重起動の錠を取った後に 1 回だけ呼ぶ（`whenReady` の前）。 */
  start: () => void;
  recordDirtyDialogShown: (intent: string) => void;
  recordDirtyDialogChoice: (response: number, buttonIndex: DirtyDialogButtonIndex) => void;
  /** RECOVERY-RENDERER-GONE1: 編集画面が落ちた・止まった時の確認（G・L・W）。 */
  recordRendererLossDialog(input: Parameters<typeof rendererLossDialogEvent>[0]): void;
  /** `sizeSource` は書いた設定（大きさだけを、書いた後に数える）。 */
  measureSettingsWrite: (sizeSource: unknown, write: () => Promise<boolean>) => Promise<boolean>;
  /** `settings:write` で書けた設定から、記録のオン・オフを受ける。 */
  applySettings: (sanitized: SettingsJson) => void;
  measureMenuRebuild: (rebuild: () => void) => void;
  measureDocOpen: <T extends { ok: boolean }>(filePath: string, read: () => Promise<T>) => Promise<T>;
  /**
   * 文書の保存の時間を測る。書き込みの行（`await atomicWriteFile(...)`）を変えないため、
   * 始めと終わりを分ける。`finish` は 1 回だけ書く（2 回目からは何もしない）。
   */
  beginDocSave: (filePath: string, content: string, saveAs: boolean, automatic?: boolean) => { finish: (error?: unknown) => void };
  /** 外部の変更で保存を止めた時だけ（`refused` が true の時だけ）書く。保存の行を変えないため、判定を受け取る。 */
  recordDocSaveConflict: (filePath: string, refused: boolean, automatic?: boolean) => void;
  /** ヘルプのメニュー「診断情報のフォルダーを開く」。 */
  openFolder: () => Promise<boolean>;
};

const nodeWerFs: WerFs = {
  readdir: (dir) => fsPromises.readdir(dir),
  stat: (file) => fsPromises.stat(file),
  readFile: (file) => fsPromises.readFile(file),
};

const performanceClock: DiagnosticsClock = {
  nowMs: () => Date.now(),
  uptimeMs: () => performance.now(),
};

function exitCodeHex(code: unknown): string | undefined {
  if (typeof code !== "number" || !Number.isFinite(code)) return undefined;
  return `0x${(code >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;
}

function finiteInt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : undefined;
}

/** Chromium の service の名前など（決まった形の識別子だけ。違えば書かない）。 */
function identifier(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z0-9._ -]{1,64}$/.test(value) ? value : undefined;
}

/** `os.version()` を、決まった文字だけにする（パスの区切りなどは `_`）。 */
export function sanitizeOsVersion(value: string): string {
  return value.replace(/[^A-Za-z0-9 .,:()#+_-]/g, "_").slice(0, 120);
}

function sanitizeGpuFeatures(status: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (status === null || typeof status !== "object") return out;
  for (const [key, value] of Object.entries(status as Record<string, unknown>)) {
    if (/^[a-z0-9_]{1,40}$/.test(key) && typeof value === "string" && /^[a-z_]{1,40}$/.test(value)) out[key] = value;
  }
  return out;
}

function sanitizeGpuBasic(info: unknown): Record<string, unknown> | null {
  if (info === null || typeof info !== "object") return null;
  const record = info as Record<string, unknown>;
  const devices = Array.isArray(record.gpuDevice) ? record.gpuDevice : [];
  const gpuDevice = devices.slice(0, 4).map((device) => {
    const d = (device ?? {}) as Record<string, unknown>;
    return {
      vendorId: finiteInt(d.vendorId),
      deviceId: finiteInt(d.deviceId),
      active: typeof d.active === "boolean" ? d.active : undefined,
      driverVersion: typeof d.driverVersion === "string" && /^[0-9A-Za-z.]{1,40}$/.test(d.driverVersion) ? d.driverVersion : undefined,
    };
  });
  return {
    gpuDevice,
    machineModelName: identifier(record.machineModelName),
    machineModelVersion: identifier(record.machineModelVersion),
  };
}

export function resolveDistribution(input: { isPackaged: boolean; windowsStore: boolean; platform: NodeJS.Platform }): string {
  if (!input.isPackaged) return "dev";
  if (input.windowsStore) return "store";
  if (input.platform === "win32") return "zip";
  if (input.platform === "darwin") return "dmg";
  return "other";
}

export function createDiagnosticsMain(deps: DiagnosticsMainDeps): DiagnosticsMain {
  const { electron } = deps;
  const { app } = electron;
  const dir = path.join(deps.userDataPath, DIAGNOSTICS_DIR_NAME);
  const fs = deps.fs ?? createNodeDiagnosticsFs();
  const clock = deps.clock ?? performanceClock;
  let log: DiagnosticsLog | null = null;
  let runId: string | null = null;
  let started = false;
  let ended = false;
  let previousEnd: PreviousEnd = { end: "clean" };
  const docIds = new Map<string, number>();
  const webContentsKinds = new WeakMap<WebContents, DiagnosticsProcessKind>();
  let windowSeq = 0;
  let unresponsiveEditors = 0;
  let lagMaxMs = 0;
  let sessionEndRecorded = false;
  let skipNextStallTick = false;
  const timers: Array<ReturnType<typeof setInterval>> = [];

  const record = (ev: DiagnosticsEventName, p: DiagnosticsProcessKind, fields?: Record<string, unknown>) => {
    try {
      log?.record(ev, p, fields);
    } catch {
      // 記録の失敗で動きを変えない。
    }
  };

  const elapsed = (startedUp: number) => Math.max(0, Math.round(clock.uptimeMs() - startedUp));

  const docId = (filePath: string): string => {
    let id = docIds.get(filePath);
    if (id === undefined) {
      id = docIds.size + 1;
      docIds.set(filePath, id);
    }
    return `doc#${id}`;
  };

  const classifyWebContents = (webContents: WebContents): DiagnosticsProcessKind => {
    const cached = webContentsKinds.get(webContents);
    if (cached) return cached;
    try {
      if (deps.classify.isEditorWebContents(webContents)) return "renderer";
      if (deps.classify.isPageViewerWebContents(webContents)) return "page-viewer";
      if (deps.classify.isExportPreviewWebContents(webContents)) return "export-preview";
      const owner = webContents.isDestroyed() ? null : electron.BrowserWindow.fromWebContents(webContents);
      if (owner && deps.classify.isPrintWindow(owner)) return "print";
    } catch {
      // 判定に失敗したら `other`。
    }
    return "other";
  };

  const classifyWindow = (window: BrowserWindow): DiagnosticsProcessKind => {
    try {
      if (deps.classify.isPrintWindow(window)) return "print";
      return window.isDestroyed() ? "other" : classifyWebContents(window.webContents);
    } catch {
      return "other";
    }
  };

  const windowKind = (window: BrowserWindow, contents: WebContents): DiagnosticsProcessKind =>
    webContentsKinds.get(contents) ?? classifyWindow(window);

  const onWindowCreated = (window: BrowserWindow) => {
    windowSeq += 1;
    const info = { w: windowSeq };
    const timing: DiagnosticsWindowTiming = createDiagnosticsWindowTiming(clock.uptimeMs());
    const contents = window.webContents;
    // 窓を作った関数が、作った直後に窓を自分の表へ入れる（同じ同期の処理の中）。種類はその後で決める。
    queueMicrotask(() => {
      const kind = classifyWindow(window);
      webContentsKinds.set(contents, kind);
      record("window-created", kind, { w: info.w });
    });
    window.on("focus", () => record("focus", windowKind(window, contents), { w: info.w }));
    window.on("blur", () => record("blur", windowKind(window, contents), { w: info.w }));
    window.on("close", () => record("close-requested", windowKind(window, contents), { w: info.w }));
    // 止まっている間、Electron は `unresponsive` を何度も知らせることがある。止まりは最初の 1 回だけ数える
    // （`diagnosticsWindowTiming.ts`）。
    window.on("unresponsive", () => {
      const kind = windowKind(window, contents);
      unresponsiveEditors += noteWindowUnresponsive(timing, clock.uptimeMs(), kind === "renderer");
      record("unresponsive", kind, { w: info.w });
    });
    window.on("responsive", () => {
      const kind = windowKind(window, contents);
      const { ms, delta } = noteWindowResponsive(timing, clock.uptimeMs());
      unresponsiveEditors = Math.max(0, unresponsiveEditors + delta);
      record("responsive", kind, { w: info.w, ms });
    });
    window.on("closed", () => {
      unresponsiveEditors = Math.max(0, unresponsiveEditors + noteWindowClosed(timing));
    });
    if (process.platform === "win32") {
      window.on("session-end", () => {
        if (sessionEndRecorded) return;
        sessionEndRecorded = true;
        record("session-end", "main", { src: "window" });
      });
    }
    // 読み込み直しなどの 2 回目からの読み込みは、その読み込みの始まりから数える（窓を作った時からではない）。
    contents.on("did-start-navigation", (details) => {
      if (details?.isMainFrame === true && details.isSameDocument !== true) noteWindowLoadStart(timing, clock.uptimeMs());
    });
    contents.on("did-finish-load", () => {
      record("did-finish-load", windowKind(window, contents), { w: info.w, ms: noteWindowLoadFinish(timing, clock.uptimeMs()) });
    });
  };

  const heartbeat = (): number => {
    const startedUp = clock.uptimeMs();
    try {
      const pidKinds = new Map<number, DiagnosticsProcessKind>();
      for (const contents of electron.webContents.getAllWebContents()) {
        if (contents.isDestroyed()) continue;
        pidKinds.set(contents.getOSProcessId(), classifyWebContents(contents));
      }
      const procs = app.getAppMetrics().map((metric) => [
        metric.type === "Tab" ? (pidKinds.get(metric.pid) ?? "tab") : childProcessKind(metric.type),
        Math.round((metric.memory?.workingSetSize ?? 0) / 1024),
        Math.round((metric.cpu?.percentCPUUsage ?? 0) * 10) / 10,
      ]);
      log?.flushDropped(false);
      const ms = elapsed(startedUp);
      record("hb", "main", { procs, lagMaxMs: Math.round(lagMaxMs), editorUnresponsive: unresponsiveEditors > 0, ms });
      lagMaxMs = 0;
      return ms;
    } catch {
      return elapsed(startedUp);
    }
  };

  const startTimers = () => {
    const hb = setInterval(heartbeat, HEARTBEAT_INTERVAL_MS);
    hb.unref();
    let lastTick = clock.uptimeMs();
    const stall = setInterval(() => {
      const now = clock.uptimeMs();
      const drift = now - lastTick - STALL_CLOCK_INTERVAL_MS;
      lastTick = now;
      if (skipNextStallTick) {
        skipNextStallTick = false;
        return;
      }
      if (drift > lagMaxMs) lagMaxMs = drift;
      if (drift > MAIN_STALL_THRESHOLD_MS) record("main-stall", "main", { ms: Math.round(drift) });
    }, STALL_CLOCK_INTERVAL_MS);
    stall.unref();
    timers.push(hb, stall);
  };

  const onReady = () => {
    try {
      const { screen, powerMonitor } = electron;
      const primaryId = screen.getPrimaryDisplay().id;
      const displays = screen
        .getAllDisplays()
        .slice(0, 8)
        .map((display) => [display.size.width, display.size.height, display.scaleFactor, display.id === primaryId]);
      const gpuFeatures = sanitizeGpuFeatures(app.getGPUFeatureStatus());
      app.getGPUInfo("basic").then(
        (info) => record("run-env", "main", { displays, gpuFeatures, gpu: sanitizeGpuBasic(info) }),
        () => record("run-env", "main", { displays, gpuFeatures, gpu: null }),
      );
      powerMonitor.on("suspend", () => {
        skipNextStallTick = true;
        record("suspend", "main");
      });
      powerMonitor.on("resume", () => {
        skipNextStallTick = true;
        record("resume", "main");
      });
      // Linux の `shutdown` は、受け口を足すと終わり方が変わる（終了を待たせる錠を取る）ので、macOS だけ。
      if (process.platform === "darwin") {
        powerMonitor.on("shutdown", () => {
          if (sessionEndRecorded) return;
          sessionEndRecorded = true;
          record("session-end", "main", { src: "power-monitor" });
        });
      }
    } catch {
      // 環境の情報が読めなくても、記録は続ける。
    }
    if (process.platform === "win32" && previousEnd.end !== "clean" && log?.isEnabled()) {
      const startedMs = previousEnd.startT ? Date.parse(previousEnd.startT) : Number.NaN;
      const sinceMs = Number.isFinite(startedMs) ? startedMs : clock.nowMs() - 24 * 60 * 60 * 1000;
      void findWerReportSummaries({ fs: deps.werFs ?? nodeWerFs, archiveDir: defaultWerArchiveDir(process.env), sinceMs }).then(
        (result) => {
          if (result.status === "ok") {
            for (const report of result.reports) record("wer-summary", "main", { status: "ok", ...report });
          } else {
            record("wer-summary", "main", { status: result.status });
          }
        },
      );
    }
  };

  const end = () => {
    if (ended || !log || !runId) return;
    ended = true;
    for (const timer of timers) clearInterval(timer);
    endDiagnosticsRun(fs, dir, log);
  };

  const installProcessHooks = () => {
    // `uncaughtException` の受け口は足さない（足すと Electron の既定のエラーの画面が出なくなる）。
    process.on("uncaughtExceptionMonitor", (error, origin) => {
      record("main-error", "main", {
        origin: origin === "unhandledRejection" ? "unhandledRejection" : "uncaughtException",
        ...describeErrorForDiagnostics(error),
      });
    });
    // `unhandledRejection` の受け口は足さない（足すと stderr の警告が出なくなる）。Node の警告の出来事で見る。
    process.on("warning", (warning) => {
      if (warning?.name !== "UnhandledPromiseRejectionWarning") return;
      const text = String(warning.message ?? "");
      if (text.startsWith("Unhandled promise rejection.")) return; // 2 行目の決まった説明の文。
      record("main-error", "main", { origin: "unhandledRejection", ...describeWarningTextForDiagnostics(text) });
    });
  };

  const installAppHooks = () => {
    app.on("before-quit", () => record("before-quit", "main"));
    app.on("will-quit", () => record("will-quit", "main"));
    // `will-quit` が取り消されずに進んだ後の、正常な終わりの最後。
    app.on("quit", end);
    app.on("browser-window-created", (_event, window) => onWindowCreated(window));
    app.on("render-process-gone", (_event, contents, details) => {
      record("render-process-gone", classifyWebContents(contents), {
        reason: processGoneReason(details?.reason),
        exitCode: finiteInt(details?.exitCode),
        exitCodeHex: exitCodeHex(details?.exitCode),
      });
    });
    app.on("child-process-gone", (_event, details) => {
      record("child-process-gone", childProcessKind(details?.type), {
        reason: processGoneReason(details?.reason),
        exitCode: finiteInt(details?.exitCode),
        exitCodeHex: exitCodeHex(details?.exitCode),
        service: identifier(details?.serviceName),
        name: identifier(details?.name),
      });
    });
    void app.whenReady().then(onReady);
  };

  const installIpc = () => {
    electron.ipcMain.on(DIAGNOSTICS_RECORD_CHANNEL, (event, name: unknown, fields: unknown) => {
      if (!deps.isEditorSender(event)) return;
      const validated = validateRendererEvent(name, fields);
      if (!validated) return;
      record(validated.ev as DiagnosticsEventName, "renderer", validated.fields);
    });
    electron.ipcMain.handle(DIAGNOSTICS_CLEAR_CHANNEL, (event) => {
      if (!deps.isEditorSender(event) || !log) return false;
      try {
        return log.clear({ cause: "cleared", app: app.getVersion() });
      } catch {
        return false;
      }
    });
  };

  const start = () => {
    if (started) return;
    started = true;
    const startup = readDiagnosticsStartupSettings(deps.settingsJsonPath);
    runId = createRunId(clock.nowMs(), randomBytes(4).toString("hex").slice(0, 4));
    const run = beginDiagnosticsRun({
      fs,
      dir,
      clock,
      runId,
      pid: process.pid,
      enabled: startup.enabled,
      header: (prev) => ({
        tzOffsetMin: -new Date(clock.nowMs()).getTimezoneOffset(),
        app: app.getVersion(),
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
        os: process.platform,
        arch: process.arch,
        osRelease: sanitizeOsVersion(os.release()),
        osVersion: sanitizeOsVersion(os.version()),
        dist: resolveDistribution({
          isPackaged: app.isPackaged,
          windowsStore: (process as { windowsStore?: boolean }).windowsStore === true,
          platform: process.platform,
        }),
        ...storageHeader(deps.storage),
        switches: { disableRendererAccessibility: app.commandLine.hasSwitch(deps.disableRendererAccessibilitySwitch) },
        settings: startup.header,
        prev,
      }),
    });
    log = run.log;
    previousEnd = run.previousEnd;
    installProcessHooks();
    installAppHooks();
    installIpc();
    startTimers();
    if (deps.e2e) {
      (globalThis as Record<string, unknown>)[DIAGNOSTICS_E2E_ENTRY_NAME] = {
        dir,
        runId,
        heartbeatNow: () => heartbeat(),
        stats: () => log?.stats() ?? null,
        isEnabled: () => log?.isEnabled() ?? false,
      };
    }
  };

  return {
    dir,
    start,
    getRunId: () => runId,
    recordRecovery(input) {
      if (ended) return;
      const event = recoveryEvent(input);
      record(event.ev, "main", event.fields);
    },
    recordDirtyDialogShown: (intent) => {
      record("dirty-dialog", "main", { phase: "shown", intent: intent === "app-quit" ? "app-quit" : "window-close" });
    },
    recordDirtyDialogChoice: (response, buttonIndex) => {
      const choice =
        response === buttonIndex.cancel
          ? "cancel"
          : response === buttonIndex.save
            ? "save"
            : response === buttonIndex.discard
              ? "discard"
              : "other";
      record("dirty-dialog", "main", { phase: "chosen", choice });
    },
    recordRendererLossDialog(input) {
      const event = rendererLossDialogEvent(input);
      record(event.ev, "main", event.fields);
    },
    measureSettingsWrite: async (sizeSource, write) => {
      const startedUp = clock.uptimeMs();
      let ok = false;
      try {
        ok = await write();
        return ok;
      } finally {
        const ms = elapsed(startedUp);
        let bytes: number | undefined;
        try {
          bytes = Buffer.byteLength(JSON.stringify(sizeSource, null, 2) ?? "", "utf8");
        } catch {
          bytes = undefined;
        }
        record("settings-write", "main", { ms, bytes, ok });
      }
    },
    applySettings: (sanitized) => {
      if (!log || typeof sanitized.diagnosticsLogEnabled !== "boolean") return;
      if (sanitized.diagnosticsLogEnabled) log.enable({ cause: "enabled", app: app.getVersion() });
      else log.disable();
    },
    measureMenuRebuild: (rebuild) => {
      const startedUp = clock.uptimeMs();
      try {
        rebuild();
      } finally {
        record("menu-rebuild", "main", { ms: elapsed(startedUp) });
      }
    },
    measureDocOpen: async (filePath, read) => {
      const startedUp = clock.uptimeMs();
      const result = await read();
      const detail = result as { ok: boolean; size?: unknown; errorKind?: unknown };
      record("doc-open", "main", {
        doc: docId(filePath),
        ext: documentExtensionKind(filePath),
        size: detail.ok && typeof detail.size === "number" ? sizeBucket(detail.size) : undefined,
        ms: elapsed(startedUp),
        result: detail.ok ? "ok" : vocabularyValue(DOC_OPEN_RESULTS, detail.errorKind, "other"),
      });
      return result;
    },
    beginDocSave: (filePath, content, saveAs, automatic) => {
      const startedUp = clock.uptimeMs();
      const base = {
        doc: docId(filePath),
        ext: documentExtensionKind(filePath),
        size: sizeBucket(Buffer.byteLength(content, "utf8")),
        as: saveAs,
        // DOCUMENT-AUTOSAVE1: 自動保存の書き込みにだけ付ける（手動の保存の行は変えない）。
        ...(automatic === true ? { auto: true } : {}),
      };
      let finished = false;
      return {
        finish: (error?: unknown) => {
          if (finished) return;
          finished = true;
          record("doc-save", "main", {
            ...base,
            ms: elapsed(startedUp),
            result: error === undefined
              ? "ok"
              : vocabularyValue(DOC_SAVE_RESULTS, classifySaveError(error).errorKind, "other"),
          });
        },
      };
    },
    recordDocSaveConflict: (filePath, refused, automatic) => {
      if (!refused) return;
      record("doc-save", "main", { doc: docId(filePath), ext: documentExtensionKind(filePath), as: false, ...(automatic === true ? { auto: true } : {}), result: "conflict" });
    },
    openFolder: async () => {
      try {
        return await deps.openFolder(dir);
      } catch {
        return false;
      }
    },
  };
}
