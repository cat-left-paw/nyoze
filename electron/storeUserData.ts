/**
 * STORE-DATA-LOCATION1: Microsoft Store 版（MSIX）の `userData` を、専用の場所に決める。
 *
 * Store 版が `%APPDATA%\Nyoze`（既定の `userData`）へ書くファイルは、Windows がフォルダごとに、元の場所か専用の場所
 * （`%LOCALAPPDATA%\Packages\<PFN>\LocalCache\Roaming\Nyoze`）へ振り分ける。アプリからは 2 つを合わせたもの（同じ名前は
 * 専用の場所が先）に見える。そこで、起動の最初に専用の場所を `userData` にし、合わせて見えていた設定・控えなどを 1 回だけ写す。
 *
 * - 写すのは、既定の場所に見えて専用の場所に無い、決めた名前の普通のファイルだけ。上書きせず、元を変えない・消さない。
 * - 多重起動の錠は、切り替える前に既定の場所で取る（zip 版・前の Store 版と同じ鍵）。取れなければ何も書かず、切り替えない。
 *   その起動は必ず終える（`lockDenied`）。後で取り直せても、合わせて見える場所で動かさない（済んだ後に動くと、そこに書いた
 *   控えや設定が次の起動で見えなくなる）。
 * - 1 つでも失敗したら、この回に置いたものを片付けて、既定の場所のまま動く。次の起動でやり直す。
 * - 済んだ印があれば、専用の場所だけを使う（一覧を作らない。書けるかも確かめない。理由は上の `lockDenied` と同じ）。
 * - パスとファイルの名前を、`console`・診断ログに書かない。Electron の実物は import しない（`deps` で受ける）。
 */
import path from "node:path";
import { randomBytes } from "node:crypto";
import { WINDOW_STATE_FILE_NAME } from "./appWindowBounds";
import { DIALOG_FOLDERS_FILE_NAME } from "./dialogFolderMemory";
import type { StorageFallbackReason, StorageLocation } from "./diagnostics/diagnosticsVocabulary";
import { EDITOR_SESSION_FILE_NAME } from "./editorSessionState";
import { isRecoveryFolderName, parseRecoveryPairFileName, RECOVERY_DIR_NAME } from "./recovery/recoveryScan";
import { nodeStoreUserDataAsyncFs, nodeStoreUserDataFs, type StoreUserDataAsyncFs, type StoreUserDataFs } from "./storeUserDataFs";
import {
  BACKUPS_DIR_NAME,
  getBackupTimestampFromFileName,
  isBackupFolderName,
  SETTINGS_FILE_NAME,
  WORKSPACE_STATE_FILE_NAME,
} from "./userDataNames";

const STATE_FILE_NAMES = [
  SETTINGS_FILE_NAME,
  WORKSPACE_STATE_FILE_NAME,
  EDITOR_SESSION_FILE_NAME,
  WINDOW_STATE_FILE_NAME,
  DIALOG_FOLDERS_FILE_NAME,
] as const;
/** Chromium の localStorage（LevelDB）。画面の設定の写しと、書庫の最後のフォルダなど。 */
const LOCAL_STORAGE_DIR_NAME = "Local Storage";
export const STORAGE_MARK_FILE_NAME = "storage-location.json";

/** バックアップを写した後に残す、ディスクの空き。これを割るなら写さない（原稿の保存を先に守る）。 */
export const KEEP_FREE_BYTES = 512 * 1024 * 1024;

// 控えの掃除（`recoveryScan.ts`）の `.~nyoze-*.tmp` に合う形。2 つ目は、印を書く `atomicWriteFileSync` の一時ファイル。
const createTempName = () => `.~nyoze-store-copy-${randomBytes(6).toString("hex")}.tmp`;
const LEFTOVER_PATTERN = /^\.~nyoze-(?:store-copy|storage-location\.json)-[0-9a-f]{12}\.tmp$/;

type Mark = { state: boolean; backups: boolean };
/** `absent` は一度も済んでいない。`broken` は、読めない・形が違う（どちらも、済んでいないとして扱う）。 */
type MarkRead = Mark | "absent" | "broken";

