/**
 * PUBLICATION-EXPORT-PV-4a: プレビューの窓の Web Book のタブ（単体の文書）の中身。
 *
 * - HTML は、開いたとき（読み直したとき）の写しから、S7a の書き出しと同じ関数（`buildSingleDocumentWebBook` →
 *   `resolveWebBookDocumentExportContent`）で main が作る。出力の形の設定に依らず、単一 HTML（画像は data URL）で、容量の
 *   確認はしない（見せるだけ）。100 MiB を超えたら見せずに知らせる。**単一 HTML の書き出しとバイト単位で同じ**
 *   （`tests/publication-export-pv4a.test.ts`）。
 * - 中身の view は、PDF と同じ session（`nyoze-preview`）・同じ view の設定・同じ守りの `WebContentsView` で、Web Book の job
 *   （`doc/index.html` だけ。CSP は表がその文書から作る）を直接読む。最初に Web Book のタブを開いたときに作り、窓を閉じたら壊す。
 * - 作り直し（設定の欄・読み直し）: 新しい view を前の view の後ろで読み、読み手の script が組み終えてから、前の view の読んでいた
 *   位置の比率（ページの番号 ÷ ページの数）に近いページへ、遷移なしで進めてから差し替える（前の位置が読めなければ先頭）。古い
 *   作り直しは版で捨てる。timer は設定の欄をまとめる 300 ms だけ。
 * - **組んでいる途中の view は、中身を見せている間は見せたまま（前の view の後ろ）にする。隠さない。**Chromium は隠した view を
 *   描画しない（requestAnimationFrame が来ない）ので、読み手が組み終わらず、組み終わるのを待つ式も返らない（PV-4a の作者の確認で
 *   見つかった。Playwright が接続している E2E では隠した view も描画されるので、E2E では見えない）。PDF の表示
 *   （`exportPreviewSurface.ts`）と同じ形。窓の UI の対話の間・PDF のタブの間は、前の view と一緒に隠し、戻ったら続きから組む。
 *   前の view が無いとき（最初に組むとき）は、view の背景を透明にして、読み手が描くまで窓の UI の「組んでいます」を見せる
 *   （読み手は body の背景で全面を塗る）。
 * - PDF だけのもの（キーの対応・ページを押す・ページの場所の CSS・focus の戻し）は付けない。
 * - PV-4a2: Book の窓でも同じ view・同じ job の種類・同じ作り直しを使う（Book のための第二の仕組みを作らない。違うのは入力と
 *   HTML を作る関数だけ）。Book の HTML は、開いた・読み直した時点の章の写しから、Book の Web Book の書き出しと同じ関数
 *   （`prepareBookWebBookFromChapters`）で作り、**同じ章・同じ設定の単一 HTML の書き出しとバイト単位で同じ**
 *   （`tests/publication-export-pv4a2.test.ts`）。章の写しは frontmatter つき（PDF のタブが要る）なので、書き出しの読み込みと同じ
 *   関数（`toBookExportBodyChapters`）で本文だけにしてから渡す。
 *
 * Electron の実物は import しない（main が渡す）。
 */
import type { WebContentsView } from "electron";
import type { SingleDocumentExportRequest } from "../src/editor-core/export/singleDocumentExportRequest";
import { buildSingleDocumentWebBook, type SingleDocumentWebBookOptions } from "../src/editor-core/export/singleDocumentWebBook";
import type {
  ExportPreviewContentBounds,
  ExportPreviewFormat,
  ExportPreviewWebBookErrorKind,
} from "../src/ui/export-preview/exportPreviewProtocol";
import type { ExportPreviewEnvironment, ExportPreviewViewHandle } from "./exportPreviewEnvironment";
import type { ProjectIpcBoundary } from "./projectIpc";
import { getPublicationEpubSchema } from "./publicationEpubBuild";
import { resolveWebBookDocumentExportContent } from "./webBookExportOperation";
import type { BookExportChapterInput } from "../src/editor-core/export/bookExportAssembly";
import { toBookExportBodyChapters, type BookExportBookSummary } from "./bookExportChapterLoader";
import { prepareBookWebBookFromChapters, type BookExportRequest } from "./bookExportOperation";

/** 見せる HTML を作る入力（書き出しの要求と同じ形）。 */
export type ExportPreviewWebBookBuildInput = {
  request: SingleDocumentExportRequest;
  documentPath: string | null;
  options: SingleDocumentWebBookOptions;
};

export type ExportPreviewWebBookBuild =
  | { kind: "ok"; html: string }
  | {
      kind: "error";
      error: Extract<ExportPreviewWebBookErrorKind, "html-too-large" | "asset-error" | "source-document-unavailable" | "missing-chapters">;
    };

