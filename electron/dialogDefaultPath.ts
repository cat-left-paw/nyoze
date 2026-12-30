/**
 * PUBLICATION-EXPORT-E1-DIALOG: ファイル・フォルダの dialog の初期のフォルダを決める純粋関数。
 *
 * Electron 43 から、`defaultPath` を渡さない dialog（ファイル名だけを渡す dialog も）が、
 * 毎回ダウンロードのフォルダから始まる。作者の判断（2026-11-13）で、次の順に決める。
 *
 * 1. 無題の文書を**保存する**ときは、開いている書庫の中（SMALL-FIXES1。作者の要望、2026-12-29）。前回選んだフォルダが
 *    書庫の中ならそこ、そうでなければ書庫のいちばん上。書き出し・開く・画像・フォルダの dialog では見ない。原稿の保存で
 *    名前だけが渡るのは無題のときだけで、終了のときは前面に別の文書があることがあるので、次の 2 より先に見る
 * 2. 今開いている文書のフォルダ（無題でない場合。main が境界の中で確かめた値だけを使い、
 *    renderer から受け取ったパスは使わない）
 * 3. その種類の dialog で前回選んだフォルダ（`dialogFolderMemory.ts`）
 * 4. それも無ければ「書類」フォルダ（`app.getPath('documents')`）
 *
 * 呼び出し側がすでに完全なパス（絶対パス）を渡している dialog は、その値をそのまま使う
 * （動きを変えない）。ファイル名だけが渡された保存の dialog は、決めたフォルダ＋その名前にする。
 * どの候補も使えなければ、従来どおり（名前だけ、または指定なし）。
 *
 * `defaultPath` は初期の表示だけで、許可を広げない。workspace の境界・`allowedDocumentPaths`・
 * 文書の pin の判定は、この値を見ない（`security-hardening-spec.md`）。
 *
 * このモジュールは Electron / fs を呼ばない。存在の確かめ（ディレクトリかどうか）と
 * path の流儀（posix / win32）は呼び出し側が注入する。
 */
import path from "node:path";

/** dialog の種類。前回のフォルダは種類ごとに覚える。 */
export const DIALOG_KINDS = ["document", "folder", "export", "image"] as const;
export type DialogKind = (typeof DIALOG_KINDS)[number];

/** 種類ごとの前回のフォルダ（形と絶対パスは確かめ済み。存在はまだ確かめていない）。 */
export type DialogFolderMemory = Partial<Record<DialogKind, string>>;

/** path の流儀。main は `path`（実行中の OS）を渡し、試験は `path.posix` / `path.win32` を渡す。 */
export type DialogPathApi = Pick<path.PlatformPath, "isAbsolute" | "join" | "basename" | "dirname" | "relative" | "sep">;

/** 覚えるパス・候補のパスの長さの上限（壊れた値・過大な値を捨てる）。 */
export const MAX_DIALOG_FOLDER_PATH_LENGTH = 4096;

export function isDialogKind(value: unknown): value is DialogKind {
  return typeof value === "string" && (DIALOG_KINDS as readonly string[]).includes(value);
}

/** 候補として使える形か（文字列・空でない・長すぎない・NUL なし・絶対パス）。存在は見ない。 */
export function isUsableAbsoluteFolderShape(value: unknown, pathApi: DialogPathApi = path): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_DIALOG_FOLDER_PATH_LENGTH &&
    !value.includes("\0") &&
    pathApi.isAbsolute(value)
  );
}

/**
 * 呼び出し側の既定（renderer から来た値、または main が作った値）を分ける。
 * - 絶対パス → `fullPath`（そのまま使う）
 * - それ以外の空でない文字列 → `suggestedName`（最後の要素だけ。`.` / `..` は捨てる）
 */
export function splitRequestedDefaultPath(
  requested: string | null | undefined,
  pathApi: DialogPathApi = path,
): { fullPath?: string; suggestedName?: string } {
  if (typeof requested !== "string" || requested.length === 0) return {};
  if (pathApi.isAbsolute(requested)) return { fullPath: requested };
  const name = pathApi.basename(requested);
  if (name.length === 0 || name === "." || name === ".." || name.includes("\0")) return {};
  return { suggestedName: name };
}

