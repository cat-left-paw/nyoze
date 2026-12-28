import {
  MAX_EXPORT_REQUEST_TEXT_LENGTH,
  type SingleDocumentExportRequest,
} from '../src/editor-core/export/singleDocumentExportRequest'
import type {
  SingleDocumentAozoraOptions,
  SingleDocumentMarkdownTextOptions,
  SingleDocumentTextFormat,
  SingleDocumentTextOptions,
} from '../src/editor-core/export/singleDocumentTextExport'
import type { SaveErrorKind } from './atomicSave'
import { validatePathArg } from './ipcSecurity'
import { readExactRecord, validateSingleDocumentExportRequest } from './singleDocumentExportRequestValidation'

export type SingleDocumentTextExportPayload<Options extends SingleDocumentTextOptions = SingleDocumentTextOptions> = {
  request: SingleDocumentExportRequest
  options: Options
  suggestedPath: string
}

type ValidationReason = 'invalid-request' | 'invalid-metadata' | 'markdown-too-long'

export type SingleDocumentTextExportResult =
  | { saved: true; filePath: string; backupWarning?: string; warningCount: number }
  | {
      saved: false
      errorKind: SaveErrorKind | 'conversion-failed'
      errorMessage?: string
      backupWarning?: string
      validationReason?: ValidationReason
    }

type PayloadValidation =
  | { ok: true; payload: SingleDocumentTextExportPayload }
  | { ok: false; reason: ValidationReason }

const PAYLOAD_KEYS = ['request', 'options', 'suggestedPath'] as const
const COMMON_KEYS = ['pageBreak', 'pageBreakBeforeHeading', 'pageBreakBeforeHeadingMaxLevel',
  'includeDocumentInfo', 'showRoleLabels', 'documentInfoTitle'] as const satisfies readonly (keyof SingleDocumentAozoraOptions)[]
const MARKDOWN_KEYS = [...COMMON_KEYS, 'autoTcy', 'tcyMinDigits', 'tcyMaxDigits', 'tcyNumbersOnly'] as const satisfies
  readonly (keyof SingleDocumentMarkdownTextOptions)[]

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

/** 形式ごとに許可した key の組だけを受け、変換で使う範囲への丸めは変換関数に任せる。 */
export function validateSingleDocumentTextExportPayload(
  format: SingleDocumentTextFormat,
  value: unknown,
): PayloadValidation {
  const invalid = { ok: false, reason: 'invalid-request' } as const
  const read = readExactRecord(value, PAYLOAD_KEYS)
  if (!read.ok) return invalid
  const request = validateSingleDocumentExportRequest(read.values.request)
  if (!request.ok) {
    if (request.reason === 'markdown-too-long') return { ok: false, reason: 'markdown-too-long' }
    if (request.reason === 'invalid-title' || request.reason === 'invalid-authors' || request.reason === 'invalid-translators') {
      return { ok: false, reason: 'invalid-metadata' }
    }
    return invalid
  }
  const suggestedPath = validatePathArg(read.values.suggestedPath)
  if (!suggestedPath) return invalid

  const fields = readExactRecord(read.values.options, format === 'aozora' ? COMMON_KEYS : MARKDOWN_KEYS)
  if (!fields.ok) return invalid
  const {
    pageBreak, pageBreakBeforeHeading, pageBreakBeforeHeadingMaxLevel, includeDocumentInfo, showRoleLabels,
    documentInfoTitle, autoTcy, tcyMinDigits, tcyMaxDigits, tcyNumbersOnly,
  } = fields.values
  if (typeof documentInfoTitle !== 'string' || documentInfoTitle.length > MAX_EXPORT_REQUEST_TEXT_LENGTH) {
    return { ok: false, reason: 'invalid-metadata' }
  }
  if (typeof pageBreak !== 'boolean' || typeof pageBreakBeforeHeading !== 'boolean' ||
    !isInteger(pageBreakBeforeHeadingMaxLevel) || typeof includeDocumentInfo !== 'boolean' ||
    typeof showRoleLabels !== 'boolean') return invalid

  const options = { pageBreak, pageBreakBeforeHeading, pageBreakBeforeHeadingMaxLevel,
    includeDocumentInfo, showRoleLabels, documentInfoTitle }
  if (format === 'aozora') return { ok: true, payload: { request: request.request, options, suggestedPath } }
  if (typeof autoTcy !== 'boolean' || !isInteger(tcyMinDigits) || !isInteger(tcyMaxDigits) ||
    typeof tcyNumbersOnly !== 'boolean') return invalid
  return { ok: true, payload: { request: request.request, suggestedPath,
    options: { ...options, autoTcy, tcyMinDigits, tcyMaxDigits, tcyNumbersOnly } } }
}
