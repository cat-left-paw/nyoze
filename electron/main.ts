import { readStartupClassicInputEnabled } from './classicInputStartup';
import { registerRecoveryMain } from './recovery/recoveryMain';
import { createDiagnosticsMain } from './diagnostics/diagnosticsMainWiring';
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createFileExplorerDeleteConfirmation } from './fileExplorerDeleteConfirmation';
import { installPdfPrintE2eEntry } from './pdfPrintE2eEntry';
import { installExportPreview } from './exportPreviewMain';
import { buildExportSubmenu, EXPORT_BOOK_MENU_ITEM_IDS } from './exportMenuTemplate';
import { createEditMarksMenu } from './editMarksMenu';
import { installExportPreviewE2eEntry, type ExportPreviewE2eRecorder } from './exportPreviewE2eEntry';
import { createPdfPrintJobRunner } from './pdfPrintJob';
import {
  createPdfPrintEnvironment,
  filterAppWindows,
  installPdfPrintWindowLifecycle,
  PDF_PRINT_SCHEME_REGISTRATION,
} from './pdfPrintWindow';
import {
  validatePathArg,
  validateNameArg,
  validateContentArg,
  validateBooleanArg,
  validateWriteFileOptionsArg,
  validateSettingsDataArg,
  validateExternalUrl,
  validateUpdateReleaseUrl,
  isAllowedNavigationUrl,
  realpathExisting,
  resolvePathForCheck,
  isWithinDirectory,
  isPathInDocumentBoundary,
  resolveActiveDocumentDir,
  resolveImageProtocolPath,
  MAX_IMAGE_FILE_BYTES,
  readUtf8FileWithinLimitDetailed,
  readUtf8FileWithinLimit,
  coerceSaveBeforeCloseOk,
  type Utf8FileReadErrorKind,
} from "./ipcSecurity";
import { reportOpenDocumentPins, collectOpenDocumentPins, type OpenDocumentPinsByWindow } from './openDocumentPins';
import {
  sanitizeSettingsJson,
  MAX_SETTINGS_FILE_SIZE,
} from "./settingsSanitizer";
import { atomicWriteFile, atomicWriteFileSync, classifySaveError } from "./atomicSave";
import { backupBeforeOverwrite } from "./backupSpacing";
import { createLatestWinsWriter } from "./latestWinsWriter";
import { createSettingsJsonStore } from "./settingsJsonStore";
import { migrateExperimentalLocalImeSettingForWrite } from "../src/settings/localImeExperimentalPreviewSettings";
import type { SettingsJson } from "../src/settings/types";
import type { SaveResult, SaveAsResult } from "./atomicSave";
import {
  EDITOR_SESSION_FILE_NAME,
  MAX_EDITOR_SESSION_FILE_BYTES,
  createRevisionedWriteQueue,
  editorSessionPathKey,
  isSameEditorSessionPath,
  parseEditorSessionJson,
  sanitizeEditorSessionState,
  selectRestoredActiveIndex,
  serializeEditorSessionState,
  type EditorSessionPlatform,
} from "./editorSessionState";
import {
  EDITOR_SESSION_SCHEMA_VERSION,
  type EditorSessionRestoreResult,
  type EditorSessionWriteResult,
} from "../src/session/editorSessionTypes";
import { runSingleDocumentTextExportOperation } from "./singleDocumentTextExportOperation";
import type { SingleDocumentTextFormat } from "../src/editor-core/export/singleDocumentTextExport";
import { writeHtmlExportFile } from "./htmlExportWrite";
import {
  parseBookExportIpcPayload,
  runBookExportOperation,
  type BookExportFormat,
  type BookExportIpcResult,
  type BookExportOperationDeps,
} from "./bookExportOperation";
import { type WebBookDocumentExportOperationDeps } from "./webBookExportOperation";
import { chooseEpubCover, createEpubCoverStore, readEpubCoverFile } from "./epubCover";
import { type EpubExportDeps } from "./publicationExportOperation";
import { type PdfExportDeps } from "./publicationPdfExportOperation";
import { runBookManuscriptCount, runDocumentManuscriptCount } from "./manuscriptCountOperation";
import { createPublicationExportJobs, webContentsExportJobDeps } from "./publicationExportJobs";
import { createExportCloseGuard } from "./exportCloseGuard";
import { createEditorRendererLossMain } from "./editorRendererLossMain";
import { resolveLicenseFolder } from "./licenseFolder";
import { createUserDataFolderOpener, resolveStoreBackingPath } from "./userDataFolderOpen";
import { prepareStoreUserData } from "./storeUserData";
import { BACKUPS_DIR_NAME, getBackupTimestampFromFileName, SETTINGS_FILE_NAME, WORKSPACE_STATE_FILE_NAME } from "./userDataNames";
import {
  parseBookPageViewerRequest,
  runBookPageViewerOperation,
  type BookPageViewerIpcResult,
} from "./bookPageViewerOperation";
import {
  copyFileWithOverwriteBackup,
  moveFileWithOverwriteRollback,
} from "./destructiveFileOps";
import { hasAvailableUpdate } from "./updateVersion";
import {
  runExplorerTransferOperation,
  checkExplorerFolderTransferGuard,
} from "./explorerTransferOperation";
import { renameWorkspaceEntry } from "./workspaceEntryRename";
import { createExportedFiles } from "./exportedFiles";
import {
  createProjectIpc,
  detectProjectRootsIpc,
  detectFileRolesIpc,
  listProjectsIpc,
  readNotesIpc,
  resolveMissingFileNotesIpc,
  resolveProjectForFileIpc,
  resolveBookFullOutlineIpc,
  resolveChapterNeighborsIpc,
  resolveBookExportTargetIpc,
  resolveProjectBooksIpc,
  resolvePanelContextIpc,
  writeNotesIpc,
  discardProvisionalNotesIpc,
  reconcileTrackedNotesIpc,
  updateProjectTitleIpc,
  unregisterProjectIpc,
  updateBookManifestV3Ipc,
  resolveUnregisteredFilesV3Ipc,
  type ProjectIpcBoundary,
} from "./projectIpc";
import {
  detectExternalEditConflict,
  type ConflictKind,
  type SavedFileStat,
} from "../src/ui/utils/externalEditConflict";
import { currentUiLabel, currentUiMessage, setCurrentUiLanguageMode } from "../src/ui/i18n/currentUiText";
import { getUiText } from "../src/ui/i18n/uiText";
import type { UiLanguageMode } from "../src/settings/types";
import {
  normalizeUiLanguageMode,
  resolveDefaultUiLanguageMode,
} from "../src/settings/uiLanguageMode";
import {
  computeWorkspaceStateUpdate,
  isLibraryRegistryAtLimit,
  normalizeLibraryRegistry,
  readLibraryRegistryFromPersistedState,
  registerExistingLibrary,
  registerNewLibraryEntry,
  renameLibraryById,
  resolveLibraryRootById,
  setActiveLibraryById,
  unregisterLibraryById,
  validateLibraryFolderName,
  type LibraryCreateNewResult,
  type LibraryPickCreateParentResult,
  type LibraryRegistryReadResult,
  type LibraryRegisterExistingResult,
  type LibraryRenameResult,
  type LibraryRevealResult,
  type LibrarySetActiveResult,
  type LibraryUnregisterResult,
} from "../src/settings/libraryRegistry";
import { resolveUserDataPathSpec } from "./resolveUserDataPath";
import { createDialogInitialFolders } from "./dialogInitialFolders";
import { DIALOG_FOLDERS_FILE_NAME } from "./dialogFolderMemory";
import {
  DISABLE_RENDERER_ACCESSIBILITY_SWITCH,
  resolveStartupDisableRendererAccessibility,
} from "./rendererAccessibilityStartup";
import {
  WINDOW_STATE_FILE_NAME,
  buildWindowStateForPersist,
  parseWindowStateJson,
  reduceWindowRuntimeState,
  resolveStartupWindowBounds,
  type DisplayWorkArea,
  type WindowRect,
  type WindowRuntimeState,
} from "./appWindowBounds";
import {
  IDLE_APP_QUIT_INTENT,
  currentQuitAttemptId,
  isExplicitQuitAttempt,
  isQuitResumingAttempt,
  reduceAppQuitIntent,
  type AppQuitIntentEvent,
  type AppQuitIntentState,
} from "./appQuitIntent";
import {
  E2E_WINDOW_MODE_ENV,
  resolveWindowPresentationPolicy,
} from "./e2eWindowPresentation";
import {
  E2E_BOOTSTRAP_DOCUMENT_THEME_ENV,
  E2E_BOOTSTRAP_DOC_HEADING_COLOR_ENV,
  E2E_BOOTSTRAP_DOC_PAGE_COLOR_ENV,
  E2E_BOOTSTRAP_DOC_TEXT_COLOR_ENV,
  E2E_BOOTSTRAP_ENV_NAMES,
  resolveE2eThemeBootstrap,
} from "./e2eBootstrapTheme";
import {
  INPUT_STRATEGY_CHANNEL,
  INPUT_SURFACE_ENV,
  LOCAL_IME_EXPERIMENTAL_PREVIEW_TEST_CAPABILITY_ENV,
  RETIRED_INPUT_STRATEGY_ENVS,
  resolveInputStrategyCapability,
} from "./inputStrategyGate";
import {
  RUBY_OVERLAY_CHANNEL,
  RUBY_OVERLAY_ENV,
  resolveRubyOverlayMode,
} from "./rubyOverlayGate";
import { buildExportPreviewWindowQueryString, EXPORT_PREVIEW_EDITOR_CHANNELS } from "../src/ui/export-preview/exportPreviewProtocol";
import {
  buildPageViewerWindowQueryString,
  validatePageViewerImageScope,
  validatePageViewerPayloadId,
  validatePageViewerSnapshotRequest,
  type PageViewerImageScope,
  type PageViewerSnapshotPayload,
  type PageViewerSnapshotRequest,
} from "../src/ui/page-viewer/pageViewerTypes";

const require = createRequire(import.meta.url);
const { app, BrowserWindow, WebContentsView, ipcMain, dialog, Menu, globalShortcut, shell, session, protocol, net, webContents } =
  require("electron") as typeof import("electron");
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, "..");

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
export const MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron");
export const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, "public")
  : RENDERER_DIST;

const APP_DISPLAY_NAME = "Nyoze";
const APP_DESCRIPTION = "Vertical writing Markdown editor for Japanese writing";
const APP_AUTHOR = "Nyoze Project";
// 起動した年ではなく、最初に公開した年で固定する。
const APP_COPYRIGHT = `Copyright © 2026 ${APP_AUTHOR}`;
const APP_ID = "com.nyoze.editor";
const APP_ICON_PNG_PATH = path.join(process.env.APP_ROOT, "build", "icons", "icon.png");
const APP_ICON_ICO_PATH = path.join(process.env.APP_ROOT, "build", "icons", "icon.ico");

// userData パスを app.getPath("userData") より先に確定させる。
// 非パッケージ実行では app.getName() が "Electron" のままになるため、
// 明示的に Nyoze 専用ディレクトリへ固定して "Electron" 共通 userData との衝突を防ぐ。
const E2E_ENABLED = process.env.NYOZE_E2E === "1";
const MAIN_E2E_ENABLED = E2E_ENABLED && !app.isPackaged;
// packaged build では E2E 診断入口を一切作らせない。
// preload は sandbox 実行のため `app.isPackaged` を自分で判定できず、`process.env`
// のコピーだけを見る。ここで環境変数を落としておくことで、preload / renderer が
// 参照する `NYOZE_E2E` は常に `MAIN_E2E_ENABLED` と一致する。renderer 側の
// 二重確認は同期 IPC `e2e:isEnabled` (下記) が正本。
if (!MAIN_E2E_ENABLED) {
  delete process.env.NYOZE_E2E;
  delete process.env.NYOZE_E2E_USER_DATA_DIR;
  // E2E-UX1: window presentation の E2E 専用 env も同じ gate で落とす。
  delete process.env[E2E_WINDOW_MODE_ENV];
  // E2E-UX1b: theme / document color bootstrap の E2E 専用 env も同様。
  for (const envName of E2E_BOOTSTRAP_ENV_NAMES) delete process.env[envName];
}

/**
 * PIS-S10-ENTRY1a: 入力の方式の正本。
 *
 * 製品の入口が選ぶ方式（Persistent Input Surface / なし）と開発用の強制ONを、mainがここで1回だけ決める。
 * 有効化ではない。実効の方式はsettings.jsonの設定とrendererのpureな決定関数が決める。
 * 開発用の強制ONは非packagedだけで効く。preloadはsandbox実行で`app.isPackaged`を判定できないため、
 * 効かない指定のenvはここで落とす。
 * LOCAL-WINDOW-RETIRE1: 撤去した開発用の指定（`NYOZE_INPUT_STRATEGY`・`NYOZE_LOCAL_IME_PILOT`）は、
 * 非packagedでも使わず、ここで必ず消す（rendererに見せない）。
 */
const INPUT_STRATEGY_CAPABILITY = resolveInputStrategyCapability({
  platform: process.platform,
  isPackaged: app.isPackaged,
  forceFlagValue: process.env[INPUT_SURFACE_ENV],
});
if (!INPUT_STRATEGY_CAPABILITY.forced) delete process.env[INPUT_SURFACE_ENV];
for (const envName of RETIRED_INPUT_STRATEGY_ENVS) delete process.env[envName];
delete process.env[LOCAL_IME_EXPERIMENTAL_PREVIEW_TEST_CAPABILITY_ENV];
/** EDITOR-RUBY-OVERLAY-P1: main が表示を起動時に決め、renderer へ同期 IPC で渡す。 */
const RUBY_OVERLAY_MODE = resolveRubyOverlayMode({
  isPackaged: app.isPackaged,
  flagValue: process.env[RUBY_OVERLAY_ENV],
});
delete process.env[RUBY_OVERLAY_ENV];

/**
 * E2E-UX1b: renderer の初回 paint 前に適用する theme bootstrap。
 * `MAIN_E2E_ENABLED` が正本なので、packaged / 通常 development では常に `null`。
 */
const e2eThemeBootstrap = resolveE2eThemeBootstrap({
  e2eEnabled: MAIN_E2E_ENABLED,
  uiTheme: process.env[E2E_BOOTSTRAP_ENV_NAMES[0]],
  documentTheme: process.env[E2E_BOOTSTRAP_DOCUMENT_THEME_ENV],
  pageColor: process.env[E2E_BOOTSTRAP_DOC_PAGE_COLOR_ENV],
  textColor: process.env[E2E_BOOTSTRAP_DOC_TEXT_COLOR_ENV],
  headingColor: process.env[E2E_BOOTSTRAP_DOC_HEADING_COLOR_ENV],
});

/**
 * E2E-UX1: main / Page Viewer 共通の window presentation policy。
 *
 * `MAIN_E2E_ENABLED` を正本にした pure resolver の結果をそのまま使う。
 *
 * - production / packaged / 通常 development: `show: true` + 明色 `#f4f1e7` +
 *   Page Viewer reuse の show/focus あり。**外観・表示動作とも完全に不変**。
 * - E2E visible (E2E-UX1b): `show: true`・focus 意味論・Page Viewer reuse は
 *   production と同じで、**初期 `backgroundColor` だけ暗色 `#22252c`**
 *   （dark UI theme の `baseBg`）。起動のたびの白い点滅を減らすためで、
 *   製品の既定テーマは変更しない。
 *
 * **`background` policy（`show: false`）は診断 No-Go・park 中**であり、
 * `NYOZE_E2E_WINDOW_MODE=background` を明示指定する manual diagnostic
 * （`tests/e2e/e2e-background-window-mode-diagnostic.spec.ts`）からしか
 * 到達しない。既定 suite・共用 diagnostic config・npm script のいずれからも
 * 到達しない（専用 unsafe config + acknowledgement env が必要）。理由（macOS 15.7.7 /
 * Electron 41.3.0 で `CrBrowserMain` の SIGSEGV が反復）は
 * `docs/work-log.md` の E2E-UX1 節を参照。
 */
const windowPresentationPolicy = resolveWindowPresentationPolicy({
  e2eEnabled: MAIN_E2E_ENABLED,
  requestedMode: process.env[E2E_WINDOW_MODE_ENV],
});
const _userDataSpec = resolveUserDataPathSpec({
  isPackaged: app.isPackaged,
  e2eEnabled: MAIN_E2E_ENABLED,
  e2eUserDataDir: process.env.NYOZE_E2E_USER_DATA_DIR,
  appDataPath: app.getPath("appData"),
  appDisplayName: APP_DISPLAY_NAME,
  platform: process.platform,
  windowsStore: process.windowsStore === true,
  userDataDirSwitch: app.commandLine.hasSwitch("user-data-dir"),
});
if (_userDataSpec.kind === "e2e") {
  const resolvedPath = path.resolve(_userDataSpec.rawPath);
  fs.mkdirSync(resolvedPath, { recursive: true });
  app.setPath("userData", resolvedPath);
} else if (_userDataSpec.kind === "dev") {
  app.setPath("userData", _userDataSpec.resolvedPath);
}
// STORE-DATA-LOCATION1: Store 版だけ。既定の場所で多重起動の錠を取り、設定・控えを引き継いでから、専用の場所に切り替える。
// `userData` を読むより前に置く。判断と写す処理は module が持つ。
const storeUserData = _userDataSpec.kind === "store" ? prepareStoreUserData({
  defaultDir: app.getPath("userData"),
  dedicatedDir: resolveStoreBackingPath({
    platform: process.platform, windowsStore: true, execPath: process.execPath, localAppData: process.env.LOCALAPPDATA,
    roamingAppData: app.getPath("appData"), logicalPath: app.getPath("userData"),
  }),
  requestLock: () => app.requestSingleInstanceLock(),
  setUserData: (dir) => app.setPath("userData", dir),
}) : null;

const userDataPath = app.getPath("userData");
const settingsJsonPath = path.join(userDataPath, SETTINGS_FILE_NAME);
// SETTINGS-WRITE-ATOMIC1: 書く中身がファイルの今の中身と同じなら書かない（起動のたびに、renderer が同じ設定を
// 書き直していた）。比べるのは、書く直前に読んだディスクの中身（外で書き換えられていれば、違うので書く）。
const writeSettingsJsonIfChanged = async (content: string): Promise<void> => {
  const current = await fs.promises.readFile(settingsJsonPath, "utf-8").catch(() => null);
  if (current === content) return;
  await atomicWriteFile(settingsJsonPath, content);
};
const settingsJsonWriter = createLatestWinsWriter(writeSettingsJsonIfChanged);
// SEC-2 / SEC-6: 大きさ・形の確かめ（重ねた後の全体にも効く）と、項目ごとの検査。
const settingsJsonStore = createSettingsJsonStore<SettingsJson>({
  read: () => readSettingsJson(),
  sanitize: (value) => {
    const valid = validateSettingsDataArg(value);
    const sanitized = valid && sanitizeSettingsJson(valid);
    return sanitized && migrateExperimentalLocalImeSettingForWrite(sanitized as SettingsJson);
  },
});
// PIS-DEFAULT-ON1: 起動時の互換設定は、rendererの起動ごと（preloadの同期IPC）に、その時点のsettings.jsonから読む。
// アプリの起動時に1回だけ読んで固定すると、macOSで窓を閉じてDockから開き直したとき（同じmainで新しい窓を作る）や
// 再読み込みのときに、使っている間に変えた設定ではなく古い値で始まり、従来の入力の起動で入力面を作ってしまう。
function resolveInputStrategyForRenderer() {
  return {
    ...INPUT_STRATEGY_CAPABILITY,
    ...(INPUT_STRATEGY_CAPABILITY.productStrategy === "input-surface" ? {
      startupClassicInputEnabled: readStartupClassicInputEnabled(settingsJsonPath),
    } : {}),
  };
}

// --- WINDOWS-RENDERER-ACCESSIBILITY-COMPAT1 ---
// Windows 限定 opt-in（既定 OFF）。userData path の dev / E2E 切り替えを確定した
// **直後**にそのprofileの settings.json を同期読みし、`app.whenReady()` より前・
// renderer 生成より前に Chromium switch を適用する。判定は
// `electron/rendererAccessibilityStartup.ts` の pure helper が正本で、schema は
// 既存の `sanitizeSettingsJson()` を通す。設定 OFF のときは何も追加せず、利用者が
// コマンドラインで明示した switch を削除もしない。runtime 中の解除・再適用や
// `app.setAccessibilitySupportEnabled()` への置換は行わない。
if (
  resolveStartupDisableRendererAccessibility({
    platform: process.platform,
    settingsJsonPath,
  })
) {
  app.commandLine.appendSwitch(DISABLE_RENDERER_ACCESSIBILITY_SWITCH);
}

