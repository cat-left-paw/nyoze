import type { Schema } from '@tiptap/pm/model'
import { exportAozoraTextFromDoc, type AozoraTextExportOptions } from './aozoraTextExport'
import { exportDendenCompatibleMarkdownFromDoc } from './dendenMarkdownExport'
import { exportLeMECompatibleMarkdownFromDoc, type LeMEMarkdownExportOptions } from './lemeMarkdownExport'
import { buildSingleDocumentExportSource, parseExportSourceChapter } from './exportSource'
import type { SingleDocumentExportRequest } from './singleDocumentExportRequest'

export type SingleDocumentTextFormat = 'aozora' | 'leme' | 'denden'

type CommonOptions = Required<Pick<AozoraTextExportOptions,
  'pageBreak' | 'pageBreakBeforeHeading' | 'pageBreakBeforeHeadingMaxLevel' | 'includeDocumentInfo' | 'showRoleLabels'
>>

type AutoTcyOptions = Required<Pick<LeMEMarkdownExportOptions,
  'autoTcy' | 'tcyMinDigits' | 'tcyMaxDigits' | 'tcyNumbersOnly'
>>

export type SingleDocumentAozoraOptions = CommonOptions & { documentInfoTitle: string }
export type SingleDocumentMarkdownTextOptions = SingleDocumentAozoraOptions & AutoTcyOptions
export type SingleDocumentTextOptions = SingleDocumentAozoraOptions | SingleDocumentMarkdownTextOptions

/** 文書情報の題は、要求の題（ファイル名へのフォールバックを含む）と別に持つ。 */
export function buildSingleDocumentTextConverterOptions(
  request: SingleDocumentExportRequest,
  options: SingleDocumentTextOptions,
) {
  const { pageBreak, pageBreakBeforeHeading, pageBreakBeforeHeadingMaxLevel, includeDocumentInfo, showRoleLabels } = options
  const autoTcy = 'autoTcy' in options ? {
    autoTcy: options.autoTcy,
    tcyMinDigits: options.tcyMinDigits,
    tcyMaxDigits: options.tcyMaxDigits,
    tcyNumbersOnly: options.tcyNumbersOnly,
  } : {}
  return {
    pageBreak,
    pageBreakBeforeHeading,
    pageBreakBeforeHeadingMaxLevel,
    ...autoTcy,
    includeDocumentInfo,
    showRoleLabels,
    documentInfo: {
      title: options.documentInfoTitle,
      author: request.authors[0] ?? '',
      translator: request.translators[0] ?? '',
    },
  }
}

const converters = {
  aozora: exportAozoraTextFromDoc,
  leme: exportLeMECompatibleMarkdownFromDoc,
  denden: exportDendenCompatibleMarkdownFromDoc,
}

/** 保存する Markdown の写しを、その文書の実効の方式とオプションで読む。 */
export function buildSingleDocumentTextExport(
  schema: Schema,
  format: SingleDocumentTextFormat,
  request: SingleDocumentExportRequest,
  options: SingleDocumentTextOptions,
) {
  const source = buildSingleDocumentExportSource(request)
  const chapter = source.chapters[0]
  if (chapter.markdown === null) throw new Error('Single document source has no Markdown')
  const doc = parseExportSourceChapter(schema, { ...chapter, markdown: chapter.markdown }, source.enableRuby)
  return converters[format](doc, buildSingleDocumentTextConverterOptions(request, options))
}