export type DialogDefaultPathInput = {
  kind: DialogKind;
  /** 呼び出し側がすでに渡している完全なパス。あれば、その値をそのまま返す。 */
  existingFullPath?: string;
  /** 保存の dialog の提案のファイル名（パスの要素を含まない名前）。 */
  suggestedName?: string;
  /** main が持つ今の文書のフォルダ（無題・境界の外なら null / undefined）。 */
  currentDocumentDir: string | null | undefined;
  /** 開いている書庫（main が確かめた値）。原稿を保存する dialog のときだけ渡す。 */
  libraryDir?: string | null;
  /** 種類ごとの前回のフォルダ。 */
  lastFolders: DialogFolderMemory;
  /** 「書類」フォルダ。取れなければ null。 */
  documentsDir: string | null | undefined;
  /** 存在してディレクトリであるか（注入する）。 */
  isDirectory: (candidate: string) => boolean;
  pathApi?: DialogPathApi;
};

export type DialogDefaultPathSource =
  | "existing-full-path"
  | "current-document"
  | "library-last-folder"
  | "library"
  | "last-folder"
  | "documents"
  | "none";

export type DialogDefaultPathResult = {
  /** dialog へ渡す `defaultPath`（undefined なら渡さない）。 */
  defaultPath: string | undefined;
  /** 決めたフォルダ（`existing-full-path` と `none` では null）。 */
  folder: string | null;
  source: DialogDefaultPathSource;
};

function usableFolder(
  candidate: unknown,
  isDirectory: (candidate: string) => boolean,
  pathApi: DialogPathApi,
): string | null {
  if (!isUsableAbsoluteFolderShape(candidate, pathApi)) return null;
  try {
    return isDirectory(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

/** `candidate` が `root` そのもの、またはその中か（文字の上での比較。初期の表示を決めるだけで、境界の判定には使わない）。 */
function isInsideFolder(candidate: unknown, root: unknown, pathApi: DialogPathApi): boolean {
  if (!isUsableAbsoluteFolderShape(candidate, pathApi) || !isUsableAbsoluteFolderShape(root, pathApi)) return false;
  const relative = pathApi.relative(root, candidate);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${pathApi.sep}`) && !pathApi.isAbsolute(relative));
}

/** 初期のフォルダと、dialog へ渡す `defaultPath` を決める。 */
export function resolveDialogDefaultPath(input: DialogDefaultPathInput): DialogDefaultPathResult {
  const pathApi = input.pathApi ?? path;
  if (typeof input.existingFullPath === "string" && input.existingFullPath.length > 0) {
    return { defaultPath: input.existingFullPath, folder: null, source: "existing-full-path" };
  }
  const name =
    typeof input.suggestedName === "string" && input.suggestedName.length > 0 ? input.suggestedName : undefined;
  const lastFolder = input.lastFolders[input.kind];
  const candidates: ReadonlyArray<[DialogDefaultPathSource, unknown]> = [
    ["library-last-folder", isInsideFolder(lastFolder, input.libraryDir, pathApi) ? lastFolder : null],
    ["library", input.libraryDir],
    ["current-document", input.currentDocumentDir],
    ["last-folder", lastFolder],
    ["documents", input.documentsDir],
  ];
  for (const [source, candidate] of candidates) {
    const folder = usableFolder(candidate, input.isDirectory, pathApi);
    if (folder === null) continue;
    return { defaultPath: name ? pathApi.join(folder, name) : folder, folder, source };
  }
  return { defaultPath: name, folder: null, source: "none" };
}

/**
 * 利用者が確定した選択から、次に覚えるフォルダを決める（存在は呼び出し側が確かめる）。
 * - ファイルを選んだ dialog（開く・保存）は、そのファイルのあるフォルダ。
 * - フォルダそのものを選ぶ dialog（書庫として開く・登録、Web 公開用パッケージの書き出し先）は、
 *   選んだフォルダの親（次の回に、同じ並びのフォルダから選べるように）。
 * - フォルダを入れ物として選ぶ dialog（書庫を作る親フォルダ）は、選んだフォルダそのもの。
 * ファイルのパスは返さない。
 */
export function resolveRememberedDialogFolder(
  selectedPath: unknown,
  options: { selectionIsContainer: boolean; pathApi?: DialogPathApi },
): string | null {
  const pathApi = options.pathApi ?? path;
  if (!isUsableAbsoluteFolderShape(selectedPath, pathApi)) return null;
  const folder = options.selectionIsContainer ? selectedPath : pathApi.dirname(selectedPath);
  return isUsableAbsoluteFolderShape(folder, pathApi) ? folder : null;
}
