import { getSchema } from '@tiptap/core'
import { buildExtensions } from '../src/editor-core/extensions/buildExtensions'
import { buildBookExportSource, buildSingleDocumentExportSource, type ExportSource } from '../src/editor-core/export/exportSource'
import { countManuscriptSheets, type ManuscriptSheetCountResult } from '../src/editor-core/export/manuscriptSheetCount'
import type { LineBreakPolicy } from '../src/editor-core/types'
import { loadBookExportChaptersForProject, type BookExportChapterLoadFailure } from './bookExportChapterLoader'
import { resolveBoundedDocumentPath } from './bookExportOperation'
import type { ProjectIpcBoundary } from './projectIpc'
import { resolveProjectRootWithFs } from './projectStore'
import { readExactRecord, validateSingleDocumentExportRequest } from './singleDocumentExportRequestValidation'

export type BookManuscriptCountRequest = {
  selector: { bookId: string }
  lineBreakPolicy: LineBreakPolicy
}

export type DocumentManuscriptCountResult = ManuscriptSheetCountResult | { kind: 'validation-failed' }
export type BookManuscriptCountResult =
  | DocumentManuscriptCountResult
  | { kind: 'not-in-project' }
  | { kind: 'loader-failed'; failure: BookExportChapterLoadFailure }

let schema: ReturnType<typeof getSchema> | undefined
function manuscriptSchema() {
  return schema ??= getSchema(buildExtensions())
}

/**
 * PUBLICATION-EXPORT-PV-2b-2: プレビューの 400 字詰めの換算。原稿用紙換算のコマンドと同じ schema・同じ数え方（第二の数え方を
 * 書かない）。入力の `ExportSource` は呼び出し側（`exportPreviewDocuments.ts`）が準備と同じ引数で作る。
 */
export function countExportSourceManuscriptSheets(source: ExportSource): ManuscriptSheetCountResult {
  return countManuscriptSheets(manuscriptSchema(), source)
}

export function runDocumentManuscriptCount(rawRequest: unknown): DocumentManuscriptCountResult {
  const validated = validateSingleDocumentExportRequest(rawRequest)
  if (!validated.ok) return { kind: 'validation-failed' }
  return countManuscriptSheets(manuscriptSchema(), buildSingleDocumentExportSource(validated.request))
}

function parseBookRequest(rawRequest: unknown): BookManuscriptCountRequest | null {
  const request = readExactRecord(rawRequest, ['selector', 'lineBreakPolicy'])
  if (!request.ok) return null
  const { lineBreakPolicy } = request.values
  if (lineBreakPolicy !== 'obsidian-paragraph' && lineBreakPolicy !== 'commonmark-strict') return null
  const selector = readExactRecord(request.values.selector, ['bookId'])
  if (!selector.ok) return null
  const { bookId } = selector.values
  if (typeof bookId !== 'string' || bookId.length === 0) return null
  return { selector: { bookId }, lineBreakPolicy }
}

export async function runBookManuscriptCount(
  boundary: ProjectIpcBoundary,
  rawFilePath: unknown,
  rawRequest: unknown,
): Promise<BookManuscriptCountResult> {
  const request = parseBookRequest(rawRequest)
  if (!request) return { kind: 'validation-failed' }
  const realPath = resolveBoundedDocumentPath(boundary, rawFilePath)
  if (!realPath) return { kind: 'validation-failed' }
  const project = resolveProjectRootWithFs(realPath, boundary.getWorkspaceRoot())
  if (!project) return { kind: 'not-in-project' }
  const loaded = await loadBookExportChaptersForProject(project.projectRoot, request.selector, { keepFrontmatter: true })
  if (loaded.kind !== 'ok') return { kind: 'loader-failed', failure: loaded }
  return countManuscriptSheets(manuscriptSchema(), buildBookExportSource({
    book: loaded.book,
    chapters: loaded.chapters,
    writingMode: loaded.book.writingMode ?? 'vertical-rl',
    fallbackLineBreakPolicy: request.lineBreakPolicy,
    enableRuby: true,
  }))
}