// STORE-USERDATA-FOLDER1: `userData` の下のフォルダを開く口。場所の選び方（Store 版）と失敗の知らせは module が持つ。
const userDataFolders = createUserDataFolderOpener({
  platform: process.platform, windowsStore: process.windowsStore === true, execPath: process.execPath,
  localAppData: process.env.LOCALAPPDATA, roamingAppData: () => app.getPath("appData"),
  language: () => currentMenuUiLanguageMode,
  mkdirp: (dir) => fs.promises.mkdir(dir, { recursive: true }),
  isDirectory: async (dir) => (await fs.promises.stat(dir)).isDirectory(),
  readNames: (dir) => fs.promises.readdir(dir),
  modifiedAt: async (file) => (await fs.promises.stat(file)).mtimeMs,
  openPath: (dir) => shell.openPath(dir),
  showWarning: (options, parent) => {
    const dialogWindow = resolveDialogWindow(parent);
    return dialogWindow ? dialog.showMessageBox(dialogWindow, options) : dialog.showMessageBox(options);
  },
});

// DIAG-LOG1: 診断ログ（手元にだけ置く記録。`<userData>/diagnostics/`）。処理は `electron/diagnostics/` に置き、ここは呼び出しだけ。
// 記録を始める（`start()`）のは、多重起動の錠を取った後。
const diagnostics = createDiagnosticsMain({
  electron: require("electron") as typeof import("electron"),
  userDataPath,
  settingsJsonPath,
  storage: storeUserData?.location ?? { storage: "default" },
  e2e: MAIN_E2E_ENABLED,
  disableRendererAccessibilitySwitch: DISABLE_RENDERER_ACCESSIBILITY_SWITCH,
  classify: {
    isEditorWebContents: (contents) => dirtyStateByWebContentsId.has(contents.id),
    isPageViewerWebContents: (contents) => isLiveWindowContents(pageViewerWindow, contents),
    isExportPreviewWebContents: (contents) => exportPreview.environment.isPreviewWebContents(contents)
      || isLiveWindowContents(exportPreview.previewWindow(), contents)
      || exportPreview.tooltipView()?.view.webContents === contents,
    isPrintWindow: (window) => pdfPrintEnvironment.isPrintWindow(window),
  },
  isEditorSender: (event) => isEditorMainFrame(event),
  openFolder: (dir) => userDataFolders.open("diagnostics", dir),
});

const recoveryMain = registerRecoveryMain({
  app,
  ipcMain, userDataPath, appVersion: app.getVersion(), diagnostics, isEditorMainFrame,
  readPins: id => pinnedOpenDocumentPathsByWindow.get(id), openFolder: dir => userDataFolders.open("recovery", dir),
  allowDocumentPath: realPath => { allowedDocumentPaths.add(realPath); }, trashItem: file => shell.trashItem(file),
});

function isLiveWindowContents(window: InstanceType<typeof BrowserWindow> | null, contents: Electron.WebContents): boolean {
  return window !== null && !window.isDestroyed() && window.webContents === contents;
}

// 特権つきの scheme の登録。`app` の `ready` の前に、ここで 1 回だけ呼ぶ（この関数は 1 回しか呼べない）。
// 将来ほかの scheme を足すときも、この配列へ足す。`nyoze-img:` は登録しない（既定の session の handler だけ）。
protocol.registerSchemesAsPrivileged([PDF_PRINT_SCHEME_REGISTRATION]);

// PUBLICATION-EXPORT-S5a: PDF の組版に使う、印刷用の session・窓（`pdfPrintWindow.ts`）と job（`pdfPrintJob.ts`）。
// 窓は最初の job のときに作る。ホストのファイルは build の出力（packaged では asar の中の `dist/print-host`）。
const pdfPrintEnvironment = createPdfPrintEnvironment({
  electron: {
    fromPartition: (partition) => session.fromPartition(partition),
    createWindow: (options) => new BrowserWindow(options),
  },
  hostDir: path.join(RENDERER_DIST, "print-host"),
  randomUuid: () => randomUUID(),
});
const pdfPrintJobRunner = createPdfPrintJobRunner({ open: pdfPrintEnvironment.open });
// PUBLICATION-EXPORT-S5b: PDF の書き出しの job（同時に 1 つ。進み具合は持ち主の窓へだけ。持ち主の窓が閉じたら止める）。
const publicationExportJobs = createPublicationExportJobs(webContentsExportJobDeps(() => randomUUID()));
/** 印刷用の窓を除いた窓の一覧。窓を数える処理は、`BrowserWindow.getAllWindows()` をそのまま数えずに、これを通す。 */
const listAppWindows = () => filterAppWindows(BrowserWindow.getAllWindows(), pdfPrintEnvironment.isPrintWindow);
installPdfPrintWindowLifecycle({
  onWindowCreated: (listener) => app.on("browser-window-created", (_event, created) => listener(created)),
  getAllWindows: () => BrowserWindow.getAllWindows(),
  environment: pdfPrintEnvironment,
});
// S5a は PDF をどの入口にもつながない。試験と見本の PDF の道具は、E2E の起動のときだけ置くこの入口から呼ぶ。
if (MAIN_E2E_ENABLED) {
  installPdfPrintE2eEntry({ environment: pdfPrintEnvironment, runner: pdfPrintJobRunner });
}

// アプリ表示名を設定する (macOS メニューバー等に反映)。
app.setName(APP_DISPLAY_NAME);
if (process.platform === "win32") {
  app.setAppUserModelId(APP_ID);
}

const UPDATE_CHECK_URL =
  "https://raw.githubusercontent.com/cat-left-paw/nyoze/main/latest.json";
const MAX_BACKUP_GENERATIONS = 20;
const backupsRootPath = path.join(userDataPath, BACKUPS_DIR_NAME);
const workspaceStatePath = path.join(userDataPath, WORKSPACE_STATE_FILE_NAME);
const editorSessionStatePath = path.join(userDataPath, EDITOR_SESSION_FILE_NAME);
const editorSessionPlatform: EditorSessionPlatform =
  process.platform === "win32" || process.platform === "darwin"
    ? process.platform
    : "linux";
const editorSessionWriteQueue = createRevisionedWriteQueue();

// --- APP-WINDOW-BOUNDS-RESTORE1: main window bounds / maximized persistence ---
// main process が唯一の authority。renderer の localStorage / React state は使わない。
// 決定 logic はすべて `electron/appWindowBounds.ts` の pure helper 側にある。
const windowStatePath = path.join(userDataPath, WINDOW_STATE_FILE_NAME);

/** 通常時 bounds と最大化フラグの in-memory 正本（disk write は close / quit 境界だけ）。 */
let mainWindowRuntimeState: WindowRuntimeState = { normalBounds: null, maximized: false };
let mainWindowStateDirty = false;

/** 保存済み window state を読む（best-effort。破損・不正・欠落はすべて null）。 */
function readPersistedWindowState() {
  try {
    return parseWindowStateJson(fs.readFileSync(windowStatePath, "utf-8"));
  } catch {
    return null;
  }
}

/**
 * `screen` から work area を写し取る。app ready 後にしか呼べないモジュールなので
 * top-level では require せず、失敗しても起動を止めない。
 */
function readDisplayWorkAreas(): DisplayWorkArea[] {
  try {
    const { screen } = require("electron") as typeof import("electron");
    const primaryId = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((display) => ({
      id: display.id,
      workArea: { ...display.workArea },
      isPrimary: display.id === primaryId,
    }));
  } catch {
    return [];
  }
}

/**
 * resize / move / maximize / unmaximize / close で in-memory state を更新する。
 * 通常時 bounds は `getNormalBounds()` を正本とし、最小化・fullscreen 中は更新しない。
 */
function captureMainWindowRuntimeState(
  targetWindow: InstanceType<typeof BrowserWindow>,
): void {
  if (targetWindow.isDestroyed()) return;
  try {
    const next = reduceWindowRuntimeState(mainWindowRuntimeState, {
      normalBounds: targetWindow.getNormalBounds(),
      maximized: targetWindow.isMaximized(),
      minimized: targetWindow.isMinimized(),
      fullScreen: targetWindow.isFullScreen(),
    });
    if (next === mainWindowRuntimeState) return;
    mainWindowRuntimeState = next;
    mainWindowStateDirty = true;
  } catch {
    // Best-effort — window preference tracking must never break window lifecycle.
  }
}

/**
 * Windows/Electron may add a few DIP to the first hidden-titlebar bounds at a
 * fractional display scale. Correct from the observed outer bounds without a
 * hard-coded frame size; all reads and writes remain in Electron DIP units.
 */
function applyWindowsStartupOuterBounds(
  targetWindow: InstanceType<typeof BrowserWindow>,
  desired: WindowRect,
): void {
  let requested = { ...desired };
  // Four synchronous samples cover the observed Windows fractional-DPI
  // convergence (for example 900 -> 905 -> 902 -> 901 -> 900) while keeping
  // the correction finite and deterministic.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    targetWindow.setBounds(requested);
    const observed = targetWindow.getBounds();
    const widthDelta = desired.width - observed.width;
    const heightDelta = desired.height - observed.height;
    if (widthDelta === 0 && heightDelta === 0) return;
    requested = {
      ...desired,
      width: Math.max(1, requested.width + widthDelta),
      height: Math.max(1, requested.height + heightDelta),
    };
  }
}

/**
 * 実 close / quit 境界でだけ disk へ書く。dirty close の「キャンセル」では
 * ここへ到達しないので、キャンセルを終了成功として扱うことはない。
 * 保存失敗は握りつぶす（原稿保存・close・quit を妨げない）。
 */
function persistMainWindowState(): void {
  if (!mainWindowStateDirty) return;
  const state = buildWindowStateForPersist(mainWindowRuntimeState);
  if (!state) return;
  try {
    atomicWriteFileSync(windowStatePath, JSON.stringify(state));
    mainWindowStateDirty = false;
  } catch {
    // Best-effort — window preference persistence is never a quit blocker.
  }
}

/**
 * Read the raw workspace-state.json contents (best-effort).
 * Returns an empty object when the file is missing or unparsable.
 */
