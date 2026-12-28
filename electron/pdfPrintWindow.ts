/**
 * PUBLICATION-EXPORT-S5a: 印刷用の session・窓・protocol（安全の境界）。設計 §5.1・§5.2、§15 の第 4 版・第 21 版、
 * `security-hardening-spec.md` の「印刷用の窓（PDF の組版）」の節。
 *
 * 境界:
 * - session は `session.fromPartition('nyoze-print')`（`persist:` なし。メモリの中だけ）。protocol の handler は
 *   この session にだけ登録する。既定の session（エディタ）の CSP・protocol（`nyoze-img`）には触れない。
 * - 窓は非表示で、`sandbox`・`contextIsolation`、`nodeIntegration` なし、**preload なし**。
 * - 読めるのは `nyoze-print://job/<job の id>/…` だけ。`host/…` はアプリの build の中のホストのファイル
 *   （`dist/print-host/` の中身）、`doc/…` は job がメモリに持つファイル（`book.xhtml`・CSS・画像）。job が無い・
 *   id が違う・知らない path は 404。返すものは、起動のときにメモリへ読んだ表を path の完全一致で引くだけで、
 *   URL の path から disk の path を組み立てない。
 * - `onBeforeRequest` が、登録中の job の URL で始まらない要求をすべて止める（外へ出ない）。数は job に記録する。
 * - 新しい窓・ページの移動・権限の要求・ダウンロードは、すべて拒否する。
 * - job の終わり（成功・失敗・キャンセル・例外）に、窓を壊し、job の登録を消し、session の storage を消す。
 *
 * Electron の実物（`session`・`BrowserWindow`）は main から渡す（この module は型だけを import する。node の unit で
 * 偽物を渡せる）。session・protocol・path の照合は「1 回の印刷」に限らない作り（job の id ごとに、返すファイルの
 * 集まりを持つ。job の種類を足せる。将来のプレビューが使い回す）。
 */
import fs from "node:fs";
import path from "node:path";
import type { BrowserWindow, BrowserWindowConstructorOptions, Session } from "electron";
import { buildWebBookPreviewCsp, WEB_BOOK_PREVIEW_DOCUMENT_PATH } from "./webBookPreviewCsp";
import { EPUB_PREVIEW_CSP, isEpubPreviewDocumentPath } from "./epubPreviewCsp";

export const PDF_PRINT_SCHEME = "nyoze-print";
export const PDF_PRINT_PARTITION = "nyoze-print";
/** URL の host の部分（`nyoze-print://job/<id>/…`）。 */
export const PDF_PRINT_URL_HOST = "job";

/**
 * `protocol.registerSchemesAsPrivileged` に渡す登録。`app` の `ready` の前に、`electron/main.ts` の起動部の
 * 1 か所で 1 回だけ呼ぶ（この関数は 1 回しか呼べない。将来ほかの scheme を足すときも、同じ配列へ足す）。
 */
export const PDF_PRINT_SCHEME_REGISTRATION = {
  scheme: PDF_PRINT_SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
} as const;

/**
 * ホストのページの応答に付ける CSP（S0 で動く最小まで削った形）。`'unsafe-eval'` は無い。`font-src` の `data:` は、
 * Vivliostyle Core の内蔵の WOFF2 のため。`style-src` の `'unsafe-inline'` は、Core が組んだページに書く style のため。
 */
export const PDF_PRINT_HOST_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; " +
  "font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'";

/** ホストのページ（`dist/print-host/` の中の入口）。 */
export const PDF_PRINT_HOST_ENTRY = "print-host.html";
/** 文書の path の接頭辞（job がメモリに持つファイル）。 */
export const PDF_PRINT_DOCUMENT_PREFIX = "doc/";
/** ホストの path の接頭辞（アプリの build の中のファイル）。 */
export const PDF_PRINT_HOST_PREFIX = "host/";

/** 印刷用の窓の大きさ（Vivliostyle の CLI の build と同じ。組版の結果は窓の大きさに依らない。S0）。 */
export const PDF_PRINT_WINDOW_SIZE = { width: 800, height: 600 } as const;

