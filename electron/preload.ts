import { contextBridge, ipcRenderer } from 'electron'
import type { SingleDocumentTextExportPayload, SingleDocumentTextExportResult } from './singleDocumentTextExportPayload'
import type { SingleDocumentAozoraOptions, SingleDocumentMarkdownTextOptions } from '../src/editor-core/export/singleDocumentTextExport'
import {
  INPUT_STRATEGY_CHANNEL,
  INPUT_STRATEGY_NONE,
  normalizeInputStrategyCapability,
  type InputStrategyCapability,
} from './inputStrategyGate'
import { RUBY_OVERLAY_CHANNEL } from './rubyOverlayGate'
import type { UiLanguageMode } from '../src/settings/types'
import type { NyozeNotesStore } from '../src/project/noteStore'
import type { ProvisionalNoteCleanupRequest } from '../src/project/provisionalNoteCleanup'
import type { TrackedNoteReconciliationRequest } from '../src/project/noteLifecycleTracking'
import type {
  PageViewerSnapshotPayload,
  PageViewerSnapshotRequest,
} from '../src/ui/page-viewer/pageViewerTypes'
import type {
  ProjectResolveResult,
  ProjectCreateResult,
  ProjectReadNotesResult,
  ProjectWriteNotesResult,
  ProjectDiscardProvisionalNotesResult,
  ProjectReconcileTrackedNotesResult,
  ProjectMissingFileNotesResult,
  BookFullOutlineResult,
  ChapterNeighborsResult,
  BookExportTargetResult,
  ProjectBooksResult,
  FileRoleEntry,
  ProjectUpdateTitleResult,
  ProjectUnregisterResult,
  BookManifestV3UpdateOperation,
  UpdateBookManifestV3Result,
  ProjectListResult,
  ProjectPanelContextIpcRequest,
  ProjectPanelContextResult,
} from '../src/project/projectIpcTypes'

/**
 * E2E 有効判定は main の `MAIN_E2E_ENABLED`（`NYOZE_E2E` かつ **非 packaged**）だけを正本にする。
 *
 * preload は sandbox 実行のため `app.isPackaged` を自分で判定できず、`process.env` は
 * 起動時のコピーしか見えない。環境変数だけを guard にすると packaged build でも
 * `NYOZE_E2E=1` を立てるだけで renderer 完結の診断入口（IME latency probe 等）が
 * 有効になってしまうため、main へ同期問い合わせした結果を必須条件にする。
 *
 * main 側でも packaged 時に `process.env.NYOZE_E2E` を落としているので二重防御になる。
 */
function resolveMainE2eEnabled(): boolean {
  if (process.env.NYOZE_E2E !== '1') return false
  try {
    return ipcRenderer.sendSync('e2e:isEnabled') === true
  } catch {
    // 応答が取れない場合は安全側で無効。
    return false
  }
}

/**
 * E2E-UX1b: main が検証した theme enum だけを同期で受け取る。
 * 失敗時・非 E2E 時は `null`（renderer 側は何もしない）。
 */
function readE2eBootstrapTheme(): {
  uiTheme: string
  documentTheme: string
  docColor: { pageColor: string; textColor: string; headingColor: string } | null
} | null {
  try {
    const value = ipcRenderer.sendSync('e2e:bootstrapTheme') as
      | {
          uiTheme?: unknown
          documentTheme?: unknown
          docColor?: {
            pageColor?: unknown
            textColor?: unknown
            headingColor?: unknown
          } | null
        }
      | null
      | undefined
    if (!value) return null
    if (typeof value.uiTheme !== 'string') return null
    if (typeof value.documentTheme !== 'string') return null
    const raw = value.docColor
    // main が検証済みだが、preload でも 3 値そろっているときだけ通す。
    const docColor =
      raw &&
      typeof raw.pageColor === 'string' &&
      typeof raw.textColor === 'string' &&
      typeof raw.headingColor === 'string'
        ? {
            pageColor: raw.pageColor,
            textColor: raw.textColor,
            headingColor: raw.headingColor,
          }
        : null
    return {
      uiTheme: value.uiTheme,
      documentTheme: value.documentTheme,
      docColor,
    }
  } catch {
    return null
  }
}