function readWorkspaceStateRaw(): Record<string, unknown> {
  try {
    const raw = fs.readFileSync(workspaceStatePath, "utf-8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Persist the trusted workspace root so it can be restored on next launch.
 *
 * The trusted single `workspaceRoot` remains the source of truth for the
 * existing restore path (kept for compatibility). Alongside it, a library
 * registry is normalized and stored so future 書庫 UI can read it without
 * changing startup restore / File Explorer initial root. The active library
 * root is kept consistent with `workspaceRoot`. No `.nyoze` is created here.
 */
function persistWorkspaceRoot(realRoot: string | null): void {
  try {
    if (realRoot) {
      const prev = readWorkspaceStateRaw();
      const registry = normalizeLibraryRegistry(
        {
          registeredLibraries: prev.registeredLibraries,
          activeLibraryId: prev.activeLibraryId,
          workspaceRoot: realRoot,
        },
        { markActiveOpenedAt: new Date().toISOString() },
      );
      atomicWriteFileSync(
        workspaceStatePath,
        JSON.stringify({ workspaceRoot: realRoot, ...registry }),
      );
    } else {
      fs.unlinkSync(workspaceStatePath);
    }
  } catch {
    // Best-effort — failure here is non-critical.
  }
}

/**
 * Startup reconcile: always normalize the persisted library registry against
 * the trusted `workspaceRoot` and write back only when the stored state would
 * change. This handles both first-time backfill (legacy `workspaceRoot`-only
 * file) and repair of an already-migrated registry whose `activeLibraryId` is
 * broken, has duplicate `rootPath`, exceeds the limit, or carries invalid
 * entries. Idempotent — no write when stored state is already canonical.
 * Does not modify `workspaceRoot` itself, so startup restore is unaffected.
 */
function reconcilePersistedLibraryRegistry(): void {
  try {
    const prev = readWorkspaceStateRaw();
    const update = computeWorkspaceStateUpdate(prev);
    if (!update) return;
    atomicWriteFileSync(workspaceStatePath, JSON.stringify(update.next));
  } catch {
    // Best-effort — failure here is non-critical.
  }
}

/** Restore the workspace root from the state file (main-side trust only). */
async function restorePersistedWorkspaceRoot(): Promise<string | null> {
  try {
    const raw = fs.readFileSync(workspaceStatePath, "utf-8");
    const parsed = JSON.parse(raw);
    const stored = typeof parsed?.workspaceRoot === "string" ? parsed.workspaceRoot : null;
    if (!stored) return null;
    const real = await realpathExisting(stored);
    if (!real) return null;
    const stat = await fs.promises.stat(real);
    if (!stat.isDirectory()) return null;
    return real;
  } catch {
    return null;
  }
}

let win: InstanceType<typeof BrowserWindow> | null;
// SEC-5: Tracks the document directory of the currently active file.
// Set via IPC from the renderer before each loadMarkdown call.
// Used by the nyoze-img:// protocol handler instead of trusting renderer-provided dir.
let activeDocumentDir: string | undefined;
// Validated absolute path of the currently active file (null when unsaved/untitled).
// Used to locate the per-file backup directory from the File menu.
let activeDocumentFilePath: string | null = null;
// PUBLICATION-EXPORT-E1-DIALOG: dialog の初期のフォルダ（無題の原稿の保存なら書庫の中 → 今の文書 → 種類ごとの前回 → 書類）。
// defaultPath は初期の表示だけで、境界・許可の判定は変えない。
const dialogInitialFolders = createDialogInitialFolders({
  dialog,
  memoryFilePath: path.join(userDataPath, DIALOG_FOLDERS_FILE_NAME),
  getCurrentDocumentDir: () => activeDocumentDir,
  getLibraryDir: () => activeWorkspaceRoot,
  getDocumentsDir: () => app.getPath("documents"),
  // SETTINGS-WRITE-ATOMIC1: `dialog-folders.json` も一時ファイル経由で書く。
  fs: { readFileSync: fs.readFileSync, statSync: fs.statSync, writeFileSync: (filePath, data) => atomicWriteFileSync(filePath, data) },
});
let bookExportMenuAvailable = false;
// PUBLICATION-EXPORT-PV-4c: 書き出しの Book の項目の id は、サブメニューの module（`exportMenuTemplate.ts`）が持つ。
const BOOK_EXPORT_MENU_ITEM_IDS = ["book-page-viewer", ...EXPORT_BOOK_MENU_ITEM_IDS] as const;
// PUBLICATION-EXPORT-S4b: EPUB の表紙の画像（window ごとに 1 つの枠。`epubCover.ts`）。PV-4c から、表紙を選ぶのは
// プレビューの窓だけ（枠の持ち主はプレビューの窓の UI の webContents。`installExportPreview` の `clearEpubCover` が消す）。
const epubCoverStore = createEpubCoverStore(() => randomUUID());
const dirtyStateByWebContentsId = new Map<number, boolean>();
const forceCloseWindowIds = new Set<number>();

// APP-MAC-DIRTY-QUIT-CONTINUATION1: 明示 app quit の intent は main process だけが持つ。
// renderer 側に quit state machine は作らない。
let appQuitIntent: AppQuitIntentState = IDLE_APP_QUIT_INTENT;
let appQuitAttemptSeq = 1;

function dispatchAppQuitIntent(event: AppQuitIntentEvent): void {
  appQuitIntent = reduceAppQuitIntent(appQuitIntent, event);
}

// RECOVERY-RENDERER-GONE1: 編集の窓の閉じる流れ（未保存の確認 → 保存・破棄を頼む → 閉じる）と、編集画面が落ちた・止まった時の
// 確認（G・L・W）。判断は pure な `editorRendererLoss.ts`、Electron とのつなぎは `editorRendererLossMain.ts`。ここは渡すだけ。
// 再入した close で 2 つ目の確認を出さない判定、15 秒の待ち、答えの受け口（save-before-close と破棄の後始末で共通）もそこにある。
const editorRendererLoss = createEditorRendererLossMain({
  platform: process.platform,
  uiLanguageMode: () => currentMenuUiLanguageMode,
  now: () => new Date(),
  showMessageBox: (parent, options) => dialog.showMessageBox(parent, options),
  quit: {
    explicitAttemptId: () => (isExplicitQuitAttempt(appQuitIntent) ? currentQuitAttemptId(appQuitIntent) : null),
    // cancel / 保存失敗 / Save As キャンセル / conflict キャンセル / dialog 失敗の共通後始末。既に resume が受理されている
    // attempt は取り消さない（`app.quit()` が進行中で、window close も latch 済みのため）。
    abandon: (attemptId) => {
      if (isQuitResumingAttempt(appQuitIntent, attemptId)) return;
      dispatchAppQuitIntent({ type: "attempt-abandoned", attemptId });
    },
    // 明示 quit だけ、保存成功・明示破棄・「控えを残して終了」のあとに app quit を再開する。dialog 待機中の再入 close などで
    // attempt が失効していることがあるので、reducer が resume を受理したことを確認できたときだけ、呼び出し側が
    // force-close latch と `app.quit()` へ進む（失効 / 別 attempt では window を閉じず quit も再開しない）。
    resume: (attemptId) => {
      dispatchAppQuitIntent({ type: "resume-quit", attemptId });
      return isQuitResumingAttempt(appQuitIntent, attemptId);
    },
    isResuming: () => appQuitIntent.kind === "quit-resuming",
    quitApp: () => app.quit(),
  },
  otherOpenWindowCount: (window) => listAppWindows().filter((other) => other !== window && !other.isDestroyed()).length,
  clearDirty: (webContentsId) => {
    if (dirtyStateByWebContentsId.has(webContentsId)) dirtyStateByWebContentsId.set(webContentsId, false);
  },
  forceClose: { has: (windowId) => forceCloseWindowIds.has(windowId), add: (windowId) => { forceCloseWindowIds.add(windowId); } },
  captureWindowState: (window) => captureMainWindowRuntimeState(window),
  summarize: (webContentsId) => recoveryMain.summarize(webContentsId),
  diagnostics,
  warn: (message) => console.warn("[Nyoze]", message),
});
if (MAIN_E2E_ENABLED) {
  // 試験用の読み取り（窓ごとの流れ・答えの受け口の数・未保存の印）。製品の bridge・preload には載せない。
  (globalThis as unknown as Record<string, unknown>).__nyozeRendererLossE2e = {
    state: () => ({ ...editorRendererLoss.snapshot(), dirty: [...dirtyStateByWebContentsId.values()] }),
  };
}

// Light Page Viewer: snapshot payloads for independent viewer BrowserWindows,
// keyed by a main-issued payloadId. Read-only viewer windows are never
// assigned to `win` and never registered in dirtyStateByWebContentsId, so
// their close never triggers the save-before-close dialog. Each entry is
// discarded when its viewer window closes (see createPageViewerWindow).
const pageViewerSnapshotsByPayloadId = new Map<string, PageViewerSnapshotPayload>();
type PageViewerImageScopeRecord = {
  baseDirectoriesByToken: ReadonlyMap<string, string>;
};
const pageViewerImageScopesById = new Map<string, PageViewerImageScopeRecord>();
// Page Viewer は独立した読み取り専用 window だが、同時に複数を持つ必要はない。
// 最新 snapshot を同じ BrowserWindow へ load し直して表示を差し替える。
let pageViewerWindow: InstanceType<typeof BrowserWindow> | null = null;
let pageViewerWindowPayloadId: string | null = null;

function createPageViewerImageScope(input: {
  defaultBaseDirectory?: string;
  chapterBaseDirectories?: Readonly<Record<string, string>>;
}): PageViewerImageScope | undefined {
  const baseDirectoriesByToken = new Map<string, string>();
  const scopeId = randomUUID();
  let defaultBaseToken: string | undefined;
  if (input.defaultBaseDirectory) {
    defaultBaseToken = randomUUID();
    baseDirectoriesByToken.set(defaultBaseToken, input.defaultBaseDirectory);
  }
  const chapterBaseTokens: Record<string, string> = {};
  for (const [chapterPath, baseDirectory] of Object.entries(input.chapterBaseDirectories ?? {})) {
    if (!baseDirectory) continue;
    const baseToken = randomUUID();
    chapterBaseTokens[chapterPath] = baseToken;
    baseDirectoriesByToken.set(baseToken, baseDirectory);
  }
  if (baseDirectoriesByToken.size === 0) return undefined;

  const imageScope = validatePageViewerImageScope({
    scopeId,
    ...(defaultBaseToken === undefined ? {} : { defaultBaseToken }),
    ...(Object.keys(chapterBaseTokens).length === 0 ? {} : { chapterBaseTokens }),
  });
  if (!imageScope) return undefined;
  pageViewerImageScopesById.set(scopeId, { baseDirectoriesByToken });
  return imageScope;
}

function storePageViewerSnapshot(
  payloadId: string,
  request: PageViewerSnapshotRequest,
  imageScopeInput: Parameters<typeof createPageViewerImageScope>[0],
): void {
  const imageScope = createPageViewerImageScope(imageScopeInput);
  pageViewerSnapshotsByPayloadId.set(payloadId, {
    ...request,
    payloadId,
    ...(imageScope === undefined ? {} : { imageScope }),
  });
}

function deletePageViewerSnapshot(payloadId: string): void {
  const snapshot = pageViewerSnapshotsByPayloadId.get(payloadId);
  if (snapshot?.imageScope) {
    pageViewerImageScopesById.delete(snapshot.imageScope.scopeId);
  }
  pageViewerSnapshotsByPayloadId.delete(payloadId);
}

function resolvePageViewerImageBaseDirectory(scopeId: string | null, baseToken: string | null): string | null {
  if (!scopeId || !baseToken) return null;
  return pageViewerImageScopesById.get(scopeId)?.baseDirectoriesByToken.get(baseToken) ?? null;
}

// --- SEC-1 / SEC-2: permission boundary state ---
// Workspace root as a realpath-resolved absolute path (set when user opens a folder).
let activeWorkspaceRoot: string | null = null;
/** E2E only: one-shot override for the next `dialog:openPath` call (avoids native picker). */
let e2eQueuedOpenPathResult: { kind: "file" | "directory"; path: string } | null = null;
/** 書庫新規作成用: main 側で選択した親フォルダ (renderer へは渡さない)。 */
let pendingLibraryCreateParentPath: string | null = null;
// Realpath-resolved document paths explicitly established via OS dialogs.
const allowedDocumentPaths = new Set<string>();
let pinnedOpenDocumentPathsByWindow: OpenDocumentPinsByWindow = new Map();

/** Register a file path as an allowed document path (from dialog result). */
async function trackDocumentPath(filePath: string): Promise<void> {
  const real =
    (await realpathExisting(filePath)) ??
    // Fall back to parent-realpath for newly created files (SEC-1 §6).
    (await (async () => {
      try {
        const abs = path.resolve(filePath);
        const realParent = await fs.promises.realpath(path.dirname(abs));
        return path.join(realParent, path.basename(abs));
      } catch {
        return null;
      }
    })());
  if (real) allowedDocumentPaths.add(real);
}

/**
 * Resolve a path and verify it is within the active workspace root.
 * Returns the resolved real path, or null if out-of-bounds or unresolvable.
 * If no workspace is active, returns null (workspace ops require a workspace).
 */
async function checkWorkspacePath(inputPath: string): Promise<string | null> {
  if (!activeWorkspaceRoot) return null;
  const real = await resolvePathForCheck(inputPath);
  if (!real) return null;
  if (!isWithinDirectory(real, activeWorkspaceRoot)) return null;
  return real;
}

/**
 * Resolve a path and verify it is allowed for document read/write.
 * Workspace / explicit dialog permission / verified open-tab pin only.
 */
async function checkDocumentPath(inputPath: string): Promise<string | null> {
  const real = await resolvePathForCheck(inputPath);
  if (!real) return null;
  return isPathInDocumentBoundary(real, activeWorkspaceRoot, allowedDocumentPaths,
    collectOpenDocumentPins(pinnedOpenDocumentPathsByWindow)) ? real : null;
}

type WriteFileIpcResult = SaveResult & {
  conflictKind?: ConflictKind;
};

type DocumentReadIpcResult =
  | {
      ok: true;
      content: string;
      size: number;
    }
  | {
      ok: false;
      errorKind: "validation" | Utf8FileReadErrorKind;
      errorMessage: string;
    };

function formatDocumentReadErrorMessage(
  errorKind: "validation" | Utf8FileReadErrorKind,
): string {
  switch (errorKind) {
    case "too-large":
      return currentUiMessage("documentRead.tooLarge");
    case "decode-failed":
      return currentUiMessage("documentRead.decodeFailed");
    case "not-file":
      return currentUiMessage("documentRead.notFile");
    case "validation":
      return currentUiMessage("documentRead.invalidRequest");
    case "read-failed":
    default:
      return currentUiMessage("documentRead.failed");
  }
}

async function readDocumentForEditor(filePath: string): Promise<DocumentReadIpcResult> {
  const result = await readUtf8FileWithinLimitDetailed(filePath);
  if (result.ok) return result;
  return {
    ok: false,
    errorKind: result.errorKind,
    errorMessage: formatDocumentReadErrorMessage(result.errorKind),
  };
}

let editorSessionRestoreInFlight: Promise<EditorSessionRestoreResult> | null = null;

/**
 * Coalesce only concurrent reads. A later renderer/window must read the current
 * disk state again (not a process-lifetime snapshot), which matters when macOS
 * recreates the main window without terminating the main process.
 */
function restoreEditorSession(): Promise<EditorSessionRestoreResult> {
  if (editorSessionRestoreInFlight) return editorSessionRestoreInFlight;
  const restorePromise = (async (): Promise<EditorSessionRestoreResult> => {
    let raw: string;
    try {
      const stat = await fs.promises.stat(editorSessionStatePath);
      if (!stat.isFile() || stat.size > MAX_EDITOR_SESSION_FILE_BYTES) {
        return { revision: 0, tabs: [], activeIndex: 0, source: "invalid" };
      }
      raw = await fs.promises.readFile(editorSessionStatePath, "utf-8");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      return {
        revision: 0,
        tabs: [],
        activeIndex: 0,
        source: code === "ENOENT" ? "empty" : "invalid",
      };
    }

    const state = parseEditorSessionJson(raw, editorSessionPlatform);
    if (!state) {
      return { revision: 0, tabs: [], activeIndex: 0, source: "invalid" };
    }
    editorSessionWriteQueue.observeRevision(state.revision);

    const restored: Array<{
      filePath: string;
      content: string;
      savedStat: { mtimeMs: number; size: number };
      originalIndex: number;
    }> = [];
    for (let originalIndex = 0; originalIndex < state.tabs.length; originalIndex += 1) {
      const entry = state.tabs[originalIndex]!;
      try {
        const realPath = await realpathExisting(entry.filePath);
        if (!realPath) continue;
        const before = await fs.promises.stat(realPath);
        if (!before.isFile()) continue;
        const read = await readDocumentForEditor(realPath);
        if (!read.ok) continue;
        const after = await fs.promises.stat(realPath);
        if (
          !after.isFile() ||
          before.mtimeMs !== after.mtimeMs ||
          before.size !== after.size
        ) {
          continue;
        }
        allowedDocumentPaths.add(realPath);
        restored.push({
          filePath: realPath,
          content: read.content,
          savedStat: { mtimeMs: after.mtimeMs, size: after.size },
          originalIndex,
        });
      } catch {
        // Missing, unreadable, changing, or non-file entries are skipped.
      }
    }

    const activeIndex = selectRestoredActiveIndex(state, restored, editorSessionPlatform);
    return {
      revision: state.revision,
      tabs: restored.map(({ filePath, content, savedStat }) => ({
        filePath,
        content,
        savedStat,
      })),
      activeIndex,
      source: restored.length > 0 ? "restored" : "empty",
    };
  })();
  editorSessionRestoreInFlight = restorePromise;
  void restorePromise.then(
    () => {
      if (editorSessionRestoreInFlight === restorePromise) {
        editorSessionRestoreInFlight = null;
      }
    },
    () => {
      if (editorSessionRestoreInFlight === restorePromise) {
        editorSessionRestoreInFlight = null;
      }
    },
  );
  return restorePromise;
}

async function readSavedFileStatForConflictCheck(
  filePath: string,
): Promise<SavedFileStat> {
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) return null;
    return {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
    };
  } catch {
    return null;
  }
}

function createWindow() {
  const isMac = process.platform === "darwin";
  const usesOverlayNativeControls =
    process.platform === "win32" || process.platform === "linux";
  const windowIconPath =
    process.platform === "win32"
      ? APP_ICON_ICO_PATH
      : APP_ICON_PNG_PATH;

  // APP-WINDOW-BOUNDS-RESTORE1: 前回終了時の通常 bounds / 最大化状態を復元し、
  // 起動先 display の work area 内へ収まる bounds を BrowserWindow 生成前に確定する。
  const startupWindowBounds = resolveStartupWindowBounds({
    saved: readPersistedWindowState(),
    displays: readDisplayWorkAreas(),
  });

  const currentWindow = new BrowserWindow({
    x: startupWindowBounds.bounds.x,
    y: startupWindowBounds.bounds.y,
    width: startupWindowBounds.bounds.width,
    height: startupWindowBounds.bounds.height,
    minWidth: startupWindowBounds.minimumSize.width,
    minHeight: startupWindowBounds.minimumSize.height,
    ...(isMac
      ? {
          titleBarStyle: "hidden" as const,
          // Align native traffic lights to the visual center of our compact topbar.
          trafficLightPosition: { x: 14, y: 10 },
        }
      : usesOverlayNativeControls
        ? {
            // Windows/Linux: use native controls in the overlay area to avoid
            // frameless/custom-button minimize issues.
            titleBarStyle: "hidden" as const,
            titleBarOverlay: {
              color: "#00000000",
              symbolColor: "#8a90a0",
              height: 36,
            },
          }
        : { frame: false }),
    minimizable: true,
    closable: true,
    icon: windowIconPath,
    // production / 通常 development は `show: true` + `#f4f1e7`（従来と同一）。
    // E2E-UX1b: E2E visible は `show: true` のまま初期背景だけ暗色 `#22252c`。
    // parked な E2E background mode だけが native 表示しない
    // （`paintWhenInitiallyHidden` は既定の true を維持）。
    show: windowPresentationPolicy.show,
    backgroundColor: windowPresentationPolicy.backgroundColor,
    title: APP_DISPLAY_NAME,
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // APP-WINDOW-BOUNDS-RESTORE1-WIN-FRAME1: On Windows at fractional display
  // scaling, Electron can expand the initial hidden-titlebar outer height after
  // construction (for example 900 -> 905 DIP). The resolved values are outer
  // window bounds, not content bounds, so re-apply them synchronously before
  // publishing the window or capturing runtime state.
  if (process.platform === "win32") {
    applyWindowsStartupOuterBounds(currentWindow, startupWindowBounds.bounds);
    currentWindow.once("ready-to-show", () => {
      if (!currentWindow.isDestroyed()) {
        applyWindowsStartupOuterBounds(currentWindow, startupWindowBounds.bounds);
      }
    });
  }
  win = currentWindow;
  const recoveryWindow = recoveryMain.bind(currentWindow);
  const webContentsId = currentWindow.webContents.id;
  dirtyStateByWebContentsId.set(webContentsId, false);
  // 編集画面の読み込み。作る時と、RECOVERY-RENDERER-GONE1 の「読み込み直す」が同じ関数を使う。
  const loadEditorRenderer = () =>
    VITE_DEV_SERVER_URL
      ? currentWindow.loadURL(VITE_DEV_SERVER_URL)
      : currentWindow.loadFile(path.join(RENDERER_DIST, "index.html"));
  // RECOVERY-RENDERER-GONE1: `render-process-gone` を受けるのは、ここで登録した編集の窓だけ。
  const rendererLossWindow = editorRendererLoss.bind({
    window: currentWindow,
    isDirty: () => dirtyStateByWebContentsId.get(webContentsId) === true,
    beginRecoveryAttempt: () => recoveryWindow.beginAttempt(),
    reload: () => {
      void loadEditorRenderer().catch((error: unknown) => {
        console.warn("[Nyoze] editor reload failed:", error instanceof Error ? error.message : String(error));
      });
    },
  });

  // APP-WINDOW-BOUNDS-RESTORE1: 通常 bounds を先に in-memory 正本へ入れてから
  // （必要なら）最大化する。最大化中も通常 bounds を失わない。
  mainWindowRuntimeState = {
    normalBounds: { ...startupWindowBounds.bounds },
    maximized: false,
  };
  mainWindowStateDirty = true;
  if (startupWindowBounds.maximized) {
    // 生成直後・load 前に行うことで、通常サイズが一瞬見えてから最大化する
    // ちらつきを避ける。show / focus / E2E presentation policy は変更しない。
    currentWindow.maximize();
  }
  const captureWindowGeometry = () => captureMainWindowRuntimeState(currentWindow);
  currentWindow.on("resize", captureWindowGeometry);
  currentWindow.on("move", captureWindowGeometry);
  currentWindow.on("maximize", captureWindowGeometry);
  currentWindow.on("unmaximize", captureWindowGeometry);
  currentWindow.on("restore", captureWindowGeometry);

  if (!isMac) {
    // Keep app menu hidden by default on Windows/Linux.
    // The renderer hamburger button opens the same menu via popup.
    currentWindow.setAutoHideMenuBar(true);
    currentWindow.setMenuBarVisibility(false);
  }

  loadEditorRenderer();

  // --- SEC-3: navigation & window-creation controls ---

  // Block all new window creation (window.open, target="_blank", etc.).
  currentWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  // Block navigation away from the app's own renderer URL.
  // In dev: allow Vite dev server origin (prefix match for sub-paths).
  // In prod: allow only the exact index.html file URL (not arbitrary file://).
  const prodRendererUrl = pathToFileURL(
    path.join(RENDERER_DIST, "index.html"),
  ).href;
  currentWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigationUrl(url, VITE_DEV_SERVER_URL, prodRendererUrl)) {
      event.preventDefault();
      console.warn("[Nyoze] SEC-3: blocked navigation to:", url);
    }
  });

  // A renderer guard cancels Electron's quit too. Retire that attempt so a later
  // ordinary window close cannot inherit Cmd+Q (also covers Local Window / PIS).
  currentWindow.webContents.on("will-prevent-unload", () => {
    const attemptId = currentQuitAttemptId(appQuitIntent);
    if (attemptId !== null) dispatchAppQuitIntent({ type: "attempt-abandoned", attemptId });
  });

  currentWindow.on("close", (event) => {
    // APP-WINDOW-BOUNDS-RESTORE1: dialog へ入る前に最新の通常 bounds を確保する。
    // disk write は実 close（`closed`）/ quit 境界まで行わないので、ここで
    // 「キャンセル」を選ばれても終了成功として扱うことはない。
    captureMainWindowRuntimeState(currentWindow);
    const windowId = currentWindow.id;
    if (forceCloseWindowIds.has(windowId)) {
      forceCloseWindowIds.delete(windowId);
      return;
    }

    // PUBLICATION-EXPORT-PV-CLOSE1: PDF の書き出し中に、閉じると書き出しが止まる窓を閉じるときは、未保存の確かめの前に
    // 書き出しの確認を出す（force-close の latch の確かめの後。`exportCloseGuard.ts`）。確認を出す・再入のときは、ここで止める。
    // 「止めて閉じる」の後は、job が終わってから `close()` をやり直し、この handler をもう一度通る（latch は付けない）。
    if (exportCloseGuard.interceptEditorWindowClose({ windowId, webContentsId })) {
      event.preventDefault();
      return;
    }

    const isDirty = dirtyStateByWebContentsId.get(webContentsId);
    // RECOVERY-RENDERER-GONE1: ここから先（未保存の確認 → 保存・破棄を頼む → 閉じる。落ちた・止まった時の確認）は、
    // `editorRendererLoss.ts` の reducer が決める。未保存が無い・編集画面が落ちている窓は止めない（明示 quit もここで
    // 中断しない。Electron が quit sequence を続行する）。止める時は必ず `preventDefault()`（APP-MAC-DIRTY-QUIT-CONTINUATION1:
    // dirty guard は quit sequence を中止する。その attempt の intent は reducer が持ち、保存成功 / 明示破棄 /
    // 「控えを残して終了」のあとにだけ `app.quit()` を再開する）。
    if (rendererLossWindow.closeRequested(isDirty === true)) event.preventDefault();
  });

  currentWindow.on("closed", () => {
    const remainingPins = new Map(pinnedOpenDocumentPathsByWindow);
    remainingPins.delete(webContentsId);
    pinnedOpenDocumentPathsByWindow = remainingPins;
    dirtyStateByWebContentsId.delete(webContentsId);
    forceCloseWindowIds.delete(currentWindow.id);
    if (win === currentWindow) {
      win = null;
    }
    // PUBLICATION-EXPORT-PV-1a: 編集の窓が 1 つも残っていなければ、従う窓（PDF のプレビュー・ページビューア）を閉じる。
    closeCompanionWindowsWhenNoEditorRemains();
    // 実 close 到達時にだけ永続化する（force-close 経路も同じここを通る）。
    persistMainWindowState();
  });
}

/** Light Page Viewer: build the loadURL target for a viewer window (dev + prod). */
function buildPageViewerWindowUrl(payloadId: string): string {
  const query = buildPageViewerWindowQueryString(payloadId, currentMenuUiLanguageMode);
  if (VITE_DEV_SERVER_URL) {
    return `${VITE_DEV_SERVER_URL}?${query}`;
  }
  return `${pathToFileURL(path.join(RENDERER_DIST, "index.html")).href}?${query}`;
}

/** Page Viewer の初回/reuse navigation を同じ rejection policy で開始する。 */
function loadPageViewerWindowUrl(
  viewerWindow: InstanceType<typeof BrowserWindow>,
  targetUrl: string,
): void {
  void viewerWindow.loadURL(targetUrl).catch((error: unknown) => {
    // A newer open request intentionally interrupts the prior navigation.
    // Closing the viewer during navigation has the same benign rejection.
    if (viewerWindow.isDestroyed()) return;
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("ERR_ABORTED")) return;
    console.warn("[Nyoze] failed to load page viewer window:", error);
  });
}

/**
 * Light Page Viewer: create a read-only viewer window for a stored snapshot
 * payload. Never assigned to `win`, never registered in
 * `dirtyStateByWebContentsId` — so its close never triggers the
 * save-before-close dialog, and it never affects the main window's dirty
 * state. Keeps the same security posture as the main window (SEC-3/SEC-4).
 */
function createPageViewerWindow(
  payloadId: string,
): InstanceType<typeof BrowserWindow> {
  const targetUrl = buildPageViewerWindowUrl(payloadId);
  const existingWindow = pageViewerWindow;
  if (existingWindow && !existingWindow.isDestroyed()) {
    const previousPayloadId = pageViewerWindowPayloadId;
    pageViewerWindowPayloadId = payloadId;
    if (previousPayloadId && previousPayloadId !== payloadId) {
      deletePageViewerSnapshot(previousPayloadId);
    }
    loadPageViewerWindowUrl(existingWindow, targetUrl);
    // E2E-UX1: background mode では OS focus を要求しないため、reuse 時の
    // restore / show / focus を行わない。production / 通常 development /
    // E2E visible mode では従来どおり前面化する。
    if (windowPresentationPolicy.allowReuseActivation) {
      if (existingWindow.isMinimized()) existingWindow.restore();
      existingWindow.show();
      existingWindow.focus();
    }
    return existingWindow;
  }

  // PV-COL-15: main window (`createWindow()` 上部) と同じ hidden-titlebar
  // 統合を、Page Viewer 自身の compact header (`--pv-header-height` = 32px)
  // 向けに全 platform で揃える。
  // - macOS: `titleBarStyle: "hidden"` + `trafficLightPosition`。main window
  //   は 36px topbar に対して `{ x: 14, y: 10 }` を使っているため、32px の
  //   compact header でも同じ視覚バランスになるよう y だけ比率で縮小する
  //   (10 * 32/36 ≈ 8.9 → 9)。x は据え置き (メインと同じ左端インセット)。
  // - Windows/Linux: 既存どおり `titleBarOverlay`。
  const isMac = process.platform === "darwin";
  const viewerUsesOverlayNativeControls =
    process.platform === "win32" || process.platform === "linux";

  const viewerWindow = new BrowserWindow({
    width: 900,
    height: 760,
    minWidth: 480,
    minHeight: 480,
    // E2E-UX1 / UX1b: main window と同じ policy（show + 初期背景）を
    // Page Viewer にも適用する。
    show: windowPresentationPolicy.show,
    backgroundColor: windowPresentationPolicy.backgroundColor,
    title: APP_DISPLAY_NAME,
    ...(isMac
      ? {
          titleBarStyle: "hidden" as const,
          trafficLightPosition: { x: 14, y: 9 },
        }
      : viewerUsesOverlayNativeControls
        ? {
            titleBarStyle: "hidden" as const,
            titleBarOverlay: {
              color: "#00000000",
              symbolColor: "#8a90a0",
              height: 32,
            },
          }
        : {}),
    // Windows の main window は app menu を保つ。Page Viewer だけは読み取り
    // surface に不要な menu bar を常時隠す。
    ...(process.platform === "win32" ? { autoHideMenuBar: true } : {}),
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  pageViewerWindow = viewerWindow;
  pageViewerWindowPayloadId = payloadId;
  if (process.platform === "win32") {
    viewerWindow.setMenuBarVisibility(false);
  }
  loadPageViewerWindowUrl(viewerWindow, targetUrl);

  // SEC-3: same navigation / window-open restrictions as the main window.
  viewerWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  viewerWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigationUrl(url, VITE_DEV_SERVER_URL, targetUrl)) {
      event.preventDefault();
      console.warn("[Nyoze] SEC-3: blocked navigation in page viewer window:", url);
    }
  });

  viewerWindow.on("closed", () => {
    if (pageViewerWindow !== viewerWindow) return;
    if (pageViewerWindowPayloadId) {
      deletePageViewerSnapshot(pageViewerWindowPayloadId);
    }
    pageViewerWindow = null;
    pageViewerWindowPayloadId = null;
  });

  return viewerWindow;
}

