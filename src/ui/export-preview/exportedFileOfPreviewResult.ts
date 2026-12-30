/** EXPORT-OPEN-FILE1: プレビューの窓の「出力」の答えから、書き出したファイルを取り出す（保存できていなければ `null`。純粋）。 */
import { describeExportedFile, type ExportedFile } from '../utils/exportedFileKinds'
import type { ExportPreviewExportResult } from './exportPreviewProtocol'

export function exportedFileOfPreviewResult(outcome: ExportPreviewExportResult): ExportedFile | null {
  switch (outcome.kind) {
    case 'saved':
      return describeExportedFile(outcome.filePath)
    case 'web-book':
      return outcome.result.saved ? describeExportedFile(outcome.result.filePath, outcome.isPackage) : null
    case 'book-web-book':
      return outcome.result.kind === 'saved' ? describeExportedFile(outcome.result.filePath, outcome.isPackage) : null
    case 'epub-document':
      return outcome.result.saved ? describeExportedFile(outcome.result.filePath) : null
    case 'epub-book':
      return outcome.result.kind === 'saved' ? describeExportedFile(outcome.result.filePath) : null
    default:
      return null
  }
}