const markText = (mark: Mark) => JSON.stringify({ version: 1, ...mark });

function readMarkOnce(fs: StoreUserDataFs, dir: string): MarkRead {
  try {
    const file = path.join(dir, STORAGE_MARK_FILE_NAME);
    if (!fs.lstat(file)) return "absent";
    const raw = JSON.parse(new TextDecoder().decode(fs.read(file))) as Record<string, unknown> | null;
    if (raw?.version !== 1 || typeof raw.state !== "boolean" || typeof raw.backups !== "boolean") return "broken";
    return { state: raw.state, backups: raw.backups };
  } catch {
    return "broken";
  }
}

/** 読めなかったら 1 回だけ読み直す（一時の失敗で、済んだ引き継ぎをやり直さない・初めての引き継ぎを取り違えない）。 */
function readMark(fs: StoreUserDataFs, dir: string): MarkRead {
  const mark = readMarkOnce(fs, dir);
  return mark === "broken" ? readMarkOnce(fs, dir) : mark;
}

const isDir = (fs: StoreUserDataFs, dir: string) => fs.lstat(dir)?.type === "dir";

/** `base` の下の `relative` の中の普通のファイル（下のフォルダも）。リンクはたどらない。 */
function* filesUnder(fs: StoreUserDataFs, base: string, relative: string): Generator<string> {
  for (const entry of fs.list(path.join(base, relative))) {
    const child = path.join(relative, entry.name);
    if (entry.type === "dir") yield* filesUnder(fs, base, child);
    else if (entry.type === "file" && !LEFTOVER_PATTERN.test(entry.name)) yield child;
  }
}

/** 1 回目に写してよい名前（`from` に見えるもの。専用の場所に在るかは、まだ見ない）。控えは本文 → 情報の順。 */
function* listStateFiles(fs: StoreUserDataFs, from: string, withLocalStorage: boolean): Generator<string> {
  yield* STATE_FILE_NAMES;
  if (withLocalStorage && isDir(fs, path.join(from, LOCAL_STORAGE_DIR_NAME))) yield* filesUnder(fs, from, LOCAL_STORAGE_DIR_NAME);
  const recovery = path.join(from, RECOVERY_DIR_NAME);
  if (!isDir(fs, recovery)) return;
  for (const folder of fs.list(recovery)) {
    if (folder.type !== "dir" || !isRecoveryFolderName(folder.name)) continue;
    const names = fs.list(path.join(recovery, folder.name)).filter((entry) => entry.type === "file").map((entry) => entry.name);
    for (const kind of ["md", "json"] as const) {
      for (const name of names) {
        if (parseRecoveryPairFileName(name)?.kind === kind) yield path.join(RECOVERY_DIR_NAME, folder.name, name);
      }
    }
  }
}

/**
 * 専用の場所の localStorage へも、足りないファイルを足すか。
 *
 * まだ一度も済んでいなければ足す。今のアプリは 2 つの場所を合わせた 1 つの LevelDB を見ているので、足した後が今の見え方と
 * 同じになる（専用の場所にフォルダだけがあり、中身は元の場所、という形がある。足さないと設定が消えて見える）。
 * 印が在って読めないときは、専用の場所の LevelDB がもう独立して進んでいるので、ファイルが 1 つも無いときだけ写す。
 */
function shouldFillLocalStorage(fs: StoreUserDataFs, to: string, mark: MarkRead): boolean {
  if (mark === "absent" || !isDir(fs, path.join(to, LOCAL_STORAGE_DIR_NAME))) return true;
  return filesUnder(fs, to, LOCAL_STORAGE_DIR_NAME).next().done === true;
}

/** 1 回目に書くフォルダか（専用の場所からの相対のパス）。 */
function isStateFolder(relative: string): boolean {
  const [top, folder, ...deeper] = relative.split(path.sep);
  if (top === LOCAL_STORAGE_DIR_NAME) return true;
  return top === RECOVERY_DIR_NAME && deeper.length === 0 && (folder === undefined || isRecoveryFolderName(folder));
}

