import { useCallback, useMemo, useState } from 'react'
import { describeExportedFile, type ExportedFile } from '../utils/exportedFileKinds'

export type ExportedFileNotice = { id: number; message: string; file: ExportedFile }

/**
 * EXPORT-OPEN-FILE1: 編集の窓の、テキストの書き出しができた知らせ（`ExportedFileToast` が出す。「開く」「フォルダで表示」が付く）。
 */
export function useExportedFileNotice() {
  const [notice, setNotice] = useState<ExportedFileNotice | null>(null)
  const show = useCallback((message: string, filePath: string) => {
    setNotice((current) => ({ id: (current?.id ?? 0) + 1, message, file: describeExportedFile(filePath) }))
  }, [])
  const dismiss = useCallback(() => setNotice(null), [])
  return useMemo(() => ({ notice, show, dismiss }), [notice, show, dismiss])
}
