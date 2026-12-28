/**
 * RECOVERY-RESTORE1 (R3): 控えから戻す IPC（一覧・開く・引き継ぎ・ごみ箱へ・フォルダーを開く）。
 *
 * - 受けるのは編集の窓の main frame からだけ。引数は `id`（main がその一覧のために作った番号）と、
 *   引き継ぎの `documentInstanceId` だけで、どちらも UUID の形。パス・名前は受けない。
 * - `id` は窓ごとに、最後の一覧の分だけ覚える。読み込み直し（`did-navigate`）で捨てる。開く・ごみ箱へは、引き継ぐ・
 *   ごみ箱へ送るまで何度でも受ける（開いた後にタブへ入れられなかった行を、後でもう一度開く・捨てるため）。
 *   引き継げた・ごみ箱へ送れたら使えなくする。
 * - 5 つの操作は 1 列に並べて順に行う（一覧づくりの途中の組を、開く・移す・送ることがない）。
 * - 元のファイルへの許可（`allowDocumentPath`）は、ファイルとして開けた時にだけ与える。
 * - 応答は決めた語だけ。失敗しても起動・保存・離脱の判定を変えない。
 */
import { randomUUID } from 'node:crypto'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import type { recoveryEvent } from '../diagnostics/diagnosticsVocabulary'
import type {
  RecoveryAdoptResult, RecoveryListItem, RecoveryListResult, RecoveryOpenFolderResult, RecoveryOpenResult, RecoveryTrashResult,
} from '../../src/ui/recovery/recoveryRestore'
import { exact, isRecoveryDocumentId } from './recoveryValidation'
import { readPairForOpen, recoveryPairPaths, recoveryScanFs, scanRecovery, toOpened, type RecoveryScanIo, type ScannedPair } from './recoveryScan'
import { trashRecoveryPair } from './recoveryTrash'
import type { AdoptResult, AdoptSource } from './recoveryStore'

type Options = {
  ipcMain: Pick<IpcMain, 'handle'>
  /** `<userData>/recovery` */
  root: string
  isEditorMainFrame(event: IpcMainInvokeEvent): boolean
  /** 今動いている読み込み・前の読み込みの処理が終わっていないフォルダーか。 */
  isExcludedFolder(name: string): boolean
  /** RECOVERY-RENDERER-GONE1: 一覧の走査の前に待つもの（前の読み込みの、main の手元のファイルの処理の終わり）。 */
  beforeScan?(): Promise<void>
  /** その窓の今の読み込みの store で引き継ぐ。読み込みの記録が無ければ null。 */
  adopt(senderId: number, documentInstanceId: string, from: AdoptSource): Promise<AdoptResult> | null
  allowDocumentPath(realPath: string): void
  trashItem(file: string): Promise<void>
  openFolder(): Promise<boolean>
  record(input: Parameters<typeof recoveryEvent>[0]): void
  io?: RecoveryScanIo
  maxBytes?: number
}

/**
 * `listed` → 開く → `opened` → 引き継ぎ → `done`。`listed`・`opened` → ごみ箱へ → `done`。
 * 開くは `listed`・`opened` のどちらでも受け、そのたびに読み直して確かめる。引き継ぎは `opened` だけ。
 */
type Entry = ScannedPair & { phase: 'listed' | 'opened' | 'done' }

const invalid = { ok: false, code: 'invalid' } as const
const closed = { ok: false, code: 'closed' } as const
const unknownId = { ok: false, code: 'unknown-id' } as const

