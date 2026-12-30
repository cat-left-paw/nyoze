import type { NoteStatus, NyozeNote, NyozeNotesStore } from '../../project/noteStore'
import { toProjectRelativeFilePath } from '../../project/notePath'
import { computeNoteEntryFingerprint } from '../../project/provisionalNoteCleanup'
import type { NoteAnchorProjectBridge } from './noteAnchorInsertController'
import { getPlainFormattingUnavailableMessage, type PlainModeKind } from '../utils/plainModeCommandGate'
import { currentUiMessage } from '../i18n/currentUiText'

/**
 * 付箋 status の open ↔ resolved 遷移。
 * notes.json の status / updatedAt のみ更新し、本文 Markdown / marker には触れない。
 */

export type NoteStatusTransition = 'resolve' | 'reopen'

export type NoteStatusDeps = {
  getActiveFilePath: () => string | null
  isInternalDoc: () => boolean
  getPlainModeKind: () => PlainModeKind | null
  getBridge: () => NoteAnchorProjectBridge | null
}

export type NoteStatusPrepareResult =
  | { kind: 'ready'; activeFilePath: string }
  | { kind: 'blocked'; message: string }

export type NoteStatusCommitResult =
  | {
      kind: 'updated'
      id: string
      status: 'open' | 'resolved'
      /** STICKY-NOTE-LIFECYCLE1: 書き込んだ entry の fingerprint（provisional の record を更新する）。 */
      fingerprint: string
    }
  | { kind: 'failed'; message: string }

function expectedStatusForTransition(transition: NoteStatusTransition): NoteStatus {
  return transition === 'resolve' ? 'open' : 'resolved'
}

function nextStatusForTransition(transition: NoteStatusTransition): 'open' | 'resolved' {
  return transition === 'resolve' ? 'resolved' : 'open'
}

/** unit test 用: 対象 note の status だけ更新した store を返す。 */
export function buildNoteStatusStore(
  store: NyozeNotesStore,
  id: string,
  nextStatus: 'open' | 'resolved',
  now: string,
): NyozeNotesStore | null {
  const existing = store.notes[id]
  if (!existing) return null
  return {
    ...store,
    notes: {
      ...store.notes,
      [id]: {
        ...existing,
        status: nextStatus,
        updatedAt: now,
      },
    },
  }
}

export async function prepareNoteStatusUpdate(
  deps: NoteStatusDeps,
): Promise<NoteStatusPrepareResult> {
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

export async function commitNoteStatusUpdate(
  deps: NoteStatusDeps,
  options: {
    activeFilePath: string
    id: string
    transition: NoteStatusTransition
  },
): Promise<NoteStatusCommitResult> {
  const bridge = deps.getBridge()
  if (!bridge) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.unavailable') }
  }

  const resolved = await bridge.resolveForFile(options.activeFilePath)
  if (!resolved.ok || resolved.project === null) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.notInProject') }
  }
  const relativeFile = toProjectRelativeFilePath(
    resolved.project.projectRoot,
    options.activeFilePath,
  )
  if (relativeFile === null) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.notInProject') }
  }

  const notes = await bridge.readNotes(options.activeFilePath)
  if (!notes.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.storeReadError') }
  }

  const existing: NyozeNote | undefined = notes.store.notes[options.id]
  const expectedStatus = expectedStatusForTransition(options.transition)
  if (!existing || existing.status !== expectedStatus || existing.file !== relativeFile) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.statusNotFound') }
  }

  const nextStatus = nextStatusForTransition(options.transition)
  const now = new Date().toISOString()
  const store = buildNoteStatusStore(notes.store, options.id, nextStatus, now)
  if (!store) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.statusNotFound') }
  }

  const written = await bridge.writeNotes(options.activeFilePath, store)
  if (!written.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.writeError') }
  }

  return {
    kind: 'updated',
    id: options.id,
    status: nextStatus,
    fingerprint: computeNoteEntryFingerprint(store.notes[options.id]!),
  }
}