// ─── URL ─────────────────────────────────────────────────────────────────────────

const JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** path の 1 区間に使える文字（ASCII の英数字・`.`・`_`・`-`）。`%`・`\`・空白・非 ASCII は受けない。 */
const PATH_SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/;

export function isPdfPrintJobId(value: unknown): value is string {
  return typeof value === "string" && JOB_ID_PATTERN.test(value);
}

/** job が返すファイルの path（`host/…`・`doc/…`）として正しい形か。`.`・`..`・空の区間を受けない。 */
export function isPdfPrintFilePath(value: string): boolean {
  if (!value.startsWith(PDF_PRINT_HOST_PREFIX) && !value.startsWith(PDF_PRINT_DOCUMENT_PREFIX)) return false;
  const segments = value.split("/");
  return segments.length >= 2 &&
    segments.every((segment) => PATH_SEGMENT_PATTERN.test(segment) && segment !== "." && segment !== "..");
}

/** job の URL の根（`nyoze-print://job/<id>/`）。URL の組み立ては、この module の関数に集める。 */
export function buildPdfPrintJobRootUrl(jobId: string): string {
  if (!isPdfPrintJobId(jobId)) throw new Error("pdfPrintWindow: invalid job id");
  return PDF_PRINT_SCHEME + "://" + PDF_PRINT_URL_HOST + "/" + jobId + "/";
}

/** job のファイルの URL。 */
export function buildPdfPrintFileUrl(jobId: string, filePath: string): string {
  if (!isPdfPrintFilePath(filePath)) throw new Error("pdfPrintWindow: invalid file path");
  return buildPdfPrintJobRootUrl(jobId) + filePath;
}

/**
 * ホストのページの URL。Core には文書の URL を**相対**で渡す（`../doc/book.xhtml`。Core 2.46.0 は、ハイフンを含む
 * scheme の絶対 URL を解決できない。設計 §15 の第 4 版）。`renderAllPages` は、PDF の書き出しでは常に `true`
 * （将来のプレビューのために引数にしてある）。
 */
export function buildPdfPrintHostUrl(
  jobId: string,
  options: { documentPath: string; renderAllPages: boolean },
): string {
  return buildPdfPrintFileUrl(jobId, PDF_PRINT_HOST_PREFIX + PDF_PRINT_HOST_ENTRY) + buildPdfPrintHostSearch(options);
}

/** ホストのページの引数（`?src=…&renderAllPages=…`）。`buildPdfPrintHostUrl` と、PV-1b の待機の形の開始が使う。 */
export function buildPdfPrintHostSearch(options: { documentPath: string; renderAllPages: boolean }): string {
  const documentFile = PDF_PRINT_DOCUMENT_PREFIX + options.documentPath;
  if (!isPdfPrintFilePath(documentFile)) throw new Error("pdfPrintWindow: invalid document path");
  return "?src=" + encodeURIComponent("../" + documentFile) + "&renderAllPages=" + (options.renderAllPages ? "true" : "false");
}

/** PV-1d: 並べて組む文書（`doc/` からの path と開始ページ）。 */
export type PdfPrintHostDocument = { documentPath: string; startPage: number };

/** PV-1d: 開始ページの上限（ホストの `PRINT_HOST_MAX_START_PAGE` と同じ値。ホストが同じ値で検査する）。 */
export const PDF_PRINT_MAX_START_PAGE = 1_000_000;

/**
 * PV-1d: 複数の文書を並べて組むホストの引数（`?src=…&src=…&renderAllPages=…&startPage=…&startPage=…`）。プレビューの Book
 * （章ごとの文書を 1 つの Core に並べる形）だけが使う。PDF の書き出しの URL（`buildPdfPrintHostUrl`）は変えない。
 */