/** 前の回が途中で落ちて残した一時ファイルを消す。 */
function removeLeftovers(fs: StoreUserDataFs, dir: string, relative = ""): void {
  for (const entry of fs.list(path.join(dir, relative))) {
    const child = path.join(relative, entry.name);
    if (entry.type === "dir" && isStateFolder(child)) removeLeftovers(fs, dir, child);
    else if (entry.type === "file" && LEFTOVER_PATTERN.test(entry.name)) fs.remove(path.join(dir, child));
  }
}

function isUsable(fs: StoreUserDataFs, dir: string): boolean {
  try {
    fs.mkdirp(dir);
    const probe = path.join(dir, createTempName());
    fs.create(probe, new TextEncoder().encode("nyoze"), Date.now());
    fs.remove(probe);
    return true;
  } catch {
    return false;
  }
}

/**
 * 1 回目の引き継ぎ（同期）。すべてを一時の名前で写し終えてから名前を変え、最後に印を書く。
 *
 * 途中で失敗したら、この回に作ったものを消して false。消すのは今写したばかりのもので、同じ中身が元の場所に残っている。
 * 残すと、この回の続き（既定の場所のまま動く）で元の場所へ書かれた新しい設定を、写した古いほうが隠すおそれがある。
 */
function carryState(fs: StoreUserDataFs, from: string, to: string, mark: MarkRead): boolean {
  const madeDirs: string[] = [];
  const temps: string[] = [];
  const placed: string[] = [];
  const ensureDir = (dir: string) => {
    if (dir === to || fs.lstat(dir)) return;
    ensureDir(path.dirname(dir));
    fs.mkdirp(dir);
    madeDirs.push(dir);
  };
  const markFile = path.join(to, STORAGE_MARK_FILE_NAME);
  try {
    removeLeftovers(fs, to);
    const withLocalStorage = shouldFillLocalStorage(fs, to, mark);
    const staged: Array<{ temp: string; target: string }> = [];
    for (const relative of [...listStateFiles(fs, from, withLocalStorage)]) {
      const source = fs.lstat(path.join(from, relative));
      const target = path.join(to, relative);
      if (source?.type !== "file" || fs.lstat(target)) continue;
      ensureDir(path.dirname(target));
      const temp = path.join(path.dirname(target), createTempName());
      temps.push(temp);
      fs.create(temp, fs.read(path.join(from, relative)), source.mtimeMs);
      staged.push({ temp, target });
    }
    // 読めない印を先に消す。置いている途中で落ちても、次の回が、半分だけ置いた localStorage を独立したものと取り違えない。
    if (mark !== "absent" && withLocalStorage) fs.remove(markFile);
    for (const { temp, target } of staged) {
      if (fs.place(temp, target)) placed.push(target);
      else fs.remove(temp);
    }
    fs.writeMark(markFile, markText({ state: true, backups: false }));
    return true;
  } catch {
    const undo = [
      ...[...placed, ...temps].map((file) => () => fs.remove(file)),
      ...madeDirs.reverse().map((dir) => () => fs.removeEmpty(dir)),
    ];
    for (const step of undo) {
      try {
        step();
      } catch {
        // 残っても、中身は元の場所と同じ（一時の名前のものは、次の回に片付ける）。
      }
    }
    return false;
  }
}

