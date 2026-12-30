/**
 * STORE-USERDATA-FOLDER1: `userData` の下のフォルダを、ファイルマネージャーで開く口（控え・診断情報・バックアップ）。
 *
 * Microsoft Store 版（MSIX）がアプリの中から `%APPDATA%` に新しく作るファイルは、Windows が
 * `%LOCALAPPDATA%\Packages\<PackageFamilyName>\LocalCache\Roaming\…` へ書く。アプリには元の場所にあるように
 * 見えるが、外の process のエクスプローラーには見えない。ただし、どちらの側に書かれるかはフォルダごとに違い、
 * 両方にフォルダがあることも、片方が空のこともある（実機で、控え・診断情報は LocalCache の側、バックアップは
 * 元の場所だった）。そこで Store 版では、いちばん新しい中身がある側を開く（`chooseUserDataFolderSide`）。
 * 読むだけで、選ぶためにどちらの側にも何も作らない・消さない。両方に中身があるときは、片方しか開かない。
 *
 * - 開く場所は main だけが決める。renderer からパスを受けない。
 * - 開けなかったら、必ず警告の画面を 1 回出して `false` を返す。例外は外へ出さない。
 * - SEC-8: パスは警告の画面にだけ出し、`console`・診断ログには書かない。
 * - Electron の実物は import しない（`deps` で受ける）。
 */
import path from "node:path";
import type { UiLanguageMode } from "../src/settings/types";
import { getUiText, type UiTextKey } from "../src/ui/i18n/uiText";

export type UserDataFolderKind = "recovery" | "diagnostics" | "backups" | "file-backup";

const FAILURE_MESSAGE_KEYS: Record<UserDataFolderKind, UiTextKey> = {
  recovery: "userDataFolder.openFailed.recovery",
  diagnostics: "userDataFolder.openFailed.diagnostics",
  backups: "userDataFolder.openFailed.backups",
  "file-backup": "userDataFolder.openFailed.fileBackup",
};

// `<Name>_<Version>_<Arch>_<ResourceId（空もある）>_<PublisherId>`
const PACKAGE_FULL_NAME =
  /^([A-Za-z0-9.-]+)_\d+\.\d+\.\d+\.\d+_(?:x86|x64|arm|arm64|neutral|x86a64)_[^_]*_([A-Za-z0-9]{13})$/i;

/** 実行ファイルのパスの中の package full name から、package family name（`<Name>_<PublisherId>`）を読む。 */
export function resolveStorePackageFamilyName(execPath: string): string | null {
  const parts = execPath.split(/[\\/]/);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const match = PACKAGE_FULL_NAME.exec(parts[index]);
    if (match) return `${match[1]}_${match[2]}`;
  }
  return null;
}

export type StoreBackingPathInput = {
  platform: NodeJS.Platform;
  windowsStore: boolean;
  execPath: string;
  localAppData: string | undefined;
  roamingAppData: string | undefined;
  logicalPath: string;
};

/**
 * Store 版で `logicalPath` に対応する LocalCache の側の場所。Store 版でない、値が足りない、`logicalPath` が
 * `roamingAppData` の下でない、のどれかなら null。
 */
export function resolveStoreBackingPath(input: StoreBackingPathInput): string | null {
  const { localAppData, roamingAppData, logicalPath } = input;
  if (input.platform !== "win32" || !input.windowsStore) return null;
  if (!localAppData || !roamingAppData || !logicalPath) return null;
  if (![localAppData, roamingAppData, logicalPath].every((value) => path.win32.isAbsolute(value))) return null;
  const family = resolveStorePackageFamilyName(input.execPath);
  if (!family) return null;
  const relative = path.win32.relative(roamingAppData, logicalPath);
  // 空は roaming そのもの。絶対パスは別のドライブ。先頭の `..` は外。
  if (!relative || path.win32.isAbsolute(relative) || relative.split("\\")[0] === "..") return null;
  return path.win32.join(localAppData, "Packages", family, "LocalCache", "Roaming", relative);
}

export type UserDataFolderListing = {
  /** LocalCache の側の直下の名前。フォルダとして無い・調べられないときは null。 */
  backing: readonly string[] | null;
  /**
   * 元の場所の直下（アプリからは両方の側を合わせて見える）。一覧を読めないときは null。
   * 時刻を読めなかった項目の `modifiedAt` は null。
   */
  logical: ReadonlyArray<{ name: string; modifiedAt: number | null }> | null;
};

