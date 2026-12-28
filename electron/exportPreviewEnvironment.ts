/**
 * PUBLICATION-EXPORT-PV-1a: PDF のプレビューの中身の session・view・protocol（安全の境界）。
 * `security-hardening-spec.md` の SEC-7.2。設計 `docs/export-preview-design-2026-11.md` §3・§5・§13 の 10。
 *
 * - session は `session.fromPartition('nyoze-preview')`（`persist:` なし）。印刷用の `nyoze-print` とは別（プレビューを
 *   開いたまま PDF を書き出せるように）。scheme（`nyoze-print`）は同じで、特権の登録は `main.ts` の 1 回のまま。
 * - protocol の handler・要求の遮断・権限とダウンロードの拒否は、印刷用と同じ関数（`installPdfPrintSessionHandlers`）を、
 *   プレビューの表（`createPdfPrintRegistry` の別の instance）で使う。URL の検査・ファイルの返し方はコピーしない。
 *   ホストのページの応答には、印刷用と同じ CSP（`PDF_PRINT_HOST_CSP`）が付く。
 * - 中身は `WebContentsView`。preload なし、`sandbox`・`contextIsolation`、`nodeIntegration` なし。IPC の口を持たない。
 * - 新しい窓・移動（main frame・subframe）・転送は、すべて拒否する（最初のホストの URL は `loadURL` で開くので、
 *   移動の事象を通らない）。
 * - view を壊すときは、job の登録を消してから webContents を閉じる。窓を閉じたら、呼び出し側が `clearStorage` を呼ぶ。
 * - PV-1b の予備の view（`openStandbyView`）: 同じ session・同じ守り・同じ表で、ホストだけの job を登録し、待機の形の
 *   ホスト（`standby=true`）を読む。文書が決まったら `begin` で、その job に文書のファイルを 1 回だけ足し、ホストに
 *   1 回だけ組み始めさせる（同じ view で別の文書を読み直さない。予備は 1 回使ったら、ほかの view と同じく壊す）。
 *
 * - PV-4a: Web Book の view（`openWebBookView`）: 同じ session・同じ view の設定・同じ守り・同じ表で、`doc/index.html` だけの
 *   job（種類 `webBook`）を登録し、その文書を直接読む（印刷のホストは使わない）。CSP は表が、その文書から作って付ける
 *   （`webBookPreviewCsp.ts`）。inline の script がちょうど 1 つでなければ登録できず、例外（呼び出し側が知らせを出す）。
 *
 * - PV-4b: EPUB の view（`openEpubView`）: 同じ session・同じ view の設定・同じ守り・同じ表で、EPUB の本文のファイル（`doc/` の
 *   下）だけの job（種類 `epub`）を登録し、spine のファイルを直接読む（印刷のホストは使わない）。XHTML の応答には、表が script を
 *   許さない固定の CSP を付ける（`epubPreviewCsp.ts`）。章の切り替えは main の `loadURL`（`navigate`。同じ job の、登録した
 *   ファイルだけ）。原稿の側からの移動は、守り（`guardExportPreviewWebContents`）が今のとおり止める。止めた移動の URL は、守りとは
 *   別の読むだけの listener が `onNavigationRequest` へ知らせる（守りを弱めない。行き先を表示するかは呼び出し側が決める）。
 *
 * Electron の実物（session と view を作る口）は main から渡す（この module は型だけを import する。node の unit で
 * 偽物を渡せる）。
 */
import type { Session, WebContents, WebContentsView, WebPreferences } from "electron";
import {
  buildPdfPrintHostSearch,
  buildPdfPrintHostSearchForDocuments,
  buildPdfPrintHostUrl,
  buildPdfPrintFileUrl,
  buildPdfPrintHostUrlForDocuments,
  buildPdfPrintStandbyHostUrl,
  createPdfPrintRegistry,
  installPdfPrintSessionHandlers,
  loadPdfPrintHostFiles,
  PDF_PRINT_DOCUMENT_PREFIX,
  type PdfPrintFiles,
  type PdfPrintHostDocument,
  type PdfPrintJobStats,
} from "./pdfPrintWindow";
import { checkEpubPreviewFragment } from "./exportPreviewEpubPages";
import { WEB_BOOK_PREVIEW_DOCUMENT_PATH } from "./webBookPreviewCsp";

