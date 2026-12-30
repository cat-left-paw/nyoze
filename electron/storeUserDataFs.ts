/**
 * STORE-DATA-LOCATION1: Store 版の引き継ぎ（`storeUserData.ts`）が使うファイルの操作。判断は持たない。
 * どの操作もリンク（symbolic link・junction）をたどらない種類を返し、パスの入った文を外へ出さない。
 */
import fs from "node:fs";
import { atomicWriteFileSync, renameTempOverTargetSync } from "./atomicSave";

export type EntryType = "file" | "dir" | "other";
export type EntryStat = { type: EntryType; size: number; mtimeMs: number };

/** 起動の最初（1 回目）に使う、同期の操作。失敗は例外。 */
export type StoreUserDataFs = {
  /** 無ければ null。 */
  lstat: (file: string) => EntryStat | null;
  list: (dir: string) => Array<{ name: string; type: EntryType }>;
  read: (file: string) => Uint8Array;
  mkdirp: (dir: string) => void;
  /** 新しいファイルを作り、書き終えてディスクへ流し、更新の時刻を合わせて閉じる。同じ名前が在れば失敗する。 */
  create: (file: string, bytes: Uint8Array, mtimeMs: number) => void;
  /** `target` が無いときだけ、`temp` の名前を変える。在れば何もせず false。 */
  place: (temp: string, target: string) => boolean;
  /** ファイルだけを消す。無くても成功。 */
  remove: (file: string) => void;
  /** 空のフォルダだけを消す。 */
  removeEmpty: (dir: string) => void;
  /** 済んだ印を書く（一時ファイル経由の置き換え）。 */
  writeMark: (file: string, text: string) => void;
};

type Async<T> = { [K in keyof T]: T[K] extends (...args: infer A) => infer R ? (...args: A) => Promise<R> : never };

/** 窓を出した後（2 回目）に使う、非同期の操作。名前を変える所と印は、確かめと一続きにするため同期のものを使う。 */
export type StoreUserDataAsyncFs = Async<Pick<StoreUserDataFs, "lstat" | "list" | "read" | "mkdirp" | "create" | "remove">> & {
  /** `dir` のあるディスクの空き（bytes）。 */
  freeBytes: (dir: string) => Promise<number>;
};

const entryType = (entry: { isFile: () => boolean; isDirectory: () => boolean }): EntryType =>
  entry.isFile() ? "file" : entry.isDirectory() ? "dir" : "other";
const entryStat = (stat: fs.Stats): EntryStat => ({ type: entryType(stat), size: stat.size, mtimeMs: stat.mtimeMs });
const toEntry = (entry: fs.Dirent) => ({ name: entry.name, type: entryType(entry) });

function nullIfMissing(error: unknown): null {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (code === "ENOENT" || code === "ENOTDIR") return null;
  throw error;
}

export const nodeStoreUserDataFs: StoreUserDataFs = {
  lstat: (file) => {
    try {
      return entryStat(fs.lstatSync(file));
    } catch (error) {
      return nullIfMissing(error);
    }
  },
  list: (dir) => fs.readdirSync(dir, { withFileTypes: true }).map(toEntry),
  read: (file) => fs.readFileSync(file),
  mkdirp: (dir) => {
    fs.mkdirSync(dir, { recursive: true });
  },
  create: (file, bytes, mtimeMs) => {
    const fd = fs.openSync(file, "wx");
    try {
      fs.writeFileSync(fd, bytes);
      fs.futimesSync(fd, mtimeMs / 1000, mtimeMs / 1000);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  },
  place: (temp, target) => {
    if (nodeStoreUserDataFs.lstat(target)) return false;
    // Windows の、ほかの process が開いている間の失敗は、保存と同じ短い再試行に任せる。
    renameTempOverTargetSync(temp, target);
    return true;
  },
  remove: (file) => {
    fs.rmSync(file, { force: true });
  },
  removeEmpty: (dir) => {
    fs.rmdirSync(dir);
  },
  writeMark: atomicWriteFileSync,
};

export const nodeStoreUserDataAsyncFs: StoreUserDataAsyncFs = {
  lstat: async (file) => {
    try {
      return entryStat(await fs.promises.lstat(file));
    } catch (error) {
      return nullIfMissing(error);
    }
  },
  list: async (dir) => (await fs.promises.readdir(dir, { withFileTypes: true })).map(toEntry),
  read: (file) => fs.promises.readFile(file),
  mkdirp: async (dir) => {
    await fs.promises.mkdir(dir, { recursive: true });
  },
  create: async (file, bytes, mtimeMs) => {
    const handle = await fs.promises.open(file, "wx");
    try {
      await handle.writeFile(bytes);
      await handle.utimes(mtimeMs / 1000, mtimeMs / 1000);
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  remove: (file) => fs.promises.rm(file, { force: true }),
  freeBytes: async (dir) => {
    const { bavail, bsize } = await fs.promises.statfs(dir);
    return bavail * bsize;
  },
};
