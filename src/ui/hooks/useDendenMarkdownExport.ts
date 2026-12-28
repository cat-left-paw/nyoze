import { useSingleDocumentTextExport, type UseSingleDocumentTextExportInput } from './useSingleDocumentTextExport'

export function useDendenMarkdownExport(input: UseSingleDocumentTextExportInput) {
  return useSingleDocumentTextExport('denden', input)
}
