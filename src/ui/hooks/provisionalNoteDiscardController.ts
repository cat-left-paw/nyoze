/**
 * STICKY-NOTE-DISCARD-CONSISTENCY1: 明示的な破棄時の provisional note cleanup を
 * 実行する controller（DI / unit テスト対象）。
 *
 * document leave の authority 自体は既存の共通経路
 * （`confirmContinueWithUnsavedChanges` / save-before-close の close handshake）に
 * 残し、ここは「追跡済み provisional note を project 単位で 1 回ずつ取り除く」
 * だけを担当する。第二の document-leave state machine は作らない。
 *
 * fail-closed: 1 group でも失敗したら失敗を返す。呼び出し側は document leave /
 * close / quit を成功扱いにしてはならない。timer / polling / 再試行はしない。
 */

import {
  groupProvisionalNotesByProject,
  type ProvisionalNoteCleanupRequest,
  type ProvisionalNoteRecord,
} from '../../project/provisionalNoteCleanup'
import type { ProjectDiscardProvisionalNotesResult } from '../../project/projectIpcTypes'
import { currentUiMessage } from '../i18n/currentUiText'

export type ProvisionalNoteDiscardBridge = {
  discardProvisionalNotes: (
    filePath: string,
    request: ProvisionalNoteCleanupRequest,
  ) => Promise<ProjectDiscardProvisionalNotesResult>
}

export type ProvisionalNoteDiscardOutcome =
  | { kind: 'cleaned'; removedIds: string[] }
  | { kind: 'failed'; message: string; reason: string }

/**
 * 追跡済み provisional note を取り除く。
 *
 * 対象 0 件は正常系（bridge を呼ばず disk write も起こさない）。
 * bridge 未提供は失敗にする（cleanup できないまま破棄を通さないため）。
 */
export async function discardProvisionalNotes(
  bridge: ProvisionalNoteDiscardBridge | null,
  records: readonly ProvisionalNoteRecord[],
): Promise<ProvisionalNoteDiscardOutcome> {
  const groups = groupProvisionalNotesByProject(records)
  if (groups.length === 0) return { kind: 'cleaned', removedIds: [] }
  if (groups.length > 1) {
    // `notes.json` は project ごとに別ファイル・別 lock なので、2 番目の project で失敗したとき 1 番目の削除を巻き戻せない。
    // 「失敗したら本文も付箋も変更しない」という fail-closed 契約を破るくらいなら、1 件も書かずに拒否する（bridge を
    // 呼ぶ前。disk write 0）。
    return {
      kind: 'failed',
      message: currentUiMessage('noteMessage.discardMultiProject'),
      reason: 'multi-project-scope',
    }
  }
  if (!bridge) {
    return {
      kind: 'failed',
      message: currentUiMessage('noteMessage.discardError'),
      reason: 'bridge-unavailable',
    }
  }

  // ここへ来る時点で group は必ず 1 つ（＝write は最大 1 回）。
  const removedIds: string[] = []
  for (const group of groups) {
    let result: ProjectDiscardProvisionalNotesResult
    try {
      result = await bridge.discardProvisionalNotes(group.filePath, {
        projectRoot: group.projectRoot,
        entries: group.entries,
      })
    } catch {
      return {
        kind: 'failed',
        message: currentUiMessage('noteMessage.discardError'),
        reason: 'bridge-threw',
      }
    }
    if (!result.ok) {
      return {
        kind: 'failed',
        message: currentUiMessage('noteMessage.discardError'),
        reason: result.reason,
      }
    }
    for (const id of result.removedIds) {
      if (!removedIds.includes(id)) removedIds.push(id)
    }
  }
  return { kind: 'cleaned', removedIds }
}
