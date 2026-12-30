/**
 * PUBLICATION-EXPORT-PV-1a・PV-1b: PDF のプレビューの main の配線（窓・IPC）。`main.ts` は、Electron の実物と境界を渡して
 * 呼ぶだけ。
 *
 * - 窓の UI: `BrowserWindow`（専用の preload `exportPreviewPreload.mjs`、`sandbox`・`contextIsolation`、
 *   `nodeIntegration` なし）。新しい窓を開かせない。移動は窓の UI の URL だけ。
 * - 中身: `exportPreviewEnvironment.ts` の `WebContentsView`（専用の session `nyoze-preview`、preload なし）を、窓の
 *   `contentView` に付ける。窓の UI の webContents からは、中身の webContents に触れない（main を通す）。
 * - IPC: 開く要求（`exportPreview:openDocument`・`exportPreview:openBook`）と、編集の窓の答え・知らせ
 *   （`exportPreview:editorResponse`・`exportPreview:sourceClosed`）は編集の窓の main frame からだけ、操作の要求
 *   （`exportPreview:getState`・`exportPreview:command`・`exportPreview:setContentBounds`・`exportPreview:export`・
 *   `exportPreview:cancelExport`）はプレビューの窓の main frame からだけ受ける。payload は `exportPreviewIpc.ts` の
 *   厳密な検査を通す。
 * - Book の章は、書き出しと同じ loader で disk から読む。単体の文書の画像の解決の境界は、書き出しと同じ。
 * - PV-1b「書き出す…」: 今の書き出しの IPC の handler と同じ本体（単体の文書は `runDocumentPublicationExportOperation`、
 *   Book は `runBookPdfExportOperation`）を、プレビューの窓のための deps（保存の dialog の親はプレビューの窓、job の持ち主は
 *   プレビューの窓の UI の webContents）で呼ぶ。本体（保存の dialog → 組版 → backup → `atomicWriteFile`）は変えない。
 *   プレビューの組み（view）は書き出しの job ではない（書き出しを `busy` にしない）。
 * - PV-1b「既定として保存」・読み直しの写し: main は開いた編集の窓へ頼むだけ（`exportPreviewEditorBridge.ts`）。main と
 *   プレビューの窓は `settings.json` を書かない（設定の書き手は編集の窓だけ）。
 * - PV-4a: Web Book のタブの「出力」は、同じ channel（`exportPreview:export`）で受け、窓の今の形で枝を分ける。Web Book の
 *   引数（容量の確認の後の再送・パッケージへの切り替え）は過不足なく検査し、既定として保存した後、S7a の本体
 *   （`runWebBookDocumentExportOperation`）を、プレビューの窓のための deps（保存の dialog の親はプレビューの窓）で呼ぶ。
 * - PV-4b: EPUB のタブの「出力」も同じ channel（引数なし）で受け、窓の今の形と対象で枝を分ける。既定として保存した後、今の EPUB の
 *   書き出しの本体（単体の文書は `runDocumentPublicationExportOperation` の `format: 'epub'`、Book は `runBookEpubExportOperation`。章は
 *   disk から読み直す）を、プレビューの窓のための deps で呼ぶ。表紙は `exportPreview:chooseEpubCover`（プレビューの窓の main frame
 *   からだけ、引数なし）で、main の dialog（`main.ts` が `dialogInitialFolders` を通して渡す）で選ばせ、bytes はプレビューの窓の UI の
 *   webContents の id の枠に置く。token は controller だけが持つ。窓を閉じたら枠を消す。
 * - PV-4a2: Book の窓の Web Book のタブの「出力」も同じ channel で受け、窓の対象（`scope`）で枝を分ける。既定として保存した後、
 *   Book の書き出しの本体（`runBookExportOperation`。章は disk から読み直す）を、窓の今の設定（Book の書き出しの検査を通した要求）と
 *   プレビューの窓のための deps で呼ぶ。
 */