/**
 * PV-1d: 組み方。`documents` があれば、その文書を並べて組む（プレビューの Book。`doc/` からの path と開始ページ）。無ければ
 * 今のまま `doc/book.xhtml` を 1 つ組む（単体の文書）。
 */
export type ExportPreviewLayoutOptions = { renderAllPages: boolean; documents?: readonly PdfPrintHostDocument[] };

export const EXPORT_PREVIEW_PARTITION = "nyoze-preview";

/** 中身の view の設定。preload は持たない。 */
export function buildExportPreviewViewPreferences(): WebPreferences {
  return {
    partition: EXPORT_PREVIEW_PARTITION,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    // Vivliostyle は `setTimeout` の連続で組版する。窓の後ろで組む間のタイマーの間引きを止める。
    backgroundThrottling: false,
    // 綴りの検査は、辞書を外から取りに行くことがある。使わない。
    spellcheck: false,
  };
}

/** 守りが拒否した数（試験・診断）。 */
export type ExportPreviewGuardCounters = {
  windowOpenDenied: number;
  navigationsBlocked: number;
  frameNavigationsBlocked: number;
  redirectsBlocked: number;
  cspViolations: number;
  /** `onBeforeRequest` で止めた要求の数（片付けた job の分も含む）。 */
  blockedRequests: number;
};

export type ExportPreviewElectron = {
  fromPartition: (partition: string) => Session;
  createView: (options: { webPreferences: WebPreferences }) => WebContentsView;
};

export type ExportPreviewEnvironmentDeps = {
  electron: ExportPreviewElectron;
  /** ホストのフォルダ（`dist/print-host`。印刷用と同じ build の出力）。 */
  hostDir: string;
  randomUuid: () => string;
};

/** 1 つの view（1 つの job）。 */
export type ExportPreviewViewHandle = {
  jobId: string;
  view: WebContentsView;
  webContents: WebContents;
  /** PV-1b: 予備の view（待機の形のホスト。`begin` で文書を足して始める）か。 */
  standby: boolean;
  /** ホストのページを読む（`renderAllPages` は view を作るときに決めた値）。何度呼んでも読むのは 1 回。 */
  load: () => Promise<void>;
  /**
   * PV-1b: 予備の view で文書を組み始める（job に文書のファイルを 1 回だけ足し、ホストの読み込みを待って、ホストに 1 回
   * だけ始めさせる）。予備でない view・2 回目は例外。
   */
  begin: (documentFiles: PdfPrintFiles, options: ExportPreviewLayoutOptions) => Promise<void>;
  /** ホストのページで固定の式を評価する。 */
  evaluate: (script: string) => Promise<unknown>;
  stats: () => PdfPrintJobStats;
  /** renderer が落ちたとき（片付けによる破棄では呼ばない）。 */
  onGone: (listener: () => void) => void;
  isDisposed: () => boolean;
  /** job の登録を消し、webContents を閉じる。何度呼んでも 1 回だけ行う。 */
  dispose: () => void;
};

/**
 * PV-4b: EPUB の view。`load` は最初の spine のファイルを読む。`navigate` は同じ job の登録したファイルだけを読む（fragment は
 * 呼び出し側が検査した値）。`onNavigationRequest` は、守りが止めた main frame の移動の URL を知らせる（止めたことは変えない）。
 */
export type ExportPreviewEpubViewHandle = ExportPreviewViewHandle & {
  navigate: (filePath: string, fragment: string | null) => Promise<void>;
  onNavigationRequest: (listener: (url: string) => void) => void;
};