function resolveTargetWindow(
  event: Electron.IpcMainInvokeEvent,
): InstanceType<typeof BrowserWindow> | null {
  return (
    BrowserWindow.fromWebContents(event.sender) ??
    BrowserWindow.getFocusedWindow() ??
    win
  );
}

function minimizeWindow(
  targetWindow: InstanceType<typeof BrowserWindow> | null,
): boolean {
  if (!targetWindow || targetWindow.isDestroyed()) return false;
  if (!targetWindow.isMinimizable()) {
    targetWindow.setMinimizable(true);
  }
  try {
    targetWindow.minimize();
    return true;
  } catch {
    return false;
  }
}

function normalizePathForCompare(filePath: string): string {
  const resolved = path.resolve(filePath)
  return process.platform === "win32" ? resolved.toLowerCase() : resolved
}

function isSameFilePath(left: string, right: string): boolean {
  return normalizePathForCompare(left) === normalizePathForCompare(right)
}


function formatBackupTimestampLocal(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  const milliseconds = String(date.getMilliseconds()).padStart(3, "0");
  return `${year}${month}${day}-${hours}${minutes}${seconds}-${milliseconds}`;
}

function getBackupDirectoryPathForFile(filePath: string): string {
  const absolutePath = path.resolve(filePath);
  const pathHash = createHash("sha256").update(absolutePath, "utf-8").digest("hex");
  return path.join(backupsRootPath, pathHash);
}

async function trimOldBackups(backupDirPath: string): Promise<void> {
  const entries = await fs.promises.readdir(backupDirPath, { withFileTypes: true });
  const backupFiles = entries
    .filter((entry) => entry.isFile())
    .map((entry) => ({
      name: entry.name,
      timestamp: getBackupTimestampFromFileName(entry.name),
    }))
    .filter((entry): entry is { name: string; timestamp: string } => Boolean(entry.timestamp))
    .sort((left, right) => {
      const byTimestamp = left.timestamp.localeCompare(right.timestamp);
      if (byTimestamp !== 0) return byTimestamp;
      return left.name.localeCompare(right.name);
    });

  const removeCount = backupFiles.length - MAX_BACKUP_GENERATIONS;
  if (removeCount <= 0) return;

  for (let index = 0; index < removeCount; index += 1) {
    const backupPath = path.join(backupDirPath, backupFiles[index].name);
    try {
      await fs.promises.unlink(backupPath);
    } catch (error) {
      // SEC-8: log only the filename, not the full absolute path.
      console.warn("[Nyoze] failed to remove old backup:", path.basename(backupPath));
    }
  }
}

async function createBackupBeforeOverwrite(filePath: string): Promise<void> {
  const absolutePath = path.resolve(filePath);

  const existingStat = await fs.promises.stat(absolutePath).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return null;
    throw error;
  });
  if (!existingStat?.isFile()) return;

  const originalContent = await fs.promises.readFile(absolutePath);
  const backupDirPath = getBackupDirectoryPathForFile(absolutePath);
  // SEC-8: verify backup directory stays within the backups root.
  if (!isWithinDirectory(backupDirPath, backupsRootPath)) return;
  await fs.promises.mkdir(backupDirPath, { recursive: true });

  const timestamp = formatBackupTimestampLocal(new Date());
  const sourceExtension = path.extname(absolutePath);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const randomSuffix = attempt === 0 ? "" : `-${randomBytes(3).toString("hex")}`;
    const backupFileName = `${timestamp}${randomSuffix}${sourceExtension}`;
    const backupPath = path.join(backupDirPath, backupFileName);
    try {
      await fs.promises.writeFile(backupPath, originalContent, { flag: "wx" });
      await trimOldBackups(backupDirPath);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "EEXIST") continue;
      throw error;
    }
  }

  const backupFileName = `${timestamp}-${randomBytes(6).toString("hex")}${sourceExtension}`;
  const backupPath = path.join(backupDirPath, backupFileName);
  await fs.promises.writeFile(backupPath, originalContent, { flag: "wx" });
  await trimOldBackups(backupDirPath);
}

function resolveDialogWindow(
  targetWindow?: Electron.BaseWindow | null,
): InstanceType<typeof BrowserWindow> | null {
  const candidate = (targetWindow ?? BrowserWindow.getFocusedWindow() ?? win) as
    | InstanceType<typeof BrowserWindow>
    | null;
  if (!candidate || candidate.isDestroyed()) return null;
  return candidate;
}

/** Open a trusted directory in the OS file manager (Finder / Explorer 等). */
async function openTrustedDirectoryInFileManager(dirPath: string): Promise<boolean> {
  const openError = await shell.openPath(dirPath);
  if (!openError) return true;
  // SEC-8: openError may contain absolute paths from the OS; log only a generic notice.
  console.warn("[Nyoze] failed to open directory in file manager (shell.openPath returned error)");
  return false;
}

function updateFileBackupMenuItemEnabled(enabled: boolean): void {
  const item = Menu.getApplicationMenu()?.getMenuItemById("open-file-backup");
  if (item) item.enabled = enabled;
}

function updateBookExportMenuItemsEnabled(enabled: boolean): void {
  bookExportMenuAvailable = enabled;
  const menu = Menu.getApplicationMenu();
  if (!menu) return;
  for (const id of BOOK_EXPORT_MENU_ITEM_IDS) {
    const item = menu.getMenuItemById(id);
    if (item) item.enabled = enabled;
  }
}

async function openFileBackupFolder(
  targetWindow?: Electron.BaseWindow | null,
): Promise<void> {
  const filePath = activeDocumentFilePath;
  if (!filePath) return;

  const backupDirPath = getBackupDirectoryPathForFile(filePath);
  // SEC-8: verify backup directory stays within the backups root.
  if (!isWithinDirectory(backupDirPath, backupsRootPath)) return;

  let dirExists: boolean;
  try {
    const stat = await fs.promises.stat(backupDirPath);
    dirExists = stat.isDirectory();
  } catch {
    dirExists = false;
  }

  if (!dirExists) {
    const options: Electron.MessageBoxOptions = {
      type: "info",
      title: currentUiLabel("backupFolder.noneTitle"),
      message: currentUiMessage("backupFolder.noneMessage"),
      detail: currentUiMessage("backupFolder.noneDetail"),
    };
    const dialogWindow = resolveDialogWindow(targetWindow);
    if (dialogWindow) {
      await dialog.showMessageBox(dialogWindow, options);
    } else {
      await dialog.showMessageBox(options);
    }
    return;
  }

  await userDataFolders.open("file-backup", backupDirPath, targetWindow);
}

// WORKSPACE-SWITCH-OPEN-DOCS1: full tab report, verified and replaced synchronously.
ipcMain.on("document:setOpenDocumentPaths", (event, rawPaths: unknown): void => {
  // Only editor windows may report tabs (Page Viewer windows cannot mint pins).
  if (!dirtyStateByWebContentsId.has(event.sender.id) || event.senderFrame !== event.sender.mainFrame) {
    event.returnValue = null;
    return;
  }
  pinnedOpenDocumentPathsByWindow = reportOpenDocumentPins(
    pinnedOpenDocumentPathsByWindow, event.sender.id, rawPaths,
    { workspaceRoot: activeWorkspaceRoot, allowedDocumentPaths },
    input => {
      try {
        const real = fs.realpathSync.native(path.resolve(input));
        return fs.statSync(real).isFile() ? real : null;
      } catch { return null; }
    },
  );
  // Acknowledge only after replacing the verified set, before a later library IPC.
  event.returnValue = null;
});

// SEC-5: synchronous active-file hint before <img> requests. The document boundary
// (workspace, explicit permission, verified open-tab pins) is checked in main.
ipcMain.on("document:setActiveFilePath", (event, rawPath: unknown): void => {
  event.returnValue = null;
  const filePath = typeof rawPath === "string" ? validatePathArg(rawPath) : null;
  if (!filePath) {
    activeDocumentDir = undefined;
    activeDocumentFilePath = null;
    updateFileBackupMenuItemEnabled(false);
    updateBookExportMenuItemsEnabled(false);
    return;
  }
  activeDocumentDir =
    resolveActiveDocumentDir(filePath, activeWorkspaceRoot, allowedDocumentPaths,
      collectOpenDocumentPins(pinnedOpenDocumentPathsByWindow)) ??
    undefined;
  activeDocumentFilePath = filePath;
  updateFileBackupMenuItemEnabled(true);
  updateBookExportMenuItemsEnabled(false);
});

ipcMain.on("menu:setBookExportAvailable", (_event, rawAvailable: unknown): void => {
  updateBookExportMenuItemsEnabled(rawAvailable === true);
});

ipcMain.on(
  "app:saveBeforeClose:result",
  (
    _event,
    payload: { requestId?: number; ok?: boolean } | null | undefined,
  ): void => {
    const requestId = payload?.requestId;
    if (typeof requestId !== "number") return;
    // 答えの受け口（save-before-close と、STICKY-NOTE-DISCARD-CONSISTENCY1 の破棄の後始末で共通）は
    // `editorRendererLossMain.ts` が持つ。受け口が無い番号は何もしない。
    editorRendererLoss.answer(requestId, coerceSaveBeforeCloseOk(payload));
  },
);

ipcMain.handle("app:setDocumentDirty", (event, dirty: unknown): boolean => {
  const validDirty = validateBooleanArg(dirty);
  if (validDirty === null) return false;
  dirtyStateByWebContentsId.set(event.sender.id, validDirty);
  return true;
});

ipcMain.handle("window:minimize", (event) => {
  return minimizeWindow(resolveTargetWindow(event));
});

ipcMain.handle("window:close", (event) => {
  const targetWindow = resolveTargetWindow(event);
  if (!targetWindow || targetWindow.isDestroyed()) return;
  targetWindow.close();
});

// --- Light Page Viewer: independent read-only snapshot viewer window ---
//
// The renderer never receives PMNode / PageViewModel over IPC — only a
// serializable Markdown snapshot (`PageViewerSnapshotRequest`). The viewer
// window parses it back into a PageModel itself (`PageViewerWindowRoot.tsx`).

ipcMain.handle(
  "pageViewer:openSnapshot",
  (_event, rawPayload: unknown): { ok: true; payloadId: string } | { ok: false } => {
    const request = validatePageViewerSnapshotRequest(rawPayload);
    if (!request) return { ok: false };

    const payloadId = randomUUID();
    storePageViewerSnapshot(payloadId, request, { defaultBaseDirectory: activeDocumentDir });
    createPageViewerWindow(payloadId);
    return { ok: true, payloadId };
  },
);

ipcMain.handle(
  "pageViewer:getSnapshot",
  (_event, rawPayloadId: unknown): PageViewerSnapshotPayload | null => {
    const payloadId = validatePageViewerPayloadId(rawPayloadId);
    if (!payloadId) return null;
    return pageViewerSnapshotsByPayloadId.get(payloadId) ?? null;
  },
);

// --- File system IPC handlers (UI Round 2: left pane) ---

ipcMain.handle(
  "dialog:openFolder",
  async (event): Promise<string | null> => {
    const targetWindow = resolveTargetWindow(event);
    const opts: Electron.OpenDialogOptions = { properties: ["openDirectory"] };
    const result = await dialogInitialFolders.showOpen("folder", targetWindow, opts);
    if (result.canceled || result.filePaths.length === 0) return null;
    const selectedPath = result.filePaths[0];
    // SEC-1: track workspace root via realpath (symlink-resolved).
    const realRoot = await realpathExisting(selectedPath);
    if (realRoot) {
      activeWorkspaceRoot = realRoot;
      persistWorkspaceRoot(realRoot);
    }
    return selectedPath;
  },
);

ipcMain.handle(
  "dialog:openPath",
  async (
    event,
  ): Promise<{ kind: "file" | "directory"; path: string } | null> => {
    if (MAIN_E2E_ENABLED && e2eQueuedOpenPathResult) {
      const queued = e2eQueuedOpenPathResult;
      e2eQueuedOpenPathResult = null;
      try {
        if (queued.kind === "file") {
          await trackDocumentPath(queued.path);
        } else {
          const realRoot = await realpathExisting(queued.path);
          if (realRoot) {
            activeWorkspaceRoot = realRoot;
            persistWorkspaceRoot(realRoot);
          }
        }
        return queued;
      } catch {
        return null;
      }
    }
    const targetWindow = resolveTargetWindow(event);
    // 通常 Load は単独ファイル open 専用にする。フォルダを書庫として使う導線は
    // 書庫管理 (library:registerExisting) 側に寄せ、ここでは directory 選択を出さない。
    // 返り値の型 / directory 分岐は後方互換のため残すが、picker は openFile only。
    const opts: Electron.OpenDialogOptions = {
      properties: ["openFile"],
      filters: [
        { name: "Markdown", extensions: ["md", "markdown", "txt"] },
        { name: "All Files", extensions: ["*"] },
      ],
    };
    const result = await dialogInitialFolders.showOpen("document", targetWindow, opts);
    if (result.canceled || result.filePaths.length === 0) return null;
    const selectedPath = result.filePaths[0];
    try {
      const stat = await fs.promises.stat(selectedPath);
      if (stat.isDirectory()) {
        // SEC-1: track workspace root via realpath.
        const realRoot = await realpathExisting(selectedPath);
        if (realRoot) {
          activeWorkspaceRoot = realRoot;
          persistWorkspaceRoot(realRoot);
        }
        return { kind: "directory", path: selectedPath };
      } else {
        // SEC-1: track individual document path via realpath.
        await trackDocumentPath(selectedPath);
        return { kind: "file", path: selectedPath };
      }
    } catch {
      return null;
    }
  },
);

// Read-only: expose the persisted library registry to the renderer so future
// 書庫管理画面 / 切り替え UI can consume it. The renderer cannot mutate the
// registry through this channel — all mutation still flows through the trusted
// folder Load path (`dialog:openFolder` / `dialog:openPath`). The legacy single
// `workspaceRoot` API (`fs:getLastWorkspaceRoot`) is preserved unchanged so the
// existing File Explorer / startup restore path is untouched.
ipcMain.handle(
  "library:getRegistry",
  async (): Promise<LibraryRegistryReadResult> => {
    const raw = readWorkspaceStateRaw();
    return readLibraryRegistryFromPersistedState(raw);
  },
);

// Mutation (registry 内に既に存在する書庫を active に切り替えるだけ): renderer は
// libraryId だけを渡し、rootPath は送らない。main 側で registry から selected root を
// 解決し、dialog 経路と同等に realpath / directory 検証を満たす場合のみ
// workspace-state.json と activeWorkspaceRoot を更新する。書庫の追加 / 新規作成 /
// 登録解除 / 名前変更はこの channel では行わず、`.nyoze` も作らない。
ipcMain.handle(
  "library:setActive",
  async (_event, libraryId: unknown): Promise<LibrarySetActiveResult> => {
    if (typeof libraryId !== "string" || libraryId.length === 0) {
      return { ok: false, error: "unknown-library" };
    }
    const raw = readWorkspaceStateRaw();
    const result = setActiveLibraryById(raw, libraryId, {
      markActiveOpenedAt: new Date().toISOString(),
    });
    if (!result.ok) return { ok: false, error: result.error };

    // selected root を realpath 解決し、存在 + directory を検証する
    // (restorePersistedWorkspaceRoot / dialog:openFolder と同等)。
    const realRoot = await realpathExisting(result.activeRoot);
    if (!realRoot) return { ok: false, error: "not-found" };
    try {
      const stat = await fs.promises.stat(realRoot);
      if (!stat.isDirectory()) return { ok: false, error: "not-found" };
    } catch {
      return { ok: false, error: "not-found" };
    }

    // 永続化: workspaceRoot は registry の stored rootPath (reconcile 整合)、
    // activeWorkspaceRoot は realpath (SEC 境界)。restore と同じ分離。
    try {
      atomicWriteFileSync(workspaceStatePath, JSON.stringify(result.next));
    } catch {
      return { ok: false, error: "write-failed" };
    }
    activeWorkspaceRoot = realRoot;
    return {
      ok: true,
      activeRoot: realRoot,
      activeLibraryId: result.activeLibraryId,
    };
  },
);

// Mutation (既存フォルダを書庫として登録): renderer は引数なしで呼び、folder picker は
// main 側 dialog で開く (renderer から rootPath を渡さない)。選択フォルダを realpath +
// directory 検証し、registry へ追加 (duplicate は既存を active 化) して active 書庫にする。
// `dialog:openFolder` / `dialog:openPath` の Load 挙動は変えず、`.nyoze` も作らない。
ipcMain.handle(
  "library:registerExisting",
  async (event): Promise<LibraryRegisterExistingResult> => {
    // folder picker を main 側で開く (Load の dialog:openFolder とは別 handler)。
    const targetWindow = resolveTargetWindow(event);
    const opts: Electron.OpenDialogOptions = { properties: ["openDirectory"] };
    const dialogResult = await dialogInitialFolders.showOpen("folder", targetWindow, opts);
    if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
      return { ok: false, error: "canceled" };
    }
    const selectedPath = dialogResult.filePaths[0];

    // 選択フォルダを realpath 解決 + directory 検証する (dialog:openFolder と同等)。
    const realRoot = await realpathExisting(selectedPath);
    if (!realRoot) return { ok: false, error: "not-found" };
    try {
      const stat = await fs.promises.stat(realRoot);
      if (!stat.isDirectory()) return { ok: false, error: "not-found" };
    } catch {
      return { ok: false, error: "not-found" };
    }

    const raw = readWorkspaceStateRaw();
    const result = registerExistingLibrary(raw, realRoot, {
      markActiveOpenedAt: new Date().toISOString(),
    });
    if (!result.ok) {
      // invalid-root は dialog 経由では起きないが、安全側で not-found へ寄せる。
      return {
        ok: false,
        error: result.error === "limit-reached" ? "limit-reached" : "not-found",
      };
    }

    try {
      atomicWriteFileSync(workspaceStatePath, JSON.stringify(result.next));
    } catch {
      return { ok: false, error: "write-failed" };
    }
    activeWorkspaceRoot = realRoot;
    return {
      ok: true,
      activeRoot: realRoot,
      activeLibraryId: result.activeLibraryId,
      added: result.added,
    };
  },
);

// Mutation (書庫名の変更): renderer は `{ libraryId, name }` だけを渡し、rootPath は
// 送らない。main 側で workspace-state.json を読み、libraryId 一致 entry の name だけ
// 更新して保存する。active 書庫かどうかに関係なく name のみ変更し、workspaceRoot /
// activeWorkspaceRoot / File Explorer dir は変えない。`.nyoze` も作らない。
ipcMain.handle(
  "library:rename",
  async (
    _event,
    payload: unknown,
  ): Promise<LibraryRenameResult> => {
    const libraryId =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).libraryId
        : undefined;
    const name =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).name
        : undefined;
    const raw = readWorkspaceStateRaw();
    const result = renameLibraryById(raw, libraryId, name);
    if (!result.ok) return { ok: false, error: result.error };
    try {
      atomicWriteFileSync(workspaceStatePath, JSON.stringify(result.next));
    } catch {
      return { ok: false, error: "write-failed" };
    }
    // name のみの変更。activeWorkspaceRoot / workspaceRoot は更新しない。
    return { ok: true };
  },
);