export function registerRecoveryRestore(options: Options) {
  const { root, io = recoveryScanFs, maxBytes } = options
  const tables = new Map<number, Map<string, Entry>>()
  const generations = new Map<number, number>()
  const generation = (windowId: number) => generations.get(windowId) ?? 0
  function forget(windowId: number) {
    generations.set(windowId, generation(windowId) + 1)
    tables.delete(windowId)
  }

  let tail: Promise<unknown> = Promise.resolve()
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task)
    tail = result.catch(() => undefined)
    return result
  }

  function idOf(raw: unknown, keys: string[]): string | null {
    return exact(raw, keys) && keys.every(key => isRecoveryDocumentId(raw[key])) ? raw.id as string : null
  }

  async function list(event: IpcMainInvokeEvent, raw: unknown): Promise<RecoveryListResult> {
    if (!options.isEditorMainFrame(event) || raw !== undefined) return invalid
    const windowId = event.sender.id
    const requested = generation(windowId)
    // 頼まれた時点で終わっていない前の読み込みの処理を待つ（設計 §6）。ほかの操作の列は止めない。
    await options.beforeScan?.().catch(() => undefined)
    return serial(async () => {
      const start = performance.now()
      const scan = await scanRecovery({ root, isExcluded: options.isExcludedFolder, io, maxBytes })
      // The renderer that asked is gone. Its ids must not outlive it.
      if (generation(windowId) !== requested) return closed
      tables.delete(windowId)
      if (!scan.ok) {
        options.record({ ev: 'recovery-scan', ok: false, found: 0, removed: 0, unreadable: 0, ms: performance.now() - start })
        return { ok: false, code: 'scan-failed' }
      }
      const table = new Map<string, Entry>()
      const items = scan.pairs.map((pair): RecoveryListItem => {
        const id = randomUUID()
        table.set(id, { ...pair, phase: 'listed' })
        const { title, state, savedAt, characterCount, notIncluded } = pair
        return { id, title, state, savedAt, characterCount, notIncluded }
      })
      tables.set(windowId, table)
      options.record({
        ev: 'recovery-scan', ok: true, found: items.length, removed: scan.removed,
        unreadable: scan.unreadable, ms: performance.now() - start,
      })
      return { ok: true, items }
    })
  }

  async function open(event: IpcMainInvokeEvent, raw: unknown): Promise<RecoveryOpenResult> {
    if (!options.isEditorMainFrame(event)) return invalid
    const id = idOf(raw, ['id'])
    if (!id) return invalid
    const windowId = event.sender.id
    return serial(async () => {
      const entry = tables.get(windowId)?.get(id)
      if (!entry || entry.phase === 'done') return unknownId
      const requested = generation(windowId)
      const read = await readPairForOpen({ root, folder: entry.folder, key: entry.key, sha256: entry.sha256, io, maxBytes })
      if (generation(windowId) !== requested) return closed
      if (!read.ok) {
        options.record({ ev: 'recovery-restore', phase: 'open', state: 'none', ok: false, code: read.code })
        return read
      }
      const opened = toOpened(read)
      // Permission for the original file is granted here and nowhere else in the recovery IPC.
      if (opened.kind === 'file' && opened.filePath) options.allowDocumentPath(opened.filePath)
      entry.phase = 'opened'
      options.record({ ev: 'recovery-restore', phase: 'open', state: opened.state, ok: true, code: undefined })
      return opened
    })
  }

  async function adopt(event: IpcMainInvokeEvent, raw: unknown): Promise<RecoveryAdoptResult> {
    if (!options.isEditorMainFrame(event)) return invalid
    const id = idOf(raw, ['id', 'documentInstanceId'])
    if (!id) return invalid
    const windowId = event.sender.id
    const documentInstanceId = (raw as { documentInstanceId: string }).documentInstanceId
    return serial(async () => {
      const entry = tables.get(windowId)?.get(id)
      if (entry?.phase !== 'opened') return unknownId
      const pending = options.adopt(windowId, documentInstanceId, recoveryPairPaths(root, entry.folder, entry.key))
      if (!pending) return closed
      const result = await pending
      if (result.ok) entry.phase = 'done'
      options.record({
        ev: 'recovery-restore', phase: result.ok && result.skipped ? 'adopt-skipped' : 'adopt', state: 'none',
        ok: result.ok, code: result.ok ? undefined : result.code,
      })
      return result
    })
  }

  async function trash(event: IpcMainInvokeEvent, raw: unknown): Promise<RecoveryTrashResult> {
    if (!options.isEditorMainFrame(event)) return invalid
    const id = idOf(raw, ['id'])
    if (!id) return invalid
    const windowId = event.sender.id
    return serial(async () => {
      const entry = tables.get(windowId)?.get(id)
      if (!entry || entry.phase === 'done') return unknownId
      const sent = await trashRecoveryPair(recoveryPairPaths(root, entry.folder, entry.key), {
        trashItem: options.trashItem, lstat: io.lstat, remove: io.remove, removeEmpty: io.removeEmpty,
      })
      if (sent) entry.phase = 'done'
      options.record({ ev: 'recovery-trash', ok: sent, code: sent ? undefined : 'trash-failed' })
      return sent ? { ok: true } : { ok: false, code: 'trash-failed' }
    })
  }

  async function openFolder(event: IpcMainInvokeEvent, raw: unknown): Promise<RecoveryOpenFolderResult> {
    if (!options.isEditorMainFrame(event) || raw !== undefined) return invalid
    return await options.openFolder() ? { ok: true } : { ok: false, code: 'folder-failed' }
  }

  // Always answer with a word from the vocabulary, whatever fails underneath.
  const guarded = <T>(handler: (event: IpcMainInvokeEvent, raw: unknown) => Promise<T>, fallback: T) =>
    (event: IpcMainInvokeEvent, raw?: unknown) => handler(event, raw).catch(() => fallback)
  options.ipcMain.handle('recovery:list', guarded<RecoveryListResult>(list, { ok: false, code: 'scan-failed' }))
  options.ipcMain.handle('recovery:open', guarded<RecoveryOpenResult>(open, { ok: false, code: 'changed' }))
  options.ipcMain.handle('recovery:adopt', guarded<RecoveryAdoptResult>(adopt, { ok: false, code: 'adopt-failed' }))
  options.ipcMain.handle('recovery:trash', guarded<RecoveryTrashResult>(trash, { ok: false, code: 'trash-failed' }))
  options.ipcMain.handle('recovery:openFolder', guarded<RecoveryOpenFolderResult>(openFolder, { ok: false, code: 'folder-failed' }))

  return {
    /** The window's main frame committed a navigation, or the window closed: its ids are void. */
    forget,
  }
}
