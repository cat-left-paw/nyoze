/**
 * DOCUMENT-AUTOSAVE1: 上書きの前のバックアップの間隔。
 *
 * 手動の保存は今どおり毎回バックアップを作る（`'always'`）。自動保存は数秒〜数分おきに書くので、
 * 毎回作ると 20 世代が数分で入れ替わる。`'spaced'` は、そのファイルの最も新しいバックアップから
 * 10 分たつまで作らない。renderer の値で「全く作らない」状態にはならない（10 分に 1 回は作る）。
 *
 * 判定（`shouldCreateBackup`）は pure。迷う場合（読めない・時刻が未来・値が数でない）は作る側へ倒す。
 */
import fs from "node:fs";
import path from "node:path";

export const BACKUP_MODES = ["always", "spaced"] as const;
export type BackupMode = (typeof BACKUP_MODES)[number];

export const SPACED_BACKUP_INTERVAL_MS = 10 * 60 * 1000;

export function isBackupMode(value: unknown): value is BackupMode {
  return value === "always" || value === "spaced";
}

/**
 * @param newestBackupMtimeMs そのファイルの最も新しいバックアップの mtime。無い・読めないときは null。
 * 作らないのは、`'spaced'` で、最も新しいバックアップが今より前（同時を含む）にあり、10 分たっていないときだけ。
 * ちょうど 10 分は作る。mtime が未来（時計の変更など）のときは、いつまでも作らない状態を避けて作る。
 */
export function shouldCreateBackup(
  mode: BackupMode,
  newestBackupMtimeMs: number | null,
  nowMs: number,
): boolean {
  if (mode !== "spaced") return true;
  if (newestBackupMtimeMs === null) return true;
  if (!Number.isFinite(newestBackupMtimeMs) || !Number.isFinite(nowMs)) return true;
  const elapsed = nowMs - newestBackupMtimeMs;
  return !(elapsed >= 0 && elapsed < SPACED_BACKUP_INTERVAL_MS);
}

/** バックアップのフォルダーの、バックアップの名前のファイルのうち最も新しい mtime。無い・読めないときは null。 */
export async function readNewestBackupMtimeMs(
  backupDirPath: string,
  isBackupFileName: (fileName: string) => boolean,
): Promise<number | null> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(backupDirPath, { withFileTypes: true });
  } catch {
    return null;
  }
  let newest: number | null = null;
  for (const entry of entries) {
    if (!entry.isFile() || !isBackupFileName(entry.name)) continue;
    try {
      const { mtimeMs } = await fs.promises.stat(path.join(backupDirPath, entry.name));
      if (Number.isFinite(mtimeMs) && (newest === null || mtimeMs > newest)) newest = mtimeMs;
    } catch {
      // 消えた・読めないものは数えない。
    }
  }
  return newest;
}

export type BackupBeforeOverwriteDeps = {
  backupDirPath: string;
  isBackupFileName: (fileName: string) => boolean;
  create: () => Promise<void>;
  now?: () => number;
};

/**
 * `'always'` はフォルダーを読まずに作る（手動の保存の動きを変えない）。
 * 作ったら true、間隔の内側で作らなかったら false。`create` の例外はそのまま投げる。
 */
export async function backupBeforeOverwrite(
  mode: BackupMode,
  deps: BackupBeforeOverwriteDeps,
): Promise<boolean> {
  if (mode === "spaced") {
    const newest = await readNewestBackupMtimeMs(deps.backupDirPath, deps.isBackupFileName);
    if (!shouldCreateBackup(mode, newest, (deps.now ?? Date.now)())) return false;
  }
  await deps.create();
  return true;
}
