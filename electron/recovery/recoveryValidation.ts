import path from 'node:path'
import { MAX_CONTENT_LENGTH, validatePathArg } from '../ipcSecurity'
import {
  CLEAR_CAUSES, WRITE_CAUSES, limitText, omittedEdit,
  type RecoveryWrite, type RecoveryClear, type OmittedEdit,
} from '../../src/ui/recovery/recoverySnapshot'

type Fields = Record<string, unknown>
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function exact(value: unknown, keys: string[]): value is Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  if (proto !== null && proto !== Object.prototype) return false
  return Reflect.ownKeys(value).length === keys.length && keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(value, key)
    return field && 'value' in field
  })
}

function oneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

/** A renderer-made `documentInstanceId`, or an id main made for a recovery list. */
export function isRecoveryDocumentId(value: unknown): value is string {
  return typeof value === 'string' && uuid.test(value)
}

function identity(value: Fields): value is Fields & Pick<RecoveryClear, 'documentInstanceId' | 'rev'> {
  return typeof value.documentInstanceId === 'string' && uuid.test(value.documentInstanceId)
    && typeof value.rev === 'number' && Number.isSafeInteger(value.rev) && value.rev > 0
}

const common = ['documentInstanceId', 'rev', 'cause']
export function validateRecoveryClear(raw: unknown): RecoveryClear | null {
  if (!exact(raw, common) || !identity(raw) || !oneOf(CLEAR_CAUSES, raw.cause)) return null
  return { documentInstanceId: raw.documentInstanceId, rev: raw.rev, cause: raw.cause }
}

function readOmissions(raw: unknown): OmittedEdit[] | null {
  if (!Array.isArray(raw) || raw.length > 2 || Reflect.ownKeys(raw).length !== raw.length + 1) return null
  const edits: OmittedEdit[] = []
  for (let i = 0; i < raw.length; i++) {
    const edit: unknown = Object.getOwnPropertyDescriptor(raw, i)?.value
    const short = exact(edit, ['kind', 'text'])
    if (!short && !(exact(edit, ['kind', 'text', 'truncated']) && edit.truncated === true)) return null
    if ((edit.kind !== 'paragraph-plain' && edit.kind !== 'input-surface-retained')
      || typeof edit.text !== 'string' || edits.some(item => item.kind === edit.kind)) return null
    edits.push(omittedEdit(edit.kind, edit.text, !short))
  }
  return edits
}

type Validation = { ok: true; request: RecoveryWrite } | { ok: false; code: 'invalid' | 'too-large' }
export function validateRecoveryWrite(raw: unknown): Validation {
  const invalid = { ok: false, code: 'invalid' } as const
  if (!exact(raw, [...common, 'markdown', 'kind', 'filePath', 'title', 'eol', 'baseStat', 'source', 'notIncluded'])
    || !identity(raw) || !oneOf(WRITE_CAUSES, raw.cause)
    || (raw.kind !== 'file' && raw.kind !== 'untitled')
    || (raw.filePath !== null && typeof raw.filePath !== 'string')
    || (raw.kind === 'untitled' && raw.filePath !== null)
    || typeof raw.title !== 'string' || typeof raw.markdown !== 'string'
    || (raw.eol !== 'lf' && raw.eol !== 'crlf')
    || (raw.source !== 'document' && raw.source !== 'source-mode')) return invalid

  const stat = raw.baseStat
  let baseStat: RecoveryWrite['baseStat'] = null
  if (stat !== null) {
    if (!exact(stat, ['mtimeMs', 'size']) || typeof stat.mtimeMs !== 'number' || !Number.isFinite(stat.mtimeMs)
      || typeof stat.size !== 'number' || !Number.isSafeInteger(stat.size) || stat.size < 0) return invalid
    baseStat = { mtimeMs: stat.mtimeMs, size: stat.size }
  }
  const notIncluded = readOmissions(raw.notIncluded)
  if (!notIncluded) return invalid
  if (raw.markdown.length > MAX_CONTENT_LENGTH || Buffer.byteLength(raw.markdown) > MAX_CONTENT_LENGTH) {
    return { ok: false, code: 'too-large' }
  }
  return { ok: true, request: {
    documentInstanceId: raw.documentInstanceId, rev: raw.rev, cause: raw.cause,
    markdown: raw.markdown.replace(/\r\n?/g, '\n'), kind: raw.kind, filePath: validatePathArg(raw.filePath),
    title: limitText(raw.title.replace(/\p{Cc}/gu, ''), 255),
    eol: raw.eol, baseStat, source: raw.source, notIncluded,
  } }
}

export type VerifiedPath = { input: string; real: string }
export async function verifyRecoveryPath(
  input: string | null,
  realpath: (value: string) => Promise<string>,
  readWindowPins: () => ReadonlySet<string>,
  previous?: VerifiedPath,
): Promise<VerifiedPath | undefined> {
  if (!input || !path.isAbsolute(input)) return
  let real: string
  try {
    real = await realpath(input)
  } catch {
    // Only keep the same spelling for the same key if the file disappeared.
    return previous?.input === input ? previous : undefined
  }
  if (readWindowPins().has(real)) return { input, real }
}