/**
 * PIS-S10-ENTRY1a: 入力の方式のread-onlyな固定値。
 *
 * preloadはsandbox実行で`app.isPackaged`もplatformの区分も判定できないため、
 * **mainの同期IPCだけを正本**にする。rendererへ渡すのは形を確かめたcapabilityと起動時の互換設定だけで、
 * session操作・本文・path・診断・任意payloadは載せない。起動時の互換設定はmainがsettings.jsonを同期で読み、renderer生成前に確定する。
 * 強制ONは、mainの値に加えて、このprocessのenvも確かめる（mainは効かない指定のenvを落とす）。
 */
function resolveInputStrategy(): InputStrategyCapability {
  try {
    const capability = normalizeInputStrategyCapability(ipcRenderer.sendSync(INPUT_STRATEGY_CHANNEL))
    if (capability.forced && process.env.NYOZE_INPUT_SURFACE !== '1') return INPUT_STRATEGY_NONE
    return capability
  } catch {
    // 応答が取れない場合は安全側（製品の入口なし）。
    return INPUT_STRATEGY_NONE
  }
}
const inputStrategy = Object.freeze({ ...resolveInputStrategy() })

/**
 * EDITOR-RUBY-OVERLAY-P1: 製品の既定の表示。mainの同期IPCだけを正本にする（preloadはapp.isPackagedを判定できない）。
 * 無効のときは何も露出しない（`nyozeBridge.rubyOverlay`は`undefined`）。
 */
const rubyOverlayBridge = (() => {
  try {
    const mode = ipcRenderer.sendSync(RUBY_OVERLAY_CHANNEL)
    return mode === 'hidden' ? Object.freeze({ enabled: true as const, rt: 'hidden' as const }) : undefined
  } catch {
    return undefined
  }
})()

const e2eBridge = resolveMainE2eEnabled()
  ? {
      enabled: true as const,
      readDocumentFixture: (filePath: string) =>
        ipcRenderer.invoke('e2e:readDocumentFixture', filePath) as Promise<
          {
            content: string
            savedStat: { mtimeMs: number; size: number } | null
          } | null
        >,
      establishWorkspaceRoot: (dirPath: string) =>
        ipcRenderer.invoke('e2e:establishWorkspaceRoot', dirPath) as Promise<
          string | null
        >,
      establishLibrariesFixture: (payload: {
        libraryRoots: string[]
        activeRoot: string
      }) =>
        ipcRenderer.invoke('e2e:establishLibrariesFixture', payload) as Promise<
          { ok: true; activeRoot: string } | { ok: false; error: string }
        >,
      queueOpenPathResult: (payload: { kind: 'file' | 'directory'; path: string }) =>
        ipcRenderer.invoke('e2e:queueOpenPathResult', payload) as Promise<
          { ok: true } | { ok: false; error: string }
        >,
      dispatchMenuCommand: (command: string) =>
        ipcRenderer.invoke('e2e:dispatchMenuCommand', command) as Promise<boolean>,
      /**
       * E2E-UX1b: 初回 paint 前に renderer が同期で読む theme bootstrap。
       * preload 評価時に一度だけ main へ同期問い合わせし、read-only な値として
       * 公開する（renderer から書き換える口は無い）。E2E gate の内側なので
       * packaged では `e2e` 自体が `undefined`。
       */
      bootstrapTheme: readE2eBootstrapTheme(),
    }
  : undefined