export function buildPdfPrintHostSearchForDocuments(documents: readonly PdfPrintHostDocument[], renderAllPages: boolean): string {
  if (documents.length === 0) throw new Error("pdfPrintWindow: no documents");
  const sources: string[] = [];
  const starts: string[] = [];
  for (const document of documents) {
    const documentFile = PDF_PRINT_DOCUMENT_PREFIX + document.documentPath;
    if (!isPdfPrintFilePath(documentFile)) throw new Error("pdfPrintWindow: invalid document path");
    if (!Number.isSafeInteger(document.startPage) || document.startPage < 1 || document.startPage > PDF_PRINT_MAX_START_PAGE) {
      throw new Error("pdfPrintWindow: invalid start page");
    }
    sources.push("src=" + encodeURIComponent("../" + documentFile));
    starts.push("startPage=" + String(document.startPage));
  }
  return "?" + sources.join("&") + "&renderAllPages=" + (renderAllPages ? "true" : "false") + "&" + starts.join("&");
}

/** PV-1d: 複数の文書を並べて組むホストの URL（プレビューの Book だけ）。 */
export function buildPdfPrintHostUrlForDocuments(
  jobId: string,
  documents: readonly PdfPrintHostDocument[],
  renderAllPages: boolean,
): string {
  return buildPdfPrintFileUrl(jobId, PDF_PRINT_HOST_PREFIX + PDF_PRINT_HOST_ENTRY) + buildPdfPrintHostSearchForDocuments(documents, renderAllPages);
}

/**
 * PV-1b: 待機の形のホストの URL（プレビューの予備の view。読み込んでも組み始めず、main が後で 1 回だけ始める）。
 * PDF の書き出しは使わない。
 */
export function buildPdfPrintStandbyHostUrl(jobId: string): string {
  return buildPdfPrintFileUrl(jobId, PDF_PRINT_HOST_PREFIX + PDF_PRINT_HOST_ENTRY) + "?standby=true";
}

const URL_PREFIX = PDF_PRINT_SCHEME + "://" + PDF_PRINT_URL_HOST + "/";

/**
 * 要求の URL を、job の id とファイルの path に分ける。形が違えば `null`。
 *
 * URL の文字列そのものを見る（`new URL` の正規化に頼らない）。scheme・host は完全一致、job の id は UUID、path は
 * `host/`・`doc/` で始まる ASCII の区間の並びだけ。`%`（エンコードした `..`・二重のエンコードを含む）・`\`・`..`・
 * `.`・空の区間・userinfo・port は、どれも形の違いとして受けない。query と fragment は照合に使わない。
 */
export function parsePdfPrintUrl(url: string): { jobId: string; filePath: string } | null {
  if (!url.startsWith(URL_PREFIX)) return null;
  let rest = url.slice(URL_PREFIX.length);
  const hash = rest.indexOf("#");
  if (hash !== -1) rest = rest.slice(0, hash);
  const query = rest.indexOf("?");
  if (query !== -1) rest = rest.slice(0, query);
  const slash = rest.indexOf("/");
  if (slash === -1) return null;
  const jobId = rest.slice(0, slash);
  const filePath = rest.slice(slash + 1);
  if (!isPdfPrintJobId(jobId) || !isPdfPrintFilePath(filePath)) return null;
  return { jobId, filePath };
}

// ─── job が返すファイル ───────────────────────────────────────────────────────────

export type PdfPrintFile = { bytes: Uint8Array; contentType: string };

/** path（`host/…`・`doc/…`）→ ファイル。 */
export type PdfPrintFiles = ReadonlyMap<string, PdfPrintFile>;

const HOST_CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

/** ホストのフォルダの深さの上限（`print-host.html` と `assets/` の 1 段だけ）。 */
const HOST_DIRECTORY_DEPTH = 2;

/**
 * ホストのファイル（`dist/print-host/` の中の HTML・JS・CSS）を、メモリへ読む。asar の中からも読める（Electron の
 * `fs`）。ほかの拡張子（source map など）・形の違う名前・symlink は読まない。入口のページが無ければ例外。
 */