// Mutation (書庫の登録解除): renderer は libraryId だけを渡し、rootPath は送らない。
// registry から外すだけで、対象フォルダ / Markdown / Project / `.nyoze` は削除しない。
// active 書庫を解除した場合は次 / 前の行を新 active にし、realpath + directory 検証後に
// workspaceRoot / activeWorkspaceRoot を更新する。非 active 解除では activeWorkspaceRoot は触らない。
// 最後の 1 件は `last-library` で拒否する。
ipcMain.handle(
  "library:unregister",
  async (_event, libraryId: unknown): Promise<LibraryUnregisterResult> => {
    if (typeof libraryId !== "string" || libraryId.length === 0) {
      return { ok: false, error: "unknown-library" };
    }
    const raw = readWorkspaceStateRaw();
    const result = unregisterLibraryById(raw, libraryId);
    if (!result.ok) return { ok: false, error: result.error };

    let activeRootForRenderer: string | null = null
    if (result.activeChanged && result.activeRoot) {
      const realRoot = await realpathExisting(result.activeRoot);
      if (!realRoot) return { ok: false, error: "not-found" };
      try {
        const stat = await fs.promises.stat(realRoot);
        if (!stat.isDirectory()) return { ok: false, error: "not-found" };
      } catch {
        return { ok: false, error: "not-found" };
      }
      try {
        atomicWriteFileSync(workspaceStatePath, JSON.stringify(result.next));
      } catch {
        return { ok: false, error: "write-failed" };
      }
      activeWorkspaceRoot = realRoot;
      activeRootForRenderer = realRoot;
    } else {
      try {
        atomicWriteFileSync(workspaceStatePath, JSON.stringify(result.next));
      } catch {
        return { ok: false, error: "write-failed" };
      }
    }

    return {
      ok: true,
      activeRoot: activeRootForRenderer,
      activeLibraryId: result.activeLibraryId,
      activeChanged: result.activeChanged,
    };
  },
);

// Read-only reveal: renderer は libraryId だけを渡し、rootPath は送らない。main 側で
// workspace-state.json の registry から rootPath を解決し、realpath + directory 検証後に
// OS file manager で開く。state / workspaceRoot / activeWorkspaceRoot は変更しない。
ipcMain.handle(
  "library:reveal",
  async (_event, libraryId: unknown): Promise<LibraryRevealResult> => {
    if (typeof libraryId !== "string" || libraryId.length === 0) {
      return { ok: false, error: "unknown-library" };
    }
    const raw = readWorkspaceStateRaw();
    const result = resolveLibraryRootById(raw, libraryId);
    if (!result.ok) return { ok: false, error: result.error };

    const realRoot = await realpathExisting(result.rootPath);
    if (!realRoot) return { ok: false, error: "not-found" };
    try {
      const stat = await fs.promises.stat(realRoot);
      if (!stat.isDirectory()) return { ok: false, error: "not-found" };
    } catch {
      return { ok: false, error: "not-found" };
    }

    const opened = await openTrustedDirectoryInFileManager(realRoot);
    if (!opened) return { ok: false, error: "reveal-failed" };
    return { ok: true };
  },
);

// Mutation (新規書庫作成): parent 選択は `library:pickCreateParent`、作成は `library:createNew(name)`
// のみ。renderer から parent / 完成 rootPath は渡さない。main 側で parent dialog・mkdir・
// registry 登録・active 化を行う。`.nyoze` は作らない。
ipcMain.handle(
  "library:pickCreateParent",
  async (event): Promise<LibraryPickCreateParentResult> => {
    const raw = readWorkspaceStateRaw();
    if (isLibraryRegistryAtLimit(raw)) {
      return { ok: false, error: "limit-reached" };
    }
    const targetWindow = resolveTargetWindow(event);
    const opts: Electron.OpenDialogOptions = {
      properties: ["openDirectory", "createDirectory"],
      title: currentUiLabel("library.pickCreateParentTitle"),
    };
    const dialogResult = await dialogInitialFolders.showOpen("folder", targetWindow, opts, { selectionIsContainer: true });
    if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
      return { ok: false, error: "canceled" };
    }
    const selectedPath = dialogResult.filePaths[0];
    const realParent = await realpathExisting(selectedPath);
    if (!realParent) return { ok: false, error: "not-found" };
    try {
      const stat = await fs.promises.stat(realParent);
      if (!stat.isDirectory()) return { ok: false, error: "not-found" };
    } catch {
      return { ok: false, error: "not-found" };
    }
    pendingLibraryCreateParentPath = realParent;
    return { ok: true };
  },
);

ipcMain.handle("library:clearCreateParent", async (): Promise<{ ok: true }> => {
  pendingLibraryCreateParentPath = null;
  return { ok: true };
});

ipcMain.handle(
  "library:createNew",
  async (_event, name: unknown): Promise<LibraryCreateNewResult> => {
    const validated = validateLibraryFolderName(name);
    if (!validated.ok) return { ok: false, error: "invalid-name" };

    if (!pendingLibraryCreateParentPath) {
      return { ok: false, error: "no-parent" };
    }

    const raw = readWorkspaceStateRaw();
    if (isLibraryRegistryAtLimit(raw)) {
      return { ok: false, error: "limit-reached" };
    }

    const realParent = await realpathExisting(pendingLibraryCreateParentPath);
    if (!realParent) return { ok: false, error: "create-failed" };
    try {
      const parentStat = await fs.promises.stat(realParent);
      if (!parentStat.isDirectory()) return { ok: false, error: "create-failed" };
    } catch {
      return { ok: false, error: "create-failed" };
    }

    const targetPath = path.join(realParent, validated.trimmed);
    try {
      await fs.promises.stat(targetPath);
      return { ok: false, error: "already-exists" };
    } catch (error: unknown) {
      const code =
        error && typeof error === "object" && "code" in error
          ? (error as { code?: string }).code
          : undefined;
      if (code !== "ENOENT") {
        return { ok: false, error: "create-failed" };
      }
    }

    try {
      await fs.promises.mkdir(targetPath);
    } catch {
      return { ok: false, error: "create-failed" };
    }

    const realRoot = await realpathExisting(targetPath);
    if (!realRoot) {
      return { ok: false, error: "create-failed" };
    }
    try {
      const stat = await fs.promises.stat(realRoot);
      if (!stat.isDirectory()) return { ok: false, error: "create-failed" };
    } catch {
      return { ok: false, error: "create-failed" };
    }

    const result = registerNewLibraryEntry(raw, realRoot, validated.trimmed, {
      markActiveOpenedAt: new Date().toISOString(),
    });
    if (!result.ok) {
      return {
        ok: false,
        error:
          result.error === "limit-reached"
            ? "limit-reached"
            : result.error === "invalid-name"
              ? "invalid-name"
              : "create-failed",
      };
    }

    try {
      atomicWriteFileSync(workspaceStatePath, JSON.stringify(result.next));
    } catch {
      return { ok: false, error: "write-failed" };
    }
    activeWorkspaceRoot = realRoot;
    pendingLibraryCreateParentPath = null;
    return {
      ok: true,
      activeRoot: realRoot,
      activeLibraryId: result.activeLibraryId,
    };
  },
);

// Renderer asks main for the last trusted workspace root (main-side trust only).
// The path was persisted by main when the user opened a folder via OS dialog.
// Renderer never supplies a path — this prevents SEC-1 boundary bypass.
ipcMain.handle(
  "fs:getLastWorkspaceRoot",
  async (): Promise<string | null> => {
    if (activeWorkspaceRoot) return activeWorkspaceRoot;
    const restored = await restorePersistedWorkspaceRoot();
    if (restored) {
      activeWorkspaceRoot = restored;
      return restored;
    }
    return null;
  },
);

// --- Task 3A-2: project / notes IPC (UI 配線は Task 3A-3) ---
// renderer 申告パスは projectIpc.ts 側で realpath + document 境界検査される。
// projectRoot は renderer から受け取らず、main 側で filePath から解決する。
const projectIpcBoundary: ProjectIpcBoundary = {
  getWorkspaceRoot: () => activeWorkspaceRoot,
  isAllowedDocumentPath: (realPath) => allowedDocumentPaths.has(realPath) ||
    collectOpenDocumentPins(pinnedOpenDocumentPathsByWindow).has(realPath),
};

ipcMain.handle("project:resolveForFile", (_event, filePath: unknown) =>
  resolveProjectForFileIpc(projectIpcBoundary, filePath),
);

ipcMain.handle("project:resolveProjectBooks", (_event, filePath: unknown) =>
  resolveProjectBooksIpc(projectIpcBoundary, filePath),
);

ipcMain.handle("project:resolvePanelContext", (_event, request: unknown) =>
  resolvePanelContextIpc(projectIpcBoundary, request),
);

ipcMain.handle("project:resolveBookFullOutline", (_event, filePath: unknown) =>
  resolveBookFullOutlineIpc(projectIpcBoundary, filePath),
);

ipcMain.handle("project:resolveChapterNeighbors", (_event, filePath: unknown) =>
  resolveChapterNeighborsIpc(projectIpcBoundary, filePath),
);

ipcMain.handle("project:resolveBookExportTarget", (_event, filePath: unknown) =>
  resolveBookExportTargetIpc(projectIpcBoundary, filePath),
);

ipcMain.handle(
  "pageViewer:openBook",
  async (_event, rawFilePath: unknown, rawRequest: unknown): Promise<BookPageViewerIpcResult> => {
    const request = parseBookPageViewerRequest(rawRequest);
    if (!request) {
      return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidViewerRequest") };
    }

    const prepared = await runBookPageViewerOperation(projectIpcBoundary, rawFilePath, request);
    if (prepared.kind !== "ok") return prepared;

    const snapshot = validatePageViewerSnapshotRequest(prepared.snapshot);
    if (!snapshot) {
      return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidViewerSnapshot") };
    }

    const payloadId = randomUUID();
    storePageViewerSnapshot(payloadId, snapshot, {
      chapterBaseDirectories: prepared.chapterImageBaseDirectories,
    });
    createPageViewerWindow(payloadId);
    return {
      kind: "opened",
      payloadId,
      chapterLoadWarnings: prepared.chapterLoadWarnings,
    };
  },
);

ipcMain.handle("project:detectProjectRoots", (_event, dirPaths: unknown) =>
  detectProjectRootsIpc(projectIpcBoundary, dirPaths),
);

ipcMain.handle("project:listProjects", (_event, filter: unknown) =>
  listProjectsIpc(projectIpcBoundary, filter),
);

ipcMain.handle("project:detectFileRoles", (_event, filePaths: unknown) =>
  detectFileRolesIpc(projectIpcBoundary, filePaths),
);

ipcMain.handle("project:create", (_event, folderPath: unknown, options: unknown) =>
  createProjectIpc(projectIpcBoundary, folderPath, options),
);

ipcMain.handle("project:readNotes", (_event, filePath: unknown) =>
  readNotesIpc(projectIpcBoundary, filePath),
);

ipcMain.handle("project:resolveMissingFileNotes", (_event, filePath: unknown) =>
  resolveMissingFileNotesIpc(projectIpcBoundary, filePath),
);

ipcMain.handle("project:writeNotes", (_event, filePath: unknown, store: unknown) =>
  writeNotesIpc(projectIpcBoundary, filePath, store),
);
// STICKY-NOTE-DISCARD-CONSISTENCY1: 明示的な破棄時の provisional note cleanup。
// project root は renderer 申告値ではなく document path から main が再解決する。
ipcMain.handle(
  "project:discardProvisionalNotes",
  (_event, filePath: unknown, request: unknown) =>
    discardProvisionalNotesIpc(projectIpcBoundary, filePath, request),
);
// STICKY-NOTE-LIFECYCLE1: 保存の後に、追跡中の付箋の status を本文の anchor の有無へ合わせる
// （project 単位 notes lock の中で read → 再証明 → write）。
ipcMain.handle(
  "project:reconcileTrackedNotes",
  (_event, filePath: unknown, request: unknown) =>
    reconcileTrackedNotesIpc(projectIpcBoundary, filePath, request),
);
ipcMain.handle("project:updateTitle", (_event, filePath: unknown, title: unknown) =>
  updateProjectTitleIpc(projectIpcBoundary, filePath, title),
);
ipcMain.handle("project:unregister", (_event, filePath: unknown) =>
  unregisterProjectIpc(projectIpcBoundary, filePath),
);
ipcMain.handle("project:updateBookManifestV3", (_event, filePath: unknown, operation: unknown) =>
  updateBookManifestV3Ipc(projectIpcBoundary, filePath, operation),
);
// File Explorer 単一ファイル rename / move の統合 transfer。物理移動と books.json v3 / 付箋データの
// 追従を main 側で整合更新する。renderer は source / destination / kind / overwrite だけを渡す。
ipcMain.handle("project:transferExplorerEntry", (_event, request: unknown) =>
  runExplorerTransferOperation(projectIpcBoundary, request, { createBackupBeforeOverwrite }),
);
// フォルダ rename / move 前の安全ガード。配下に v3 登録済み path / 非 deleted 付箋があれば blocked。
ipcMain.handle("project:checkFolderTransferGuard", (_event, folderPath: unknown) =>
  checkExplorerFolderTransferGuard(projectIpcBoundary, folderPath),
);

ipcMain.handle("project:resolveUnregisteredFilesV3", (_event, filePathOrAnchor: unknown) =>
  resolveUnregisteredFilesV3Ipc(projectIpcBoundary, filePathOrAnchor),
);

type DirEntry = { name: string; isDirectory: boolean };
type FileStatEntry = { ctimeMs: number; mtimeMs: number; size: number };
type E2eDocumentFixtureEntry = {
  content: string;
  savedStat: SavedFileStat;
};

ipcMain.handle(
  "fs:listDir",
  async (_event, dirPath: unknown): Promise<DirEntry[]> => {
    // SEC-2: validate IPC argument.
    const validPath = validatePathArg(dirPath);
    if (!validPath) return [];
    // SEC-1: workspace must be established; path must be within it.
    const checkedPath = await checkWorkspacePath(validPath);
    if (!checkedPath) return [];
    try {
      const entries = await fs.promises.readdir(checkedPath, {
        withFileTypes: true,
      });
      return entries
        .filter((e) => !e.name.startsWith("."))
        .map((e) => ({ name: e.name, isDirectory: e.isDirectory() }))
        .sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
    } catch {
      return [];
    }
  },
);

ipcMain.handle(
  "fs:readFile",
  async (_event, filePath: unknown): Promise<DocumentReadIpcResult> => {
    // SEC-2: validate IPC argument.
    const validPath = validatePathArg(filePath);
    if (!validPath) {
      return {
        ok: false,
        errorKind: "validation",
        errorMessage: formatDocumentReadErrorMessage("validation"),
      };
    }
    // SEC-1: verify path is within an allowed boundary.
    const checkedPath = await checkDocumentPath(validPath);
    if (!checkedPath) {
      return {
        ok: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("documentRead.outsideWorkspace"),
      };
    }
    return await readDocumentForEditor(checkedPath);
  },
);

ipcMain.handle(
  "fs:openFile",
  async (_event, filePath: unknown): Promise<DocumentReadIpcResult> => {
    // SEC-2: validate IPC argument.
    const validPath = validatePathArg(filePath);
    if (!validPath) {
      return {
        ok: false,
        errorKind: "validation",
        errorMessage: formatDocumentReadErrorMessage("validation"),
      };
    }
    // SEC-1: verify path is within an allowed boundary.
    const checkedPath = await checkDocumentPath(validPath);
    if (!checkedPath) {
      return {
        ok: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("documentRead.outsideWorkspace"),
      };
    }
    return await diagnostics.measureDocOpen(checkedPath, () => readDocumentForEditor(checkedPath));
  },
);

/**
 * E2E 有効判定の唯一の正本を renderer へ同期で渡す。
 *
 * preload は sandbox 実行のため `app.isPackaged` を自分では判定できない。
 * この channel だけが `MAIN_E2E_ENABLED`（= `NYOZE_E2E` かつ非 packaged）を返し、
 * preload は false のとき `nyozeBridge.e2e` を expose しない。結果として
 * packaged build では `window.__NYOZE_E2E__` そのものが構築されず、
 * IME latency probe を含むすべての診断入口が存在しなくなる。
 *
 * 同期 IPC なのは、preload の bridge 構築（= renderer script 実行前）に
 * 判定を確定させる必要があるため。返す値は boolean 1 個だけ。
 */
ipcMain.on("e2e:isEnabled", (event) => {
  event.returnValue = MAIN_E2E_ENABLED;
});

/**
 * E2E-UX1b: 初回 paint 前の theme bootstrap を同期で返す。
 * `MAIN_E2E_ENABLED` が false なら `resolveE2eThemeBootstrap()` が常に `null` を
 * 返すため、packaged / 通常 development では値そのものが存在しない。
 * 返すのは検証済み theme enum 2 つと、3 値そろった `#RRGGBB` の document color
 * だけ。任意 settings も本文も path も載せない。
 */
ipcMain.on("e2e:bootstrapTheme", (event) => {
  event.returnValue = MAIN_E2E_ENABLED ? e2eThemeBootstrap : null;
});

/**
 * PIS-S10-ENTRY1a: 入力の方式のread-onlyな固定値。
 *
 * 返すのは{@link InputStrategyCapability}の値（製品の入口・強制ON・起動時の互換設定）だけで、session操作・本文・path・診断・
 * 任意payloadは載せない。設定はsettings.json側が正本なので、このchannelには現れない。
 */
ipcMain.on(INPUT_STRATEGY_CHANNEL, (event) => {
  event.returnValue = resolveInputStrategyForRenderer();
});
/** EDITOR-RUBY-OVERLAY-P0: 試作のflag。`"hidden" | "float" | null`だけを返す。 */
ipcMain.on(RUBY_OVERLAY_CHANNEL, (event) => {
  event.returnValue = RUBY_OVERLAY_MODE;
});

ipcMain.handle(
  "e2e:readDocumentFixture",
  async (_event, filePath: unknown): Promise<E2eDocumentFixtureEntry | null> => {
    if (!MAIN_E2E_ENABLED) return null;
    const validPath = validatePathArg(filePath);
    if (!validPath) return null;
    try {
      const stat = await fs.promises.stat(validPath);
      if (!stat.isFile()) return null;
      const content = await readUtf8FileWithinLimit(validPath);
      if (content == null) return null;
      await trackDocumentPath(validPath);
      return {
        content,
        savedStat: {
          mtimeMs: stat.mtimeMs,
          size: stat.size,
        },
      };
    } catch {
      return null;
    }
  },
);

/** E2E only: establish trusted workspace root without a dialog (mirrors dialog:openFolder post-path). */
ipcMain.handle(
  "e2e:establishWorkspaceRoot",
  async (_event, dirPath: unknown): Promise<string | null> => {
    if (!MAIN_E2E_ENABLED) return null;
    const validPath = validatePathArg(dirPath);
    if (!validPath) return null;
    const realRoot = await realpathExisting(validPath);
    if (!realRoot) return null;
    try {
      const stat = await fs.promises.stat(realRoot);
      if (!stat.isDirectory()) return null;
    } catch {
      return null;
    }
    activeWorkspaceRoot = realRoot;
    persistWorkspaceRoot(realRoot);
    return realRoot;
  },
);

