/**
 * PUBLICATION-EXPORT-PV-1a: PDF のプレビューを試験から調べる入口（**試験専用**）。
 *
 * `MAIN_E2E_ENABLED`（`NYOZE_E2E` かつ非 packaged）のときだけ、main の `globalThis` に置く。Playwright の
 * `electronApp.evaluate` から呼ぶ。製品の IPC・preload・renderer の `window` には載せない。
 *
 * 状態（窓の UI に送るものと同じ）・job と view の数・守りの数・storage を消した回数・準備の時間の記録と、中身の view
 * での式の評価（安全の境界を確かめるため。中身の renderer が乗っ取られた場合を模す）を返す。PV-1b で、予備の view・作り直しの
 * 回数・中身へのキーの入口を足した。PV-1c で、中身へマウスの事象を送る入口（`sendInputEvent`。`before-mouse-event` を通る）、
 * 製品と同じマウスの処理を直接呼ぶ入口（`receiveMouse`）、目立たせる CSS を読む入口を足した。PV-1d で、並べた文書（path と開始
 * ページ）を読む入口と、章ごとのページ数を渡して正確な開始ページで作り直す入口（`rebuildWithMeasuredPages`）を足した。段階 B で、
 * 数える view の数・数える状態を読む入口を足した。PV-4a で、Web Book のタブの view（id・見せている HTML・作り直しの回数・
 * 見えているか・矩形・守りの数）と、その view での式の評価・キーを送る入口、PDF の view が見えているかを足した。PV-4b で、EPUB の
 * タブの view（id・見せているファイルの path と URL・spine・作り直しの回数・見えているか・矩形・守りの数）と、見せているファイルの
 * bytes（書き出した EPUB との比較）、その view での式の評価・本の中のリンクの移動を模す入口を足した。
 */
import { monitorEventLoopDelay, type IntervalHistogram } from "node:perf_hooks";
import type { BrowserWindow } from "electron";
import type { ExportPreviewController, ExportPreviewPrepareRecord } from "./exportPreviewController";
import type { ExportPreviewTooltipView } from "./exportPreviewTooltip";
import type { ExportPreviewEnvironment } from "./exportPreviewEnvironment";
import { parseExportPreviewCommand } from "./exportPreviewIpc";

export const EXPORT_PREVIEW_E2E_ENTRY_NAME = "__nyozeExportPreviewE2e";

export type ExportPreviewE2eRecorder = { prepared: ExportPreviewPrepareRecord[] };

