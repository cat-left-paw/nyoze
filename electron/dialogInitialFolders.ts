/**
 * PUBLICATION-EXPORT-E1-DIALOG: main の `dialog.showOpenDialog` / `showSaveDialog` を包み、
 * 初期のフォルダを決めてから開き、利用者が確定したときだけ前回のフォルダを覚える。
 *
 * - 決め方は `dialogDefaultPath.ts` の `resolveDialogDefaultPath` 1 つ。
 * - 覚えるのは確定したときだけ（キャンセルでは書かない）。書き込みは best-effort。
 * - dialog の結果・options（`defaultPath` 以外）・その後の保存や境界の判定は変えない。
 * - `deps.dialog` のメソッドは呼ぶたびに読む（E2E が main の `dialog` を差し替えられるように）。
 */
import path from "node:path";
import {
  resolveDialogDefaultPath,
  resolveRememberedDialogFolder,
  splitRequestedDefaultPath,
  type DialogFolderMemory,
  type DialogKind,
  type DialogPathApi,
} from "./dialogDefaultPath";
import {
  parseDialogFolderMemoryJson,
  rememberDialogFolder,
  serializeDialogFolderMemory,
} from "./dialogFolderMemory";

type DialogWindow = Electron.BaseWindow;

export type DialogInitialFoldersDeps = {
  dialog: Pick<Electron.Dialog, "showOpenDialog" | "showSaveDialog">;
  /** userData の `dialog-folders.json`。 */
  memoryFilePath: string;
  /** main が持つ今の文書のフォルダ（境界の中で確かめた値。無題なら undefined）。 */
  getCurrentDocumentDir: () => string | null | undefined;
  /** 開いている書庫（main が realpath で確かめた値。無ければ null）。無題の原稿を保存する dialog だけが使う。 */
  getLibraryDir: () => string | null;
  /** 「書類」フォルダ（取れなければ null）。 */
  getDocumentsDir: () => string | null;
  fs: {
    readFileSync: (filePath: string, encoding: "utf-8") => string;
    writeFileSync: (filePath: string, data: string, encoding: "utf-8") => void;
    statSync: (filePath: string) => { isDirectory: () => boolean };
  };
  pathApi?: DialogPathApi;
};

export type DialogOpenExtras = {
  /** 選んだフォルダを入れ物として使う dialog（書庫を作る親フォルダ）。既定は false。 */
  selectionIsContainer?: boolean;
};

export function createDialogInitialFolders(deps: DialogInitialFoldersDeps) {
  const pathApi = deps.pathApi ?? path;
  let memory: DialogFolderMemory | null = null;

  const isDirectory = (candidate: string): boolean => {
    try {
      return deps.fs.statSync(candidate).isDirectory();
    } catch {
      return false;
    }
  };

  const readMemory = (): DialogFolderMemory => {
    if (memory) return memory;
    try {
      memory = parseDialogFolderMemoryJson(deps.fs.readFileSync(deps.memoryFilePath, "utf-8"), pathApi);
    } catch {
      memory = {};
    }
    return memory;
  };

  const documentsDir = (): string | null => {
    try {
      return deps.getDocumentsDir();
    } catch {
      return null;
    }
  };

  /** options の `defaultPath` だけを、決めた値へ差し替える（ほかの項目は変えない）。 */
  function withDefaultPath<T extends { defaultPath?: string }>(kind: DialogKind, options: T, saving = false): T {
    const requested = splitRequestedDefaultPath(options.defaultPath, pathApi);
    const resolved = resolveDialogDefaultPath({
      kind,
      existingFullPath: requested.fullPath,
      suggestedName: requested.suggestedName,
      currentDocumentDir: deps.getCurrentDocumentDir(),
      libraryDir: saving && kind === "document" ? deps.getLibraryDir() : null,
      lastFolders: readMemory(),
      documentsDir: documentsDir(),
      isDirectory,
      pathApi,
    });
    if (resolved.defaultPath === options.defaultPath) return options;
    const next = { ...options };
    if (resolved.defaultPath === undefined) delete next.defaultPath;
    else next.defaultPath = resolved.defaultPath;
    return next;
  }

  /** 確定した選択からフォルダを覚える。失敗しても何もしない（best-effort）。 */
  function remember(kind: DialogKind, selectedPath: unknown, selectionIsContainer: boolean): void {
    try {
      const folder = resolveRememberedDialogFolder(selectedPath, { selectionIsContainer, pathApi });
      if (folder === null || !isDirectory(folder)) return;
      const current = readMemory();
      const next = rememberDialogFolder(current, kind, folder, pathApi);
      if (next === current) return;
      memory = next;
      deps.fs.writeFileSync(deps.memoryFilePath, serializeDialogFolderMemory(next, pathApi), "utf-8");
    } catch {
      // Best-effort — the dialog result and the save flow never depend on this write.
    }
  }

  return {
    withDefaultPath,
    async showOpen(
      kind: DialogKind,
      targetWindow: DialogWindow | null | undefined,
      options: Electron.OpenDialogOptions,
      extras: DialogOpenExtras = {},
    ): Promise<Electron.OpenDialogReturnValue> {
      const resolved = withDefaultPath(kind, options);
      const result = targetWindow
        ? await deps.dialog.showOpenDialog(targetWindow, resolved)
        : await deps.dialog.showOpenDialog(resolved);
      if (!result.canceled && Array.isArray(result.filePaths) && result.filePaths.length > 0) {
        remember(kind, result.filePaths[0], extras.selectionIsContainer === true);
      }
      return result;
    },
    async showSave(
      kind: DialogKind,
      targetWindow: DialogWindow | null | undefined,
      options: Electron.SaveDialogOptions,
    ): Promise<Electron.SaveDialogReturnValue> {
      const resolved = withDefaultPath(kind, options, true);
      const result = targetWindow
        ? await deps.dialog.showSaveDialog(targetWindow, resolved)
        : await deps.dialog.showSaveDialog(resolved);
      if (!result.canceled && typeof result.filePath === "string" && result.filePath.length > 0) {
        remember(kind, result.filePath, false);
      }
      return result;
    },
  };
}

export type DialogInitialFolders = ReturnType<typeof createDialogInitialFolders>;
