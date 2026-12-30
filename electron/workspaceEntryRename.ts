/** 書庫の中の項目の改名（main process）。 */
import fs from "node:fs";
import path from "node:path";
import { isSameNameIgnoringCase } from "../src/project/sameNameIgnoringCase";
import { hasPreservedFileExtension } from "./ipcSecurity";

/**
 * RENAME-CASE1: 「同じ項目の、大文字と小文字だけを変える改名」（`a.md` → `A.md`）かどうか。
 *
 * 大文字と小文字を区別しない置き場（macOS・Windows のふつうの置き場）では、新しい名前の path が「もうある」と読めるので、
 * 同じ名前の別のファイルがある時と区別できず、改名を断っていた。親のフォルダの一覧で見分ける:
 *
 * - 一覧に、元の名前がそのままある。
 * - 一覧に、元の名前のほかに、大文字と小文字（と、濁点の持ち方）を除いて同じ名前が 1 つも無い。新しい名前そのものだけを
 *   見ない: Windows の置き場は、大文字と小文字は区別せず、濁点の持ち方は区別するので、「濁点の持ち方だけが違う別のファイル」が
 *   並んでいると、新しい名前の path はその別のファイルを指す（改名すると、無言で上書きする）。
 * - 2 つの名前は、大文字と小文字（と、濁点の持ち方）を除いて同じ。
 *
 * この 3 つがそろえば、新しい名前の path にあるものは、元の項目そのものか、無いかのどちらか。
 * 一覧が読めない時は false（今までの扱いのまま断る）。
 */
export async function isSameEntryRename(sourcePath: string, destinationPath: string): Promise<boolean> {
  const parent = path.dirname(sourcePath);
  if (parent !== path.dirname(destinationPath)) return false;
  const sourceName = path.basename(sourcePath);
  const nextName = path.basename(destinationPath);
  if (sourceName === nextName || !isSameNameIgnoringCase(sourceName, nextName)) return false;
  let names: string[];
  try {
    names = await fs.promises.readdir(parent);
  } catch {
    return false;
  }
  return names.includes(sourceName) && !names.some((name) => name !== sourceName && isSameNameIgnoringCase(name, nextName));
}

/**
 * `fs:renamePath` の中身。`checkWorkspacePath` は、書庫の中だと確かめた実際の path を返す（外なら null）。
 * ファイルは拡張子を変えられない（一覧から消えてしまうため）。同じ名前の別の項目があれば断る。
 */
export async function renameWorkspaceEntry(
  checkWorkspacePath: (inputPath: string) => Promise<string | null>,
  sourcePath: string,
  newName: string,
): Promise<boolean> {
  // SEC-1: source must be within the active workspace.
  const checkedSource = await checkWorkspacePath(sourcePath);
  if (!checkedSource) return false;
  try {
    const sourceStat = await fs.promises.stat(checkedSource);
    if (!sourceStat.isFile() && !sourceStat.isDirectory()) return false;
    if (sourceStat.isFile() && !hasPreservedFileExtension(checkedSource, newName)) return false;

    const destinationPath = path.join(path.dirname(checkedSource), newName);
    if (checkedSource === destinationPath) return true;
    if (await isSameEntryRename(checkedSource, destinationPath)) {
      // 書庫の根そのものは変えない（変えると、その後の全部の path が書庫の外になる）。親が書庫の中にある項目だけ。
      if (!(await checkWorkspacePath(path.dirname(checkedSource)))) return false;
      await fs.promises.rename(checkedSource, destinationPath);
      return true;
    }

    // Destination must also be within workspace (same parent → guaranteed,
    // but double-check via checkWorkspacePath for safety).
    const checkedDest = await checkWorkspacePath(destinationPath);
    if (!checkedDest) return false;
    const destinationExists = await fs.promises.access(checkedDest, fs.constants.F_OK).then(() => true, () => false);
    if (destinationExists) return false;

    await fs.promises.rename(checkedSource, checkedDest);
    return true;
  } catch {
    return false;
  }
}
