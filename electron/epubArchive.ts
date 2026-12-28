/**
 * PUBLICATION-EXPORT-S4a: EPUB のファイルの一覧 → zip（JSZip 3.10.2）。設計 §6.4。
 *
 * - 入れる順は、受け取った一覧の順（`mimetype` が先頭であることは `epubSelfCheck.ts` が先に確かめる）。
 * - `mimetype` は圧縮しない（STORE）。圧縮の方式は一覧の各ファイルが持つ。
 * - フォルダの項目は作らない（一覧のファイルだけが zip に入る）。
 * - ファイルの日時は、すべて `dcterms:modified` と同じ値（zip の日時は 2 秒刻みなので、奇数の秒は切り捨てられる）。
 *
 * dialog・保存はしない（Buffer を返すだけ）。
 */
import JSZip from "jszip";
import type { EpubFile } from "../src/editor-core/export/epubPackage";
import { EPUB_MIMETYPE } from "../src/editor-core/export/epubPackage";

export async function buildEpubArchive(files: readonly EpubFile[], modified: Date): Promise<Buffer> {
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.data, {
      compression: file.compression,
      date: modified,
      createFolders: false,
      binary: typeof file.data !== "string",
    });
  }
  return zip.generateAsync({
    type: "nodebuffer",
    mimeType: EPUB_MIMETYPE,
    compressionOptions: { level: 6 },
  });
}
