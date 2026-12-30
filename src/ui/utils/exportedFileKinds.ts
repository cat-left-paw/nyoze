/**
 * EXPORT-OPEN-FILE1: 書き出したファイルの「開く」「フォルダで表示」で、main と画面が共通で使う値（純粋）。
 */
export type ExportedFileAction = 'open' | 'reveal'
export type ExportedFileActionResult = 'ok' | 'missing' | 'failed'

/** Nyoze が書き出す形の拡張子。保存の画面で別の拡張子（`.bat`・`.command` など）を付けたファイルは、「開く」を出さない。 */
const OPENABLE_EXTENSIONS = ['.pdf', '.epub', '.html', '.htm', '.txt', '.md', '.markdown']

const lastName = (filePath: string) => filePath.slice(Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\')) + 1).toLowerCase()

/** そのまま開いてよい形のファイルか（最後の `.` から後ろで見る）。 */
export function isOpenableExportedFile(filePath: string): boolean {
  const name = lastName(filePath)
  const dot = name.lastIndexOf('.')
  return dot > 0 && OPENABLE_EXTENSIONS.includes(name.slice(dot))
}

/** 知らせに付ける、書き出したファイル。`openable` が false なら「フォルダで表示」だけ。 */
export type ExportedFile = { filePath: string; openable: boolean }

/** 書き出したファイル（`isPackage` は Web 公開用パッケージ＝フォルダ。中の `index.html` を開く）。 */
export function describeExportedFile(filePath: string, isPackage = false): ExportedFile {
  return { filePath, openable: isPackage || isOpenableExportedFile(filePath) }
}