contextBridge.exposeInMainWorld('nyozeBridge', {
  versions: {
    chrome: process.versions.chrome,
    electron: process.versions.electron,
    node: process.versions.node,
  },
  platform: process.platform,
  fileExplorer: process.platform === 'win32' ? {
    confirmDelete: (name: string) => ipcRenderer.invoke('fileExplorer:confirmDelete', name) as Promise<boolean>,
  } : undefined,
  windowControls: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    close: () => ipcRenderer.invoke('window:close'),
  },
  library: {
    // 書庫 registry。getRegistry は read-only payload (registeredLibraries /
    // activeLibraryId / activeLibraryRoot / maxRegisteredLibraries) を返す。
    // mutation は下の専用 API で扱う。renderer は libraryId / name だけを渡し、
    // rootPath / parent path は main 側で registry / dialog / pending state から解決する。
    getRegistry: () =>
      ipcRenderer.invoke(
        'library:getRegistry',
      ) as Promise<import('../src/settings/libraryRegistry').LibraryRegistryReadResult>,
    // 既存登録済み書庫を active に切り替える。renderer は libraryId だけ渡し、
    // rootPath は送らない (main 側で registry から解決する)。
    setActive: (libraryId: string) =>
      ipcRenderer.invoke(
        'library:setActive',
        libraryId,
      ) as Promise<import('../src/settings/libraryRegistry').LibrarySetActiveResult>,
    // 既存フォルダを書庫として登録する。renderer は引数なしで呼び、folder 選択は
    // main 側 dialog で行う (rootPath を送らない)。
    registerExisting: () =>
      ipcRenderer.invoke(
        'library:registerExisting',
      ) as Promise<import('../src/settings/libraryRegistry').LibraryRegisterExistingResult>,
    // 書庫名を変更する。renderer は { libraryId, name } だけを渡し、rootPath は送らない。
    rename: (libraryId: string, name: string) =>
      ipcRenderer.invoke(
        'library:rename',
        { libraryId, name },
      ) as Promise<import('../src/settings/libraryRegistry').LibraryRenameResult>,
    // 書庫の登録解除。renderer は libraryId だけを渡し、rootPath は送らない。
    unregister: (libraryId: string) =>
      ipcRenderer.invoke(
        'library:unregister',
        libraryId,
      ) as Promise<import('../src/settings/libraryRegistry').LibraryUnregisterResult>,
    // 書庫フォルダを OS file manager で表示する。renderer は libraryId だけ渡す。
    reveal: (libraryId: string) =>
      ipcRenderer.invoke(
        'library:reveal',
        libraryId,
      ) as Promise<import('../src/settings/libraryRegistry').LibraryRevealResult>,
    // 新規書庫作成の親フォルダ選択 (path は main 側一時保持。renderer へは返さない)。
    pickCreateParent: () =>
      ipcRenderer.invoke(
        'library:pickCreateParent',
      ) as Promise<import('../src/settings/libraryRegistry').LibraryPickCreateParentResult>,
    // 新規書庫作成の pending parent を破棄する (path は renderer へ返さない)。
    clearCreateParent: () =>
      ipcRenderer.invoke(
        'library:clearCreateParent',
      ) as Promise<{ ok: true }>,
    // 新規書庫を作成する。renderer は name だけ渡す (parent / rootPath は送らない)。
    createNew: (name: string) =>
      ipcRenderer.invoke(
        'library:createNew',
        name,
      ) as Promise<import('../src/settings/libraryRegistry').LibraryCreateNewResult>,
  },
  fs: {
    openFolder: () => ipcRenderer.invoke('dialog:openFolder') as Promise<string | null>,
    getLastWorkspaceRoot: () =>
      ipcRenderer.invoke('fs:getLastWorkspaceRoot') as Promise<string | null>,
    openPath: () =>
      ipcRenderer.invoke('dialog:openPath') as Promise<
        { kind: 'file' | 'directory'; path: string } | null
      >,
    listDir: (dirPath: string) =>
      ipcRenderer.invoke('fs:listDir', dirPath) as Promise<
        { name: string; isDirectory: boolean }[]
      >,
    openFile: (filePath: string) =>
      ipcRenderer.invoke('fs:openFile', filePath) as Promise<
        | { ok: true; content: string; size: number }
        | {
            ok: false
            errorKind:
              | 'validation'
              | 'not-file'
              | 'too-large'
              | 'decode-failed'
              | 'read-failed'
            errorMessage: string
          }
      >,
    readFile: (filePath: string) =>
      ipcRenderer.invoke('fs:readFile', filePath) as Promise<
        | { ok: true; content: string; size: number }
        | {
            ok: false
            errorKind:
              | 'validation'
              | 'not-file'
              | 'too-large'
              | 'decode-failed'
              | 'read-failed'
            errorMessage: string
          }
      >,
    pathExists: (filePath: string) =>
      ipcRenderer.invoke('fs:pathExists', filePath) as Promise<boolean>,
    getFileStat: (filePath: string) =>
      ipcRenderer.invoke('fs:getFileStat', filePath) as Promise<
        { ctimeMs: number; mtimeMs: number; size: number } | null
      >,
    writeFile: (
      filePath: string,
      content: string,
      options?: {
        expectedStat?: { mtimeMs: number; size: number } | null
        allowConflictOverwrite?: boolean
        /** DOCUMENT-AUTOSAVE1: 自動保存だけが渡す（手動の保存は省略 = 毎回バックアップ）。 */
        backup?: 'always' | 'spaced'
        automatic?: boolean
      },
    ) =>
      ipcRenderer.invoke('fs:writeFile', filePath, content, options) as Promise<
        {
          saved: boolean
          backupWarning?: string
          conflictKind?: 'modified' | 'deleted'
        }
      >,
    createFile: (parentDir: string, name: string, content = '') =>
      ipcRenderer.invoke('fs:createFile', parentDir, name, content) as Promise<boolean>,
    createDir: (parentDir: string, name: string) =>
      ipcRenderer.invoke('fs:createDir', parentDir, name) as Promise<boolean>,
    renamePath: (sourcePath: string, newName: string) =>
      ipcRenderer.invoke('fs:renamePath', sourcePath, newName) as Promise<boolean>,
    revealInFileManager: (targetPath: string) =>
      ipcRenderer.invoke('fs:revealInFileManager', targetPath) as Promise<boolean>,
    trashItem: (targetPath: string) =>
      ipcRenderer.invoke('fs:trashItem', targetPath) as Promise<boolean>,
    copyFile: (sourcePath: string, destinationPath: string, overwrite: boolean) =>
      ipcRenderer.invoke(
        'fs:copyFile',
        sourcePath,
        destinationPath,
        overwrite,
      ) as Promise<boolean>,
    moveFile: (sourcePath: string, destinationPath: string, overwrite: boolean) =>
      ipcRenderer.invoke(
        'fs:moveFile',
        sourcePath,
        destinationPath,
        overwrite,
      ) as Promise<boolean>,
    saveAs: (content: string, defaultPath?: string) =>
      ipcRenderer.invoke('dialog:saveAs', { content, defaultPath }) as Promise<{
        saved: boolean
        filePath?: string
        backupWarning?: string
      }>,
    /** EXPORT-OPEN-FILE1: 書き出したファイルを開く・フォルダで表示（main が覚えているパスだけ）。 */
    actOnExportedFile: (request: { action: import('../src/ui/utils/exportedFileKinds').ExportedFileAction; filePath: string }) =>
      ipcRenderer.invoke('fs:actOnExportedFile', request) as Promise<import('../src/ui/utils/exportedFileKinds').ExportedFileActionResult>,
    exportAozoraText: (payload: SingleDocumentTextExportPayload<SingleDocumentAozoraOptions>) =>
      ipcRenderer.invoke('dialog:exportAozoraText', payload) as Promise<SingleDocumentTextExportResult>,
    exportLeMEMarkdown: (payload: SingleDocumentTextExportPayload<SingleDocumentMarkdownTextOptions>) =>
      ipcRenderer.invoke('dialog:exportLeMEMarkdown', payload) as Promise<SingleDocumentTextExportResult>,
    exportDendenMarkdown: (payload: SingleDocumentTextExportPayload<SingleDocumentMarkdownTextOptions>) =>
      ipcRenderer.invoke('dialog:exportDendenMarkdown', payload) as Promise<SingleDocumentTextExportResult>,
    exportBook: (request: {
      filePath: string
      selector: { bookId: string } | { bookName: string }
      /** PUBLICATION-EXPORT-PV-4c: 編集の窓からの Book の書き出しは、テキストの 3 形式だけ（Web Book・EPUB・PDF はプレビューの窓）。 */
      format: 'leme' | 'denden' | 'aozora'
      options?: {
        boundary?: {
          insertPageBreakBetweenChapters?: boolean
          pageBreakEnabled?: boolean
        }
        export?: {
          autoTcy?: boolean
          tcyMaxDigits?: number
          tcyNumbersOnly?: boolean
          headingAlignment?: boolean
          pageBreakBeforeHeading?: boolean
          pageBreakBeforeHeadingMaxLevel?: number
          pageBreak?: boolean
        }
        lineBreakPolicy?: 'obsidian-paragraph' | 'commonmark-strict'
        /** `format` が `leme` / `denden` / `aozora` のときだけ使う。on/off の
         *  boolean だけで、実際の作品情報 (`bookInfo`) / 章ファイル情報
         *  (`chapterInfos`) は main 側が Book / chapter metadata から組み立てる
         *  （ここでは受け付けない）。 */
        includeBookInfo?: boolean
        includeChapterInfo?: boolean
        showRoleLabels?: boolean
      }
    }) => ipcRenderer.invoke('dialog:exportBook', request) as Promise<import('./bookExportOperation').BookExportIpcResult>,
  },
  manuscriptCount: {
    countDocument: (request: import('../src/editor-core/export/singleDocumentExportRequest').SingleDocumentExportRequest) =>
      ipcRenderer.invoke('manuscriptCount:document', request) as Promise<import('./manuscriptCountOperation').DocumentManuscriptCountResult>,
    countBook: (filePath: string, request: import('./manuscriptCountOperation').BookManuscriptCountRequest) =>
      ipcRenderer.invoke('manuscriptCount:book', filePath, request) as Promise<import('./manuscriptCountOperation').BookManuscriptCountResult>,
  },
  /**
   * PUBLICATION-EXPORT-PV-1a・PV-1b: PDF のプレビューの窓を開く。単体の文書は PDF の書き出しの要求と同じ形（設定は設定の欄の
   * 値と開いたときのタブ）、Book は対象の Book と設定の欄の値。main は編集の窓の main frame からだけ受け、厳密に検査する。
   * プレビューの窓の操作の channel は、ここには無い（プレビューの窓の専用の preload だけが持つ）。
   */
  exportPreview: {
    openDocument: (payload: import('../src/ui/export-preview/exportPreviewProtocol').ExportPreviewDocumentOpenPayload) =>
      ipcRenderer.invoke('exportPreview:openDocument', payload) as Promise<import('./exportPreviewMain').ExportPreviewOpenResult>,
    openBook: (payload: import('../src/ui/export-preview/exportPreviewProtocol').ExportPreviewBookOpenPayload) =>
      ipcRenderer.invoke('exportPreview:openBook', payload) as Promise<import('./exportPreviewMain').ExportPreviewOpenResult>,
    /**
     * PV-1b: main からの頼み（プレビューの「原稿を読み直す」の写し・「既定として保存」）。答えは `respond` で、頼みの id を
     * 付けて返す。main は、頼んだ窓の main frame から来た、知っている id の最初の答えだけを受ける。
     */
    onRequest: (callback: (request: import('../src/ui/export-preview/exportPreviewProtocol').ExportPreviewEditorRequest) => void) => {
      const channel = 'exportPreview:editorRequest'
      const handler = (_event: Electron.IpcRendererEvent, request: import('../src/ui/export-preview/exportPreviewProtocol').ExportPreviewEditorRequest) => {
        callback(request)
      }
      ipcRenderer.on(channel, handler)
      return () => {
        ipcRenderer.removeListener(channel, handler)
      }
    },
    respond: (response: import('../src/ui/export-preview/exportPreviewProtocol').ExportPreviewEditorResponse) => {
      ipcRenderer.send('exportPreview:editorResponse', response)
    },
    /** PV-1b: プレビューを開いたときのタブが閉じられた・別の文書に置き換わった（表示のための知らせ）。 */
    notifySourceClosed: (tab: import('../src/ui/export-preview/exportPreviewProtocol').ExportPreviewSourceTab) => {
      ipcRenderer.send('exportPreview:sourceClosed', tab)
    },
  },
  shell: {
    openExternal: (url: string) =>
      ipcRenderer.invoke('shell:openExternal', url) as Promise<boolean>,
  },
  menu: {
    setBookExportAvailable: (available: boolean) => {
      ipcRenderer.send('menu:setBookExportAvailable', available)
    },
    openAppMenu: (uiLanguageMode: UiLanguageMode) =>
      ipcRenderer.invoke('menu:openAppMenu', uiLanguageMode) as Promise<void>,
    onMenuCommand: (callback: (command: string) => void) => {
      const channels = [
        'menu:new-document',
        'menu:open',
        'menu:save',
        'menu:save-as',
        'menu:export-aozora-text',
        'menu:export-leme-markdown',
        'menu:export-denden-markdown',
        'menu:export-preview',
        'menu:export-book-leme',
        'menu:export-book-denden',
        'menu:export-book-aozora',
        'menu:export-book-preview',
        'menu:page-viewer',
        'menu:book-page-viewer',
        'menu:view-settings',
        'menu:manuscript-count',
        'menu:manage-libraries',
        'menu:open-manual',
        'menu:show-shortcuts',
        'menu:bug-report',
        'menu:feedback',
        // P2-G1b: Edit menu Undo / Redo / Select All（native role 置換後の renderer 送出）
        'menu:edit-undo',
        'menu:edit-redo',
        'menu:edit-select-all',
        // LINE-END-SPACES1: 行末の半角空白の一括の追加・削除
        'menu:add-line-end-spaces',
        'menu:remove-line-end-spaces',
        // EDIT-MARKS1: 編集記号の表示の切り替え
        'menu:toggle-edit-marks',
      ] as const
      const handlers = channels.map((channel) => {
        const fn = () => callback(channel)
        ipcRenderer.on(channel, fn)
        return { channel, fn }
      })
      // Return cleanup function
      return () => {
        for (const { channel, fn } of handlers) {
          ipcRenderer.removeListener(channel, fn)
        }
      }
    },
  },
  editorSession: {
    restore: () =>
      ipcRenderer.invoke('editorSession:restore') as Promise<
        import('../src/session/editorSessionTypes').EditorSessionRestoreResult
      >,
    write: (
      payload: import('../src/session/editorSessionTypes').EditorSessionPersistRequest,
    ) =>
      ipcRenderer.invoke('editorSession:write', payload) as Promise<
        import('../src/session/editorSessionTypes').EditorSessionWriteResult
      >,
  },
  settings: {
    read: () =>
      ipcRenderer.invoke('settings:read') as Promise<Record<string, unknown> | null>,
    write: (data: Record<string, unknown>) =>
      ipcRenderer.invoke('settings:write', data) as Promise<boolean>,
    // SETTINGS-PATCH1: 変えた項目だけを送る（最新の全体は main が持つ）。
    patch: (data: Record<string, unknown>) =>
      ipcRenderer.invoke('settings:patch', data) as Promise<boolean>,
  },
  // DIAG-LOG1: 診断ログ。出来事を送る口は `record` の 1 つ（main が許可の一覧で確かめ、送り手の窓から `p` を決める）。
  // `clear` は表示設定の「いまある診断情報を消す」だけ。記録の失敗で renderer の動きを変えないよう、送れなくても投げない。
  recovery: {
    write: (request: unknown) => ipcRenderer.invoke('recovery:write', request),
    clear: (request: unknown) => ipcRenderer.invoke('recovery:clear', request),
    // RECOVERY-RESTORE1: 控えから戻す。渡すのは main が一覧のために作った `id` と、新しい文書の `documentInstanceId` だけ。
    list: () => ipcRenderer.invoke('recovery:list'),
    open: (request: unknown) => ipcRenderer.invoke('recovery:open', request),
    adopt: (request: unknown) => ipcRenderer.invoke('recovery:adopt', request),
    trash: (request: unknown) => ipcRenderer.invoke('recovery:trash', request),
    openFolder: () => ipcRenderer.invoke('recovery:openFolder'),
  },
  diagnostics: {
    record: (event: string, fields?: Record<string, unknown>) => {
      try {
        ipcRenderer.send('diagnostics:record', event, fields)
      } catch {
        // 送れない値（複製できない値）でも、何もしない。
      }
    },
    clear: () => ipcRenderer.invoke('diagnostics:clear') as Promise<boolean>,
  },
  appInfo: {
    windowsStore: Boolean(process.windowsStore),
  },
  update: {
    checkForUpdate: () =>
      ipcRenderer.invoke('app:checkForUpdate') as Promise<{
        ok: boolean
        hasUpdate: boolean
        latestVersion: string | null
        releaseUrl: string | null
      }>,
  },
  fonts: {
    getSystemFonts: () =>
      ipcRenderer.invoke('fonts:getSystemFonts') as Promise<string[]>,
  },
  project: {
    // Task 3A-2: renderer は filePath だけを渡す。project root の解決と
    // 境界検査は main 側で行う (renderer から root を申告させない)。
    resolveForFile: (filePath: string) =>
      ipcRenderer.invoke('project:resolveForFile', filePath) as Promise<ProjectResolveResult>,
    // Slice B3: Project タブ用。active file path だけを渡し、同一 Project 全体を group 化する。
    resolveProjectBooks: (filePath: string) =>
      ipcRenderer.invoke('project:resolveProjectBooks', filePath) as Promise<ProjectBooksResult>,
    // Project タブ context: bounded selectedPath + kind + source だけを渡す（read-only）。
    resolvePanelContext: (request: ProjectPanelContextIpcRequest) =>
      ipcRenderer.invoke('project:resolvePanelContext', request) as Promise<ProjectPanelContextResult>,
    // Outline 拡張: Book全体Outline。active file path だけを渡し、同じ Book の章 + 見出しを返す。
    resolveBookFullOutline: (filePath: string) =>
      ipcRenderer.invoke('project:resolveBookFullOutline', filePath) as Promise<BookFullOutlineResult>,
    // Outline 拡張: 前後章ナビゲーション。active file path だけを渡し、同一 Book の前後章を返す。
    resolveChapterNeighbors: (filePath: string) =>
      ipcRenderer.invoke('project:resolveChapterNeighbors', filePath) as Promise<ChapterNeighborsResult>,
    // Book 全体 export: read-only v3 manifest から対象 Book を解決する。
    resolveBookExportTarget: (filePath: string) =>
      ipcRenderer.invoke('project:resolveBookExportTarget', filePath) as Promise<BookExportTargetResult>,
    detectProjectRoots: (dirPaths: string[]) =>
      ipcRenderer.invoke('project:detectProjectRoots', dirPaths) as Promise<string[]>,
    // Project 一覧 read-only query: 引数なし。main 側 boundary の workspace root を正本にする。
    listProjects: () =>
      ipcRenderer.invoke('project:listProjects') as Promise<ProjectListResult>,
    detectFileRoles: (filePaths: string[]) =>
      ipcRenderer.invoke('project:detectFileRoles', filePaths) as Promise<FileRoleEntry[]>,
    createProject: (
      folderPath: string,
      options?: { projectTitle?: string; initialBookName?: string },
    ) =>
      ipcRenderer.invoke('project:create', folderPath, options) as Promise<ProjectCreateResult>,
    unregisterProject: (filePathOrAnchor: string | ProjectPanelContextIpcRequest) =>
      ipcRenderer.invoke('project:unregister', filePathOrAnchor) as Promise<ProjectUnregisterResult>,
    readNotes: (filePath: string) =>
      ipcRenderer.invoke('project:readNotes', filePath) as Promise<ProjectReadNotesResult>,
    resolveMissingFileNotes: (filePath: string) =>
      ipcRenderer.invoke('project:resolveMissingFileNotes', filePath) as Promise<ProjectMissingFileNotesResult>,
    writeNotes: (filePath: string, store: NyozeNotesStore) =>
      ipcRenderer.invoke('project:writeNotes', filePath, store) as Promise<ProjectWriteNotesResult>,
    // STICKY-NOTE-DISCARD-CONSISTENCY1: 明示的な破棄時の provisional note cleanup。
    discardProvisionalNotes: (
      filePath: string,
      request: ProvisionalNoteCleanupRequest,
    ) =>
      ipcRenderer.invoke(
        'project:discardProvisionalNotes',
        filePath,
        request,
      ) as Promise<ProjectDiscardProvisionalNotesResult>,
    // STICKY-NOTE-LIFECYCLE1: 保存の後の、追跡中の付箋の status の確定。
    reconcileTrackedNotes: (filePath: string, request: TrackedNoteReconciliationRequest) =>
      ipcRenderer.invoke('project:reconcileTrackedNotes', filePath, request) as Promise<ProjectReconcileTrackedNotesResult>,
    updateTitle: (filePathOrAnchor: string | ProjectPanelContextIpcRequest, title: string) =>
      ipcRenderer.invoke('project:updateTitle', filePathOrAnchor, title) as Promise<ProjectUpdateTitleResult>,
    updateBookManifestV3: (
      filePathOrAnchor: string | ProjectPanelContextIpcRequest,
      operation: BookManifestV3UpdateOperation,
    ) =>
      ipcRenderer.invoke('project:updateBookManifestV3', filePathOrAnchor, operation) as Promise<UpdateBookManifestV3Result>,
    // File Explorer 単一ファイル rename / move の統合 transfer。物理移動と books.json v3 / 付箋データの
    // 追従を main 側で整合更新する。renderer は source / destination / kind / overwrite だけを渡す。
    transferExplorerEntry: (
      request: import('../src/project/projectIpcTypes').ExplorerTransferRequest,
    ) =>
      ipcRenderer.invoke('project:transferExplorerEntry', request) as Promise<
        import('../src/project/projectIpcTypes').ExplorerTransferResult
      >,
    // フォルダ rename / move 前の安全ガード。folder 絶対 path だけを渡す。root 解決は main 側。
    checkFolderTransferGuard: (folderPath: string) =>
      ipcRenderer.invoke('project:checkFolderTransferGuard', folderPath) as Promise<
        import('../src/project/projectIpcTypes').ExplorerFolderTransferGuardResult
      >,
    // Book manifest v3: 未登録テキスト系ファイル query。write anchor または file path だけを渡す。root 解決は main 側。
    resolveUnregisteredFilesV3: (
      filePathOrAnchor:
        | string
        | import('../src/project/projectIpcTypes').ProjectPanelContextIpcRequest,
    ) =>
      ipcRenderer.invoke('project:resolveUnregisteredFilesV3', filePathOrAnchor) as Promise<
        import('../src/project/projectIpcTypes').BookManifestV3UnregisteredFilesIpcResult
      >,
  },
  document: {
    // The complete tab report is acknowledged before a later library switch IPC can be sent.
    setOpenDocumentPaths: (paths: string[]) => {
      ipcRenderer.sendSync('document:setOpenDocumentPaths', paths)
    },
    // SEC-5: Notify main of the active file path before each document load.
    // Uses sendSync so main's activeDocumentDir is set before <img> tags fire nyoze-img:// requests.
    setActiveFilePath: (filePath: string | null) => {
      ipcRenderer.sendSync('document:setActiveFilePath', filePath)
    },
  },
  pageViewer: {
    // Light Page Viewer: hand a serializable Markdown snapshot to main, which
    // stores it and opens an independent read-only viewer BrowserWindow.
    openSnapshot: (payload: PageViewerSnapshotRequest) =>
      ipcRenderer.invoke('pageViewer:openSnapshot', payload) as Promise<
        { ok: true; payloadId: string } | { ok: false }
      >,
    // Book 全体 Page Viewer: renderer は active file path + selector + 見た目 snapshot だけ渡す。
    openBook: (
      filePath: string,
      request: import('./bookPageViewerOperation').BookPageViewerRequest,
    ) =>
      ipcRenderer.invoke('pageViewer:openBook', filePath, request) as Promise<
        import('./bookPageViewerOperation').BookPageViewerIpcResult
      >,
    // Called by the viewer window itself (query `payloadId`) to fetch its snapshot.
    getSnapshot: (payloadId: string) =>
      ipcRenderer.invoke('pageViewer:getSnapshot', payloadId) as Promise<
        PageViewerSnapshotPayload | null
      >,
  },
  appState: {
    setDocumentDirty: (dirty: boolean) =>
      ipcRenderer.invoke('app:setDocumentDirty', dirty) as Promise<boolean>,
    onRequestSaveBeforeClose: (callback: (requestId: number) => void) => {
      const channel = 'app:requestSaveBeforeClose'
      const handler = (_event: Electron.IpcRendererEvent, payload: { requestId?: number }) => {
        const requestId = payload?.requestId
        if (typeof requestId !== 'number') return
        callback(requestId)
      }
      ipcRenderer.on(channel, handler)
      return () => {
        ipcRenderer.removeListener(channel, handler)
      }
    },
    reportSaveBeforeClose: (requestId: number, ok: boolean) => {
      ipcRenderer.send('app:saveBeforeClose:result', { requestId, ok })
    },
    /**
     * STICKY-NOTE-DISCARD-CONSISTENCY1: 明示的な破棄で close / quit する前の
     * provisional 付箋 cleanup 要求。結果は save-before-close と同じ result channel
     * へ返す（main 側は同一の pending map で待つ）。
     */
    onRequestDiscardBeforeClose: (callback: (requestId: number) => void) => {
      const channel = 'app:requestDiscardBeforeClose'
      const handler = (_event: Electron.IpcRendererEvent, payload: { requestId?: number }) => {
        const requestId = payload?.requestId
        if (typeof requestId !== 'number') return
        callback(requestId)
      }
      ipcRenderer.on(channel, handler)
      return () => {
        ipcRenderer.removeListener(channel, handler)
      }
    },
    /**
     * DOCUMENT-AUTOSAVE1: この窓の閉じる流れ（未保存の確認 → 保存・破棄 → 閉じる）が始まった（true）・
     * 窓を閉じずに終わった（false）。編集画面は、その間は自動保存を始めない。答えは返さない。
     */
    onCloseFlow: (callback: (open: boolean) => void) => {
      const channel = 'app:closeFlow'
      const handler = (_event: Electron.IpcRendererEvent, payload: { open?: unknown }) => {
        if (typeof payload?.open === 'boolean') callback(payload.open)
      }
      ipcRenderer.on(channel, handler)
      return () => {
        ipcRenderer.removeListener(channel, handler)
      }
    },
  },
  e2e: e2eBridge,
  // PIS-S10-ENTRY1a: 入力の方式のread-onlyな固定値（mainが正本）。
  inputStrategy,
  // EDITOR-RUBY-OVERLAY-P1: 製品の既定の表示。非packagedの切る指定のときは存在しない。
  rubyOverlay: rubyOverlayBridge,
})
