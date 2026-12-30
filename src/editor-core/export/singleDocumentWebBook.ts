/** PUBLICATION-EXPORT-S7a: 単体の文書の Web Book。書き出しとプレビューで同じ変換を使う。 */
import type { Schema } from '@tiptap/pm/model'
import { buildSingleDocumentExportSource, parseExportSourceChapterForWebBook } from './exportSource'
import type { SingleDocumentExportRequest } from './singleDocumentExportRequest'
import { exportWebBookFromDoc, type WebBookExportOptions, type WebBookExportResult } from './webBookExport'

export type SingleDocumentWebBookOptions = Required<Pick<WebBookExportOptions,
  | 'pageBreak'
  | 'pageBreakBeforeHeading'
  | 'pageBreakBeforeHeadingMaxLevel'
  | 'includeDocumentInfo'
  | 'includeTableOfContents'
  | 'tableOfContentsMaxLevel'
  | 'showRoleLabels'
  | 'breakAfterDocumentInfo'
  | 'documentInfoTitlePage'
  | 'documentInfoTitlePageWritingMode'
  | 'documentInfoTitlePageLayout'
  | 'authorPaletteSnapshot'
  | 'typographySnapshot'
  | 'autoTcySnapshot'
>> & {
  /** ウインドウに表示したファイルの題。HTML の title と、読み手の題の予備に使う。 */
  htmlTitle: string
  /** 文書情報に表示する題。作品情報に無ければ空文字。 */
  documentInfoTitle: string
}

export function buildSingleDocumentWebBook(
  schema: Schema,
  request: SingleDocumentExportRequest,
  options: SingleDocumentWebBookOptions,
): WebBookExportResult {
  const source = buildSingleDocumentExportSource(request)
  const chapter = source.chapters[0]
  if (chapter.markdown === null) throw new Error('Single document source has no Markdown')
  const doc = parseExportSourceChapterForWebBook(schema, { ...chapter, markdown: chapter.markdown }, source.enableRuby)
  const { htmlTitle, documentInfoTitle, ...html } = options
  return exportWebBookFromDoc(doc, {
    ...html,
    title: htmlTitle,
    language: source.metadata.language,
    writingMode: source.metadata.writingMode,
    documentInfo: {
      title: documentInfoTitle,
      author: source.metadata.authors[0] ?? '',
      translator: source.metadata.translators[0] ?? '',
    },
  })
}