/** Store 版で開く側。`backing` は LocalCache の側、`logical` は元の場所。 */
export function chooseUserDataFolderSide({ backing, logical }: UserDataFolderListing): "backing" | "logical" {
  if (!backing) return "logical";
  // 合わせた一覧が空なら、元の場所は外からは無いかもしれない。
  if (logical && logical.length === 0) return "backing";
  const timed = (logical ?? []).flatMap(({ name, modifiedAt }) => (modifiedAt === null ? [] : [{ name, modifiedAt }]));
  // 一覧か、すべての時刻が読めない: LocalCache の側に中身があればそちら。
  if (timed.length === 0) return backing.length > 0 ? "backing" : "logical";
  const newest = timed.reduce((latest, entry) => Math.max(latest, entry.modifiedAt), -Infinity);
  const inBacking = new Set(backing.map((name) => name.toLowerCase()));
  // 同じ時刻が複数あれば、LocalCache の側に在るものを優先する。
  return timed.some((entry) => entry.modifiedAt === newest && inBacking.has(entry.name.toLowerCase())) ? "backing" : "logical";
}

export type UserDataFolderOpenerDeps = {
  platform: NodeJS.Platform;
  windowsStore: boolean;
  execPath: string;
  localAppData: string | undefined;
  roamingAppData: () => string;
  language: () => UiLanguageMode;
  mkdirp: (dir: string) => Promise<unknown>;
  /** 無いときは false を返しても、例外を投げてもよい。 */
  isDirectory: (dir: string) => Promise<boolean>;
  /** 直下の名前（Store 版だけで呼ぶ）。 */
  readNames: (dir: string) => Promise<string[]>;
  /** 更新の時刻（Store 版だけで呼ぶ）。 */
  modifiedAt: (file: string) => Promise<number>;
  openPath: (dir: string) => Promise<string>;
  showWarning: (options: Electron.MessageBoxOptions, parent?: Electron.BaseWindow | null) => Promise<unknown>;
};

export function createUserDataFolderOpener(deps: UserDataFolderOpenerDeps) {
  async function isDirectory(dir: string): Promise<boolean> {
    try {
      return await deps.isDirectory(dir);
    } catch {
      return false;
    }
  }

  async function readListing(logicalPath: string, backingPath: string): Promise<UserDataFolderListing> {
    let backing: string[] | null = null;
    try {
      if (await isDirectory(backingPath)) backing = await deps.readNames(backingPath);
    } catch {
      backing = null;
    }
    if (!backing) return { backing, logical: null };
    let logical: UserDataFolderListing["logical"] = null;
    try {
      const names = await deps.readNames(logicalPath);
      logical = await Promise.all(names.map(async (name) => {
        try {
          return { name, modifiedAt: await deps.modifiedAt(path.win32.join(logicalPath, name)) };
        } catch {
          return { name, modifiedAt: null };
        }
      }));
    } catch {
      logical = null;
    }
    return { backing, logical };
  }

  async function resolveTarget(logicalPath: string): Promise<string> {
    try {
      const backing = resolveStoreBackingPath({
        platform: deps.platform,
        windowsStore: deps.windowsStore,
        execPath: deps.execPath,
        localAppData: deps.localAppData,
        roamingAppData: deps.roamingAppData(),
        logicalPath,
      });
      if (backing && chooseUserDataFolderSide(await readListing(logicalPath, backing)) === "backing") return backing;
    } catch {
      // 場所を求められなければ、元の場所を開く。
    }
    return logicalPath;
  }

  async function warn(kind: UserDataFolderKind, location: string, parent?: Electron.BaseWindow | null): Promise<void> {
    // SEC-8: パスと OS の文を含めない。
    console.warn(`[Nyoze] failed to open ${kind} folder`);
    try {
      const language = deps.language();
      const message = getUiText(language, FAILURE_MESSAGE_KEYS[kind]);
      await deps.showWarning({
        type: "warning",
        title: message.replace(/[。.]$/, ""),
        message,
        detail: `${getUiText(language, "userDataFolder.openFailed.location")}: ${location}`,
      }, parent);
    } catch {
      console.warn("[Nyoze] failed to show the folder warning");
    }
  }

  /** `logicalPath` は元の場所（`userData` の下）。`file-backup` は、在ることを呼ぶ側が確かめてあるので作らない。 */
  async function open(kind: UserDataFolderKind, logicalPath: string, parent?: Electron.BaseWindow | null): Promise<boolean> {
    if (kind !== "file-backup") {
      try {
        await deps.mkdirp(logicalPath);
      } catch {
        // 作れなくても、開けるフォルダがあれば開く（無ければ下で知らせる）。
      }
    }
    const target = await resolveTarget(logicalPath);
    if (await isDirectory(target)) {
      try {
        if (!(await deps.openPath(target))) return true;
      } catch {
        // 下で知らせる。
      }
    }
    await warn(kind, target, parent);
    return false;
  }

  return { open };
}