/**
 * PV-4a2: Book の見せる HTML を作る入力。`chapters` は開いた・読み直した時点の章の写し（`keepFrontmatter` で読んだ形）、`request` は
 * Book の書き出しの要求（`parseBookExportIpcPayload` を通した形）。
 */
export type ExportPreviewBookWebBookBuildInput = {
  projectRoot: string;
  book: BookExportBookSummary;
  chapters: readonly BookExportChapterInput[];
  request: BookExportRequest;
};

/**
 * 見せる HTML（S7a の単一 HTML の書き出しと同じ関数・同じ引数。容量の確認は済んだものとして扱う）。
 */
export function buildExportPreviewWebBookHtml(boundary: ProjectIpcBoundary, input: ExportPreviewWebBookBuildInput): ExportPreviewWebBookBuild {
  const { template, assetRequests } = buildSingleDocumentWebBook(getPublicationEpubSchema(), input.request, input.options);
  const content = resolveWebBookDocumentExportContent(boundary, input.documentPath ?? undefined, template, assetRequests, "singleHtml", true);
  if (content.kind === "ok") return { kind: "ok", html: content.html };
  if (content.kind === "needs-capacity-confirm") return { kind: "error", error: "html-too-large" };
  return { kind: "error", error: content.kind };
}

/**
 * PV-4a2: Book の見せる HTML（Book の Web Book の単一 HTML の書き出しと同じ関数・同じ引数。出力の形の設定に依らず単一 HTML、
 * 容量の確認は済んだものとして扱う）。読めない章があれば書き出しと同じく組まない（`missing-chapters`）。
 */
export function buildExportPreviewBookWebBookHtml(input: ExportPreviewBookWebBookBuildInput): ExportPreviewWebBookBuild {
  const request: BookExportRequest = {
    ...input.request,
    options: {
      ...input.request.options,
      webBook: { ...input.request.options?.webBook, outputProfile: "singleHtml" },
      capacityWarningsAcknowledged: true,
    },
  };
  const content = prepareBookWebBookFromChapters(input.projectRoot, input.book, toBookExportBodyChapters(input.chapters), [], request);
  switch (content.kind) {
    case "ok":
      return { kind: "ok", html: content.text };
    case "conversion-failed":
      return { kind: "error", error: "missing-chapters" };
    case "asset-error":
      return { kind: "error", error: "asset-error" };
    case "html-too-large":
    case "needs-capacity-confirm":
      return { kind: "error", error: "html-too-large" };
  }
}

/**
 * 中身の view の見え方（純粋）。見せるのは、選んでいるタブの view だけで、窓の UI の対話を出している間（`contentHidden`）は
 * どれも見せない。PV-4b: EPUB のタブの view（`epub`）を足した。
 */
export function resolveExportPreviewViewVisibility(
  input: { format: ExportPreviewFormat; contentHidden: boolean },
): { pdf: boolean; webBook: boolean; epub: boolean } {
  return {
    pdf: input.format === "pdf" && !input.contentHidden,
    webBook: input.format === "webBook" && !input.contentHidden,
    epub: input.format === "epub" && !input.contentHidden,
  };
}

/** 読み手の読んでいる位置（ページの番号とページの数）を読む式（main が評価する。原稿の script ではない）。 */
export const WEB_BOOK_READ_POSITION_SCRIPT = `(() => {
  const el = document.querySelector('[data-wb-page-count]');
  if (!el) return null;
  const index = Number(el.getAttribute('data-wb-page-index'));
  const count = Number(el.getAttribute('data-wb-page-count'));
  return Number.isInteger(index) && Number.isInteger(count) && count >= 1 ? { index, count } : null;
})()`;

/**
 * 読み手が組み終えるのを待ち（書体・2 回の描画）、比率に近いページへ遷移なしで進める式。読み手の「次へ」のボタンを押す
 * （読み手の決まった操作だけを使う。遷移の方式は一時的に「なし」にして戻す）。
 */
export function webBookRestorePositionScript(ratio: number | null): string {
  return `(async () => {
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const el = document.querySelector('[data-wb-page-count]');
  if (!el) return null;
  const count = Number(el.getAttribute('data-wb-page-count')) || 1;
  const ratio = ${ratio === null ? "null" : JSON.stringify(ratio)};
  if (ratio === null || count <= 1) return { index: Number(el.getAttribute('data-wb-page-index')) || 0, count };
  const target = Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1))));
  const next = document.querySelector('[data-wb-next]');
  if (target > 0 && next) {
    const select = document.querySelector('select[data-wb-transition-select]');
    const before = select ? select.value : null;
    if (select) { select.value = 'none'; select.dispatchEvent(new Event('change', { bubbles: true })); }
    for (let i = 0; i < target; i += 1) next.click();
    if (select && before !== null) { select.value = before; select.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  return { index: Number(el.getAttribute('data-wb-page-index')) || 0, count };
})()`;
}