export function loadPdfPrintHostFiles(hostDir: string): PdfPrintFiles {
  const files = new Map<string, PdfPrintFile>();
  const walk = (directory: string, prefix: string, depth: number): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!PATH_SEGMENT_PATTERN.test(entry.name) || entry.name === "." || entry.name === "..") continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (depth < HOST_DIRECTORY_DEPTH) walk(absolute, prefix + entry.name + "/", depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const contentType = HOST_CONTENT_TYPES[path.extname(entry.name).toLowerCase()];
      if (!contentType) continue;
      files.set(PDF_PRINT_HOST_PREFIX + prefix + entry.name, { bytes: fs.readFileSync(absolute), contentType });
    }
  };
  walk(hostDir, "", 1);
  if (!files.has(PDF_PRINT_HOST_PREFIX + PDF_PRINT_HOST_ENTRY)) {
    throw new Error("pdfPrintWindow: the print host is not built (" + PDF_PRINT_HOST_ENTRY + " is missing)");
  }
  return files;
}

// ─── job の表と、protocol の応答 ──────────────────────────────────────────────────

/**
 * job の種類。PDF の書き出しと、PDF のプレビュー（PV-1a。別の session・別の表で持つ）。PV-4a: プレビューの Web Book（`webBook`。
 * ファイルは `doc/index.html` の 1 つだけで、その応答にだけ、見せる HTML から作った CSP を付ける）。PV-4b: プレビューの EPUB
 * （`epub`。EPUB の本文のファイルを `doc/` の下に置き、XHTML の応答にだけ script を許さない固定の CSP を付ける）。
 */
export type PdfPrintJobKind = "pdf" | "preview" | "webBook" | "epub";

export type PdfPrintJobStats = {
  /** 返したファイルの数。 */
  served: number;
  /** 404 にした要求の数（この job の id で、知らない path）。 */
  notFound: number;
  /** `onBeforeRequest` で止めた要求の数（job の URL の外。外への要求を含む）。 */
  blockedRequests: number;
  /** CSP の違反の数（ホストのページの console の記録から数える）。 */
  cspViolations: number;
};

type PdfPrintJobRecord = {
  id: string;
  kind: PdfPrintJobKind;
  files: PdfPrintFiles;
  /** この job の窓の `webContents.id`（窓を作った後に入る）。 */
  webContentsId: number | null;
  stats: PdfPrintJobStats;
  /** PV-4a: Web Book の job の `doc/index.html` の CSP（ほかの job は `null`）。 */
  documentCsp: string | null;
};

export type PdfPrintResponse = {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array | null;
};

function plainResponse(status: number): PdfPrintResponse {
  return { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }, body: null };
}

export type PdfPrintRegistry = {
  add: (id: string, kind: PdfPrintJobKind, files: PdfPrintFiles) => void;
  /**
   * PV-1b: 文書のファイルを後から足す（プレビューの予備の view。ホストだけで登録した job に、文書を決めた後で 1 回だけ）。
   * `doc/` の path だけを受け、すでに文書のファイルを持つ job には足さない（例外）。
   */
  addDocumentFiles: (id: string, files: PdfPrintFiles) => void;
  setWebContentsId: (id: string, webContentsId: number) => void;
  remove: (id: string) => void;
  has: (id: string) => boolean;
  size: () => number;
  stats: (id: string) => PdfPrintJobStats | null;
  /** protocol の要求に応える。job が無い・id が違う・知らない path は 404。 */
  respond: (request: { url: string; method: string }) => PdfPrintResponse;
  /**
   * 要求を止めるか（`onBeforeRequest`）。登録中の job の URL で始まる要求だけを通す。`webContentsId` が分かるときは、
   * その job の窓からの要求だけを通す（ほかの job の id を知っていても読めない）。止めた数を記録する。
   */
  shouldBlock: (request: { url: string; webContentsId?: number }) => boolean;
  noteCspViolation: (id: string) => void;
};

