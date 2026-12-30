import {
  addStickyNoteTag,
  applyTagSlotDrafts,
  padTagSlotsToSix,
  removeStickyNoteTag,
  renameStickyNoteTag,
  STICKY_NOTE_TAG_LABEL_MAX_LENGTH,
  type StickyNoteTagSlotDraft,
  type TagManagerError,
  type TagSlotValidationError,
} from '../../project/noteTags'
import type { NyozeNotesStore } from '../../project/noteStore'
import type { NoteAnchorProjectBridge } from './noteAnchorInsertController'
import { getPlainFormattingUnavailableMessage, type PlainModeKind } from '../utils/plainModeCommandGate'
import { currentUiMessage } from '../i18n/currentUiText'

/**
 * Project 単位の付箋タグスロット編集。
 * notes.json の stickyNoteTags のみ更新し、本文 Markdown / marker には触れない。
 */

export type NoteTagSlotsDeps = {
  getActiveFilePath: () => string | null
  isInternalDoc: () => boolean
  getPlainModeKind: () => PlainModeKind | null
  getBridge: () => NoteAnchorProjectBridge | null
}

export type NoteTagSlotsPrepareResult =
  | { kind: 'ready'; activeFilePath: string }
  | { kind: 'blocked'; message: string }

export type NoteTagSlotsCommitResult =
  | { kind: 'saved' }
  | { kind: 'failed'; message: string }
  | { kind: 'validation-failed'; error: TagSlotValidationError }

export type NoteTagSlotsSaveResult =
  | { kind: 'saved' }
  | { kind: 'failed'; message: string }
  | { kind: 'cancelled' }

export type NoteTagManagerSaveResult =
  | { kind: 'saved' }
  | { kind: 'failed'; message: string }
  | { kind: 'cancelled' }

export function tagManagerValidationMessage(error: TagManagerError): string {
  switch (error.kind) {
    case 'duplicate-label':
      return currentUiMessage('noteTagError.duplicate', { name: error.label })
    case 'empty-label':
      return currentUiMessage('noteTagError.empty')
    case 'label-too-long':
      return currentUiMessage('noteTagError.tooLong', { max: STICKY_NOTE_TAG_LABEL_MAX_LENGTH })
    case 'max-tags':
      return currentUiMessage('noteTagError.tooMany')
    case 'tag-not-found':
      return currentUiMessage('noteTagError.notFound')
    default:
      return currentUiMessage('noteTagError.saveFailed')
  }
}

export function tagSlotValidationMessage(error: TagSlotValidationError): string {
  switch (error.kind) {
    case 'duplicate-label':
      return currentUiMessage('noteTagError.duplicate', { name: error.label })
    case 'in-use':
      return currentUiMessage('noteTagError.inUse')
    case 'label-too-long':
      return currentUiMessage('noteTagError.tooLong', { max: STICKY_NOTE_TAG_LABEL_MAX_LENGTH })
    case 'invalid-slots':
      return currentUiMessage('noteTagError.invalidSlots')
    default:
      return currentUiMessage('noteTagError.saveFailed')
  }
}

/** unit test 用: スロット draft を適用した store を返す。 */
export function buildTagSlotsStore(
  store: NyozeNotesStore,
  drafts: readonly StickyNoteTagSlotDraft[],
): { store: NyozeNotesStore } | { error: TagSlotValidationError } {
  const previousSlots = padTagSlotsToSix(store.stickyNoteTags)
  return applyTagSlotDrafts(store, drafts, previousSlots)
}

export async function prepareNoteTagSlotsSave(
  deps: NoteTagSlotsDeps,
): Promise<NoteTagSlotsPrepareResult> {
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

export async function commitNoteTagSlotsSave(
  deps: NoteTagSlotsDeps,
  options: {
    activeFilePath: string
    drafts: readonly StickyNoteTagSlotDraft[]
  },
): Promise<NoteTagSlotsCommitResult> {
  const bridge = deps.getBridge()
  if (!bridge) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.unavailable') }
  }

  const resolved = await bridge.resolveForFile(options.activeFilePath)
  if (!resolved.ok || resolved.project === null) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.notInProject') }
  }

  const notes = await bridge.readNotes(options.activeFilePath)
  if (!notes.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.storeReadError') }
  }

  const applied = buildTagSlotsStore(notes.store, options.drafts)
  if ('error' in applied) {
    return { kind: 'validation-failed', error: applied.error }
  }

  const written = await bridge.writeNotes(options.activeFilePath, applied.store)
  if (!written.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.tagWriteError') }
  }

  return { kind: 'saved' }
}

export type NoteTagManagerCommitResult =
  | { kind: 'saved' }
  | { kind: 'failed'; message: string }
  | { kind: 'validation-failed'; error: TagManagerError }

async function commitNoteTagMutation(
  deps: NoteTagSlotsDeps,
  options: {
    activeFilePath: string
    apply: (store: NyozeNotesStore) => { store: NyozeNotesStore } | { error: TagManagerError }
  },
): Promise<NoteTagManagerCommitResult> {
  const bridge = deps.getBridge()
  if (!bridge) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.unavailable') }
  }

  const resolved = await bridge.resolveForFile(options.activeFilePath)
  if (!resolved.ok || resolved.project === null) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.notInProject') }
  }

  const notes = await bridge.readNotes(options.activeFilePath)
  if (!notes.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.storeReadError') }
  }

  const applied = options.apply(notes.store)
  if ('error' in applied) {
    return { kind: 'validation-failed', error: applied.error }
  }

  const written = await bridge.writeNotes(options.activeFilePath, applied.store)
  if (!written.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.tagWriteError') }
  }

  return { kind: 'saved' }
}

export async function commitNoteTagAdd(
  deps: NoteTagSlotsDeps,
  options: { activeFilePath: string; label: string },
): Promise<NoteTagManagerCommitResult> {
  return commitNoteTagMutation(deps, {
    activeFilePath: options.activeFilePath,
    apply: (store) => addStickyNoteTag(store, options.label),
  })
}

export async function commitNoteTagRename(
  deps: NoteTagSlotsDeps,
  options: { activeFilePath: string; tagId: string; label: string },
): Promise<NoteTagManagerCommitResult> {
  return commitNoteTagMutation(deps, {
    activeFilePath: options.activeFilePath,
    apply: (store) => renameStickyNoteTag(store, options.tagId, options.label),
  })
}

export async function commitNoteTagDelete(
  deps: NoteTagSlotsDeps,
  options: { activeFilePath: string; tagId: string },
): Promise<NoteTagManagerCommitResult> {
  return commitNoteTagMutation(deps, {
    activeFilePath: options.activeFilePath,
    apply: (store) => removeStickyNoteTag(store, options.tagId),
  })
}