import type {
  BrowserWindow,
  BrowserWindowConstructorOptions,
  IpcMainEvent,
  IpcMainInvokeEvent,
  Session,
  WebContents,
  WebContentsView,
  WebPreferences,
} from "electron";
import {
  EXPORT_PREVIEW_CHANNELS,
  EXPORT_PREVIEW_EDITOR_CHANNELS,
  EXPORT_PREVIEW_OPEN_CHANNELS,
  type ExportPreviewCommandResult,
  type ExportPreviewEditorRequest,
  type ExportPreviewEpubCoverChoice,
  type ExportPreviewExportResult,
  type ExportPreviewWebBookExportArgs,
  type ExportPreviewState,
} from "../src/ui/export-preview/exportPreviewProtocol";
import { loadBookExportChaptersForProject, type BookExportChapterLoadFailure } from "./bookExportChapterLoader";
import { resolveBoundedDocumentPath, runBookExportOperation, type BookExportOperationDeps } from "./bookExportOperation";
import type { ExportedFiles } from "./exportedFiles";
import type { ExportedFileActionResult } from "../src/ui/utils/exportedFileKinds";
import {
  createExportPreviewController,
  type ExportPreviewController,
  type ExportPreviewPrepareRecord,
  type ExportPreviewWindowPort,
} from "./exportPreviewController";
import { countPreviewManuscriptSheets } from "./exportPreviewDocuments";
import { createExportPreviewEditorBridge, type ExportPreviewEditorBridge } from "./exportPreviewEditorBridge";
import { createExportPreviewEnvironment, type ExportPreviewEnvironment } from "./exportPreviewEnvironment";
import { createExportPreviewTooltipView, exportPreviewTooltipColors, type ExportPreviewTooltipView } from "./exportPreviewTooltip";
import { buildExportPreviewBookWebBookHtml, buildExportPreviewWebBookHtml } from "./exportPreviewWebBook";
import { buildExportPreviewEpub } from "./exportPreviewEpub";
import type { EpubCoverChoiceResult } from "./epubCover";
import {
  isMainFrameOf,
  parseExportPreviewBookPayload,
  parseExportPreviewCommand,
  parseExportPreviewContentBounds,
  parseExportPreviewDocumentOpenPayload,
  parseExportPreviewSourceClosed,
  parseExportPreviewTooltipRequest,
  parseExportPreviewWebBookExportArgs,
} from "./exportPreviewIpc";
import type { ProjectIpcBoundary } from "./projectIpc";
import { resolveProjectRootWithFs } from "./projectStore";
import {
  runBookEpubExportOperation,
  runDocumentPublicationExportOperation,
  type DocumentPublicationExportIpcResult,
  type EpubExportDeps,
} from "./publicationExportOperation";
import { resolveDocumentAssetContext } from "./publicationExportShared";
import { preparePublicationPdf } from "./publicationPdfBuild";
import { runBookPdfExportOperation, type PdfExportDeps, type PdfExportIpcResult } from "./publicationPdfExportOperation";
import { runWebBookDocumentExportOperation, type WebBookDocumentExportOperationDeps } from "./webBookExportOperation";

/** 開く要求の結果（編集の窓へ返す）。 */
export type ExportPreviewOpenResult =
  | { kind: "opened" }
  | { kind: "validation-failed" }
  | { kind: "not-in-project" }
  | { kind: "loader-failed"; failure: BookExportChapterLoadFailure };