/** E2E only: register multiple library roots and set the active one (no OS dialogs). */
ipcMain.handle(
  "e2e:establishLibrariesFixture",
  async (
    _event,
    payload: unknown,
  ): Promise<{ ok: true; activeRoot: string } | { ok: false; error: string }> => {
    if (!MAIN_E2E_ENABLED) return { ok: false, error: "e2e-disabled" };
    if (!payload || typeof payload !== "object") {
      return { ok: false, error: "invalid-payload" };
    }
    const { libraryRoots, activeRoot } = payload as {
      libraryRoots?: unknown;
      activeRoot?: unknown;
    };
    if (!Array.isArray(libraryRoots) || libraryRoots.length === 0) {
      return { ok: false, error: "invalid-roots" };
    }
    if (typeof activeRoot !== "string" || activeRoot.length === 0) {
      return { ok: false, error: "invalid-active" };
    }

    const resolvedRoots: string[] = [];
    for (const root of libraryRoots) {
      if (typeof root !== "string" || root.length === 0) {
        return { ok: false, error: "invalid-root" };
      }
      const realRoot = await realpathExisting(root);
      if (!realRoot) return { ok: false, error: "not-found" };
      try {
        const stat = await fs.promises.stat(realRoot);
        if (!stat.isDirectory()) return { ok: false, error: "not-directory" };
      } catch {
        return { ok: false, error: "not-found" };
      }
      resolvedRoots.push(realRoot);
    }

    const activeReal = await realpathExisting(activeRoot);
    if (!activeReal || !resolvedRoots.includes(activeReal)) {
      return { ok: false, error: "active-not-in-roots" };
    }

    let raw = readWorkspaceStateRaw();
    const idByRoot = new Map<string, string>();
    for (const realRoot of resolvedRoots) {
      const result = registerExistingLibrary(raw, realRoot, {
        markActiveOpenedAt: new Date().toISOString(),
      });
      if (!result.ok) return { ok: false, error: result.error };
      try {
        atomicWriteFileSync(workspaceStatePath, JSON.stringify(result.next));
      } catch {
        return { ok: false, error: "write-failed" };
      }
      raw = result.next;
      const entry = result.next.registeredLibraries.find(
        (lib) => lib.rootPath === realRoot,
      );
      if (entry) idByRoot.set(realRoot, entry.id);
    }

    const activeId = idByRoot.get(activeReal);
    if (!activeId) return { ok: false, error: "active-id-missing" };
    const switchResult = setActiveLibraryById(raw, activeId, {
      markActiveOpenedAt: new Date().toISOString(),
    });
    if (!switchResult.ok) return { ok: false, error: switchResult.error };
    try {
      atomicWriteFileSync(workspaceStatePath, JSON.stringify(switchResult.next));
    } catch {
      return { ok: false, error: "write-failed" };
    }
    activeWorkspaceRoot = activeReal;
    return { ok: true, activeRoot: activeReal };
  },
);

/** E2E only: queue the next `dialog:openPath` result (file open without native picker). */
ipcMain.handle(
  "e2e:queueOpenPathResult",
  (
    _event,
    payload: unknown,
  ): { ok: true } | { ok: false; error: string } => {
    if (!MAIN_E2E_ENABLED) return { ok: false, error: "e2e-disabled" };
    if (!payload || typeof payload !== "object") {
      return { ok: false, error: "invalid-payload" };
    }
    const { kind, path: filePath } = payload as { kind?: unknown; path?: unknown };
    if (kind !== "file" && kind !== "directory") {
      return { ok: false, error: "invalid-kind" };
    }
    if (typeof filePath !== "string" || filePath.length === 0) {
      return { ok: false, error: "invalid-path" };
    }
    e2eQueuedOpenPathResult = { kind, path: filePath };
    return { ok: true };
  },
);

/** E2E only: emit the same menu command channel the native File menu uses. */
ipcMain.handle(
  "e2e:dispatchMenuCommand",
  (event, command: unknown): boolean => {
    if (!MAIN_E2E_ENABLED) return false;
    if (typeof command !== "string" || command.length === 0) return false;
    const targetWindow = resolveTargetWindow(event);
    if (!targetWindow) return false;
    sendToRenderer(targetWindow, command);
    return true;
  },
);

