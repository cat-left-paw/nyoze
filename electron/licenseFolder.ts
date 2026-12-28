/**
 * PUBLICATION-EXPORT-S5b: ライセンスの本文のフォルダ（ヘルプの「ライセンス」が開く）。
 *
 * - 配布物（packaged）: `resources/licenses/`（`electron-builder.json5` の `extraResources` が、`LICENSE`・`NOTICE`・
 *   `build/licenses/` の中身を置く）。開く path は main が `process.resourcesPath` から決める。
 * - 開発の起動（packaged でない）: repo の中の `build/licenses/`。
 * - renderer から path を受けない（ヘルプのメニューの click は main の中だけで完結する。IPC は無い）。
 */
import path from "node:path";

/** 配布物の `resources/` の中のフォルダの名前。 */
export const LICENSE_RESOURCE_FOLDER = "licenses";

/** repo の中の、第三者のライセンスの本文のフォルダ（`extraResources` の元）。 */
export const LICENSE_SOURCE_FOLDER = path.join("build", "licenses");

export function resolveLicenseFolder(input: { isPackaged: boolean; resourcesPath: string; appRoot: string }): string {
  return input.isPackaged
    ? path.join(input.resourcesPath, LICENSE_RESOURCE_FOLDER)
    : path.join(input.appRoot, LICENSE_SOURCE_FOLDER);
}
