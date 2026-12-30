import type { NoteAnchorProjectBridge } from './noteAnchorInsertController'
import { toProjectRelativeFilePath } from '../../project/notePath'
import { getPlainFormattingUnavailableMessage, type PlainModeKind } from '../utils/plainModeCommandGate'
import { currentUiMessage } from '../i18n/currentUiText'

/**
 * 付箋専用削除（STICKY-NOTE-LIFECYCLE1 で「仮の削除」になった）:
 * 1. notes.json の entry が open で現行文書に属することを確かめる（読むだけ）
 * 2. 本文 anchor を削除する（meta 付き transaction 1、history 1）
 *
 * notes.json は**ここでは書かない**。呼び出し側が削除の record を追跡し、本文の保存で
 * 「保存した本文に anchor がなければ `deleted`」と確定する（`pendingNoteDeletion.ts`）。
 * Undo で anchor が戻れば付箋も戻る。破棄では record を捨てるだけで、本文は disk のまま。
 */

export type NoteAnchorDeleteDeps = {
  getActiveFilePath: () => string | null
  isInternalDoc: () => boolean
  getPlainModeKind: () => PlainModeKind | null
  getBridge: () => NoteAnchorProjectBridge | null
  removeAnchor: (id: string) => boolean
}

export type NoteAnchorDeletePrepareResult =
  | { kind: 'ready'; activeFilePath: string }
  | { kind: 'blocked'; message: string }

export type NoteAnchorDeleteCommitResult =
  | {
      kind: 'deleted'
      id: string
      /** 呼び出し側が tab identity を足して、仮の削除として追跡する。 */
      tracking: { projectRoot: string; relativeFile: string }
    }
  | { kind: 'failed'; message: string }

export async function prepareNoteAnchorDelete(
  deps: NoteAnchorDeleteDeps,
): Promise<NoteAnchorDeletePrepareResult> {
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

export async function commitNoteAnchorDelete(
  deps: NoteAnchorDeleteDeps,
  options: {
    activeFilePath: string
    id: string
  },
): Promise<NoteAnchorDeleteCommitResult> {
  const bridge = deps.getBridge()
  if (!bridge) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.unavailable') }
  }

  const resolved = await bridge.resolveForFile(options.activeFilePath)
  if (!resolved.ok || resolved.project === null) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.notInProject') }
  }
  const relativeFile = toProjectRelativeFilePath(resolved.project.projectRoot, options.activeFilePath)
  if (relativeFile === null) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.notInProject') }
  }

  const notes = await bridge.readNotes(options.activeFilePath)
  if (!notes.ok) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.storeReadError') }
  }

  const existing = notes.store.notes[options.id]
  if (!existing || existing.status !== 'open' || existing.file !== relativeFile) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.deleteNotFound') }
  }

  if (!deps.removeAnchor(options.id)) {
    return { kind: 'failed', message: currentUiMessage('noteMessage.markerRemoveError') }
  }

  // notes.json はここでは書かない（仮の削除。確定は本文の保存で行う）。
  return {
    kind: 'deleted',
    id: options.id,
    tracking: { projectRoot: resolved.project.projectRoot, relativeFile },
  }
}
