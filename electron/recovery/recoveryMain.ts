import path from 'node:path'
import type { App, BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron'
import type { DiagnosticsMain } from '../diagnostics/diagnosticsMainWiring'
import type { RecoveryResult } from '../../src/ui/recovery/recoverySnapshot'
import { createRecoveryStore, type recoveryFs, type RecoverySummary } from './recoveryStore'
import { registerRecoveryRestore } from './recoveryRestoreMain'
import { RECOVERY_DIR_NAME } from './recoveryScan'

type Options = {
  app: Pick<App, 'once' | 'off'>
  ipcMain: IpcMain
  userDataPath: string
  appVersion: string
  diagnostics: Pick<DiagnosticsMain, 'getRunId' | 'recordRecovery'>
  isEditorMainFrame(event: IpcMainInvokeEvent): boolean
  readPins(id: number): ReadonlySet<string> | undefined
  openFolder(path: string): Promise<boolean>
  /** RECOVERY-RESTORE1: called only when a snapshot is opened as its verified original file. */
  allowDocumentPath(realPath: string): void
  trashItem(file: string): Promise<void>
  /** Tests only: the file operations of the stores this creates. */
  storeIo?: typeof recoveryFs
}

export function registerRecoveryMain(options: Options) {
  const { diagnostics, userDataPath } = options
  type Load = { store: ReturnType<typeof createRecoveryStore>; discard: boolean }
  const loads = new Map<number, Load>()
  let loadSeq = 0
  // RECOVERY-RESTORE1: folders whose store left `loads` but still has accepted work (a reload's
  // pending writes, or `finish` after close). The scan skips them until that work is done.
  // RECOVERY-RENDERER-GONE1: folder -> the end of that work (and of leaving this map), so that a list can wait for it.
  const settling = new Map<string, Promise<void>>()
  function hold(folder: string | null, done: Promise<unknown>) {
    if (!folder) return
    const earlier = settling.get(folder)
    const finished: Promise<void> = Promise.all([earlier, done.catch(() => undefined)]).then(() => {
      if (settling.get(folder) === finished) settling.delete(folder)
    })
    settling.set(folder, finished)
  }
  // STORE-USERDATA-FOLDER1: 作る・開く・失敗を知らせるのは `openFolder` の側（作れないときも知らせるため）。
  async function openFolder() {
    try {
      return await options.openFolder(path.join(userDataPath, RECOVERY_DIR_NAME))
    } catch { return false }
  }
  const restore = registerRecoveryRestore({
    ipcMain: options.ipcMain, root: path.join(userDataPath, RECOVERY_DIR_NAME), isEditorMainFrame: options.isEditorMainFrame,
    isExcludedFolder: name => settling.has(name) || [...loads.values()].some(load => load.store.folderName === name),
    // The work of a load that just ended (a crashed or reloaded renderer) is only main's own file
    // operations. Waiting for it makes that load's snapshots appear in the list that follows.
    beforeScan: async () => { await Promise.all([...settling.values()]) },
    adopt: (senderId, documentInstanceId, from) => loads.get(senderId)?.store.adopt(documentInstanceId, from) ?? null,
    allowDocumentPath: options.allowDocumentPath, trashItem: options.trashItem, openFolder,
    record: input => { diagnostics.recordRecovery(input) },
  })

  async function handle(event: IpcMainInvokeEvent, action: 'write' | 'clear', raw: unknown): Promise<RecoveryResult> {
    try {
      if (!options.isEditorMainFrame(event)) return { ok: false, code: 'invalid' }
      const load = loads.get(event.sender.id)
      if (!load) return { ok: false, code: 'closed' }
      const start = performance.now()
      const result = await load.store[action](raw)
      // Never copy arbitrary request fields to diagnostics. IPC only carries structured clones.
      const request = raw as { cause?: unknown; markdown?: unknown } | null
      if (action === 'write') {
        diagnostics.recordRecovery({
          ev: 'recovery-write', ms: performance.now() - start, ok: result.ok,
          bytes: typeof request?.markdown === 'string' ? Buffer.byteLength(request.markdown) : 0,
          cause: request?.cause,
        })
      } else if (result.ok && !result.skipped) {
        diagnostics.recordRecovery({ ev: 'recovery-clear', cause: request?.cause })
      }
      if (!result.ok) diagnostics.recordRecovery({ ev: 'recovery-error', code: result.code })
      return result
    } catch {
      return { ok: false, code: 'closed' }
    }
  }

  options.ipcMain.handle('recovery:write', (event, raw) => handle(event, 'write', raw))
  options.ipcMain.handle('recovery:clear', (event, raw) => handle(event, 'clear', raw))

  return {
    bind(editor: BrowserWindow) {
      const contents = editor.webContents
      const id = contents.id
      // Main-frame navigation commit precedes renderer startup. In-page navigation
      // does not start a load. Never finish an older load on renderer reload.
      contents.on('did-navigate', () => {
        const previous = loads.get(id)
        loads.delete(id)
        restore.forget(id)
        if (previous) hold(previous.store.folderName, previous.store.settled())
        const runId = diagnostics.getRunId()
        if (!runId) return
        const store = createRecoveryStore({
          onExit(cleanup) {
            options.app.once('quit', cleanup)
            return () => { options.app.off('quit', cleanup) }
          },
          userData: userDataPath, appVersion: options.appVersion, runId, loadSeq: ++loadSeq,
          readWindowPins: () => options.readPins(id) ?? new Set(), now: () => new Date(),
        }, options.storeIo)
        loads.set(id, { store, discard: false })
      })
      contents.on('will-prevent-unload', () => {
        const current = loads.get(id)
        if (current) current.discard = false
      })
      editor.once('closed', () => {
        const current = loads.get(id)
        loads.delete(id)
        restore.forget(id)
        if (!current) return
        const finished = current.store.finish(current.discard ? 'discard' : 'normal')
        hold(current.store.folderName, finished)
        void finished.then(result => {
          if (!result.ok) diagnostics.recordRecovery({ ev: 'recovery-error', code: result.code })
          else if (current.discard) diagnostics.recordRecovery({ ev: 'recovery-clear', cause: 'window-discard' })
        })
      })
      return {
        // Called for each ordinary close attempt, not for the force-close continuation.
        beginAttempt() {
          const captured = loads.get(id)
          if (captured) captured.discard = false
          return () => {
            if (captured && captured === loads.get(id)) captured.discard = true
          }
        },
      }
    },
    openFolder,
    /**
     * RECOVERY-RENDERER-GONE1: the snapshots of that window's current load, for the wording of a dialog.
     * Main only (no IPC). Zero when there is no load, e.g. snapshots are off or the log has no run id.
     */
    async summarize(webContentsId: number): Promise<RecoverySummary> {
      try { return await loads.get(webContentsId)?.store.summary() ?? { count: 0, latestSavedAt: null } }
      catch { return { count: 0, latestSavedAt: null } }
    },
  }
}