/** job の表（id → 返すファイルの集まり）。Electron に依存しない。 */
export function createPdfPrintRegistry(): PdfPrintRegistry {
  const jobs = new Map<string, PdfPrintJobRecord>();
  const jobOfWebContents = (webContentsId: number | undefined): PdfPrintJobRecord | null => {
    if (webContentsId === undefined) return null;
    for (const job of jobs.values()) if (job.webContentsId === webContentsId) return job;
    return null;
  };
  return {
    add(id, kind, files) {
      if (!isPdfPrintJobId(id)) throw new Error("pdfPrintWindow: invalid job id");
      if (jobs.has(id)) throw new Error("pdfPrintWindow: duplicate job id");
      for (const filePath of files.keys()) {
        if (!isPdfPrintFilePath(filePath)) throw new Error("pdfPrintWindow: invalid file path in a job");
      }
      // PV-4a: Web Book の job は `doc/index.html` だけを持ち、その中の inline の script がちょうど 1 つのときだけ登録する
      // （CSP の hash は、返すファイルそのものから作る）。
      let documentCsp: string | null = null;
      if (kind === "webBook") {
        const document = files.get(WEB_BOOK_PREVIEW_DOCUMENT_PATH);
        if (files.size !== 1 || !document) throw new Error("pdfPrintWindow: a Web Book job has only its document");
        documentCsp = buildWebBookPreviewCsp(Buffer.from(document.bytes).toString("utf8"));
        if (!documentCsp) throw new Error("pdfPrintWindow: the Web Book document must have exactly one inline script");
      }
      // PV-4b: EPUB の job は `doc/` の下のファイルだけ（印刷のホストを持たない）。
      if (kind === "epub") {
        if (files.size === 0) throw new Error("pdfPrintWindow: an EPUB job has no files");
        for (const filePath of files.keys()) {
          if (!filePath.startsWith(PDF_PRINT_DOCUMENT_PREFIX)) throw new Error("pdfPrintWindow: an EPUB job has only document files");
        }
      }
      jobs.set(id, {
        id, kind, files, webContentsId: null,
        stats: { served: 0, notFound: 0, blockedRequests: 0, cspViolations: 0 },
        documentCsp,
      });
    },
    addDocumentFiles(id, files) {
      const job = jobs.get(id);
      if (!job) throw new Error("pdfPrintWindow: unknown job");
      if (job.kind === "webBook") throw new Error("pdfPrintWindow: a Web Book job has no more files");
      if (job.kind === "epub") throw new Error("pdfPrintWindow: an EPUB job has no more files");
      for (const filePath of job.files.keys()) {
        if (filePath.startsWith(PDF_PRINT_DOCUMENT_PREFIX)) throw new Error("pdfPrintWindow: the job already has a document");
      }
      for (const filePath of files.keys()) {
        if (!filePath.startsWith(PDF_PRINT_DOCUMENT_PREFIX) || !isPdfPrintFilePath(filePath)) {
          throw new Error("pdfPrintWindow: invalid document file path");
        }
      }
      job.files = new Map([...job.files, ...files]);
    },
    setWebContentsId(id, webContentsId) {
      const job = jobs.get(id);
      if (job) job.webContentsId = webContentsId;
    },
    remove(id) {
      jobs.delete(id);
    },
    has: (id) => jobs.has(id),
    size: () => jobs.size,
    stats: (id) => {
      const job = jobs.get(id);
      return job ? { ...job.stats } : null;
    },
    respond({ url, method }) {
      if (method !== "GET" && method !== "HEAD") return plainResponse(405);
      const parsed = parsePdfPrintUrl(url);
      if (!parsed) return plainResponse(404);
      const job = jobs.get(parsed.jobId);
      if (!job) return plainResponse(404);
      const file = job.files.get(parsed.filePath);
      if (!file) {
        job.stats.notFound += 1;
        return plainResponse(404);
      }
      job.stats.served += 1;
      const headers: Record<string, string> = {
        "Content-Type": file.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      };
      // ホストのページ（HTML）に CSP を付ける。文書（XHTML）は Core が読んで組むだけで、ページとして開かない。
      if (parsed.filePath.startsWith(PDF_PRINT_HOST_PREFIX) && parsed.filePath.endsWith(".html")) {
        headers["Content-Security-Policy"] = PDF_PRINT_HOST_CSP;
      }
      // PV-4a: Web Book の job の文書（ページとして開く）。CSP は登録のときに、このファイルから作った値。
      if (job.kind === "webBook" && job.documentCsp && parsed.filePath === WEB_BOOK_PREVIEW_DOCUMENT_PATH) {
        headers["Content-Security-Policy"] = job.documentCsp;
      }
      // PV-4b: EPUB の job の XHTML（ページとして開く）。script を許さない固定の CSP。
      if (job.kind === "epub" && isEpubPreviewDocumentPath(parsed.filePath)) {
        headers["Content-Security-Policy"] = EPUB_PREVIEW_CSP;
      }
      return { status: 200, headers, body: method === "HEAD" ? null : file.bytes };
    },
    shouldBlock({ url, webContentsId }) {
      const parsed = parsePdfPrintUrl(url);
      const target = parsed ? jobs.get(parsed.jobId) ?? null : null;
      const sender = jobOfWebContents(webContentsId);
      // 通すのは、登録中の job の URL で、（送り元が分かるなら）その job 自身の窓からの要求だけ。
      const allowed = target !== null && (webContentsId === undefined || sender === target);
      if (allowed) return false;
      const blamed = sender ?? target;
      if (blamed) blamed.stats.blockedRequests += 1;
      else for (const job of jobs.values()) job.stats.blockedRequests += 1;
      return true;
    },
    noteCspViolation(id) {
      const job = jobs.get(id);
      if (job) job.stats.cspViolations += 1;
    },
  };
}

