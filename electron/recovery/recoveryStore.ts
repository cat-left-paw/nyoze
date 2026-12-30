import fs from 'node:fs/promises'
import { rmdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { atomicWriteFile } from '../atomicSave'
import { RUN_ID_PATTERN } from '../diagnostics/diagnosticsFs'
import { RECOVERY_DIR_NAME } from './recoveryScan'
import { isRecoveryDocumentId, validateRecoveryWrite, validateRecoveryClear, verifyRecoveryPath, type VerifiedPath } from './recoveryValidation'
import type { RecoveryResult, RecoveryWrite } from '../../src/ui/recovery/recoverySnapshot'

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const success = { ok: true } as const
const invalid = { ok: false, code: 'invalid' } as const

export const recoveryFs = {
  realpath: (file: string) => fs.realpath(file),
  mkdir: async (dir: string) => { await fs.mkdir(dir, { recursive: true }) },
  read: async (file: string) => {
    try { return await fs.readFile(file) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  },
  atomicWriteFile,
  remove: (file: string) => fs.rm(file, { force: true }),
  rename: (from: string, to: string) => fs.rename(from, to),
  discard: (dir: string) => fs.rm(dir, { recursive: true, force: true }),
  removeEmpty: async (dir: string) => {
    try { await fs.rmdir(dir) }
    catch (error) {
      if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
    }
  },
}

function failure(error: unknown, clearing: boolean): RecoveryResult {
  switch ((error as NodeJS.ErrnoException | null)?.code) {
    case 'ENOSPC': case 'EDQUOT': return { ok: false, code: 'disk-full' }
    case 'EACCES': case 'EPERM': case 'EROFS': return { ok: false, code: 'permission' }
    default: return { ok: false, code: clearing ? 'clear-failed' : 'write-failed' }
  }
}

// Consume the revision on acceptance, even if the operation later fails.
export function acceptRecoveryRevision(latest: number, rev: number) {
  return rev > latest
}

/**
 * RECOVERY-RENDERER-GONE1: what this load has on disk for one key, as far as the store's own results tell.
 * Present while the body (`.md`) is there, since that is what the next start can restore. `savedAt` is the
 * time in the `.json` that goes with it, or null when that is unknown. Never read back from disk.
 */
type Kept = { savedAt: string | null }
type Entry = { latest: number; tail: Promise<void>; verified?: VerifiedPath; adopted?: boolean; kept?: Kept }
/** How many snapshots this load holds, and the newest time among them (null when none is known). */
export type RecoverySummary = { count: number; latestSavedAt: string | null }

function savedAtOf(metadata: Buffer | null): string | null {
  try {
    const savedAt = (JSON.parse(String(metadata)) as { savedAt?: unknown } | null)?.savedAt
    return typeof savedAt === 'string' && Number.isFinite(Date.parse(savedAt)) ? savedAt : null
  } catch { return null }
}
/** RECOVERY-RESTORE1: an older load's pair, chosen by main from its own scan. Never a renderer string. */
export type AdoptSource = { dir: string; body: string; info: string }
export type AdoptResult = { ok: true; skipped?: true } | { ok: false; code: 'invalid' | 'closed' | 'adopt-failed' }
type Session = {
  userData: string
  runId: string
  loadSeq: number
  appVersion: string
  readWindowPins: () => ReadonlySet<string>
  now: () => Date
  onExit?: (cleanup: () => void) => () => void
}

/** One instance per editor load. Only main constructs the session and selects its window's pins. */
export function createRecoveryStore(session: Session, io = recoveryFs) {
  const { userData, runId, loadSeq, appVersion } = session
  const valid = RUN_ID_PATTERN.test(runId) && Number.isSafeInteger(loadSeq) && loadSeq > 0 && path.isAbsolute(userData)
  const folder = valid ? path.join(userData, RECOVERY_DIR_NAME, `${runId}-${loadSeq}`) : null
  const entries = new Map<string, Entry>()
  let closed = false

  function enqueue(id: string, rev: number, clearing: boolean,
    perform: (entry: Entry, dir: string, body: string, info: string) => Promise<void>): Promise<RecoveryResult> {
    if (!folder) return Promise.resolve(invalid)
    if (closed) return Promise.resolve({ ok: false, code: 'closed' })
    const key = sha256(id).slice(0, 16)
    const entry = entries.get(key) ?? { latest: 0, tail: Promise.resolve() }
    if (!acceptRecoveryRevision(entry.latest, rev)) return Promise.resolve({ ok: true, skipped: true })
    entry.latest = rev
    entries.set(key, entry)
    const result = entry.tail.then(async () => {
      try {
        await perform(entry, folder, ...pairPaths(folder, key))
        return success
      } catch (error) { return failure(error, clearing) }
    })
    entry.tail = result.then(() => undefined)
    return result
  }

  async function writePair(request: RecoveryWrite, entry: Entry, dir: string, body: string, info: string) {
    const { kind, markdown, eol, baseStat, source, notIncluded, rev } = request
    const verified = await verifyRecoveryPath(request.filePath, io.realpath, session.readWindowPins, entry.verified)
    const filePath = verified?.real ?? null
    const metadata = {
      formatVersion: 1, runId, loadSeq, kind, filePath, pathVerified: filePath !== null,
      title: kind === 'untitled' ? request.title : filePath ? path.basename(filePath) : '',
      eol, baseStat, source, notIncluded, contentSha256: sha256(markdown),
      contentLength: Buffer.byteLength(markdown), savedAt: session.now().toISOString(), rev, appVersion,
    }
    await io.mkdir(dir)
    const previous = await io.read(body)
    await io.atomicWriteFile(body, markdown)
    try {
      await io.atomicWriteFile(info, JSON.stringify(metadata))
    } catch (error) {
      // A pair cannot be renamed atomically. Restore a previous body on a reported
      // failure. On crash or failed rollback R3 can still read the complete new .md.
      const restored = previous ? await io.atomicWriteFile(body, previous).then(() => true, () => false) : false
      // The body is there either way. Only a restored body still goes with the earlier `.json`.
      entry.kept = { savedAt: restored ? entry.kept?.savedAt ?? null : null }
      throw error
    }
    entry.verified = verified
    entry.kept = { savedAt: metadata.savedAt }
  }

  return {
    /** `<runId>-<loadSeq>`, or null for an invalid session. */
    folderName: folder ? path.basename(folder) : null,
    /** Resolves when every operation accepted so far has finished. Does not close the store. */
    async settled(): Promise<void> {
      let seen: Promise<void>[] = []
      for (;;) {
        const tails = [...entries.values()].map(entry => entry.tail)
        if (tails.length === seen.length && tails.every((tail, i) => tail === seen[i])) return
        seen = tails
        await Promise.all(tails)
      }
    },
    /**
     * RECOVERY-RESTORE1 (design §3.6): move an older load's pair under a new document's key.
     * Runs in that key's queue, and only while the key has accepted nothing: no write, no clear,
     * no earlier adoption. `latest` stays 0, so the planner's first revision is still accepted.
     * Order: copy the metadata, rename the body, remove the old metadata. A stop at any point
     * leaves the whole body in one place; a `.json` left alone is removed by the next scan.
     */
    adopt(documentInstanceId: string, from: AdoptSource): Promise<AdoptResult> {
      if (!folder || !isRecoveryDocumentId(documentInstanceId)) return Promise.resolve(invalid)
      if (closed) return Promise.resolve({ ok: false, code: 'closed' })
      const key = sha256(documentInstanceId).slice(0, 16)
      const entry = entries.get(key) ?? { latest: 0, tail: Promise.resolve() }
      if (entry.latest !== 0 || entry.adopted) return Promise.resolve({ ok: true, skipped: true })
      entry.adopted = true
      entries.set(key, entry)
      const [body, info] = pairPaths(folder, key)
      const result = entry.tail.then(async (): Promise<AdoptResult> => {
        try {
          await io.mkdir(folder)
          const metadata = await io.read(from.info)
          if (metadata) await io.atomicWriteFile(info, metadata)
          try {
            await io.rename(from.body, body)
          } catch (error) {
            // The body stayed where it was. Do not leave metadata without a body here.
            if (metadata) await io.remove(info).catch(() => undefined)
            throw error
          }
          entry.kept = { savedAt: metadata ? savedAtOf(metadata) : null }
          await io.remove(from.info).catch(() => undefined)
          await io.removeEmpty(from.dir).catch(() => undefined)
          return success
        } catch {
          entry.adopted = false
          return { ok: false, code: 'adopt-failed' }
        }
      })
      entry.tail = result.then(() => undefined)
      return result
    },
    /**
     * RECOVERY-RENDERER-GONE1 (design §5): waits for everything accepted so far, then counts from the
     * results the store remembers. For the wording of a dialog only: never a reason to save, close or keep.
     */
    async summary(): Promise<RecoverySummary> {
      await this.settled()
      let count = 0, latest: string | null = null
      for (const { kept } of entries.values()) {
        if (!kept) continue
        count++
        if (kept.savedAt !== null && (latest === null || Date.parse(kept.savedAt) > Date.parse(latest))) latest = kept.savedAt
      }
      return { count, latestSavedAt: latest }
    },
    async write(raw: unknown): Promise<RecoveryResult> {
      try {
        const checked = validateRecoveryWrite(raw)
        if (!checked.ok) return checked
        const { request } = checked
        return enqueue(request.documentInstanceId, request.rev, false, (...args) => writePair(request, ...args))
      } catch { return invalid }
    },
    async clear(raw: unknown): Promise<RecoveryResult> {
      try {
        const request = validateRecoveryClear(raw)
        if (!request) return invalid
        return enqueue(request.documentInstanceId, request.rev, true, async (entry, _dir, body, info) => {
          await io.remove(body)
          entry.kept = undefined
          await io.remove(info)
          entry.verified = undefined
        })
      } catch { return invalid }
    },
    async finish(reason: 'discard' | 'normal'): Promise<RecoveryResult> {
      if (!folder) return invalid
      closed = true
      // Electron can exit without another turn of the event loop after closed.
      // Only a load already finishing may run this fallback. Never hold up quit
      // for pending writes, or remove a non-empty directory on a normal close.
      const unsubscribe = session.onExit?.(() => {
        try {
          if (reason === 'discard') rmSync(folder, { recursive: true, force: true })
          else rmdirSync(folder)
        } catch { /* already gone, non-empty, or inaccessible at process exit */ }
      })
      try {
        await Promise.all([...entries.values()].map(entry => entry.tail))
        if (reason === 'discard') await io.discard(folder)
        else await io.removeEmpty(folder)
        return success
      } catch (error) { return failure(error, true) }
      finally { unsubscribe?.() }
    },
  }
}

/** The only file names a store uses: its own folder and the hashed key. */
function pairPaths(folder: string, key: string) {
  return [path.join(folder, key + '.md'), path.join(folder, key + '.json')] as const
}
