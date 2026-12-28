import type { SavedFileStat } from '../utils/externalEditConflict'

export const WRITE_CAUSES = ['idle', 'continuous', 'leave', 'blur', 'hidden', 'settings', 'export', 'viewer', 'preview', 'source-enter', 'source-exit'] as const
export const CLEAR_CAUSES = ['clean', 'discard'] as const
export const RECOVERY_ERRORS = ['invalid', 'too-large', 'disk-full', 'permission', 'write-failed', 'clear-failed', 'closed', 'read-failed'] as const
export type RecoveryError = typeof RECOVERY_ERRORS[number]
export type RecoveryResult = { ok: true; skipped?: true } | { ok: false; code: RecoveryError }
export type OmittedEdit = {
  kind: 'paragraph-plain' | 'input-surface-retained'
  text: string
  truncated?: true
}
export type RecoveryWrite = {
  documentInstanceId: string
  rev: number
  cause: typeof WRITE_CAUSES[number]
  markdown: string
  kind: 'file' | 'untitled'
  filePath: string | null
  title: string
  eol: 'lf' | 'crlf'
  baseStat: SavedFileStat
  source: 'document' | 'source-mode'
  notIncluded: OmittedEdit[]
}
export type RecoveryClear = Pick<RecoveryWrite, 'documentInstanceId' | 'rev'> & { cause: typeof CLEAR_CAUSES[number] }

// Use UTF-16 lengths like the other IPC text limits, without splitting a surrogate pair.
export function limitText(text: string, limit: number) {
  if (text.length <= limit) return text
  const last = text.charCodeAt(limit - 1)
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? limit - 1 : limit)
}

export function omittedEdit(kind: OmittedEdit['kind'], text: string, truncated = false): OmittedEdit {
  return truncated || text.length > 100_000
    ? { kind, text: limitText(text, 100_000), truncated: true }
    : { kind, text }
}