// ─── 窓を数える処理から、印刷用の窓を除く ─────────────────────────────────────────

/**
 * 印刷用の窓を除いた窓の一覧。main で窓を数える処理（`window-all-closed` の代わりの判定、macOS の `activate`、
 * 未保存の確認の `otherOpenWindowCount` など）は、`BrowserWindow.getAllWindows()` をそのまま数えずに、これを通す。
 */
export function filterAppWindows<T>(windows: readonly T[], isPrintWindow: (window: T) => boolean): T[] {
  return windows.filter((window) => !isPrintWindow(window));
}

/**
 * 印刷用でない窓（編集の窓・ページビューア）の最後の 1 つが閉じたら、残っている印刷用の窓を壊す。
 *
 * 印刷用の窓は非表示で、利用者は閉じられない。編集の窓がすべて閉じた後も印刷用の窓が残ると、Windows では
 * `window-all-closed` が来ず、アプリが終了しない。壊すと、組版の job は `canceled` で終わる（終了を止めない）。
 */
export function installPdfPrintWindowLifecycle(deps: {
  /** 新しい窓ができたときに呼ばれる登録（`app.on('browser-window-created', …)`）。 */
  onWindowCreated: (listener: (window: BrowserWindow) => void) => void;
  getAllWindows: () => BrowserWindow[];
  environment: Pick<PdfPrintEnvironment, "isPrintWindow" | "destroyAll">;
}): void {
  deps.onWindowCreated((created) => {
    if (deps.environment.isPrintWindow(created)) return;
    created.once("closed", () => {
      const remaining = filterAppWindows(
        deps.getAllWindows().filter((window) => window !== created && !window.isDestroyed()),
        deps.environment.isPrintWindow,
      );
      if (remaining.length === 0) deps.environment.destroyAll();
    });
  });
}

// ─── Electron の session と窓 ────────────────────────────────────────────────────

/** main が渡す、Electron の実物。 */
export type PdfPrintElectron = {
  fromPartition: (partition: string) => Session;
  createWindow: (options: BrowserWindowConstructorOptions) => BrowserWindow;
};

/** 印刷用の窓の設定。preload は持たない。 */
export function buildPdfPrintWindowOptions(): BrowserWindowConstructorOptions {
  return {
    show: false,
    width: PDF_PRINT_WINDOW_SIZE.width,
    height: PDF_PRINT_WINDOW_SIZE.height,
    webPreferences: {
      partition: PDF_PRINT_PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Vivliostyle は `setTimeout` の連続で組版する。隠れたページのタイマーの間引きを止める。
      backgroundThrottling: false,
      // 綴りの検査は、辞書を外から取りに行くことがある。使わない。
      spellcheck: false,
    },
  };
}

