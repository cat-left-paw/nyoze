import type { NyozeNote, NyozeNotesStore } from '../../project/noteStore'
import type { NoteAnchorProjectBridge } from './noteAnchorInsertController'
import { getPlainFormattingUnavailableMessage, type PlainModeKind } from '../utils/plainModeCommandGate'
import { currentUiMessage } from '../i18n/currentUiText'

/**
 * orphan note（本文 marker なし open note）の整理。
 * notes.json の status を deleted にする soft delete のみ。本文 PM doc / Markdown には触れない。
 */

export type NoteOrphanDeleteDeps = {
  getActiveFilePath: () => string | null
  isInternalDoc: () => boolean
  getPlainModeKind: () => PlainModeKind | null
  getBridge: () => NoteAnchorProjectBridge | null
  /** 現 PM doc 内に存在する noteAnchor id。orphan 削除の安全確認用。 */
  getAnchoredNoteIds: () => ReadonlySet<string>
}

export type NoteOrphanDeletePrepareResult =
  | { kind: 'ready'; activeFilePath: string }
  | { kind: 'blocked'; message: string }

export type NoteOrphanDeleteCommitResult =
  | { kind: 'deleted'; id: string }
  | { kind: 'failed'; message: string }

/** unit test 用: 対象 note だけ soft delete した store を返す。 */
export function buildOrphanNoteSoftDeleteStore(
  store: NyozeNotesStore,
  id: string,
  now: string,
): NyozeNotesStore | null {
  const existing = store.notes[id]
  if (!existing || existing.status !== 'open') return null
  // STICKY-NOTE-STORE-FIELD-PRESERVATION1: store 全体を保持して `notes` だけ更新する。
  return {
    ...store,
    notes: {
      ...store.notes,
      [id]: {
        ...existing,
        status: 'deleted',
        updatedAt: now,
      },
    },
  }
}

export async function prepareOrphanNoteDelete(
  deps: NoteOrphanDeleteDeps,
): Promise<NoteOrphanDeletePrepareResult> {
  if (deps.isInternalDoc()) {
    return { kind: 'blocked', message: currentUiMessage('noteMessage.unavailable') }
  }
  const plainModeKind = deps.getPlainModeKind()
  if (plainModeKind !== null) {
    return { kind: 'blocked', message: getPlainFormattingUnavailableMessage(plainModeKind) }
  }
  const activeFilePath = deps.getActiveFilePath()
  if (!activeFilePath) {
    return { kind: 'blocked', message: currentUiMessage('noteMessage.unsavedFile') }
  }
  const bridge = deps.getBridge()
  if (!bridge) {
    return { kind: 'blocked', message: currentUiMessage('noteMessage.unavailable') }
  }

  const resolved = await bridge.resolveForFile(activeFilePath)
  if (!resolved.ok || resolved.project === null) {
    return { kind: 'blocked', message: currentUiMessage('noteMessage.notInProject') }
  }

  const notes = await bridge.readNotes(activeFilePath)
  if (!notes.ok) {
    return { kind: 'blocked', message: currentUiMessage('noteMessage.storeReadError') }
  }

  return { kind: 'ready', activeFilePath }
}

export async function commitOrphanNoteDelete(
  deps: NoteOrphanDeleteDeps,
  options: {
    activeFilePath: string
    id: string
  },
): Promise<NoteOrphanDeleteCommitResult> {
  if (deps.getAnchoredNoteIds().has(options.id)) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.orphanHasMarker') }
  }

  const bridge = deps.getBridge()
  if (!bridge) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.unavailable') }
  }

  const notes = await bridge.readNotes(options.activeFilePath)
  if (!notes.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.storeReadError') }
  }

  const existing: NyozeNote | undefined = notes.store.notes[options.id]
  if (!existing || existing.status !== 'open') {
    return { kind: 'failed', message: currentUiMessage('noteMessage.deleteNotFound') }
  }

  const now = new Date().toISOString()
  const store = buildOrphanNoteSoftDeleteStore(notes.store, options.id, now)
  if (!store) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.deleteNotFound') }
  }

  const written = await bridge.writeNotes(options.activeFilePath, store)
  if (!written.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.writeError') }
  }

  return { kind: 'deleted', id: options.id }
}