/** 2 回目の引き継ぎ（非同期、1 件ずつ）。すべて済んだら印を書く。済まなければ、次の起動で残りを写す。例外を出さない。 */
async function carryBackups(fs: StoreUserDataFs, asyncFs: StoreUserDataAsyncFs, from: string, to: string): Promise<void> {
  let complete = true;
  const discard = (file: string) => asyncFs.remove(file).catch(() => { complete = false; });
  /** 1 件。空きが足りなければ false。 */
  const copy = async (relative: string): Promise<boolean> => {
    const target = path.join(to, relative);
    let temp: string | null = null;
    try {
      const source = await asyncFs.lstat(path.join(from, relative));
      if (source?.type !== "file" || await asyncFs.lstat(target)) return true;
      // 空きを調べられないディスクでは、写すほうを選ぶ。
      const free = await asyncFs.freeBytes(to).catch(() => Infinity);
      if (free - source.size < KEEP_FREE_BYTES) return false;
      await asyncFs.mkdirp(path.dirname(target));
      temp = path.join(path.dirname(target), createTempName());
      await asyncFs.create(temp, await asyncFs.read(path.join(from, relative)), source.mtimeMs);
      if (fs.place(temp, target)) temp = null;
    } catch {
      complete = false;
    }
    if (temp) await discard(temp);
    return true;
  };
  try {
    for (const entry of await asyncFs.list(to)) {
      if (entry.type === "file" && LEFTOVER_PATTERN.test(entry.name)) await discard(path.join(to, entry.name));
    }
    const root = path.join(from, BACKUPS_DIR_NAME);
    const folders = (await asyncFs.lstat(root))?.type === "dir" ? await asyncFs.list(root) : [];
    for (const folder of folders) {
      if (folder.type !== "dir" || !isBackupFolderName(folder.name)) continue;
      const files = await asyncFs.list(path.join(root, folder.name)).catch(() => { complete = false; return []; });
      for (const file of files) {
        const relative = path.join(BACKUPS_DIR_NAME, folder.name, file.name);
        if (file.type !== "file") continue;
        // 前の回が途中で落ちて残した一時ファイル（専用の場所にだけある）。
        if (LEFTOVER_PATTERN.test(file.name)) await discard(path.join(to, relative));
        else if (getBackupTimestampFromFileName(file.name) !== null && !await copy(relative)) return;
      }
    }
    if (complete) fs.writeMark(path.join(to, STORAGE_MARK_FILE_NAME), markText({ state: true, backups: true }));
  } catch {
    // 次の起動でやり直す。
  }
}

export type StoreUserDataDeps = {
  /** 既定の `userData`（`%APPDATA%\Nyoze`。2 つの場所を合わせて見える）。 */
  defaultDir: string;
  /** 専用の場所（`resolveStoreBackingPath`）。求められなければ null。 */
  dedicatedDir: string | null;
  /** `app.requestSingleInstanceLock()`。 */
  requestLock: () => boolean;
  /** `app.setPath("userData", …)`。 */
  setUserData: (dir: string) => void;
  /** 試験の差し替え。 */
  fs?: StoreUserDataFs;
  asyncFs?: StoreUserDataAsyncFs;
};

export type StoreUserData = {
  location: StorageLocation;
  /** 錠を取れなかった。この起動は、必ず終える。 */
  lockDenied: boolean;
  /** 窓を出した後に 1 回呼ぶ。バックアップの引き継ぎが残っていれば行う。 */
  carryBackups: () => Promise<void>;
};

/** Store 版の起動の最初（`userData` を読む前・`whenReady` の前）に 1 回だけ呼ぶ。例外を出さない。 */
export function prepareStoreUserData(deps: StoreUserDataDeps): StoreUserData {
  const { defaultDir, dedicatedDir, fs = nodeStoreUserDataFs, asyncFs = nodeStoreUserDataAsyncFs } = deps;
  const stay = (storageReason: StorageFallbackReason): StoreUserData => ({
    location: { storage: "fallback", storageReason },
    lockDenied: storageReason === "locked",
    carryBackups: async () => undefined,
  });
  if (!dedicatedDir) return stay("no-path");
  if (!deps.requestLock()) return stay("locked");
  const mark = readMark(fs, dedicatedDir);
  const settled = typeof mark === "object" && mark.state;
  if (!settled) {
    if (!isUsable(fs, dedicatedDir)) return stay("unusable");
    if (!carryState(fs, defaultDir, dedicatedDir, mark)) return stay("carry-failed");
  }
  try {
    deps.setUserData(dedicatedDir);
  } catch {
    return stay("unusable");
  }
  return {
    location: { storage: "dedicated" },
    lockDenied: false,
    carryBackups: async () => {
      if (!settled || !mark.backups) await carryBackups(fs, asyncFs, defaultDir, dedicatedDir);
    },
  };
}
