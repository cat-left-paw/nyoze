/**
 * `userData` の直下の名前と、バックアップのファイルの名前の形。
 * 書く側（`main.ts`）と、Store 版の引き継ぎ（`storeUserData.ts`）が、同じ値を使う。
 * ほかの名前は、それぞれの持ち主にある（`EDITOR_SESSION_FILE_NAME`・`WINDOW_STATE_FILE_NAME`・`DIALOG_FOLDERS_FILE_NAME`・
 * `RECOVERY_DIR_NAME`）。
 */
import path from "node:path";

export const SETTINGS_FILE_NAME = "settings.json";
export const WORKSPACE_STATE_FILE_NAME = "workspace-state.json";
export const BACKUPS_DIR_NAME = "backups";

const BACKUP_TIMESTAMP_PATTERN = /^(\d{8}-\d{6}-\d{3})(?:-.+)?$/;

/** `backups/<元のファイルの絶対パスの SHA-256>/` の、フォルダの名前の形か。 */
export function isBackupFolderName(name: string): boolean {
  return /^[0-9a-f]{64}$/.test(name);
}

/** バックアップのファイルの名前から時刻の部分を読む。形が違えば null。 */
export function getBackupTimestampFromFileName(fileName: string): string | null {
  const match = BACKUP_TIMESTAMP_PATTERN.exec(path.parse(fileName).name);
  return match ? match[1] : null;
}