export type ExportPreviewEnvironment = {
  openView: (documentFiles: PdfPrintFiles, options: ExportPreviewLayoutOptions) => ExportPreviewViewHandle;
  /** PV-1b: 予備の view（ホストだけの job。待機の形のホストを読む）。 */
  openStandbyView: () => ExportPreviewViewHandle;
  /**
   * PV-4a: Web Book の view（`doc/index.html` だけの job。その文書を直接読む）。inline の script がちょうど 1 つでなければ例外
   * （CSP を作れない。登録しない）。
   */
  openWebBookView: (html: string) => ExportPreviewViewHandle;
  /**
   * PV-4b: EPUB の view（EPUB の本文のファイルだけの job。`startPath` の spine のファイルを読む）。ファイルは `doc/` の下だけ。
   * PV-4b2 追記（直し 2）: `startFragment` があれば、最初の読み込みを `startPath#startFragment` で行う（文書をまたぐ移動 1 回で
   * 行き先に着く）。fragment は EPUB のタブの検査（`EPUB_PREVIEW_FRAGMENT_PATTERN`）と同じ規則で検査し、違えば例外。
   */
  openEpubView: (files: PdfPrintFiles, startPath: string, startFragment?: string | null) => ExportPreviewEpubViewHandle;
  /** プレビューの中身の webContents か。 */
  isPreviewWebContents: (webContents: WebContents | null | undefined) => boolean;
  countJobs: () => number;
  countViews: () => number;
  counters: () => ExportPreviewGuardCounters;
  /** session の storage を消す（窓を閉じたとき）。上限つき（終わらなくても片付けを待たせない）。 */
  clearStorage: () => Promise<void>;
  /** 片付けで storage を消した回数（試験）。 */
  clearedStorageCount: () => number;
};

const CSP_VIOLATION_MESSAGE = /content security policy|violates the following/i;
/** storage の消去を待つ上限（印刷用と同じ値。終わらなくても窓の片付けを止めない）。 */
const CLEAR_STORAGE_TIMEOUT_MS = 5_000;

const EMPTY_STATS: PdfPrintJobStats = { served: 0, notFound: 0, blockedRequests: 0, cspViolations: 0 };

/** 中身の webContents に守りを付ける（新しい窓・移動・転送の拒否、CSP の違反の記録）。 */
export function guardExportPreviewWebContents(
  web: WebContents,
  counters: ExportPreviewGuardCounters,
  onCspViolation: () => void,
): void {
  web.setBackgroundThrottling(false);
  web.setWindowOpenHandler(() => {
    counters.windowOpenDenied += 1;
    return { action: "deny" };
  });
  web.on("will-navigate", (event) => {
    counters.navigationsBlocked += 1;
    event.preventDefault();
  });
  web.on("will-frame-navigate", (event) => {
    counters.frameNavigationsBlocked += 1;
    event.preventDefault();
  });
  web.on("will-redirect", (event) => {
    counters.redirectsBlocked += 1;
    event.preventDefault();
  });
  web.on("console-message", (event) => {
    if (CSP_VIOLATION_MESSAGE.test(event.message)) {
      counters.cspViolations += 1;
      onCspViolation();
    }
  });
}