ipcMain.handle(
  "fs:pathExists",
  async (_event, filePath: unknown): Promise<boolean> => {
    // SEC-2: validate IPC argument.
    const validPath = validatePathArg(filePath);
    if (!validPath) return false;
    // SEC-1: workspace must be established; path must be within it.
    const checkedPath = await checkWorkspacePath(validPath);
    if (!checkedPath) return false;
    try {
      await fs.promises.access(checkedPath, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  },
);

ipcMain.handle(
  "fs:getFileStat",
  async (_event, filePath: unknown): Promise<FileStatEntry | null> => {
    // SEC-2: validate IPC argument.
    const validPath = validatePathArg(filePath);
    if (!validPath) return null;
    // SEC-1: path must resolve to an allowed document boundary (same as readFile).
    const checkedPath = await checkDocumentPath(validPath);
    if (!checkedPath) return null;
    try {
      const stat = await fs.promises.stat(checkedPath);
      if (!stat.isFile()) return null;
      return {
        ctimeMs: stat.ctimeMs,
        mtimeMs: stat.mtimeMs,
        size: stat.size,
      };
    } catch {
      return null;
    }
  },
);

ipcMain.handle(
  "fs:copyFile",
  async (
    _event,
    sourcePath: unknown,
    destinationPath: unknown,
    overwrite: unknown,
  ): Promise<boolean> => {
    // SEC-2: validate IPC arguments.
    const validSource = validatePathArg(sourcePath);
    const validDest = validatePathArg(destinationPath);
    const validOverwrite = validateBooleanArg(overwrite);
    if (!validSource || !validDest || validOverwrite === null) return false;
    // SEC-1: both paths must be within the active workspace.
    const checkedSource = await checkWorkspacePath(validSource);
    const checkedDest = await checkWorkspacePath(validDest);
    if (!checkedSource || !checkedDest) return false;
    if (isSameFilePath(checkedSource, checkedDest)) return true;
    return await copyFileWithOverwriteBackup(
      checkedSource,
      checkedDest,
      validOverwrite,
      { createBackupBeforeOverwrite },
    );
  },
);

ipcMain.handle(
  "fs:moveFile",
  async (
    _event,
    sourcePath: unknown,
    destinationPath: unknown,
    overwrite: unknown,
  ): Promise<boolean> => {
    // SEC-2: validate IPC arguments.
    const validSource = validatePathArg(sourcePath);
    const validDest = validatePathArg(destinationPath);
    const validOverwrite = validateBooleanArg(overwrite);
    if (!validSource || !validDest || validOverwrite === null) return false;
    // SEC-1: both paths must be within the active workspace.
    const checkedSource = await checkWorkspacePath(validSource);
    const checkedDest = await checkWorkspacePath(validDest);
    if (!checkedSource || !checkedDest) return false;
    if (isSameFilePath(checkedSource, checkedDest)) return true;
    return await moveFileWithOverwriteRollback(
      checkedSource,
      checkedDest,
      validOverwrite,
      { createBackupBeforeOverwrite },
    );
  },
);

ipcMain.handle(
  "fs:writeFile",
  async (
    _event,
    filePath: unknown,
    content: unknown,
    options: unknown,
  ): Promise<WriteFileIpcResult> => {
    // SEC-2: validate IPC arguments.
    const validPath = validatePathArg(filePath);
    const validContent = validateContentArg(content);
    const validOptions = validateWriteFileOptionsArg(options);
    if (!validPath || validContent === null)
      return {
        saved: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("saveError.invalidTarget"),
      };
    if (!validOptions)
      return {
        saved: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("saveError.invalidOptions"),
      };
    // SEC-1: path must resolve to an allowed document boundary.
    const checkedPath = await checkDocumentPath(validPath);
    if (!checkedPath)
      return {
        saved: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("saveError.outsideWorkspace"),
      };

    const currentStat = await readSavedFileStatForConflictCheck(checkedPath);
    const conflictKind = detectExternalEditConflict(
      validOptions.expectedStat,
      currentStat,
    );
    diagnostics.recordDocSaveConflict(checkedPath, Boolean(conflictKind) && !validOptions.allowConflictOverwrite, validOptions.automatic);
    if (conflictKind && !validOptions.allowConflictOverwrite) {
      return { saved: false, conflictKind };
    }

    // SEC-9: backup failure must not block save; track separately.
    let backupWarning: string | undefined;
    try {
      // DOCUMENT-AUTOSAVE1: 省略（手動の保存）は毎回。`'spaced'` は最も新しいバックアップから 10 分たった時だけ。
      await backupBeforeOverwrite(validOptions.backup, {
        backupDirPath: getBackupDirectoryPathForFile(checkedPath),
        isBackupFileName: (name) => getBackupTimestampFromFileName(name) !== null,
        create: () => createBackupBeforeOverwrite(checkedPath),
      });
    } catch (error) {
      backupWarning =
        `pre-save backup failed: ${error instanceof Error ? error.message : String(error)}`;
      console.warn("[Nyoze]", backupWarning);
    }

    // SEC-9: atomic save — temp → fsync → rename.
    const docSaveRecord = diagnostics.beginDocSave(checkedPath, validContent, false, validOptions.automatic);
    try {
      await atomicWriteFile(checkedPath, validContent);
      docSaveRecord.finish();
      return { saved: true, backupWarning };
    } catch (error) {
      docSaveRecord.finish(error);
      const { errorKind, errorMessage } = classifySaveError(error);
      return { saved: false, backupWarning, errorKind, errorMessage };
    }
  },
);

ipcMain.handle(
  "fs:createFile",
  async (
    _event,
    parentDir: unknown,
    name: unknown,
    content: unknown = "",
  ): Promise<boolean> => {
    // SEC-2: validate IPC arguments.
    const validParent = validatePathArg(parentDir);
    const validName = validateNameArg(name);
    const validContent = validateContentArg(content);
    if (!validParent || !validName || validContent === null) return false;
    // SEC-1: parent directory must be within the active workspace.
    const checkedParent = await checkWorkspacePath(validParent);
    if (!checkedParent) return false;
    try {
      const parentStat = await fs.promises.stat(checkedParent);
      if (!parentStat.isDirectory()) return false;
      const targetPath = path.join(checkedParent, validName);
      await fs.promises.writeFile(targetPath, validContent, {
        encoding: "utf-8",
        flag: "wx",
      });
      return true;
    } catch {
      return false;
    }
  },
);

ipcMain.handle(
  "fs:createDir",
  async (_event, parentDir: unknown, name: unknown): Promise<boolean> => {
    // SEC-2: validate IPC arguments.
    const validParent = validatePathArg(parentDir);
    const validName = validateNameArg(name);
    if (!validParent || !validName) return false;
    // SEC-1: parent directory must be within the active workspace.
    const checkedParent = await checkWorkspacePath(validParent);
    if (!checkedParent) return false;
    try {
      const parentStat = await fs.promises.stat(checkedParent);
      if (!parentStat.isDirectory()) return false;
      const targetPath = path.join(checkedParent, validName);
      await fs.promises.mkdir(targetPath);
      return true;
    } catch {
      return false;
    }
  },
);

ipcMain.handle(
  "fs:renamePath",
  async (_event, sourcePath: unknown, newName: unknown): Promise<boolean> => {
    // SEC-2: validate IPC arguments.
    const validSource = validatePathArg(sourcePath);
    const validName = validateNameArg(newName);
    if (!validSource || !validName) return false;
    return await renameWorkspaceEntry(checkWorkspacePath, validSource, validName);
  },
);

ipcMain.handle(
  "fs:revealInFileManager",
  async (_event, targetPath: unknown): Promise<boolean> => {
    // SEC-2: validate IPC argument.
    const validPath = validatePathArg(targetPath);
    if (!validPath) return false;
    // SEC-1: workspace must be established; path must be within it.
    const checkedPath = await checkWorkspacePath(validPath);
    if (!checkedPath) return false;
    shell.showItemInFolder(checkedPath);
    return true;
  },
);

ipcMain.handle(
  "fs:trashItem",
  async (_event, targetPath: unknown): Promise<boolean> => {
    const validPath = validatePathArg(targetPath);
    if (!validPath) return false;
    const checkedPath = await checkWorkspacePath(validPath);
    if (!checkedPath) return false;
    try {
      await shell.trashItem(checkedPath);
      return true;
    } catch {
      return false;
    }
  },
);

ipcMain.handle('fileExplorer:confirmDelete', createFileExplorerDeleteConfirmation({
  platform: process.platform,
  uiLanguageMode: () => currentMenuUiLanguageMode,
  fromWebContents: (sender) => BrowserWindow.fromWebContents(sender),
  showMessageBox: (parent, options) => dialog.showMessageBox(parent, options),
}));

ipcMain.handle(
  "shell:openExternal",
  async (_event, url: unknown): Promise<boolean> => {
    // SEC-2: only https:// URLs are permitted from the renderer.
    const validUrl = validateExternalUrl(url);
    if (!validUrl) return false;
    try {
      await shell.openExternal(validUrl);
      return true;
    } catch {
      return false;
    }
  },
);

ipcMain.handle(
  "dialog:saveAs",
  async (
    event,
    payload: unknown,
  ): Promise<SaveAsResult> => {
    // SEC-2: validate payload shape and content size.
    if (payload === null || typeof payload !== "object" || Array.isArray(payload))
      return {
        saved: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("saveError.invalidRequest"),
      };
    const payloadObj = payload as Record<string, unknown>;
    const validContent = validateContentArg(payloadObj.content);
    if (validContent === null)
      return {
        saved: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("saveError.invalidContent"),
      };
    // defaultPath is optional; validate only if present.
    const rawDefault = payloadObj.defaultPath;
    const validDefault =
      rawDefault === undefined ? undefined : validatePathArg(rawDefault);
    if (rawDefault !== undefined && !validDefault)
      return {
        saved: false,
        errorKind: "validation",
        errorMessage: currentUiMessage("saveError.invalidDefaultPath"),
      };

    const targetWindow = resolveTargetWindow(event);
    const opts: Electron.SaveDialogOptions = {
      defaultPath: validDefault ?? undefined,
      filters: [
        { name: "Markdown", extensions: ["md", "markdown", "txt"] },
        { name: "All Files", extensions: ["*"] },
      ],
    };
    const dialogResult = await dialogInitialFolders.showSave("document", targetWindow, opts);
    if (dialogResult.canceled || !dialogResult.filePath)
      return { saved: false, errorKind: "canceled" };

    // SEC-9: backup failure must not block save; track separately.
    let backupWarning: string | undefined;
    try {
      await createBackupBeforeOverwrite(dialogResult.filePath);
    } catch (error) {
      backupWarning =
        `pre-save backup failed: ${error instanceof Error ? error.message : String(error)}`;
      console.warn("[Nyoze]", backupWarning);
    }

    // SEC-9: atomic save — temp → fsync → rename.
    const docSaveRecord = diagnostics.beginDocSave(dialogResult.filePath, validContent, true);
    try {
      await atomicWriteFile(dialogResult.filePath, validContent);
      docSaveRecord.finish();
      // SEC-1: register the saved path so subsequent writeFile calls are allowed.
      await trackDocumentPath(dialogResult.filePath);
      return { saved: true, filePath: dialogResult.filePath, backupWarning };
    } catch (error) {
      docSaveRecord.finish(error);
      const { errorKind, errorMessage } = classifySaveError(error);
      return { saved: false, backupWarning, errorKind, errorMessage };
    }
  },
);

// EXPORT-OPEN-FILE1: 書き出したファイルの「開く」「フォルダで表示」。main が覚えている、書き出し済みのパスだけを受ける。
const exportedFiles = createExportedFiles({
  openPath: (filePath) => shell.openPath(filePath),
  showItemInFolder: (filePath) => shell.showItemInFolder(filePath),
});
ipcMain.handle("fs:actOnExportedFile", async (event, raw: unknown) =>
  isEditorMainFrame(event) ? exportedFiles.act(raw) : "failed");

async function handleSingleDocumentTextExport(
  event: Electron.IpcMainInvokeEvent,
  format: SingleDocumentTextFormat,
  payload: unknown,
) {
  return exportedFiles.remember(await runSingleDocumentTextExportOperation(isEditorMainFrame(event), format, payload, {
    createBackupBeforeOverwrite,
    showSaveDialog: (opts) => {
      const targetWindow = resolveTargetWindow(event);
      return dialogInitialFolders.showSave("export", targetWindow, opts);
    },
  }));
}

ipcMain.handle("dialog:exportAozoraText", (event, payload: unknown) =>
  handleSingleDocumentTextExport(event, "aozora", payload));
ipcMain.handle("dialog:exportLeMEMarkdown", (event, payload: unknown) =>
  handleSingleDocumentTextExport(event, "leme", payload));
ipcMain.handle("dialog:exportDendenMarkdown", (event, payload: unknown) =>
  handleSingleDocumentTextExport(event, "denden", payload));

// PUBLICATION-EXPORT-PV-4c: 編集の窓からの Web Book の書き出しの受け口（`dialog:exportWebBook`）は消した。Web Book は
// プレビューの窓の「出力」だけ（`exportPreviewMain.ts` が同じ本体 `runWebBookDocumentExportOperation` を呼ぶ）。

/**
 * PUBLICATION-EXPORT-PV-4a: Web Book の書き出しの deps を、保存の dialog の親（`targetWindow`）から作る（S7a の handler の中身を、
 * 動きを変えずに分けた。プレビューの窓の Web Book のタブの「出力」も使う）。
 */
function createWebBookExportDepsFor(targetWindow: InstanceType<typeof BrowserWindow> | null): WebBookDocumentExportOperationDeps {
  return {
    createBackupBeforeOverwrite,
    showSaveDialog: async (opts) => {
      const dialogResult = await dialogInitialFolders.showSave("export", targetWindow, opts);
      return { canceled: dialogResult.canceled, filePath: dialogResult.filePath };
    },
    showOpenDialog: async (opts) => {
      const dialogResult = await dialogInitialFolders.showOpen("export", targetWindow, opts);
      return { canceled: dialogResult.canceled, filePaths: dialogResult.filePaths };
    },
    writeHtmlExportFile,
    classifySaveError,
  };
}

// PUBLICATION-EXPORT-PV-4c: 編集の窓からの EPUB・PDF の書き出しの受け口（`dialog:exportDocumentPublication`・
// `dialog:chooseEpubCover`・`export:cancel`、`dialog:exportBook` の `epub`・`pdf`）は消した。EPUB・PDF はプレビューの窓の
// 「出力」だけ（`exportPreviewMain.ts` が同じ本体を、下の `createEpubExportDepsFor`・`createPdfExportDepsFor` の deps で呼ぶ）。

/**
 * PUBLICATION-EXPORT-PV-1b: EPUB・PDF の deps を、保存の dialog の親（`targetWindow`）と表紙の枠の窓の id から作る
 * （`createEpubExportDeps` の中身を、動きを変えずに分けた。PDF のプレビューの窓の「書き出す…」も使う）。
 */
function createEpubExportDepsFor(targetWindow: InstanceType<typeof BrowserWindow> | null, windowId: number): EpubExportDeps {
  return {
    createBackupBeforeOverwrite,
    showSaveDialog: async (opts) => {
      const dialogResult = await dialogInitialFolders.showSave("export", targetWindow, opts);
      return { canceled: dialogResult.canceled, filePath: dialogResult.filePath };
    },
    resolveCover: (token) => epubCoverStore.resolve(windowId, token),
  };
}

/** editor の window の main frame から来た要求か（ページビューアの window・subframe を受けない）。 */
function isEditorMainFrame(event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent): boolean {
  return dirtyStateByWebContentsId.has(event.sender.id) && event.senderFrame === event.sender.mainFrame;
}

ipcMain.handle("manuscriptCount:document", (event, request: unknown) =>
  isEditorMainFrame(event) ? runDocumentManuscriptCount(request) : { kind: "validation-failed" });
ipcMain.handle("manuscriptCount:book", (event, filePath: unknown, request: unknown) =>
  isEditorMainFrame(event) ? runBookManuscriptCount(projectIpcBoundary, filePath, request) : { kind: "validation-failed" });

/**
 * PUBLICATION-EXPORT-PV-1b: PDF の deps を、保存の dialog の親（`targetWindow`）と job の持ち主（`owner`。進み具合の
 * 送り先・キャンセルを受ける相手）から作る（`createPdfExportDeps` の中身を、動きを変えずに分けた）。
 */
function createPdfExportDepsFor(targetWindow: InstanceType<typeof BrowserWindow> | null, owner: Electron.WebContents): PdfExportDeps {
  const { createBackupBeforeOverwrite, showSaveDialog } = createEpubExportDepsFor(targetWindow, owner.id);
  return {
    createBackupBeforeOverwrite, showSaveDialog, runner: pdfPrintJobRunner, beginJob: () => publicationExportJobs.begin(owner),
    appVersion: app.getVersion(),
  };
}

// PUBLICATION-EXPORT-PV-1a: PDF のプレビューの窓（窓の UI は専用の preload、中身は専用の session の view）。開く要求は
// 編集の窓の main frame から、操作はプレビューの窓の main frame からだけ受ける（`exportPreviewMain.ts`）。書き出しの
// job・印刷用の session・書き出しの IPC には触れない。
const exportPreviewE2eRecorder: ExportPreviewE2eRecorder | null = MAIN_E2E_ENABLED ? { prepared: [] } : null;
const exportPreview = installExportPreview({
  ipcMain,
  createBrowserWindow: (options) => new BrowserWindow(options),
  createView: (options) => new WebContentsView(options),
  fromPartition: (partition) => session.fromPartition(partition),
  // PV-1d 追記 12: 見えない view の出入りの後に、focus の行き場を確かめる（Windows・Linux では aura の focus と同じ）。
  focusedWebContentsId: () => webContents.getFocusedWebContents()?.id ?? null,
  hostDir: path.join(RENDERER_DIST, "print-host"),
  preloadPath: path.join(__dirname, "exportPreviewPreload.mjs"),
  // PV-1c 追記 1: 上の帯のチップを描く透明な view の preload（`contextBridge` で何も公開しない）。
  tooltipPreloadPath: path.join(__dirname, "exportPreviewTooltipPreload.mjs"),
  windowUrl: buildExportPreviewWindowUrl(),
  isAllowedNavigation: (url) => isAllowedNavigationUrl(url, VITE_DEV_SERVER_URL, buildExportPreviewWindowUrl()),
  presentation: windowPresentationPolicy,
  windowTitle: APP_DISPLAY_NAME,
  isEditorMainFrame,
  boundary: projectIpcBoundary,
  uiLanguageMode: () => currentMenuUiLanguageMode,
  randomUuid: () => randomUUID(),
  platform: process.platform,
  onPrepared: exportPreviewE2eRecorder ? (record) => exportPreviewE2eRecorder.prepared.push(record) : undefined,
  // PV-1b: 読み直しの写し・既定として保存は、開いた編集の窓（`dirtyStateByWebContentsId` に登録した窓）の main frame へ
  // だけ頼む。答えは `exportPreview:editorResponse` で、`isEditorMainFrame` と頼みの id で受ける。
  sendToEditor: (webContentsId, request) => {
    if (!dirtyStateByWebContentsId.has(webContentsId)) return false;
    const target = webContents.fromId(webContentsId);
    if (!target || target.isDestroyed()) return false;
    target.mainFrame.send(EXPORT_PREVIEW_EDITOR_CHANNELS.request, request);
    return true;
  },
  isEditorDirty: (webContentsId) => dirtyStateByWebContentsId.get(webContentsId) === true,
  // PV-1b: 「書き出す…」の deps。保存の dialog の親はプレビューの窓、job の持ち主はプレビューの窓の UI の webContents。
  // PV-4a2: `book` は Book の窓の Web Book のタブの「出力」（Book の書き出しの本体の deps。dialog の親はプレビューの窓）。
  exportedFiles,
  createExportDeps: (window, owner) => ({ epub: createEpubExportDepsFor(window, owner.id), pdf: createPdfExportDepsFor(window, owner), webBook: createWebBookExportDepsFor(window), book: createBookExportDepsFor(window) }),
  cancelExportJob: (senderId, jobId) => publicationExportJobs.cancel(senderId, jobId),
  // PV-CLOSE1: プレビューの窓の `close`（書き出しの持ち主なら、書き出しの確認）。
  interceptWindowClose: (window) => exportCloseGuard.interceptPreviewWindowClose(window),
  // PV-4b: EPUB のタブの表紙。dialog は編集の窓と同じく `dialogInitialFolders` を通し、bytes はプレビューの窓の UI の webContents の
  // id の枠に置く（編集の窓の枠とは別。窓を閉じたら消す）。
  chooseEpubCover: (window, ownerId) => chooseEpubCover(
    {
      showOpenDialog: async (opts) => {
        const dialogResult = await dialogInitialFolders.showOpen("image", window, opts);
        return { canceled: dialogResult.canceled, filePaths: dialogResult.filePaths };
      },
      readFile: readEpubCoverFile,
      basename: (filePath) => path.basename(filePath),
      store: epubCoverStore,
    },
    ownerId,
  ),
  resolveEpubCover: (ownerId, token) => epubCoverStore.resolve(ownerId, token),
  clearEpubCover: (ownerId) => epubCoverStore.clear(ownerId),
});
if (MAIN_E2E_ENABLED && exportPreviewE2eRecorder) {
  installExportPreviewE2eEntry({ ...exportPreview, recorder: exportPreviewE2eRecorder });
}

/**
 * PUBLICATION-EXPORT-PV-CLOSE1: PDF の書き出し中に窓を閉じる・アプリを終了するときの確認（判定・文言・調整は
 * `exportCloseGuard.ts`。main だけで完結し、renderer・preload・IPC には何も足さない）。編集の窓の `close`・プレビューの窓の
 * `close`・`before-quit` の 3 か所から呼ぶ。
 */
const exportCloseGuard = createExportCloseGuard({
  platform: process.platform,
  uiLanguageMode: () => currentMenuUiLanguageMode,
  currentJob: () => publicationExportJobs.current(),
  abortJob: (jobId) => publicationExportJobs.abort(jobId),
  whenJobEnded: (jobId) => publicationExportJobs.whenEnded(jobId),
  quitIntentKind: () => appQuitIntent.kind,
  isForceCloseLatched: (windowId) => forceCloseWindowIds.has(windowId),
  isDirtyDialogOpen: (windowId) => editorRendererLoss.isCloseFlowOpen(windowId),
  editorWindowCount: () => dirtyStateByWebContentsId.size,
  previewWebContentsId: () => exportPreview.controller.windowWebContentsId(),
  windowIdOfWebContents: (webContentsId) => {
    const contents = webContents.fromId(webContentsId);
    if (!contents || contents.isDestroyed()) return null;
    const owner = BrowserWindow.fromWebContents(contents);
    return owner && !owner.isDestroyed() ? owner.id : null;
  },
  otherOpenWindowCount: (windowId) => listAppWindows().filter((other) => other.id !== windowId && !other.isDestroyed()).length,
  isWindowDestroyed: (windowId) => BrowserWindow.fromId(windowId)?.isDestroyed() ?? true,
  revealWindow: (windowId) => {
    const target = BrowserWindow.fromId(windowId);
    // E2E の background mode では OS focus を要求しない（ほかの窓の前面化と同じ規則）。
    if (!target || target.isDestroyed() || !windowPresentationPolicy.allowReuseActivation) return;
    if (target.isMinimized()) target.restore();
    target.show();
    target.focus();
  },
  showMessageBox: (parentWindowId, options) => {
    const parent = BrowserWindow.fromId(parentWindowId);
    if (!parent || parent.isDestroyed()) return Promise.reject(new Error("export close dialog: parent window is gone"));
    return dialog.showMessageBox(parent, options);
  },
  closeWindow: (windowId) => {
    const target = BrowserWindow.fromId(windowId);
    if (target && !target.isDestroyed()) target.close();
  },
  quitApp: () => app.quit(),
  warn: (message) => console.warn("[Nyoze]", message),
});
if (MAIN_E2E_ENABLED) {
  // 試験用の読み取り（確認が開いているか・終了の意図・latch・未保存の確認・今の job）。製品の bridge・preload には載せない。
  (globalThis as unknown as Record<string, unknown>).__nyozeExportCloseGuardE2e = {
    state: () => ({
      prompt: exportCloseGuard.promptState(),
      quitIntent: appQuitIntent.kind,
      forceCloseLatches: [...forceCloseWindowIds],
      dirtyDialogs: editorRendererLoss.openCloseFlowWindowIds(),
      job: publicationExportJobs.current(),
    }),
  };
}

/**
 * 編集の窓が 1 つも残っていなければ、編集の窓に従う窓（PDF のプレビュー・ページビューア）を閉じる（PUBLICATION-EXPORT-PV-1a。
 * 作者の確認で見つかった）。従う窓が残ると、macOS では Dock を押しても編集の窓を作り直さず（`activate` は窓が 1 つも無いとき
 * だけ作る）、Windows では `window-all-closed` が来ずに、編集の窓の無いままアプリが残る。編集の窓は `createWindow` が
 * `dirtyStateByWebContentsId` に登録した窓だけ（閉じた窓は、呼ぶ前に登録から消してある）。
 */
function closeCompanionWindowsWhenNoEditorRemains(): void {
  if (dirtyStateByWebContentsId.size > 0) return;
  exportPreview.controller.close();
  if (pageViewerWindow && !pageViewerWindow.isDestroyed()) pageViewerWindow.close();
}

/** PDF のプレビューの窓の UI の URL（dev と build）。 */
function buildExportPreviewWindowUrl(): string {
  const query = buildExportPreviewWindowQueryString();
  if (VITE_DEV_SERVER_URL) return `${VITE_DEV_SERVER_URL}?${query}`;
  return `${pathToFileURL(path.join(RENDERER_DIST, "index.html")).href}?${query}`;
}

ipcMain.handle(
  "dialog:exportBook",
  async (event, payload: unknown): Promise<BookExportIpcResult> => {
    const parsed = parseBookExportIpcPayload(payload);
    if (!parsed) {
      return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidBookRequest") };
    }

    // PUBLICATION-EXPORT-PV-4c: 編集の窓から受けるのは、テキストの 3 形式だけ（Web Book・EPUB・PDF はプレビューの窓の
    // 「出力」が、同じ本体を直接呼ぶ。入力の検査 `parseBookExportIpcPayload` はプレビューと共有なので変えない）。
    if (!isEditorTextBookExportFormat(parsed.request.format)) {
      return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidBookRequest") };
    }

    return exportedFiles.remember(await runBookExportOperation(
      createBookExportDepsFor(resolveTargetWindow(event)),
      projectIpcBoundary,
      event,
      parsed.filePath,
      parsed.request,
    ));
  },
);

/** PUBLICATION-EXPORT-PV-4c: 編集の窓の `dialog:exportBook` が受ける形式（テキストの 3 形式）。 */
function isEditorTextBookExportFormat(format: BookExportFormat): boolean {
  return format === "leme" || format === "denden" || format === "aozora";
}

/**
 * Book の書き出し（青空文庫・LeME・でんでん・Web Book）の deps。保存の dialog は `dialogInitialFolders` の「書き出し」の種類。
 * PUBLICATION-EXPORT-PV-4a2: プレビューの窓の Book の Web Book のタブの「出力」も、この関数で作る（dialog の親はプレビューの窓）。
 */
function createBookExportDepsFor(targetWindow: InstanceType<typeof BrowserWindow> | null): BookExportOperationDeps {
  return {
    createBackupBeforeOverwrite,
    showSaveDialog: async (opts) => {
      const dialogResult = await dialogInitialFolders.showSave("export", targetWindow, opts);
      return {
        canceled: dialogResult.canceled,
        filePath: dialogResult.filePath,
      };
    },
    showOpenDialog: async (opts) => {
      const dialogResult = await dialogInitialFolders.showOpen("export", targetWindow, opts);
      return { canceled: dialogResult.canceled, filePaths: dialogResult.filePaths };
    },
  };
}

// --- Settings JSON persistence ---

ipcMain.handle(
  "editorSession:restore",
  async (): Promise<EditorSessionRestoreResult> => restoreEditorSession(),
);

ipcMain.handle(
  "editorSession:write",
  async (_event, payload: unknown): Promise<EditorSessionWriteResult> => {
    const requested = sanitizeEditorSessionState(payload, editorSessionPlatform);
    if (!requested) {
      return {
        accepted: false,
        persisted: false,
        revision: editorSessionWriteQueue.latestRevision(),
      };
    }

    const queued = editorSessionWriteQueue.enqueue(requested.revision, async () => {
      const canonical: Array<{ filePath: string; originalIndex: number }> = [];
      const seen = new Set<string>();
      for (let originalIndex = 0; originalIndex < requested.tabs.length; originalIndex += 1) {
        const checkedPath = await checkDocumentPath(requested.tabs[originalIndex]!.filePath);
        if (!checkedPath) continue;
        const key = editorSessionPathKey(checkedPath, editorSessionPlatform);
        if (seen.has(key)) continue;
        seen.add(key);
        canonical.push({ filePath: checkedPath, originalIndex });
      }

      const requestedActiveOriginalIndex = requested.activeFilePath
        ? requested.tabs.findIndex((tab) =>
            isSameEditorSessionPath(
              tab.filePath,
              requested.activeFilePath!,
              editorSessionPlatform,
            ),
          )
        : requested.activeIndex;
      const activeIndex = selectRestoredActiveIndex(
        {
          ...requested,
          activeFilePath: null,
          activeIndex: Math.max(0, requestedActiveOriginalIndex),
        },
        canonical,
        editorSessionPlatform,
      );
      const state = {
        version: EDITOR_SESSION_SCHEMA_VERSION,
        revision: requested.revision,
        tabs: canonical.map(({ filePath }) => ({ filePath })),
        activeFilePath: canonical[activeIndex]?.filePath ?? null,
        activeIndex,
      } as const;
      try {
        await atomicWriteFile(editorSessionStatePath, serializeEditorSessionState(state));
        return true;
      } catch {
        return false;
      }
    });

    try {
      const result = await queued;
      return {
        accepted: result.accepted,
        persisted: result.value === true,
        revision: requested.revision,
      };
    } catch {
      return {
        accepted: true,
        persisted: false,
        revision: requested.revision,
      };
    }
  },
);

async function readSettingsJson(): Promise<Record<string, unknown> | null> {
  try {
    // SEC-6: check file size before reading to prevent OOM on huge files.
    const stat = await fs.promises.stat(settingsJsonPath);
    if (stat.size > MAX_SETTINGS_FILE_SIZE) {
      console.warn(
        "[Nyoze] SEC-6: settings.json exceeds size limit",
        `(${stat.size} bytes), falling back to defaults`,
      );
      return null;
    }
    const raw = await fs.promises.readFile(settingsJsonPath, "utf-8");
    const parsed = JSON.parse(raw);
    // SEC-6: sanitize every field — unknown keys stripped, invalid values → default.
    return sanitizeSettingsJson(parsed);
  } catch {
    return null;
  }
}

async function isProdDevToolsEnabledByDebugSetting(): Promise<boolean> {
  if (app.isPackaged) return false;
  const settings = await readSettingsJson();
  if (!settings || typeof settings !== "object") return false;
  const debug = settings.debug;
  if (!debug || typeof debug !== "object") return false;
  return (debug as Record<string, unknown>).allowProdDevTools === true;
}

function configureMacApplicationPresentation(): void {
  if (process.platform !== "darwin") return;

  if (app.dock && fs.existsSync(APP_ICON_PNG_PATH)) {
    app.dock.setIcon(APP_ICON_PNG_PATH);
  }
}

ipcMain.handle(
  "settings:read",
  async (): Promise<Record<string, unknown> | null> => {
    return settingsJsonStore.read();
  },
);

/** 検査を通った設定の全体を書き、書けた設定を main の側（診断・メニュー）へ渡す。 */
async function persistSettingsJson(sanitized: SettingsJson | null): Promise<boolean> {
  if (!sanitized) return false;
  // SETTINGS-WRITE-ATOMIC1: 一時ファイル経由で書き（途中で落ちても壊れない）、書き込みを重ねず、待ちの間に来た依頼は
  // 最新の 1 つだけを書く。メニューは言語が変わった時だけ作り直す（メニューの中身は言語と main の状態だけで決まる）。
  const written = await diagnostics.measureSettingsWrite(sanitized, async () => await settingsJsonWriter.write(JSON.stringify(sanitized, null, 2)));
  if (!written) return false;
  settingsJsonStore.markWritten(sanitized);
  diagnostics.applySettings(sanitized);
  editMarksMenu.applySetting(sanitized.editMarksVisible);
  const menuUiLanguageMode = resolveEffectiveUiLanguageMode(sanitized.uiLanguageMode);
  if (menuUiLanguageMode !== currentMenuUiLanguageMode) rebuildApplicationMenu(menuUiLanguageMode);
  return true;
}

ipcMain.handle("settings:write", async (_event, data: unknown): Promise<boolean> => persistSettingsJson(settingsJsonStore.replace(data)));

// SETTINGS-PATCH1: 窓は、変えた項目だけを送る。最新の全体は main が持つ（`settingsJsonStore.ts`）。
ipcMain.handle("settings:patch", async (_event, data: unknown): Promise<boolean> => persistSettingsJson(await settingsJsonStore.patch(data)));

ipcMain.handle(
  "app:checkForUpdate",
  async (): Promise<{
    ok: boolean;
    hasUpdate: boolean;
    latestVersion: string | null;
    releaseUrl: string | null;
  }> => {
    try {
      const response = await net.fetch(UPDATE_CHECK_URL);
      if (!response.ok) {
        return {
          ok: false,
          hasUpdate: false,
          latestVersion: null,
          releaseUrl: null,
        };
      }
      const payload = (await response.json()) as {
        version?: unknown;
        releaseUrl?: unknown;
      };
      const latestVersion =
        typeof payload.version === "string" ? payload.version.trim() : null;
      const releaseUrl =
        typeof payload.releaseUrl === "string"
          ? validateUpdateReleaseUrl(payload.releaseUrl.trim())
          : null;
      if (!latestVersion) {
        return {
          ok: false,
          hasUpdate: false,
          latestVersion: null,
          releaseUrl,
        };
      }
      return {
        ok: true,
        hasUpdate: hasAvailableUpdate(app.getVersion(), latestVersion),
        latestVersion,
        releaseUrl,
      };
    } catch {
      return {
        ok: false,
        hasUpdate: false,
        latestVersion: null,
        releaseUrl: null,
      };
    }
  },
);

// --- System Font Enumeration ---

ipcMain.handle(
  "fonts:getSystemFonts",
  async (): Promise<string[]> => {
    try {
      const { execFile } = await import("node:child_process");
      const { promisify } = await import("node:util");
      const execFileAsync = promisify(execFile);
      const LARGE_BUFFER = 64 * 1024 * 1024;

      if (process.platform === "darwin") {
        // system_profiler output can be large on macOS, so increase maxBuffer.
        const { stdout } = await execFileAsync(
          "system_profiler",
          ["SPFontsDataType", "-json"],
          { maxBuffer: LARGE_BUFFER },
        );
        const data = JSON.parse(stdout);
        const fonts: string[] = [];
        const items = data?.SPFontsDataType;
        if (Array.isArray(items)) {
          for (const item of items) {
            const typefaces = Array.isArray(item?.typefaces)
              ? item.typefaces
              : [];
            for (const face of typefaces) {
              const family = face?.family;
              if (typeof family === "string" && family.trim()) {
                fonts.push(family.trim());
              }
            }
          }
        }
        return [...new Set(fonts)].sort((a, b) => a.localeCompare(b));
      }

      if (process.platform === "win32") {
        const { stdout } = await execFileAsync("powershell", [
          "-NoProfile",
          "-Command",
          "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); [System.Reflection.Assembly]::LoadWithPartialName('System.Drawing') | Out-Null; (New-Object System.Drawing.Text.InstalledFontCollection).Families | Select-Object -ExpandProperty Name | ConvertTo-Json -Compress",
        ], { maxBuffer: LARGE_BUFFER });

        const trimmed = stdout.trim();
        let fonts: string[] = [];
        if (trimmed) {
          try {
            const parsed = JSON.parse(trimmed) as unknown;
            if (Array.isArray(parsed)) {
              fonts = parsed.filter((v): v is string => typeof v === "string");
            } else if (typeof parsed === "string") {
              fonts = [parsed];
            }
          } catch {
            // Fallback for unexpected output shape.
            fonts = trimmed
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean);
          }
        }

        return [...new Set(fonts)].sort((a, b) => a.localeCompare(b));
      }

      // Linux: fc-list
      const { stdout } = await execFileAsync("fc-list", [
        "--format=%{family[0]}\\n",
      ]);
      const fonts = stdout
        .split(/\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      return [...new Set(fonts)].sort((a, b) => a.localeCompare(b));
    } catch {
      return [];
    }
  },
);

// --- Application Menu ---

const isMacPlatform = process.platform === "darwin";

function sendToRenderer(
  baseWindow: Electron.BaseWindow | undefined,
  channel: string,
): void {
  if (!baseWindow) return;
  const bw = baseWindow as InstanceType<typeof BrowserWindow>;
  if (typeof bw.webContents?.send === "function") {
    bw.webContents.send(channel);
  }
}

/**
 * P2-G1b follow-up: Page Viewer は App を mount せず onMenuCommand も購読しない。
 * focused が viewer のときは renderer channel ではなく webContents の native edit へ委譲する。
 */
function isPageViewerFocusedWindow(
  focusedWindow: Electron.BaseWindow | undefined,
): boolean {
  return Boolean(
    focusedWindow &&
      pageViewerWindow &&
      !pageViewerWindow.isDestroyed() &&
      focusedWindow === pageViewerWindow,
  );
}

function runPageViewerNativeEdit(
  focusedWindow: Electron.BaseWindow | undefined,
  op: "undo" | "redo" | "selectAll",
): void {
  const bw = focusedWindow as InstanceType<typeof BrowserWindow> | undefined;
  const wc = bw?.webContents;
  if (!wc || wc.isDestroyed()) return;
  if (op === "undo") wc.undo();
  else if (op === "redo") wc.redo();
  else wc.selectAll();
}

function sendEditMenuCommandOrPageViewerNative(
  focusedWindow: Electron.BaseWindow | undefined,
  channel: "menu:edit-undo" | "menu:edit-redo" | "menu:edit-select-all",
): void {
  if (!focusedWindow) return;
  if (isPageViewerFocusedWindow(focusedWindow)) {
    const op =
      channel === "menu:edit-undo"
        ? "undo"
        : channel === "menu:edit-redo"
          ? "redo"
          : "selectAll";
    runPageViewerNativeEdit(focusedWindow, op);
    return;
  }
  sendToRenderer(focusedWindow, channel);
}

function withEllipsis(label: string): string {
  return `${label}…`;
}

function buildAppMenuTemplate(
  uiLanguageMode: UiLanguageMode = "mixed",
): Electron.MenuItemConstructorOptions[] {
  const t = (
    key: Parameters<typeof getUiText>[1],
  ): string => getUiText(uiLanguageMode, key);
  const fileSubmenu: Electron.MenuItemConstructorOptions[] = [
    {
      label: t("common.newDocument"),
      accelerator: "CmdOrCtrl+N",
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:new-document");
      },
    },
    {
      // 単独ファイル open。フォルダを書庫にする導線は下の「書庫を管理」へ寄せる。
      label: withEllipsis(t("common.openFile")),
      accelerator: "CmdOrCtrl+O",
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:open");
      },
    },
    { type: "separator" },
    {
      label: t("common.save"),
      accelerator: "CmdOrCtrl+S",
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:save");
      },
    },
    {
      label: withEllipsis(t("common.saveAs")),
      accelerator: "CmdOrCtrl+Shift+S",
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:save-as");
      },
    },
    { type: "separator" },
    {
      // 軽量ページビューア: active document の Markdown snapshot を独立
      // BrowserWindow で読み取り専用表示する（メインエディタ編集への live sync なし）。
      label: withEllipsis(t("menu.pageViewer")),
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:page-viewer");
      },
    },
    {
      id: "book-page-viewer",
      label: withEllipsis(t("menu.bookPageViewer")),
      enabled: bookExportMenuAvailable,
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:book-page-viewer");
      },
    },
    {
      label: t("menu.export"),
      // PUBLICATION-EXPORT-PV-4c: 形は `exportMenuTemplate.ts`（純粋な module）が決める。
      submenu: buildExportSubmenu({
        t,
        withEllipsis,
        bookAvailable: bookExportMenuAvailable,
        send: (focusedWindow, command) => sendToRenderer(focusedWindow, command),
      }),
    },
    {
      label: t("menu.openBackupFolder"),
      click: (_item, focusedWindow) => {
        void userDataFolders.open("backups", backupsRootPath, focusedWindow);
      },
    },
    {
      id: "open-recovery-folder",
      label: t("menu.openRecoveryFolder"),
      click: () => { void recoveryMain.openFolder(); },
    },
    {
      id: "open-file-backup",
      label: t("menu.openFileBackupFolder"),
      enabled: activeDocumentFilePath !== null,
      click: (_item, focusedWindow) => {
        void openFileBackupFolder(focusedWindow);
      },
    },
    { type: "separator" },
    {
      // 書庫管理画面: 登録済み書庫の一覧 / active 切り替え / 登録 / 作成 /
      // 名前変更 / 登録解除 / OS file manager 表示を行う。
      // toolbar の Load 近くではなく File メニュー側に置き、気軽な folder open に
      // 見えないようにする。
      label: withEllipsis(t("library.menuOpen")),
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:manage-libraries");
      },
    },
  ];

  if (!isMacPlatform) {
    fileSubmenu.push(
      { type: "separator" },
      { label: t("common.quit"), role: "quit" },
    );
  }

  const template: Electron.MenuItemConstructorOptions[] = [];

  if (isMacPlatform) {
    template.push({
      label: APP_DISPLAY_NAME,
      submenu: [
        { label: `${t("common.about")} ${APP_DISPLAY_NAME}`, role: "about" },
        { type: "separator" },
        { label: t("common.services"), role: "services" },
        { type: "separator" },
        { label: `${t("common.hide")} ${APP_DISPLAY_NAME}`, role: "hide" },
        { label: t("common.hideOthers"), role: "hideOthers" },
        { label: t("common.showAll"), role: "unhide" },
        { type: "separator" },
        { label: `${t("common.quit")} ${APP_DISPLAY_NAME}`, role: "quit" },
      ],
    });
  }

  template.push(
    {
      label: t("menu.file"),
      submenu: fileSubmenu,
    },
    {
      label: t("menu.edit"),
      submenu: [
        // P2-G1b: Undo / Redo / Select All だけ native role を外し、renderer routing へ送る。
        // role と click を併記しない（Electron では role 指定時に click が無視される）。
        // Copy / Cut / Paste は既存 role のまま（Source Mode / Paragraph Plain / native input
        // の意味論を実測せず一括置換しない）。
        {
          id: "edit-undo",
          label: t("common.undo"),
          accelerator: "CmdOrCtrl+Z",
          click: (_item, focusedWindow) => {
            sendEditMenuCommandOrPageViewerNative(focusedWindow, "menu:edit-undo");
          },
        },
        {
          id: "edit-redo",
          label: t("common.redo"),
          accelerator: "CmdOrCtrl+Shift+Z",
          click: (_item, focusedWindow) => {
            sendEditMenuCommandOrPageViewerNative(focusedWindow, "menu:edit-redo");
          },
        },
        { type: "separator" },
        { label: t("common.cut"), role: "cut" },
        { label: t("common.copy"), role: "copy" },
        { label: t("common.paste"), role: "paste" },
        {
          id: "edit-select-all",
          label: t("common.selectAll"),
          accelerator: "CmdOrCtrl+A",
          click: (_item, focusedWindow) => {
            sendEditMenuCommandOrPageViewerNative(
              focusedWindow,
              "menu:edit-select-all",
            );
          },
        },
        { type: "separator" },
        {
          label: t("menu.addLineEndSpaces"),
          click: (_item, focusedWindow) => {
            sendToRenderer(focusedWindow, "menu:add-line-end-spaces");
          },
        },
        {
          label: t("menu.removeLineEndSpaces"),
          click: (_item, focusedWindow) => {
            sendToRenderer(focusedWindow, "menu:remove-line-end-spaces");
          },
        },
      ],
    },
    {
      label: t("menu.view"),
      submenu: [
        {
          label: withEllipsis(t("menu.viewSettings")),
          click: (_item, focusedWindow) => {
            sendToRenderer(focusedWindow, "menu:view-settings");
          },
        },
        {
          label: withEllipsis(t("menu.manuscriptCount")),
          click: (_item, focusedWindow) => {
            sendToRenderer(focusedWindow, "menu:manuscript-count");
          },
        },
        { type: "separator" },
        editMarksMenu.item(t("menu.showEditMarks")),
        { type: "separator" },
        { label: t("menu.resetZoom"), role: "resetZoom" },
        { label: t("menu.zoomIn"), role: "zoomIn" },
        { label: t("menu.zoomOut"), role: "zoomOut" },
        { type: "separator" },
        { label: t("menu.toggleFullscreen"), role: "togglefullscreen" },
      ],
    },
  );

  if (isMacPlatform) {
    template.push({
      label: t("menu.window"),
      submenu: [
        { label: t("common.minimize"), role: "minimize" },
        { label: t("common.zoom"), role: "zoom" },
        { type: "separator" },
        { label: t("menu.bringAllToFront"), role: "front" },
      ],
    });
  } else {
    template.push({
      label: t("menu.window"),
      submenu: [
        { label: t("common.minimize"), role: "minimize" },
        // 「閉じる」(role: close, Ctrl+W) は置かない。Ctrl+W はタブではなくウインドウ
        // （Nyozeは1ウインドウなのでアプリ）を閉じるが、タブを閉じる操作と誤解されやすい
        // （APP-WINDOWS-CTRL-W1）。閉じる操作は × ボタン / Alt+F4 / 終了に残す。
      ],
    });
  }

  const helpSubmenu: Electron.MenuItemConstructorOptions[] = [
    {
      label: t("help.openManual"),
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:open-manual");
      },
    },
    {
      label: t("help.shortcutsReference"),
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:show-shortcuts");
      },
    },
    { type: "separator" },
    {
      label: t("displaySettings.support.reportBug"),
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:bug-report");
      },
    },
    {
      label: t("displaySettings.support.sendFeedback"),
      click: (_item, focusedWindow) => {
        sendToRenderer(focusedWindow, "menu:feedback");
      },
    },
    { type: "separator" },
    {
      // PUBLICATION-EXPORT-S5b: ライセンスの本文のフォルダを開く（path は main が決める。renderer から受けない）。
      id: "help-licenses",
      label: t("help.licenses"),
      click: () => {
        void shell.openPath(resolveLicenseFolder({ isPackaged: app.isPackaged, resourcesPath: process.resourcesPath, appRoot: process.env.APP_ROOT ?? "" }));
      },
    },
    {
      // DIAG-LOG1: 診断情報のフォルダーを開く（path は main が決める）。
      id: "help-diagnostics-folder",
      label: t("help.openDiagnosticsFolder"),
      click: () => {
        void diagnostics.openFolder();
      },
    },
  ];

  if (!isMacPlatform) {
    helpSubmenu.push(
      { type: "separator" },
      {
        label: `${t("common.about")} ${APP_DISPLAY_NAME}`,
        click: (_item, focusedWindow) => {
          const aboutWin = focusedWindow ?? win;
          if (!aboutWin || aboutWin.isDestroyed()) return;
          dialog.showMessageBox(aboutWin, {
            type: "info",
            title: `About ${APP_DISPLAY_NAME}`,
            message: APP_DISPLAY_NAME,
            detail: `Version ${app.getVersion()}\n${APP_DESCRIPTION}\n${APP_COPYRIGHT}\n${buildAboutLicenseLines(uiLanguageMode)}`,
          });
        },
      },
    );
  }

  template.push({
    label: t("menu.help"),
    submenu: helpSubmenu,
  });

  return template;
}