export function installExportPreviewE2eEntry(deps: {
  controller: ExportPreviewController;
  environment: ExportPreviewEnvironment;
  recorder: ExportPreviewE2eRecorder;
  /** PV-1c 追記 1: 今のプレビューの窓と、そのチップの view。 */
  previewWindow?: () => BrowserWindow | null;
  tooltipView?: () => ExportPreviewTooltipView | null;
}): void {
  let histogram: IntervalHistogram | null = null;
  const entry = {
    state: () => deps.controller.getState(),
    isOpen: () => deps.controller.isOpen(),
    windowWebContentsId: () => deps.controller.windowWebContentsId(),
    countJobs: () => deps.environment.countJobs(),
    countViews: () => deps.environment.countViews(),
    counters: () => deps.environment.counters(),
    clearedStorageCount: () => deps.environment.clearedStorageCount(),
    contentWebContentsId: () => deps.controller.surface()?.currentHandle()?.webContents.id ?? null,
    contentStats: () => deps.controller.surface()?.currentHandle()?.stats() ?? null,
    contentUrl: () => deps.controller.surface()?.currentHandle()?.webContents.getURL() ?? null,
    /** PV-1b: 今見せている文書の組み方（予備の view で組んだときは URL に出ないため）。 */
    contentRenderAllPages: () => deps.controller.surface()?.currentDocument()?.renderAllPages ?? null,
    /** PV-1d: 今見せている view の、並べた文書（`doc/` からの path と開始ページ。単体の文書は `null`）。 */
    contentDocuments: () => deps.controller.surface()?.currentDocument()?.documents?.map((document) => ({ ...document })) ?? null,
    /**
     * PV-1d: 章ごとのページ数（`books.json` v3 の章の数と同じ長さの、1 以上の整数の並び）を記録にして、正確な開始ページで view を
     * 作り直す（見ていた位置へ戻る）。作り直せたら `true`。
     */
    rebuildWithMeasuredPages: async (raw: unknown) =>
      Array.isArray(raw) && raw.every((value) => typeof value === "number")
        ? deps.controller.rebuildWithMeasuredPagesForTest(raw as number[])
        : false,
    /** PV-1b: 予備の view の数（0 か 1）。 */
    countSpareViews: () => (deps.controller.surface()?.spareHandle() ? 1 : 0),
    /** PV-1d 段階 B: 数える view の数（0 か 1）。 */
    countCountViews: () => (deps.controller.surface()?.countHandle() ? 1 : 0),
    /** PV-1d 段階 B: 数える状態（状態・数える view があるか・残りの回数・置き場の組の数・最後に失敗した理由）。 */
    countDiagnostics: () => deps.controller.countDiagnostics(),
    /** PV-1d 段階 B: 数える view の webContents の id（安全の境界の確かめ。無ければ `null`）。 */
    countWebContentsId: () => deps.controller.surface()?.countHandle()?.webContents.id ?? null,
    /** PV-1d 追記 5: 予備の view の webContents の id（無ければ `null`）。 */
    spareWebContentsId: () => deps.controller.surface()?.spareHandle()?.webContents.id ?? null,
    /** PV-1b: 予備の view を作るか（計測で、予備がある場合と無い場合を比べる）。 */
    setPrewarm: (enabled: unknown) => {
      deps.controller.setPrewarm(enabled === true);
      return true;
    },
    /** PV-1b: 作り直しを始めた回数（300 ms まとめることの確かめ）。 */
    rebuildCount: () => deps.controller.rebuildCount(),
    /** PV-1b: 中身の webContents へキーを送る（ページの上をクリックした後のキー。`before-input-event` を通る）。 */
    sendKeyToContent: (raw: unknown) => {
      const handle = deps.controller.surface()?.currentHandle();
      const input = raw as { keyCode: string; modifiers?: ("meta" | "control" | "alt" | "shift")[] };
      if (!handle || !input || typeof input.keyCode !== "string") return false;
      handle.webContents.focus();
      handle.webContents.sendInputEvent({ type: "keyDown", keyCode: input.keyCode, modifiers: input.modifiers ?? [] });
      handle.webContents.sendInputEvent({ type: "keyUp", keyCode: input.keyCode, modifiers: input.modifiers ?? [] });
      return true;
    },
    /**
     * PV-1c: 中身の webContents へマウスの事象を送る（`sendInputEvent`。`before-mouse-event` を通る）。押す位置と離す位置
     * （中身の view の座標）・修飾キー（キーの事象として、押す前に押して離した後に離す）。届いた `before-mouse-event` の数を返す
     * （`sendInputEvent` で届くかの確かめ）。
     */
    sendMouseToContent: async (raw: unknown) => {
      const handle = deps.controller.surface()?.currentHandle();
      const input = raw as { x: number; y: number; upX?: number; upY?: number; button?: "left" | "right" | "middle"; modifiers?: ("meta" | "control" | "alt" | "shift")[] };
      if (!handle || !input || typeof input.x !== "number" || typeof input.y !== "number") return -1;
      let received = 0;
      const count = () => {
        received += 1;
      };
      handle.webContents.on("before-mouse-event", count);
      const button = input.button ?? "left";
      const modifiers = input.modifiers ?? [];
      const upX = input.upX ?? input.x;
      const upY = input.upY ?? input.y;
      // 修飾キーは、実際の手の順（キーを押す → 押したまま押す → キーを離す）で送る（マウスの事象は修飾キーを持たないため）。
      const keyCodes: Record<string, string> = { meta: "Meta", control: "Control", alt: "Alt", shift: "Shift" };
      if (modifiers.length > 0) handle.webContents.focus();
      for (const modifier of modifiers) handle.webContents.sendInputEvent({ type: "keyDown", keyCode: keyCodes[modifier], modifiers });
      handle.webContents.sendInputEvent({ type: "mouseMove", x: input.x, y: input.y, modifiers });
      handle.webContents.sendInputEvent({ type: "mouseDown", x: input.x, y: input.y, button, clickCount: 1, modifiers });
      if (upX !== input.x || upY !== input.y) handle.webContents.sendInputEvent({ type: "mouseMove", x: upX, y: upY, button, modifiers });
      handle.webContents.sendInputEvent({ type: "mouseUp", x: upX, y: upY, button, clickCount: 1, modifiers });
      await new Promise((resolve) => setTimeout(resolve, 50));
      for (const modifier of modifiers) handle.webContents.sendInputEvent({ type: "keyUp", keyCode: keyCodes[modifier], modifiers: [] });
      await new Promise((resolve) => setTimeout(resolve, 20));
      handle.webContents.removeListener("before-mouse-event", count);
      return received;
    },
    /** PV-1c: 製品と同じマウスの処理（`before-mouse-event` が呼ぶ関数）を直接呼ぶ。開く分類を返す。 */
    receiveMouse: (raw: unknown) => {
      const surface = deps.controller.surface();
      const input = raw as { type: string; button?: string; x: number; y: number; modifiers?: string[] };
      if (!surface || !input || typeof input.type !== "string") return null;
      return surface.receiveMouse(input);
    },
    /** PV-1c: 今の表示の view に当てている目立たせる CSS（無ければ `null`）。 */
    highlightCss: () => deps.controller.surface()?.highlightCss() ?? null,
    /** PV-1c: 中身の view の矩形（窓の中の CSS px）。 */
    contentViewBounds: () => deps.controller.surface()?.currentHandle()?.view.getBounds() ?? null,
    /**
     * PV-1c 追記 1: プレビューの窓を閉じる（上の帯の「閉じる」を無くしたので、窓の閉じるボタンと同じく窓の `close()`）。
     */
    closeWindow: () => {
      deps.controller.close();
      return true;
    },
    /**
     * PV-1c 追記 1: 上の帯のチップの view の状態（出しているか、矩形、窓の子の view の中の順（いちばん上か）、描いた文字）。
     * 描いた文字は、チップの view のページの要素を読む固定の式（試験だけ）。
     */
    tooltipState: async () => {
      const window = deps.previewWindow?.() ?? null;
      const tooltip = deps.tooltipView?.() ?? null;
      if (!window || window.isDestroyed() || !tooltip) return null;
      const children = window.contentView.children;
      const web = tooltip.view.webContents;
      const rendered = web.isDestroyed() ? null : await web.executeJavaScript(
        "(() => { const tip = document.getElementById('tip'); return { text: document.getElementById('text')?.textContent ?? null, shown: !!tip && tip.classList.contains('shown'), side: tip ? (tip.dataset.side ?? null) : null }; })()",
      ).catch(() => null) as { text: string | null; shown: boolean; side: string | null } | null;
      const content = deps.controller.surface()?.currentHandle()?.view ?? null;
      return {
        visible: tooltip.view.getVisible(),
        shown: tooltip.shown(),
        bounds: tooltip.view.getBounds(),
        topmost: children[children.length - 1] === tooltip.view,
        index: children.indexOf(tooltip.view),
        contentIndex: content ? children.indexOf(content) : -1,
        count: children.length,
        rendered,
        webContentsId: web.isDestroyed() ? null : web.id,
      };
    },
    /** PV-4a: PDF の今の表示の view が見えているか（無ければ `null`）。 */
    pdfViewVisible: () => deps.controller.surface()?.currentHandle()?.view.getVisible() ?? null,
    /** PV-4a: Web Book のタブの view（作っていなければ `null`）。 */
    webBook: () => {
      const pane = deps.controller.webBookPane();
      const handle = pane?.handle() ?? null;
      if (!pane) return null;
      return {
        started: pane.started(),
        builds: pane.builds(),
        webContentsId: pane.webContentsId(),
        visible: handle && !handle.isDisposed() ? handle.view.getVisible() : null,
        bounds: handle && !handle.isDisposed() ? handle.view.getBounds() : null,
        url: handle && !handle.isDisposed() && !handle.webContents.isDestroyed() ? handle.webContents.getURL() : null,
        stats: handle ? handle.stats() : null,
        htmlLength: pane.html()?.length ?? null,
      };
    },
    /** PV-4a: Web Book のタブで見せている HTML（単一 HTML の書き出しとの比較）。 */
    webBookHtml: () => deps.controller.webBookPane()?.html() ?? null,
    /** PV-4a: Web Book のタブの view で式を評価する（試験だけ）。 */
    evaluateInWebBook: async (script: string): Promise<unknown> => {
      const handle = deps.controller.webBookPane()?.handle() ?? null;
      if (!handle) throw new Error("no web book view");
      return handle.evaluate(script);
    },
    /** PV-4a: Web Book のタブの view へキーを送る（読み手のページ送り）。 */
    sendKeyToWebBook: (raw: unknown) => {
      const handle = deps.controller.webBookPane()?.handle() ?? null;
      const input = raw as { keyCode: string };
      if (!handle || !input || typeof input.keyCode !== "string") return false;
      handle.webContents.focus();
      handle.webContents.sendInputEvent({ type: "keyDown", keyCode: input.keyCode });
      handle.webContents.sendInputEvent({ type: "keyUp", keyCode: input.keyCode });
      return true;
    },
    /** PV-4b: EPUB のタブの view（作っていなければ `null`）。 */
    epub: () => {
      const pane = deps.controller.epubTab().pane();
      if (!pane) return null;
      const handle = pane.handle();
      const snapshot = pane.snapshot();
      const live = handle && !handle.isDisposed() ? handle : null;
      return {
        started: pane.started(),
        builds: snapshot.builds,
        webContentsId: pane.webContentsId(),
        jobId: snapshot.jobId,
        path: snapshot.path,
        spine: [...snapshot.spine],
        fileCount: snapshot.files?.size ?? null,
        visible: live ? live.view.getVisible() : null,
        bounds: live ? live.view.getBounds() : null,
        url: live && !live.webContents.isDestroyed() ? live.webContents.getURL() : null,
        stats: live ? live.stats() : null,
        /**
         * PV-4b2 追記: 裏の view での移動の数・見えている view の文書の移動の数・`page: null` の知らせの数（ページの表示の間）。
         * 直し 2: 使い回さなかった view の数（`spareSkips`）・スクロールの表示の見出しを読んだ数・本全体のページを数えた回数・失敗・
         * 見えている view の数との違い・時間（`countRuns`・`countFailures`・`countMismatches`・`countLastMs`・`countTotalMs`）。
         */
        counters: snapshot.counters,
        focused: live && !live.webContents.isDestroyed() ? live.webContents.isFocused() : null,
      };
    },
    /** PV-4b: EPUB のタブで見せているファイル（`doc/` からの path → base64 と content type）。書き出した EPUB との比較。 */
    epubFiles: () => {
      const files = deps.controller.epubTab().pane()?.snapshot().files ?? null;
      if (!files) return null;
      const result: Record<string, { base64: string; contentType: string }> = {};
      for (const [filePath, file] of files) result[filePath] = { base64: Buffer.from(file.bytes).toString("base64"), contentType: file.contentType };
      return result;
    },
    /**
     * PV-4b2: EPUB のタブの view へ入力を送る（`sendInputEvent`。キーは `before-input-event` を通る）。押す（`click`。中身の view を
     * 押した後のキーの確かめ）・キー（`keyCode`）・ホイール（`deltaY`。ページの表示で位置が変わらないことの確かめ）。試験だけ。
     */
    sendInputToEpub: (raw: unknown) => {
      const handle = deps.controller.epubTab().pane()?.handle() ?? null;
      const input = raw as {
        kind: "click" | "key" | "wheel";
        x?: number;
        y?: number;
        keyCode?: string;
        modifiers?: ("meta" | "control" | "alt" | "shift")[];
        deltaX?: number;
        deltaY?: number;
        /** PV-4b2 追記: `false` ならキーの前に focus を移さない（入れ替えの後も focus が続くことの確かめ）。 */
        focus?: boolean;
      };
      if (!handle || handle.isDisposed() || !input) return false;
      const web = handle.webContents;
      const x = typeof input.x === "number" ? input.x : 100;
      const y = typeof input.y === "number" ? input.y : 100;
      if (input.kind === "click") {
        web.sendInputEvent({ type: "mouseMove", x, y });
        web.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 });
        web.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 });
        return true;
      }
      if (input.kind === "key" && typeof input.keyCode === "string") {
        if (input.focus !== false) web.focus();
        web.sendInputEvent({ type: "keyDown", keyCode: input.keyCode, modifiers: input.modifiers ?? [] });
        web.sendInputEvent({ type: "keyUp", keyCode: input.keyCode, modifiers: input.modifiers ?? [] });
        return true;
      }
      if (input.kind === "wheel") {
        web.sendInputEvent({ type: "mouseMove", x, y });
        web.sendInputEvent({ type: "mouseWheel", x, y, deltaX: input.deltaX ?? 0, deltaY: input.deltaY ?? -120, canScroll: true });
        return true;
      }
      return false;
    },
    /** PV-4b: EPUB のタブの view で式を評価する（試験だけ）。 */
    evaluateInEpub: async (script: string): Promise<unknown> => {
      const handle = deps.controller.epubTab().pane()?.handle() ?? null;
      if (!handle) throw new Error("no epub view");
      return handle.evaluate(script);
    },
    /** 操作の要求（窓の UI と同じ検査を通す。試験だけ）。 */
    command: (raw: unknown) => {
      const command = parseExportPreviewCommand(raw);
      return command ? deps.controller.command(command) : { ok: false, reason: "invalid" };
    },
    /** 中身の view で式を評価する（試験だけ）。 */
    evaluateInContent: async (script: string): Promise<unknown> => {
      const handle = deps.controller.surface()?.currentHandle();
      if (!handle) throw new Error("no content view");
      return handle.evaluate(script);
    },
    preparedRecords: () => deps.recorder.prepared.map((record) => ({ ...record, phases: { ...record.phases } })),
    clearPreparedRecords: () => {
      deps.recorder.prepared.length = 0;
    },
    /** main の event loop の遅れを測り始める（分解能 10 ms）。 */
    startLoopMonitor: () => {
      histogram?.disable();
      histogram = monitorEventLoopDelay({ resolution: 10 });
      histogram.enable();
    },
    /** 測り終えて、最長・p99 の遅れ（ms）を返す。 */
    stopLoopMonitor: () => {
      if (!histogram) return null;
      histogram.disable();
      const result = { maxMs: histogram.max / 1e6, p99Ms: histogram.percentile(99) / 1e6, meanMs: histogram.mean / 1e6 };
      histogram = null;
      return result;
    },
  };
  (globalThis as unknown as Record<string, unknown>)[EXPORT_PREVIEW_E2E_ENTRY_NAME] = entry;
}