export type ExportPreviewMainDeps = {
  ipcMain: {
    handle: (channel: string, listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown) => void;
    on: (channel: string, listener: (event: IpcMainEvent, ...args: unknown[]) => void) => void;
  };
  createBrowserWindow: (options: BrowserWindowConstructorOptions) => BrowserWindow;
  createView: (options: { webPreferences: WebPreferences }) => WebContentsView;
  fromPartition: (partition: string) => Session;
  /** 印刷のホストのフォルダ（印刷用と同じ build の出力）。 */
  hostDir: string;
  /** プレビューの窓の UI の preload（`dist-electron/exportPreviewPreload.mjs`）。 */
  preloadPath: string;
  /** 窓の UI の URL（`index.html?nyozeWindow=export-preview`）。 */
  windowUrl: string;
  /** 窓の UI の移動を許すか（窓の UI の URL・dev server だけ）。 */
  isAllowedNavigation: (url: string) => boolean;
  presentation: { show: boolean; backgroundColor: string; allowReuseActivation: boolean };
  windowTitle: string;
  isEditorMainFrame: (event: IpcMainInvokeEvent | IpcMainEvent) => boolean;
  boundary: ProjectIpcBoundary;
  uiLanguageMode: () => ExportPreviewState["uiLanguageMode"];
  randomUuid: () => string;
  platform: NodeJS.Platform;
  onPrepared?: (record: ExportPreviewPrepareRecord) => void;
  /** PV-1b: 編集の窓（webContents の id）へ頼みを送る（窓が無ければ `false`）。 */
  sendToEditor: (webContentsId: number, request: ExportPreviewEditorRequest) => boolean;
  /** PV-1b: 編集の窓に未保存の変更があるか（`dirtyStateByWebContentsId` の値）。 */
  isEditorDirty: (webContentsId: number) => boolean;
  /**
   * PV-1b: 書き出しの deps（今の `createEpubExportDeps`・`createPdfExportDeps` と同じ作り。保存の dialog の親は `window`、
   * job の持ち主は `owner`）。
   */
  createExportDeps: (window: BrowserWindow, owner: WebContents) => {
    epub: EpubExportDeps;
    pdf: PdfExportDeps;
    webBook: WebBookDocumentExportOperationDeps;
    /** PV-4a2: Book の窓の Web Book のタブの「出力」（Book の書き出しの本体の deps）。 */
    book: BookExportOperationDeps;
  };
  /** EXPORT-OPEN-FILE1: 書き出したファイルの「開く」「フォルダで表示」（編集の窓と同じ、main が覚えているパスの表）。 */
  exportedFiles: ExportedFiles;
  /** PV-1b: 書き出しのキャンセル（job の id と持ち主の窓が一致したときだけ。今の `export:cancel` と同じ job の表）。 */
  cancelExportJob: (senderId: number, jobId: unknown) => boolean;
  /**
   * PV-1d 追記 12: いま keyboard focus を持つ webContents の id（`webContents.getFocusedWebContents()`。無ければ `null`）。
   * 無ければ、見えない view の出入り・読み込みの節目で focus の行き場を確かめない。
   */
  focusedWebContentsId?: () => number | null;
  /** PV-1c 追記 1: 上の帯のチップを描く透明な view の preload（`dist-electron/exportPreviewTooltipPreload.mjs`）。 */
  tooltipPreloadPath: string;
  /**
   * PV-CLOSE1: プレビューの窓の `close` を止めるか（PDF の書き出し中に、持ち主のプレビューの窓を閉じるときの確認。
   * `exportCloseGuard.ts`）。`true` なら `preventDefault()` する。無ければ止めない。
   */
  interceptWindowClose?: (window: { windowId: number; webContentsId: number }) => boolean;
  /**
   * PV-4b: EPUB の表紙を選ばせ、検査に通ったら `ownerId`（プレビューの窓の UI の webContents の id）の枠に置く（`main.ts` が
   * `dialogInitialFolders` を通した open の dialog と `epubCover.ts` の `chooseEpubCover` で作る）。無ければ EPUB の表紙は選べない。
   */
  chooseEpubCover?: (window: BrowserWindow, ownerId: number) => Promise<EpubCoverChoiceResult>;
  /** PV-4b: `ownerId` の枠の表紙の bytes（token が一致するときだけ）。 */
  resolveEpubCover?: (ownerId: number, token: string) => Uint8Array | null;
  /** PV-4b: `ownerId` の枠を消す（開き直し・窓を閉じたとき）。 */
  clearEpubCover?: (ownerId: number) => void;
};

export type ExportPreviewMain = {
  controller: ExportPreviewController;
  environment: ExportPreviewEnvironment;
  editorBridge: ExportPreviewEditorBridge;
  /** PV-1c 追記 1: 今のプレビューの窓と、そのチップの view（試験・診断）。 */
  previewWindow: () => BrowserWindow | null;
  tooltipView: () => ExportPreviewTooltipView | null;
};

/**
 * 窓の最小の幅（PV-1c: 左の欄 216px・右の欄 320px と、上の帯が 1 段に収まる幅。追記 1: タイトルバーを取り除き、上の帯の左に
 * Mac の 3 つの丸の分（78px）、右に Windows・Linux の窓のボタンの分（実測。無ければ 138px）を空けても、1000px で収まる）。
 */
export const EXPORT_PREVIEW_MIN_WIDTH = 1000;

/**
 * PV-1c 追記 1・2: 上の帯の高さ（窓の UI の CSS と同じ）。Mac の 3 つの丸は、この帯の縦の中央に置く。追記 2（設計 §15 の
 * 第 41 版）で、編集の窓の上の帯と同じ 36px にした（追記 1 では 46px）。
 */
export const EXPORT_PREVIEW_TOOLBAR_HEIGHT = 36;
/**
 * Mac の 3 つの丸の位置。編集の窓と同じ 36px の帯に `{ x: 14, y: 10 }`（丸の高さ約 16px で縦の中央。y = (36 − 16) / 2 = 10）。
 */
export const EXPORT_PREVIEW_TRAFFIC_LIGHT_POSITION = { x: 14, y: 10 } as const;

/**
 * PV-1c 追記 1: タイトルバーを取り除く（編集の窓・ページビューアと同じ形）。Mac は `titleBarStyle: "hidden"` と 3 つの丸の位置、
 * Windows・Linux は `titleBarOverlay`（色は編集の窓・ページビューアと同じ。高さは上の帯と同じ）。ほかの OS は今のまま。
 */