function resolveSystemDefaultUiLanguageMode(): UiLanguageMode {
  const preferredLanguages =
    typeof app.getPreferredSystemLanguages === "function"
      ? app.getPreferredSystemLanguages()
      : typeof app.getLocale === "function"
        ? [app.getLocale()]
        : null;
  return resolveDefaultUiLanguageMode(preferredLanguages);
}

let currentMenuUiLanguageMode: UiLanguageMode = resolveSystemDefaultUiLanguageMode();
// main が作る知らせ・エラーの文（`currentUiMessage`）も、メニューと同じ言語にする（SMALL-FIXES3）。
setCurrentUiLanguageMode(currentMenuUiLanguageMode);

function resolveEffectiveUiLanguageMode(value: unknown): UiLanguageMode {
  return normalizeUiLanguageMode(value) ?? resolveSystemDefaultUiLanguageMode();
}

/** 「このアプリについて」のライセンスの 2 行（ライセンス名と、本文の場所）。 */
function buildAboutLicenseLines(uiLanguageMode: UiLanguageMode): string {
  return `${getUiText(uiLanguageMode, "help.aboutLicenseName")}\n${getUiText(uiLanguageMode, "help.aboutLicenses")}`;
}

/** macOS の標準の「このアプリについて」。ライセンスの行は表示の言語で変わるので、メニューを作り直すたびに設定し直す。 */
function applyMacAboutPanelOptions(uiLanguageMode: UiLanguageMode): void {
  if (process.platform !== "darwin") return;
  app.setAboutPanelOptions({
    applicationName: APP_DISPLAY_NAME,
    applicationVersion: app.getVersion(),
    // SMALL-FIXES1: `credits` の欄は、ほかの行より大きい文字で出る。著作権の行に続けて、同じ小さい文字で出す。
    copyright: `${APP_COPYRIGHT}\n${buildAboutLicenseLines(uiLanguageMode)}`,
    credits: "",
  });
}

/** EDIT-MARKS1: 全部のタブで共通の表示なので、手前の窓がページビューアなどでも、編集の窓へ送る。 */
const editMarksMenu = createEditMarksMenu({
  getApplicationMenu: () => Menu.getApplicationMenu(),
  requestToggle: () => sendToRenderer(win ?? undefined, "menu:toggle-edit-marks"),
});

function rebuildApplicationMenu(uiLanguageMode: UiLanguageMode): void {
  diagnostics.measureMenuRebuild(() => {
    currentMenuUiLanguageMode = uiLanguageMode;
    setCurrentUiLanguageMode(uiLanguageMode);
    applyMacAboutPanelOptions(uiLanguageMode);
    const appMenu = Menu.buildFromTemplate(buildAppMenuTemplate(uiLanguageMode));
    Menu.setApplicationMenu(appMenu);
  });
}

async function loadMenuUiLanguageModeFromSettings(): Promise<UiLanguageMode> {
  const settings = await readSettingsJson();
  editMarksMenu.applySetting(settings?.editMarksVisible);
  return resolveEffectiveUiLanguageMode(settings?.uiLanguageMode);
}

ipcMain.handle("menu:openAppMenu", (event, uiLanguageMode: unknown) => {
  const targetWindow = resolveTargetWindow(event);
  if (!targetWindow || targetWindow.isDestroyed()) return;
  const menu = Menu.buildFromTemplate(
    buildAppMenuTemplate(
      normalizeUiLanguageMode(uiLanguageMode) ?? currentMenuUiLanguageMode,
    ),
  );
  menu.popup({ window: targetWindow });
});

// Single-instance lock: if another Nyoze process is already running, bring it
// to the front and exit this new process. This runs before whenReady() so the
// second process never creates a window.
// STORE-DATA-LOCATION1: Store 版で先に取れなかった起動は、ここで取り直せても終える（場所を切り替えていないため）。
if (storeUserData?.lockDenied || !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // DIAG-LOG1: 錠を取った後にだけ、動いている印と記録を始める（錠を取れなかった 2 つ目の起動は、印に触らない）。
  diagnostics.start();
  app.on("second-instance", () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
}

// APP-MAC-DIRTY-QUIT-CONTINUATION1: 明示 app quit（Cmd+Q / メニュー「終了」/
// `app.quit()`）だけがここを通る。macOS の赤い close button は通らない。
// dirty guard が close を `preventDefault()` すると Electron は quit sequence を
// 中止するので、その attempt の intent をここで覚えておき、保存成功 / 明示破棄の
// あとにだけ `app.quit()` を再開する。
app.on("before-quit", (event) => {
  // PUBLICATION-EXPORT-PV-CLOSE1: PDF の書き出し中の終了は、窓を 1 つも閉じる前に書き出しの確認を出す。止めたときは
  // `quit-requested` を dispatch しない（`will-quit` が来ないので、dispatch すると古い終了の意図が残る）。確認が開いている
  // 間の終了も、止めて何もしない。「止めて終了」の後は、job が終わってから `app.quit()` が新しい試みとしてここを通る。
  if (exportCloseGuard.interceptBeforeQuit()) {
    event.preventDefault();
    return;
  }
  dispatchAppQuitIntent({
    type: "quit-requested",
    attemptId: appQuitAttemptSeq++,
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
    win = null;
  }
});

app.on("activate", () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (listAppWindows().length === 0) {
    createWindow();
  }
});

app.whenReady().then(async () => {
  configureMacApplicationPresentation();

  // Restore trusted workspace root from main-side state file (if any).
  // This runs before the renderer loads, so activeWorkspaceRoot is available
  // when the first listDir / createFile IPC arrives.
  const restoredRoot = await restorePersistedWorkspaceRoot();
  if (restoredRoot) activeWorkspaceRoot = restoredRoot;
  // Always reconcile the library registry against the trusted workspaceRoot:
  // backfills legacy state files AND repairs broken activeLibraryId, duplicate
  // rootPath, over-limit, or invalid entries on already-migrated state.
  // Idempotent — does not change the restored workspaceRoot above.
  reconcilePersistedLibraryRegistry();

  // --- SEC-5: nyoze-img:// protocol for safe local image serving ---
  // The renderer constructs nyoze-img://img?src=... URLs (no dir — main tracks it).
  // activeDocumentDir is set via IPC before each document load, so main never trusts
  // a renderer-supplied dir parameter (prevents arbitrary-directory image reads).
  protocol.handle("nyoze-img", async (request) => {
    try {
      const url = new URL(request.url);
      const src = url.searchParams.get("src");
      let baseDirectory: string | null = null;
      if (url.hostname === "img") {
        // Existing editor path: use only the main-tracked active document dir.
        baseDirectory = activeDocumentDir ?? null;
      } else if (url.hostname === "viewer") {
        // Page Viewer path: opaque scope/base capability resolves only through
        // the main-side snapshot store. The renderer never supplies a path.
        baseDirectory = resolvePageViewerImageBaseDirectory(
          url.searchParams.get("scope"),
          url.searchParams.get("base"),
        );
      }
      const resolved = await resolveImageProtocolPath(src, baseDirectory);
      if (!resolved) {
        return new Response("Forbidden", { status: 403 });
      }
      const stat = await fs.promises.stat(resolved);
      if (!stat.isFile()) {
        return new Response("Forbidden", { status: 403 });
      }
      if (stat.size > MAX_IMAGE_FILE_BYTES) {
        return new Response("Payload Too Large", { status: 413 });
      }
      // Serve the file via Electron's net module
      return net.fetch(pathToFileURL(resolved).href);
    } catch {
      return new Response("Internal Error", { status: 500 });
    }
  });

  // --- SEC-3 + SEC-4: Content Security Policy (defense-in-depth) ---
  // Blocks inline scripts, eval, and plugin content even if raw HTML somehow
  // reaches the DOM. In dev mode, Vite HMR needs inline scripts + ws:.
  const isDev = Boolean(VITE_DEV_SERVER_URL);
  const cspDirectives = [
    "default-src 'self'",
    isDev
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: nyoze-img:",
    "font-src 'self'",
    isDev
      ? "connect-src 'self' ws:"
      : "connect-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
  ].join("; ");

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [cspDirectives],
      },
    });
  });

  const initialMenuUiLanguageMode = await loadMenuUiLanguageModeFromSettings();
  rebuildApplicationMenu(initialMenuUiLanguageMode);

  createWindow();
  // STORE-DATA-LOCATION1: Store 版のバックアップの引き継ぎ。窓の読み込みが終わってから、1 件ずつ（残っているときだけ）。
  if (storeUserData) win?.webContents.once("did-finish-load", () => { void storeUserData.carryBackups(); });

  // Register global shortcuts for DevTools in development, or when explicitly
  // enabled in settings.json debug flag.
  const allowProdDevTools = await isProdDevToolsEnabledByDebugSetting();
  if (VITE_DEV_SERVER_URL || allowProdDevTools) {
    const toggleDevTools = () => {
      if (win && !win.isDestroyed()) {
        win.webContents.toggleDevTools();
      }
    };
    globalShortcut.register("CmdOrCtrl+Option+I", toggleDevTools);
    globalShortcut.register("CmdOrCtrl+Shift+I", toggleDevTools);
    globalShortcut.register("F12", toggleDevTools);
  }
});

app.on("will-quit", () => {
  // APP-WINDOW-BOUNDS-RESTORE1: window を閉じずに quit へ入る経路の保険。
  // 失敗しても quit を止めない（helper 内で握りつぶす）。
  persistMainWindowState();
  editorRendererLoss.forgetAllRequests();
  // APP-MAC-DIRTY-QUIT-CONTINUATION1: quit が確定したので intent を残さない。
  dispatchAppQuitIntent({ type: "quit-settled" });
  globalShortcut.unregisterAll();
});