/** `printToPDF` の設定（紙の大きさと余白は CSS の `@page` が決める）。 */
export const PDF_PRINT_TO_PDF_OPTIONS = {
  preferCSSPageSize: true,
  printBackground: true,
  margins: { top: 0, bottom: 0, left: 0, right: 0 },
  generateTaggedPDF: false,
  generateDocumentOutline: false,
} as const;

/** 1 つの job の窓（組版の job が使う面）。 */
export type PdfPrintSurface = {
  jobId: string;
  /** ホストのページを読み込む。 */
  load: () => Promise<void>;
  /** ホストのページで式を評価する（読むだけの式を渡す）。 */
  evaluate: (script: string) => Promise<unknown>;
  printToPdf: () => Promise<Uint8Array>;
  /** 窓が外から閉じられた・renderer が落ちたとき（片付けによる破棄では呼ばない）。 */
  onGone: (listener: (reason: "closed" | "renderer-gone") => void) => void;
  stats: () => PdfPrintJobStats;
  /** 窓を壊し、job の登録を消し、session の storage を消す。何度呼んでも 1 回だけ行う。 */
  dispose: () => Promise<void>;
};

export type PdfPrintEnvironment = {
  /** job を登録し、印刷用の窓を作る。 */
  open: (documentFiles: PdfPrintFiles, kind: PdfPrintJobKind) => PdfPrintSurface;
  /** 印刷用の窓か（窓を数える処理が除く判定）。 */
  isPrintWindow: (window: BrowserWindow | null | undefined) => boolean;
  /** 残っている印刷用の窓の数。 */
  countPrintWindows: () => number;
  /** 登録中の job の数。 */
  countJobs: () => number;
  /** 残っている印刷用の窓をすべて壊す（最後の編集の窓が閉じたとき・アプリの終了）。 */
  destroyAll: () => void;
};

const CSP_VIOLATION_MESSAGE = /content security policy|violates the following/i;
const CLEAR_STORAGE_TIMEOUT_MS = 5_000;

export type PdfPrintEnvironmentDeps = {
  electron: PdfPrintElectron;
  /** ホストのフォルダ（`dist/print-host`。packaged では asar の中）。 */
  hostDir: string;
  randomUuid: () => string;
};

/**
 * session に、job の表を引く protocol の handler と守り（外への要求・ほかの job の URL の遮断、権限・ダウンロードの拒否、
 * 綴りの検査を切る）を付ける。印刷用の session（`nyoze-print`）と、PV-1a のプレビューの session（`nyoze-preview`）が、
 * それぞれ自分の表でこの 1 つの関数を使う（URL の検査・ファイルの返し方を 2 か所に書かない）。
 */
export function installPdfPrintSessionHandlers(created: Session, registry: PdfPrintRegistry): void {
  created.protocol.handle(PDF_PRINT_SCHEME, (request) => {
    const response = registry.respond({ url: request.url, method: request.method });
    const body = response.body === null ? null : Buffer.from(response.body);
    return new Response(body, { status: response.status, headers: response.headers });
  });
  created.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: registry.shouldBlock({ url: details.url, webContentsId: details.webContentsId }) });
  });
  created.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  created.setPermissionCheckHandler(() => false);
  created.on("will-download", (event) => event.preventDefault());
  created.setSpellCheckerEnabled(false);
}