/** プレビューの session と view を作る口。アプリに 1 つ。 */
export function createExportPreviewEnvironment(deps: ExportPreviewEnvironmentDeps): ExportPreviewEnvironment {
  const registry = createPdfPrintRegistry();
  const handles = new Set<ExportPreviewViewHandle>();
  const counters: ExportPreviewGuardCounters = {
    windowOpenDenied: 0, navigationsBlocked: 0, frameNavigationsBlocked: 0, redirectsBlocked: 0, cspViolations: 0,
    blockedRequests: 0,
  };
  /** 片付けた job の、止めた要求の数。 */
  let blockedInDisposed = 0;
  let clearedStorage = 0;
  let session: Session | null = null;
  let hostFiles: PdfPrintFiles | null = null;

  const ensureSession = (): Session => {
    if (session) return session;
    const created = deps.electron.fromPartition(EXPORT_PREVIEW_PARTITION);
    // 印刷用と同じ関数で、プレビューの表を引く handler と守りを付ける（この session にだけ）。
    installPdfPrintSessionHandlers(created, registry);
    session = created;
    return created;
  };

  const checkDocumentFiles = (documentFiles: PdfPrintFiles): void => {
    for (const filePath of documentFiles.keys()) {
      if (!filePath.startsWith(PDF_PRINT_DOCUMENT_PREFIX)) {
        throw new Error("exportPreviewEnvironment: a job may only add document files");
      }
    }
  };

  /**
   * view を作る（`documentFiles` が `null` なら予備の view: ホストだけの job と待機の形のホスト）。PV-4a: `webBook` なら、
   * ホストを持たない Web Book の job（文書 1 つ）で、その文書を直接読む。PV-4b: `epub` なら、ホストを持たない EPUB の job で、
   * `epubStartPath` のファイルを直接読む。
   */
  const createHandle = (
    documentFiles: PdfPrintFiles | null,
    options: ExportPreviewLayoutOptions,
    direct: "webBook" | "epub" | null = null,
    epubStartPath: string | null = null,
    epubStartFragment: string | null = null,
  ): ExportPreviewViewHandle & { navigateFile: (filePath: string, fragment: string | null) => Promise<void> } => {
    if (documentFiles) checkDocumentFiles(documentFiles);
    const webBook = direct === "webBook";
    const epub = direct === "epub";
    if (direct === null && !hostFiles) hostFiles = loadPdfPrintHostFiles(deps.hostDir);
    if (epub && (!documentFiles || !epubStartPath || !documentFiles.has(epubStartPath))) {
      throw new Error("exportPreviewEnvironment: the EPUB start file is not in the job");
    }
    if (epubStartFragment !== null && (!epub || checkEpubPreviewFragment(epubStartFragment) === null)) {
      throw new Error("exportPreviewEnvironment: the EPUB start fragment is not allowed");
    }
    ensureSession();
    const jobId = deps.randomUuid().toLowerCase();
    if (webBook) registry.add(jobId, "webBook", documentFiles ?? new Map());
    else if (epub) registry.add(jobId, "epub", documentFiles ?? new Map());
    else registry.add(jobId, "preview", new Map([...(hostFiles ?? []), ...(documentFiles ?? [])]));
    let view: WebContentsView;
    try {
      view = deps.electron.createView({ webPreferences: buildExportPreviewViewPreferences() });
    } catch (error) {
      registry.remove(jobId);
      throw error;
    }
    const web = view.webContents;
    registry.setWebContentsId(jobId, web.id);
    guardExportPreviewWebContents(web, counters, () => registry.noteCspViolation(jobId));

    let disposed = false;
    let finalStats: PdfPrintJobStats | null = null;
    const goneListeners: (() => void)[] = [];
    web.on("render-process-gone", () => {
      if (disposed) return;
      for (const listener of goneListeners) listener();
    });
    const stats = (): PdfPrintJobStats => finalStats ?? registry.stats(jobId) ?? { ...EMPTY_STATS };
    const standby = documentFiles === null;
    const hostUrl = webBook
      ? buildPdfPrintFileUrl(jobId, WEB_BOOK_PREVIEW_DOCUMENT_PATH)
      : epub && epubStartPath
      ? buildPdfPrintFileUrl(jobId, epubStartPath) + (epubStartFragment !== null ? "#" + epubStartFragment : "")
      : standby
      ? buildPdfPrintStandbyHostUrl(jobId)
      : options.documents
        ? buildPdfPrintHostUrlForDocuments(jobId, options.documents, options.renderAllPages)
        : buildPdfPrintHostUrl(jobId, { documentPath: "book.xhtml", renderAllPages: options.renderAllPages });
    let loading: Promise<void> | null = null;
    let begun = false;
    const evaluate = (script: string): Promise<unknown> => (disposed || web.isDestroyed()
      ? Promise.reject(new Error("exportPreviewEnvironment: the view is disposed"))
      : web.executeJavaScript(script));
    const load = (): Promise<void> => {
      loading ??= web.loadURL(hostUrl);
      return loading;
    };
    /** PV-4b: 同じ job の、登録したファイルだけを読む（EPUB の view だけ）。 */
    const navigateFile = (filePath: string, fragment: string | null): Promise<void> => {
      if (!epub || disposed || web.isDestroyed() || !documentFiles?.has(filePath)) {
        return Promise.reject(new Error("exportPreviewEnvironment: the file is not in this EPUB job"));
      }
      if (fragment !== null && checkEpubPreviewFragment(fragment) === null) {
        return Promise.reject(new Error("exportPreviewEnvironment: the fragment is not allowed"));
      }
      return web.loadURL(buildPdfPrintFileUrl(jobId, filePath) + (fragment ? "#" + fragment : ""));
    };

    const handle: ExportPreviewViewHandle & { navigateFile: typeof navigateFile } = {
      jobId,
      view,
      webContents: web,
      standby,
      load,
      async begin(files, beginOptions) {
        if (!standby || begun) throw new Error("exportPreviewEnvironment: begin is only for an unused standby view");
        begun = true;
        checkDocumentFiles(files);
        registry.addDocumentFiles(jobId, files);
        try {
          await load();
        } catch (error) {
          // 読み込みの途中の取り消し（ERR_ABORTED）は、ホストが読めていれば続ける（`show` の扱いと同じ）。
          const message = error instanceof Error ? error.message : String(error);
          if (!/ERR_ABORTED|\(-3\)/.test(message)) throw error;
        }
        // ホストの待機の口を 1 回だけ呼ぶ（引数はホストと同じ関数で作った `?src=…&renderAllPages=…`。ホストが同じ関数で検査する）。
        // PV-1d: 並べて組む文書があれば、文書ごとの `src` と開始ページ（`startPage`）。
        const search = beginOptions.documents
          ? buildPdfPrintHostSearchForDocuments(beginOptions.documents, beginOptions.renderAllPages)
          : buildPdfPrintHostSearch({ documentPath: "book.xhtml", renderAllPages: beginOptions.renderAllPages });
        const started = await evaluate(
          `(() => { const start = window.__nyozePrintStart; if (typeof start !== 'function') return false; start(${JSON.stringify(search)}); return true; })()`,
        );
        if (started !== true) throw new Error("exportPreviewEnvironment: the standby host did not start");
      },
      evaluate,
      navigateFile,
      stats,
      onGone: (listener) => {
        goneListeners.push(listener);
      },
      isDisposed: () => disposed,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        finalStats = stats();
        blockedInDisposed += finalStats.blockedRequests;
        handles.delete(handle);
        registry.remove(jobId);
        try {
          if (!web.isDestroyed()) web.close();
        } catch {
          // 片付けの失敗で、ほかの片付けを止めない。
        }
      },
    };
    handles.add(handle);
    return handle;
  };

  return {
    openView: (documentFiles, options) => createHandle(documentFiles, options),
    openStandbyView: () => createHandle(null, { renderAllPages: false }),
    openWebBookView: (html) => createHandle(
      new Map([[WEB_BOOK_PREVIEW_DOCUMENT_PATH, { bytes: Buffer.from(html, "utf8"), contentType: "text/html; charset=utf-8" }]]),
      { renderAllPages: false },
      "webBook",
    ),
    openEpubView(files, startPath, startFragment = null) {
      const handle = createHandle(files, { renderAllPages: false }, "epub", startPath, startFragment);
      const listeners: ((url: string) => void)[] = [];
      // 守り（`guardExportPreviewWebContents`）が先に止めている。ここは止めた移動の URL を読むだけ（止めることは変えない）。
      // Electron は main frame の移動でも `will-frame-navigate` を先に出し、守りがそれを止めると `will-navigate` は出ない。
      // そのため main frame の `will-frame-navigate` を読む（`will-navigate` も読み、同じ移動を 2 回知らせない）。
      let lastFrameReport: string | null = null;
      const report = (target: string) => {
        if (handle.isDisposed()) return;
        for (const listener of listeners) listener(target);
      };
      handle.webContents.on("will-frame-navigate", (event) => {
        const details = event as unknown as { url?: unknown; isMainFrame?: unknown };
        if (details.isMainFrame !== true || typeof details.url !== "string") return;
        lastFrameReport = details.url;
        report(details.url);
      });
      handle.webContents.on("will-navigate", (event, url) => {
        const target = typeof (event as { url?: unknown }).url === "string" ? (event as { url: string }).url : url;
        if (typeof target !== "string") return;
        if (target === lastFrameReport) {
          lastFrameReport = null;
          return;
        }
        report(target);
      });
      return {
        ...handle,
        navigate: handle.navigateFile,
        onNavigationRequest: (listener) => {
          listeners.push(listener);
        },
      };
    },
    isPreviewWebContents(webContents) {
      if (!webContents) return false;
      for (const handle of handles) if (handle.webContents === webContents) return true;
      return false;
    },
    countJobs: () => registry.size(),
    countViews: () => [...handles].filter((handle) => !handle.webContents.isDestroyed()).length,
    counters: () => {
      let live = 0;
      for (const handle of handles) live += handle.stats().blockedRequests;
      return { ...counters, blockedRequests: blockedInDisposed + live };
    },
    async clearStorage() {
      if (!session) return;
      clearedStorage += 1;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          session.clearStorageData(),
          new Promise<void>((resolve) => {
            timer = setTimeout(resolve, CLEAR_STORAGE_TIMEOUT_MS);
          }),
        ]);
      } catch {
        // 消去の失敗で、窓の片付けを止めない。
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    },
    clearedStorageCount: () => clearedStorage,
  };
}
