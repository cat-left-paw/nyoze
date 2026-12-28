/**
 * PUBLICATION-EXPORT-E1-DIALOG: 種類ごとの「前回選んだフォルダ」の保存形式（userData の
 * `dialog-folders.json`）。`window-state.json`（`appWindowBounds.ts`）と同じく、main だけが読み書きし、
 * `settings.json` には入れない。
 *
 * - 保存するのはフォルダ（ディレクトリ）の絶対パスだけ。ファイルのパスは保存しない。
 * - 読むときは形と絶対パスを確かめ、合わない値は捨てる（その種類は「前回のフォルダなし」）。
 *   存在とディレクトリであることは、使う時点で `resolveDialogDefaultPath` が確かめる。
 * - 書き込みは best-effort（失敗しても dialog と保存の流れを止めない。呼び出し側が握りつぶす）。
 *
 * このモジュールは fs を呼ばない（生の文字列を受け取り、文字列を返す）。
 */
import path from "node:path";
import {
  DIALOG_KINDS,
  isUsableAbsoluteFolderShape,
  type DialogFolderMemory,
  type DialogKind,
  type DialogPathApi,
} from "./dialogDefaultPath";

/** userData 直下のファイル名。 */
export const DIALOG_FOLDERS_FILE_NAME = "dialog-folders.json";
/** 保存 schema の既知 version。これ以外は採用しない。 */
export const DIALOG_FOLDERS_VERSION = 1;
/** これより大きいファイルは読まない（壊れた・大きすぎる値を捨てる）。 */
export const MAX_DIALOG_FOLDERS_FILE_LENGTH = 64 * 1024;

/** 検証済みの memory を返す。読めない・壊れた・型の違う値はすべて空（前回のフォルダなし）。 */
export function normalizeDialogFolderMemory(value: unknown, pathApi: DialogPathApi = path): DialogFolderMemory {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  if (raw.version !== DIALOG_FOLDERS_VERSION) return {};
  const folders = raw.folders;
  if (!folders || typeof folders !== "object" || Array.isArray(folders)) return {};
  const source = folders as Record<string, unknown>;
  const memory: DialogFolderMemory = {};
  for (const kind of DIALOG_KINDS) {
    if (!Object.prototype.hasOwnProperty.call(source, kind)) continue;
    const folder = source[kind];
    if (isUsableAbsoluteFolderShape(folder, pathApi)) memory[kind] = folder;
  }
  return memory;
}

/** `dialog-folders.json` の生の文字列を memory へ。null / 空 / 大きすぎる / 壊れた JSON は空。 */
export function parseDialogFolderMemoryJson(
  raw: string | null | undefined,
  pathApi: DialogPathApi = path,
): DialogFolderMemory {
  if (typeof raw !== "string" || raw.trim() === "" || raw.length > MAX_DIALOG_FOLDERS_FILE_LENGTH) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  return normalizeDialogFolderMemory(parsed, pathApi);
}

/** 保存する文字列（既知の種類の、形の正しい値だけ）。 */
export function serializeDialogFolderMemory(memory: DialogFolderMemory, pathApi: DialogPathApi = path): string {
  const folders: DialogFolderMemory = {};
  for (const kind of DIALOG_KINDS) {
    const folder = memory[kind];
    if (isUsableAbsoluteFolderShape(folder, pathApi)) folders[kind] = folder;
  }
  return JSON.stringify({ version: DIALOG_FOLDERS_VERSION, folders });
}

/**
 * その種類の前回のフォルダを差し替えた memory を返す。値が変わらない・形が正しくないときは、
 * 渡された object をそのまま返す（呼び出し側は同一性で「書く必要なし」と判断できる）。
 */
export function rememberDialogFolder(
  memory: DialogFolderMemory,
  kind: DialogKind,
  folder: string,
  pathApi: DialogPathApi = path,
): DialogFolderMemory {
  if (!isUsableAbsoluteFolderShape(folder, pathApi)) return memory;
  if (memory[kind] === folder) return memory;
  return { ...memory, [kind]: folder };
}