/** 印刷用の session と窓を作る口。アプリに 1 つ。 */
export function createPdfPrintEnvironment(deps: PdfPrintEnvironmentDeps): PdfPrintEnvironment {
  const registry = createPdfPrintRegistry();
  const windows = new Set<BrowserWindow>();
  let session: Session | null = null;
  let hostFiles: PdfPrintFiles | null = null;

  const ensureSession = (): Session => {
    if (session) return session;
    const created = deps.electron.fromPartition(PDF_PRINT_PARTITION);
    // protocol の handler は、この session にだけ登録する（最初の job のときに 1 回）。
    installPdfPrintSessionHandlers(created, registry);
    session = created;
    return created;
  };

  const isPrintWindow = (window: BrowserWindow | null | undefined): boolean => {
    if (!window) return false;
    if (windows.has(window)) return true;
    if (!session) return false;
    try {
      // 作っている途中（表へ入れる前）の窓も、session で見分ける。
      return !window.isDestroyed() && window.webContents.session === session;
    } catch {
      return false;
    }
  };

  return {
    open(documentFiles, kind) {
      for (const filePath of documentFiles.keys()) {
        if (!filePath.startsWith(PDF_PRINT_DOCUMENT_PREFIX)) {
          throw new Error("pdfPrintWindow: a job may only add document files");
        }
      }
      if (!hostFiles) hostFiles = loadPdfPrintHostFiles(deps.hostDir);
      const ses = ensureSession();
      const jobId = deps.randomUuid().toLowerCase();
      registry.add(jobId, kind, new Map([...hostFiles, ...documentFiles]));

      let window: BrowserWindow;
      try {
        window = deps.electron.createWindow(buildPdfPrintWindowOptions());
      } catch (error) {
        registry.remove(jobId);
        throw error;
      }
      windows.add(window);
      const web = window.webContents;
      registry.setWebContentsId(jobId, web.id);
      web.setBackgroundThrottling(false);
      web.setWindowOpenHandler(() => ({ action: "deny" }));
      web.on("will-navigate", (event) => event.preventDefault());
      web.on("will-redirect", (event) => event.preventDefault());
      web.on("console-message", (event) => {
        if (CSP_VIOLATION_MESSAGE.test(event.message)) registry.noteCspViolation(jobId);
      });

      let disposed: Promise<void> | null = null;
      // 片付けを始めた印（`window.destroy()` は `closed` を同期で出すので、Promise を入れる前に立てる）。
      let disposing = false;
      let finalStats: PdfPrintJobStats | null = null;
      const goneListeners: ((reason: "closed" | "renderer-gone") => void)[] = [];
      const notifyGone = (reason: "closed" | "renderer-gone"): void => {
        if (disposing) return;
        for (const listener of goneListeners) listener(reason);
      };
      window.on("closed", () => {
        windows.delete(window);
        notifyGone("closed");
      });
      web.on("render-process-gone", () => notifyGone("renderer-gone"));

      const stats = (): PdfPrintJobStats =>
        finalStats ?? registry.stats(jobId) ?? { served: 0, notFound: 0, blockedRequests: 0, cspViolations: 0 };

      return {
        jobId,
        load: () => web.loadURL(buildPdfPrintHostUrl(jobId, { documentPath: "book.xhtml", renderAllPages: true })),
        evaluate: (script) => web.executeJavaScript(script),
        printToPdf: async () => web.printToPDF({ ...PDF_PRINT_TO_PDF_OPTIONS, margins: { ...PDF_PRINT_TO_PDF_OPTIONS.margins } }),
        onGone: (listener) => {
          goneListeners.push(listener);
        },
        stats,
        dispose: () => {
          if (disposed) return disposed;
          disposing = true;
          finalStats = stats();
          disposed = (async () => {
            windows.delete(window);
            try {
              if (!window.isDestroyed()) window.destroy();
            } finally {
              registry.remove(jobId);
            }
            // storage を消す。終わらなくても job を待たせない（次の job の前に、もう一度消える）。
            let timer: ReturnType<typeof setTimeout> | undefined;
            try {
              await Promise.race([
                ses.clearStorageData(),
                new Promise<void>((resolve) => {
                  timer = setTimeout(resolve, CLEAR_STORAGE_TIMEOUT_MS);
                }),
              ]);
            } catch {
              // 片付けの失敗で、job の結果を変えない。
            } finally {
              if (timer !== undefined) clearTimeout(timer);
            }
          })();
          return disposed;
        },
      };
    },
    isPrintWindow,
    countPrintWindows: () => [...windows].filter((window) => !window.isDestroyed()).length,
    countJobs: () => registry.size(),
    destroyAll() {
      for (const window of [...windows]) {
        try {
          if (!window.isDestroyed()) window.destroy();
        } catch {
          // 終了の途中の破棄の失敗は無視する（終了を止めない）。
        }
      }
    },
  };
}