/** 読んでいた位置 → 比率（先頭 0・最後 1）。読めなければ `null`。 */
export function webBookPositionRatio(position: unknown): number | null {
  if (!position || typeof position !== "object") return null;
  const { index, count } = position as { index?: unknown; count?: unknown };
  if (typeof index !== "number" || typeof count !== "number" || !Number.isInteger(index) || !Number.isInteger(count) || count < 1) return null;
  if (count === 1) return 0;
  return Math.min(1, Math.max(0, index / (count - 1)));
}

export type ExportPreviewWebBookStatus = { phase: "idle" | "building" | "ready" | "error"; error: ExportPreviewWebBookErrorKind | null };

/** PV-4a2: `Input` は作る入力の形（単体の文書は `ExportPreviewWebBookBuildInput`、Book は `ExportPreviewBookWebBookBuildInput`）。 */
export type ExportPreviewWebBookPaneDeps<Input = ExportPreviewWebBookBuildInput> = {
  environment: Pick<ExportPreviewEnvironment, "openWebBookView">;
  host: {
    /** view を付ける。`below` があれば、そのすぐ後ろ（見せている view の後ろ）に置く。 */
    attach: (view: WebContentsView, below: WebContentsView | null) => void;
    detach: (view: WebContentsView) => void;
    bounds: () => ExportPreviewContentBounds;
  };
  /** 今の入力（写し・文書のパス・設定）。作れなければ `null`。 */
  input: () => Input | null;
  build: (input: Input) => ExportPreviewWebBookBuild;
  onStatus: (status: ExportPreviewWebBookStatus) => void;
  /** 見せている view が keyboard focus を得た。 */
  onFocus: (webContentsId: number) => void;
  /** 見えていない view が keyboard focus を得た（PDF の見えない view と同じく、元の所へ戻す）。 */
  onStrayFocus: () => void;
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  debounceMs: number;
  /** 組んでいる途中の view の背景の色（省略すると透明。読み手が描くまで窓の UI が透けて見える）。 */
  backgroundColor?: string;
};

export type ExportPreviewWebBookPane = {
  /** まだ作っていなければ作る（最初に Web Book のタブを開いたとき）。 */
  ensure: () => void;
  /** 設定の欄の値が変わった（まとめてから作り直す）。 */
  schedule: () => void;
  /** すぐ作り直す（読み直し）。 */
  rebuild: () => void;
  /** 見せる・隠す（タブを離れても view は残す。PDF のタブへ戻っても壊さない）。 */
  setVisible: (visible: boolean) => void;
  setBounds: (bounds: ExportPreviewContentBounds) => void;
  /** 作ったことがあるか。 */
  started: () => boolean;
  /** 見せている view の webContents の id（無ければ `null`）。 */
  webContentsId: () => number | null;
  focus: () => void;
  /** 試験・診断: 見せている HTML・view の数・作り直しの回数。 */
  html: () => string | null;
  handle: () => ExportPreviewViewHandle | null;
  builds: () => number;
  dispose: () => void;
};

