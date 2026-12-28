import { useSingleDocumentTextExport, type UseSingleDocumentTextExportInput } from './useSingleDocumentTextExport'

export function useAozoraTextExport(input: UseSingleDocumentTextExportInput) {
  return useSingleDocumentTextExport('aozora', input)
}
