/**
 * EXPORT-OPEN-FILE1: 書き出したファイルの「開く」「フォルダで表示」（main process）。
 *
 * 書き出し先は書庫の外にもなるので、書庫の境界では確かめられない。renderer が送ったパスをそのまま許可にせず、
 * **このアプリが、この起動の間に書き出したと main が覚えているパス**だけを受ける（文字列が完全に同じもの）。
 * 「開く」は、Nyoze が書き出す形の拡張子だけ（`exportedFileKinds.ts`）。Web 公開用パッケージ（フォルダ）は、中の `index.html`。
 * 記録（診断ログ・console）には何も書かない。
 */
import fs from "node:fs";
import path from "node:path";
import { isOpenableExportedFile, type ExportedFileActionResult } from "../src/ui/utils/exportedFileKinds";

const REMEMBER_LIMIT = 100;

export type ExportedFilesDeps = {
  /** `shell.openPath`（開けたら空文字、開けなければ理由）。 */
  openPath: (filePath: string) => Promise<string>;
  /** `shell.showItemInFolder`。 */
  showItemInFolder: (filePath: string) => void;
};

/** 書き出しの結果から、保存できたファイルのパスを取り出す（プレビューの窓の結果は `result` に包まれている）。 */
function savedFilePath(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { saved?: unknown; kind?: unknown; filePath?: unknown; result?: unknown };
  if ((record.saved === true || record.kind === "saved") && typeof record.filePath === "string") return record.filePath;
  return record.result === undefined ? null : savedFilePath(record.result);
}

export type ExportedFiles = {
  /** 書き出しの結果を通す（保存できていれば、そのパスを覚える）。結果はそのまま返す。 */
  remember: <T>(result: T) => T;
  /** 画面からの要求（`{ action, filePath }`）。覚えていないパス・知らない形は `failed`。 */
  act: (raw: unknown) => Promise<ExportedFileActionResult>;
};

export function createExportedFiles(deps: ExportedFilesDeps): ExportedFiles {
  const remembered = new Set<string>();

  const act = async (raw: unknown): Promise<ExportedFileActionResult> => {
    if (!raw || typeof raw !== "object") return "failed";
    const { action, filePath } = raw as { action?: unknown; filePath?: unknown };
    if ((action !== "open" && action !== "reveal") || typeof filePath !== "string" || !remembered.has(filePath)) return "failed";
    try {
      const isPackage = (await fs.promises.stat(filePath)).isDirectory();
      const target = isPackage ? path.join(filePath, "index.html") : filePath;
      if (isPackage && !(await fs.promises.stat(target)).isFile()) return "missing";
      if (action === "reveal") {
        deps.showItemInFolder(target);
        return "ok";
      }
      // 書き出した後に、別の形のファイルへの symlink に替わっていることもあるので、実際のファイルの形も見る。
      if (!isOpenableExportedFile(target) || !isOpenableExportedFile(await fs.promises.realpath(target))) return "failed";
      return (await deps.openPath(target)) === "" ? "ok" : "failed";
    } catch (error) {
      return (error as NodeJS.ErrnoException)?.code === "ENOENT" ? "missing" : "failed";
    }
  };

  return {
    remember: (result) => {
      const filePath = savedFilePath(result);
      if (filePath !== null) {
        remembered.delete(filePath);
        remembered.add(filePath);
        if (remembered.size > REMEMBER_LIMIT) remembered.delete(remembered.values().next().value!);
      }
      return result;
    },
    act,
  };
}