export function exportPreviewTitleBarOptions(platform: NodeJS.Platform): Partial<BrowserWindowConstructorOptions> {
  if (platform === "darwin") return { titleBarStyle: "hidden", trafficLightPosition: { ...EXPORT_PREVIEW_TRAFFIC_LIGHT_POSITION } };
  if (platform === "win32" || platform === "linux") {
    return { titleBarStyle: "hidden", titleBarOverlay: { color: "#00000000", symbolColor: "#8a90a0", height: EXPORT_PREVIEW_TOOLBAR_HEIGHT } };
  }
  return {};
}

/** 窓の UI の窓の設定（専用の preload。編集の窓の preload は使わない）。 */
export function buildExportPreviewWindowOptions(deps: Pick<ExportPreviewMainDeps, "preloadPath" | "presentation" | "windowTitle" | "platform">): BrowserWindowConstructorOptions {
  return {
    width: 1200,
    height: 820,
    // PV-1c: 上の帯（アイコンのボタン・書き出す）が 1 段に収まる幅。右の欄は上の帯のボタンで隠せる。
    minWidth: EXPORT_PREVIEW_MIN_WIDTH,
    minHeight: 520,
    show: deps.presentation.show,
    backgroundColor: deps.presentation.backgroundColor,
    // Mission Control・タスクバーに出る名前（タイトルバーを取り除いても残す）。
    title: deps.windowTitle,
    ...exportPreviewTitleBarOptions(deps.platform),
    ...(deps.platform === "win32" ? { autoHideMenuBar: true } : {}),
    webPreferences: {
      preload: deps.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  };
}

export function installExportPreview(deps: ExportPreviewMainDeps): ExportPreviewMain {
  const environment = createExportPreviewEnvironment({
    electron: { fromPartition: deps.fromPartition, createView: deps.createView },
    hostDir: deps.hostDir,
    randomUuid: deps.randomUuid,
  });

  /** 今のプレビューの窓（「書き出す…」の保存の dialog の親）。 */
  let previewWindow: BrowserWindow | null = null;
  /** PV-1c 追記 1: 今の窓の、上の帯のチップを描く透明な view（窓が閉じるまで同じもの）。 */
  let tooltip: ExportPreviewTooltipView | null = null;

  const createWindow = (handlers: { onClosed: () => void }): ExportPreviewWindowPort => {
    const window = deps.createBrowserWindow(buildExportPreviewWindowOptions(deps));
    previewWindow = window;
    if (deps.platform === "win32") window.setMenuBarVisibility(false);
    const web = window.webContents;
    web.setWindowOpenHandler(() => ({ action: "deny" }));
    web.on("will-navigate", (event, url) => {
      if (!deps.isAllowedNavigation(url)) event.preventDefault();
    });
    void window.loadURL(deps.windowUrl).catch((error: unknown) => {
      if (window.isDestroyed()) return;
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes("ERR_ABORTED")) console.warn("[Nyoze] failed to load the export preview window");
    });
    const webContentsId = web.id;
    const windowId = window.id;
    // PV-CLOSE1: PDF の書き出し中に、持ち主のこの窓を閉じるときは、書き出しの確認を出す（判定は main の 1 つの調整役。
    // 窓の閉じるボタン・「閉じる」の command・従う窓としての close のどれも、ここを通る）。
    window.on("close", (event) => {
      if (deps.interceptWindowClose?.({ windowId, webContentsId })) event.preventDefault();
    });
    // PV-1c 追記 1: 上の帯のチップを描く透明な view。いちばん上に付け、チップが無い間は見せない。
    const windowTooltip = createExportPreviewTooltipView({
      createView: deps.createView,
      fromPartition: deps.fromPartition,
      preloadPath: deps.tooltipPreloadPath,
    });
    tooltip = windowTooltip;
    window.contentView.addChildView(windowTooltip.view);
    /** チップの view をいちばん上へ戻す（ページの view を付けた後。出ているチップは消す）。 */
    const raiseTooltip = (): void => {
      if (window.isDestroyed()) return;
      windowTooltip.hide();
      window.contentView.addChildView(windowTooltip.view);
    };
    window.on("resize", () => windowTooltip.hide());
    // PV-1d 追記 8: チップの view は、押すと keyboard focus を取り得る（preload を持つ普通の webContents）。見えない view と
    // 同じく、focus を取ったら元の所へ戻し、届いたキーは今の表示と同じ関数で操作に変えて、元の所へ focus を戻す。
    windowTooltip.view.webContents.on("focus", () => controller.strayFocused());
    windowTooltip.view.webContents.on("before-input-event", (event, input) => {
      if (controller.strayKey({ type: input.type, key: input.key, shift: input.shift, control: input.control, alt: input.alt, meta: input.meta })) {
        event.preventDefault();
      }
    });
    // PV-1c: 窓の UI のキーの修飾キーの印を見るだけ（止めない）。マウスの事象は修飾キーを持たないので、ページを押したとみなす
    // か（修飾キーなし）を、キーの事象から決める。窓が focus を失ったら捨てる。
    web.on("before-input-event", (_event, input) => {
      controller.noteWindowKey({ type: input.type, shift: input.shift, control: input.control, alt: input.alt, meta: input.meta });
    });
    window.on("blur", () => {
      windowTooltip.hide();
      controller.windowBlurred();
    });
    // PV-1d 追記 5: 窓の UI が keyboard focus を得た（見えない view が focus を取ったときの戻し先）。
    web.on("focus", () => controller.noteUiFocus());
    window.on("closed", () => {
      if (previewWindow === window) previewWindow = null;
      if (tooltip === windowTooltip) tooltip = null;
      windowTooltip.dispose();
      // PV-4b: この窓が選んだ EPUB の表紙の枠を消す。
      deps.clearEpubCover?.(webContentsId);
      handlers.onClosed();
    });
    return {
      webContentsId,
      isDestroyed: () => window.isDestroyed(),
      sendState: (state) => {
        if (!window.isDestroyed() && !web.isDestroyed()) web.send(EXPORT_PREVIEW_CHANNELS.state, state);
      },
      attach: (view, below) => {
        if (window.isDestroyed()) return;
        const index = below ? window.contentView.children.indexOf(below) : -1;
        // `below` のすぐ後ろ（今の表示の後ろ）に入れる。無ければ前へ（付いていれば前へ並べ替える）。
        if (index >= 0) window.contentView.addChildView(view, index);
        else window.contentView.addChildView(view);
        // PV-1c 追記 1: チップの view は、ページの view を付けた後もいちばん上。
        raiseTooltip();
      },
      detach: (view) => {
        if (!window.isDestroyed()) window.contentView.removeChildView(view);
      },
      contentSize: () => {
        if (window.isDestroyed()) return { width: 0, height: 0 };
        const [width, height] = window.getContentSize();
        return { width, height };
      },
      reveal: () => {
        if (window.isDestroyed() || !deps.presentation.allowReuseActivation) return;
        if (window.isMinimized()) window.restore();
        window.show();
        window.focus();
      },
      close: () => {
        if (!window.isDestroyed()) window.close();
      },
      isFocused: () => !window.isDestroyed() && window.isFocused(),
      focusUi: () => {
        if (!window.isDestroyed() && !web.isDestroyed()) web.focus();
      },
      ...(deps.focusedWebContentsId
        ? {
          focusedWebContentsId: deps.focusedWebContentsId,
          uiWebContentsId: () => (web.isDestroyed() ? null : webContentsId),
        }
        : {}),
    };
  };

  const editorBridge = createExportPreviewEditorBridge({ randomUuid: deps.randomUuid, send: deps.sendToEditor });

  const controller = createExportPreviewController({
    environment,
    createWindow,
    prepare: preparePublicationPdf,
    uiLanguageMode: deps.uiLanguageMode,
    onPrepared: deps.onPrepared,
    // 単体の文書の読み直し: 開いた編集の窓に、開いたときのタブの写しを頼む（書き出しと同じ部品で作る）。
    reloadDocument: (source) => editorBridge.requestReload(source.openerId, {
      tabId: source.sourceTab.tabId,
      documentInstanceId: source.sourceTab.documentInstanceId,
      writingMode: source.payload.request.writingMode,
    }),
    resolveDocumentAssets: (documentPath) => {
      const assets = resolveDocumentAssetContext(deps.boundary, documentPath);
      return { resolveAssetOrigin: assets.resolveAssetOrigin, sourceDocumentUnavailable: assets.sourceDocumentUnavailable };
    },
    // Book の読み直し: 書き出しと同じ loader で disk から読む。
    reloadBook: async (source) => {
      const loaded = await loadBookExportChaptersForProject(source.projectRoot, { bookId: source.bookId }, { keepFrontmatter: true });
      return loaded.kind === "ok" ? { kind: "ok", book: loaded.book, chapters: loaded.chapters } : { kind: "failed" };
    },
    isEditorDirty: deps.isEditorDirty,
    saveDefault: async (openerId, scope, selection, format) =>
      (await editorBridge.requestSave(openerId, { scope, format, selection }))?.kind === "saved",
    // PV-2b-2: 自分のプリセットの保存・消すも、開いた編集の窓に頼む（設定の書き手は編集の窓だけ）。
    savePreset: (openerId, name, selection) => editorBridge.requestSavePreset(openerId, { name, selection }),
    deletePreset: (openerId, id) => editorBridge.requestDeletePreset(openerId, { id }),
    manuscriptSheets: countPreviewManuscriptSheets,
    // PV-4a: Web Book のタブの見せる HTML（S7a の書き出しと同じ関数・同じ境界）。
    buildWebBook: (input) => buildExportPreviewWebBookHtml(deps.boundary, input),
    // PV-4a2: Book の窓の Web Book のタブの見せる HTML（Book の Web Book の書き出しと同じ関数）。
    buildBookWebBook: buildExportPreviewBookWebBookHtml,
    // PV-4b: EPUB のタブの見せるファイル（書き出しと同じ関数・同じ境界）と、表紙の枠（プレビューの窓の UI の webContents の id）。
    buildEpub: (input, cover) => buildExportPreviewEpub(deps.boundary, input, cover),
    epubCover: {
      choose: async () => {
        const window = previewWindow;
        const ownerId = controller.windowWebContentsId();
        if (!window || window.isDestroyed() || ownerId === null || !deps.chooseEpubCover) return null;
        return deps.chooseEpubCover(window, ownerId);
      },
      resolve: (token) => {
        const ownerId = controller.windowWebContentsId();
        return ownerId === null || !deps.resolveEpubCover ? null : deps.resolveEpubCover(ownerId, token);
      },
      clear: () => {
        const ownerId = controller.windowWebContentsId();
        if (ownerId !== null) deps.clearEpubCover?.(ownerId);
      },
    },
  });

  const fromPreviewWindow = (event: IpcMainInvokeEvent | IpcMainEvent): boolean =>
    isMainFrameOf(event, controller.windowWebContentsId());

  // 編集の窓 → main: 単体の文書のプレビューを開く（PDF の書き出しの要求と同じ形。設定は設定の欄の値）。
  deps.ipcMain.handle(EXPORT_PREVIEW_OPEN_CHANNELS.document, (event, raw): ExportPreviewOpenResult => {
    if (!deps.isEditorMainFrame(event)) return { kind: "validation-failed" };
    const parsed = parseExportPreviewDocumentOpenPayload(raw);
    if (!parsed.ok) return { kind: "validation-failed" };
    const assets = resolveDocumentAssetContext(deps.boundary, parsed.payload.documentPath);
    controller.open({
      kind: "document",
      payload: parsed.payload,
      resolveAssetOrigin: assets.resolveAssetOrigin,
      sourceDocumentUnavailable: assets.sourceDocumentUnavailable,
      selection: parsed.selection,
      sourceTab: parsed.sourceTab,
      openerId: event.sender.id,
    }, parsed.payload.request.title, parsed.uiTheme, parsed.pdfPresets, parsed.webBook, parsed.epub);
    return { kind: "opened" };
  });

  // 編集の窓 → main: Book のプレビューを開く（章は書き出しと同じ loader で disk から読む）。
  deps.ipcMain.handle(EXPORT_PREVIEW_OPEN_CHANNELS.book, async (event, raw): Promise<ExportPreviewOpenResult> => {
    if (!deps.isEditorMainFrame(event)) return { kind: "validation-failed" };
    const parsed = parseExportPreviewBookPayload(raw);
    if (!parsed.ok) return { kind: "validation-failed" };
    const realPath = resolveBoundedDocumentPath(deps.boundary, parsed.payload.filePath);
    if (!realPath) return { kind: "validation-failed" };
    const project = resolveProjectRootWithFs(realPath, deps.boundary.getWorkspaceRoot());
    if (!project) return { kind: "not-in-project" };
    const loaded = await loadBookExportChaptersForProject(project.projectRoot, { bookId: parsed.payload.bookId }, { keepFrontmatter: true });
    if (loaded.kind !== "ok") return { kind: "loader-failed", failure: loaded };
    controller.open({
      kind: "book",
      projectRoot: project.projectRoot,
      book: loaded.book,
      chapters: loaded.chapters,
      options: parsed.payload.options,
      filePath: parsed.payload.filePath,
      bookId: parsed.payload.bookId,
      selection: parsed.payload.selection,
      openerId: event.sender.id,
      webBook: parsed.payload.webBook,
      epub: parsed.payload.epub,
    }, loaded.book.name, parsed.payload.uiTheme, parsed.payload.pdfPresets);
    return { kind: "opened" };
  });

  // 編集の窓 → main: 頼みへの答え（頼んだ窓の main frame から、知っている id の最初の 1 つだけ。`exportPreviewEditorBridge.ts`）。
  deps.ipcMain.on(EXPORT_PREVIEW_EDITOR_CHANNELS.respond, (event, raw) => {
    if (!deps.isEditorMainFrame(event)) return;
    editorBridge.respond({ id: event.sender.id, isMainFrame: event.senderFrame === event.sender.mainFrame }, raw);
  });

  // 編集の窓 → main: 開いたときのタブが閉じられた・置き換わった（表示のための知らせ。正本は読み直すときの照合）。
  deps.ipcMain.on(EXPORT_PREVIEW_EDITOR_CHANNELS.sourceClosed, (event, raw) => {
    if (!deps.isEditorMainFrame(event)) return;
    const tab = parseExportPreviewSourceClosed(raw);
    if (tab) controller.sourceClosed(event.sender.id, tab);
  });

  // プレビューの窓 → main。
  deps.ipcMain.handle(EXPORT_PREVIEW_CHANNELS.getState, (event): ExportPreviewState | null =>
    fromPreviewWindow(event) ? controller.getState() : null);
  deps.ipcMain.handle(EXPORT_PREVIEW_CHANNELS.command, async (event, raw): Promise<ExportPreviewCommandResult> => {
    if (!fromPreviewWindow(event)) return { ok: false, reason: "invalid" };
    const command = parseExportPreviewCommand(raw);
    if (!command) return { ok: false, reason: "invalid" };
    return controller.command(command);
  });
  deps.ipcMain.on(EXPORT_PREVIEW_CHANNELS.setContentBounds, (event, raw) => {
    if (!fromPreviewWindow(event)) return;
    const bounds = parseExportPreviewContentBounds(raw);
    if (bounds) controller.setContentBounds(bounds);
  });

  /**
   * PV-4a2: Book の窓の Web Book のタブの「出力」（既定として保存してから、Book の書き出しの本体。章は disk から読み直す）。
   * 引数は `exportWebBook` が検査したもの。
   */
  const exportBookWebBook = async (
    event: IpcMainInvokeEvent,
    window: BrowserWindow,
    args: ExportPreviewWebBookExportArgs,
  ): Promise<ExportPreviewExportResult> => {
    if (!controller.bookWebBookExportPayload(args)) return { kind: "unavailable" };
    await controller.saveDefault({ announceSuccess: false });
    const payload = controller.bookWebBookExportPayload(args);
    if (!payload || window.isDestroyed()) return { kind: "unavailable" };
    const exportDeps = deps.createExportDeps(window, event.sender);
    return {
      kind: "book-web-book",
      result: deps.exportedFiles.remember(await runBookExportOperation(exportDeps.book, deps.boundary, event, payload.filePath, payload.request)),
      isPackage: payload.request.options?.webBook?.outputProfile === "package",
    };
  };

  /** PV-4a: Web Book のタブの「出力」（既定として保存してから、S7a の本体）。PV-4a2: Book の窓は Book の本体。 */
  const exportWebBook = async (event: IpcMainInvokeEvent, window: BrowserWindow, raw: unknown): Promise<ExportPreviewExportResult> => {
    const args = parseExportPreviewWebBookExportArgs(raw);
    if (args && controller.getState().scope === "book") return exportBookWebBook(event, window, args);
    if (!args || !controller.webBookExportPayload(args)) return { kind: "unavailable" };
    await controller.saveDefault({ announceSuccess: false });
    const payload = controller.webBookExportPayload(args);
    if (!payload || window.isDestroyed()) return { kind: "unavailable" };
    const exportDeps = deps.createExportDeps(window, event.sender);
    return {
      kind: "web-book",
      result: deps.exportedFiles.remember(await runWebBookDocumentExportOperation(exportDeps.webBook, deps.boundary, payload)),
      isPackage: payload.outputProfile === "package",
    };
  };

  /**
   * PV-4b: EPUB のタブの「出力」（既定として保存してから、今の EPUB の書き出しの本体）。表紙が使えなかったら、表紙を「なし」に戻す
   * （編集の窓の書き出しと同じ）。
   */
  const exportEpub = async (event: IpcMainInvokeEvent, window: BrowserWindow): Promise<ExportPreviewExportResult> => {
    if (!controller.epubExportRequest()) return { kind: "unavailable" };
    await controller.saveDefault({ announceSuccess: false });
    const request = controller.epubExportRequest();
    if (!request || window.isDestroyed()) return { kind: "unavailable" };
    const exportDeps = deps.createExportDeps(window, event.sender);
    if (request.kind === "document") {
      const result = await runDocumentPublicationExportOperation(exportDeps.epub, deps.boundary, request.payload) as DocumentPublicationExportIpcResult;
      if (!result.saved && (result.errorKind === "cover-invalid" || result.errorKind === "cover-unavailable")) controller.epubCoverFailed();
      return { kind: "epub-document", result: deps.exportedFiles.remember(result) };
    }
    const result = await runBookEpubExportOperation(exportDeps.epub, deps.boundary, request.filePath, request.request);
    if (result.kind === "cover-invalid" || result.kind === "cover-unavailable") controller.epubCoverFailed();
    return { kind: "epub-book", result: deps.exportedFiles.remember(result) };
  };

  // プレビューの窓 → main: 「書き出す…」（今の設定の欄の値で、今の書き出しの経路を呼ぶ）。PV-4a: Web Book のタブは引数を持つ。
  deps.ipcMain.handle(EXPORT_PREVIEW_CHANNELS.exportPdf, async (event, raw): Promise<ExportPreviewExportResult> => {
    if (!fromPreviewWindow(event) || !previewWindow || previewWindow.isDestroyed()) return { kind: "unavailable" };
    const window = previewWindow;
    if (controller.getState().format === "webBook") return exportWebBook(event, window, raw);
    if (raw !== undefined) return { kind: "unavailable" };
    if (controller.getState().format === "epub") return exportEpub(event, window);
    if (!controller.exportRequest()) return { kind: "unavailable" };
    // 保存の dialog を開く前に、アプリ全体の既定へ保存する（今の対話の「書き出す」と同じ。保存できなくても書き出しは続け、
    // 保存できなかった旨はプレビューに出す）。
    await controller.saveDefault({ announceSuccess: false });
    const request = controller.exportRequest();
    if (!request || window.isDestroyed()) return { kind: "unavailable" };
    const exportDeps = deps.createExportDeps(window, event.sender);
    if (request.kind === "document") {
      return deps.exportedFiles.remember(await runDocumentPublicationExportOperation(exportDeps.epub, deps.boundary, request.payload, exportDeps.pdf) as PdfExportIpcResult);
    }
    return deps.exportedFiles.remember(await runBookPdfExportOperation(exportDeps.pdf, deps.boundary, request.filePath, {
      selector: { bookId: request.bookId },
      options: {
        pdf: request.options.pdf,
        autoTcySnapshot: request.options.autoTcySnapshot,
        boundary: { insertPageBreakBetweenChapters: request.options.insertPageBreakBetweenChapters },
        lineBreakPolicy: request.options.lineBreakPolicy,
      },
    }));
  });

  // EXPORT-OPEN-FILE1: 保存できたファイルのパスは main が覚える（「開く」「フォルダで表示」は、そのパスだけを受ける）。
  deps.ipcMain.handle(EXPORT_PREVIEW_CHANNELS.actOnExportedFile, async (event, raw): Promise<ExportedFileActionResult> =>
    fromPreviewWindow(event) ? deps.exportedFiles.act(raw) : "failed");

  // PV-4b: プレビューの窓 → main: EPUB の表紙を選ぶ（プレビューの窓の main frame からだけ。引数は受けない）。答えは名前・大きさ・
  // 失敗の理由だけ（bytes・token は窓の UI へ渡さない）。
  deps.ipcMain.handle(EXPORT_PREVIEW_CHANNELS.chooseEpubCover, async (event, ...args): Promise<ExportPreviewEpubCoverChoice> => {
    if (!fromPreviewWindow(event) || args.length !== 0) return { kind: "unavailable" };
    return controller.chooseEpubCover();
  });

  // プレビューの窓 → main: 書き出しのキャンセル（プレビューの窓の main frame からだけ。job を始めた窓と一致するときだけ）。
  deps.ipcMain.handle(EXPORT_PREVIEW_CHANNELS.cancelExport, (event, jobId): boolean =>
    fromPreviewWindow(event) && deps.cancelExportJob(event.sender.id, jobId));

  // PV-1c 追記 1: プレビューの窓 → main: 上の帯のチップを出す・消す（プレビューの窓の main frame からだけ。値は検査する）。
  deps.ipcMain.on(EXPORT_PREVIEW_CHANNELS.tooltip, (event, raw) => {
    if (!fromPreviewWindow(event) || !previewWindow || previewWindow.isDestroyed() || !tooltip) return;
    const [width, height] = previewWindow.getContentSize();
    const request = parseExportPreviewTooltipRequest(raw, { width, height });
    if (!request) return;
    if (request.kind === "hide") tooltip.hide();
    else tooltip.show(request, exportPreviewTooltipColors(controller.getState().uiTheme), { width, height });
  });

  return { controller, environment, editorBridge, previewWindow: () => previewWindow, tooltipView: () => tooltip };
}
