import { buildSingleDocumentTextExport, type SingleDocumentTextFormat } from '../src/editor-core/export/singleDocumentTextExport'
import { classifySaveError } from './atomicSave'
import { writeAozoraTextExportFile } from './aozoraTextExportWrite'
import { writeDendenMarkdownExportFile } from './dendenMarkdownExportWrite'
import { writeLeMEMarkdownExportFile } from './lemeMarkdownExportWrite'
import { getPublicationEpubSchema } from './publicationEpubBuild'
import { validateSingleDocumentTextExportPayload, type SingleDocumentTextExportResult } from './singleDocumentTextExportPayload'

const writers = {
  aozora: writeAozoraTextExportFile,
  leme: writeLeMEMarkdownExportFile,
  denden: writeDendenMarkdownExportFile,
}

type SingleDocumentTextExportDeps = {
  showSaveDialog: (opts: Electron.SaveDialogOptions) => Promise<Electron.SaveDialogReturnValue>
  createBackupBeforeOverwrite: (filePath: string) => Promise<void>
}

export async function runSingleDocumentTextExportOperation(
  fromEditorMainFrame: boolean,
  format: SingleDocumentTextFormat,
  raw: unknown,
  deps: SingleDocumentTextExportDeps,
): Promise<SingleDocumentTextExportResult> {
  if (!fromEditorMainFrame) return { saved: false, errorKind: 'validation', validationReason: 'invalid-request' }
  const validated = validateSingleDocumentTextExportPayload(format, raw)
  if (!validated.ok) return { saved: false, errorKind: 'validation', validationReason: validated.reason }

  const { request, options, suggestedPath } = validated.payload
  let exported: ReturnType<typeof buildSingleDocumentTextExport>
  try {
    exported = buildSingleDocumentTextExport(getPublicationEpubSchema(), format, request, options)
  } catch {
    return { saved: false, errorKind: 'conversion-failed' }
  }

  const dialogResult = await deps.showSaveDialog({
    defaultPath: suggestedPath,
    filters: [
      format === 'aozora' ? { name: 'Text', extensions: ['txt'] } : { name: 'Markdown', extensions: ['md'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  })
  const { filePath } = dialogResult
  if (dialogResult.canceled || !filePath) return { saved: false, errorKind: 'canceled' }

  let backupWarning: string | undefined
  try {
    await deps.createBackupBeforeOverwrite(filePath)
  } catch (error) {
    backupWarning = `pre-save backup failed: ${error instanceof Error ? error.message : String(error)}`
    console.warn('[Nyoze]', backupWarning)
  }

  try {
    await writers[format](filePath, exported.text)
    return { saved: true, filePath, backupWarning, warningCount: exported.warnings.length }
  } catch (error) {
    return { saved: false, backupWarning, ...classifySaveError(error) }
  }
}