export function createExportPreviewWebBookPane<Input = ExportPreviewWebBookBuildInput>(
  deps: ExportPreviewWebBookPaneDeps<Input>,
): ExportPreviewWebBookPane {
  let current: { handle: ExportPreviewViewHandle; html: string } | null = null;
  let pendingHandle: ExportPreviewViewHandle | null = null;
  let generation = 0;
  let builds = 0;
  let visible = false;
  let started = false;
  let disposed = false;
  let timer: unknown = null;
  let status: ExportPreviewWebBookStatus = { phase: "idle", error: null };

  const setStatus = (next: ExportPreviewWebBookStatus): void => {
    status = next;
    deps.onStatus(status);
  };
  const stopTimer = (): void => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
  };
  const isLive = (handle: ExportPreviewViewHandle): boolean => !handle.isDisposed() && !handle.webContents.isDestroyed();
  const disposeHandle = (handle: ExportPreviewViewHandle | null): void => {
    if (!handle) return;
    try {
      deps.host.detach(handle.view);
    } catch {
      // 窓が先に壊れたとき。
    }
    handle.dispose();
  };
  const place = (handle: ExportPreviewViewHandle, show: boolean): void => {
    handle.view.setBounds(deps.host.bounds());
    handle.view.setVisible(show);
  };

  const load = async (): Promise<void> => {
    if (disposed) return;
    stopTimer();
    generation += 1;
    const mine = generation;
    disposeHandle(pendingHandle);
    pendingHandle = null;
    const input = deps.input();
    if (!input) {
      setStatus({ phase: "error", error: "render-failed" });
      return;
    }
    setStatus({ phase: "building", error: null });
    // 前の view の読んでいた位置（比率）。読めなければ先頭。
    const previous = current;
    let ratio: number | null = null;
    if (previous && isLive(previous.handle)) {
      try {
        ratio = webBookPositionRatio(await previous.handle.evaluate(WEB_BOOK_READ_POSITION_SCRIPT));
      } catch {
        ratio = null;
      }
      if (mine !== generation || disposed) return;
    }
    let built: ExportPreviewWebBookBuild;
    try {
      built = deps.build(input);
    } catch {
      built = { kind: "error", error: "asset-error" };
    }
    if (mine !== generation || disposed) return;
    if (built.kind !== "ok") {
      // 見せられないときは、前の表示も外す（窓の UI の知らせが中身の view に隠れないように）。
      disposeHandle(current?.handle ?? null);
      current = null;
      setStatus({ phase: "error", error: built.error });
      return;
    }
    let handle: ExportPreviewViewHandle;
    try {
      handle = deps.environment.openWebBookView(built.html);
    } catch {
      // inline の script がちょうど 1 つでない（CSP の hash を作れない）。見せない。
      disposeHandle(current?.handle ?? null);
      current = null;
      setStatus({ phase: "error", error: "script-not-unique" });
      return;
    }
    builds += 1;
    pendingHandle = handle;
    handle.view.setBackgroundColor(deps.backgroundColor ?? "#00000000");
    // 中身を見せている間は見せたまま、前の view の後ろで組む（隠すと描画されず、組み終わらない）。
    place(handle, visible);
    deps.host.attach(handle.view, current && isLive(current.handle) ? current.handle.view : null);
    handle.webContents.on("focus", () => {
      if (handle.isDisposed()) return;
      if (current?.handle === handle && visible) deps.onFocus(handle.webContents.id);
      else deps.onStrayFocus();
    });
    try {
      await handle.load();
      await handle.evaluate(webBookRestorePositionScript(ratio));
    } catch {
      if (mine !== generation || disposed) return;
      disposeHandle(handle);
      pendingHandle = null;
      setStatus({ phase: "error", error: "render-failed" });
      return;
    }
    if (mine !== generation || disposed || pendingHandle !== handle) return;
    pendingHandle = null;
    const old = current;
    current = { handle, html: built.html };
    place(handle, visible);
    disposeHandle(old?.handle ?? null);
    setStatus({ phase: "ready", error: null });
  };

  return {
    ensure() {
      if (started || disposed) return;
      started = true;
      void load();
    },
    schedule() {
      if (!started || disposed) return;
      stopTimer();
      // 途中の作り直しは捨てる（まとめた後に新しく始める）。
      generation += 1;
      disposeHandle(pendingHandle);
      pendingHandle = null;
      if (status.phase !== "building") setStatus({ phase: "building", error: null });
      timer = deps.setTimeout(() => {
        timer = null;
        void load();
      }, deps.debounceMs);
    },
    rebuild() {
      if (!started || disposed) return;
      void load();
    },
    setVisible(next) {
      visible = next;
      if (current && isLive(current.handle)) current.handle.view.setVisible(next);
      // 組んでいる途中の view も一緒に（見せている間だけ描画されて組み進む。前の view の後ろなので、見えるのは前の view）。
      if (pendingHandle && isLive(pendingHandle)) pendingHandle.view.setVisible(next);
    },
    setBounds(next) {
      if (current && isLive(current.handle)) current.handle.view.setBounds(next);
      if (pendingHandle && isLive(pendingHandle)) pendingHandle.view.setBounds(next);
    },
    started: () => started,
    webContentsId: () => (current && isLive(current.handle) ? current.handle.webContents.id : null),
    focus() {
      if (current && isLive(current.handle) && visible) current.handle.webContents.focus();
    },
    html: () => current?.html ?? null,
    handle: () => current?.handle ?? null,
    builds: () => builds,
    dispose() {
      if (disposed) return;
      disposed = true;
      stopTimer();
      generation += 1;
      disposeHandle(pendingHandle);
      pendingHandle = null;
      disposeHandle(current?.handle ?? null);
      current = null;
    },
  };
}
