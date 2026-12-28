import { useSingleDocumentTextExport, type UseSingleDocumentTextExportInput } from './useSingleDocumentTextExport'

export function useLeMEMarkdownExport(input: UseSingleDocumentTextExportInput) {
  return useSingleDocumentTextExport('leme', input)
}
