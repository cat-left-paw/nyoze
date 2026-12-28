/**
 * DOCUMENT-AUTOSAVE1: 本文をディスクへ書けた後の完了の処理（手動の保存と自動保存で共有する 1 つの定義）。
 *
 * 順は、付箋の確定（notes.json）→ 行の clean を書いた本文にして未保存を計算し直す（`saveIdentity.complete`）→ stat の更新。
 * 第二の完了処理を書かない（自動保存の後の状態を、手動の保存の後と同じにするため）。
 */
import type { DocumentIdentity } from '../utils/saveTargetIdentity'

export type DocumentSaveCompletionDeps = {
  /** STICKY-NOTE-LIFECYCLE1: 追跡中の付箋を、保存した本文の anchor の有無へ合わせる。 */
  reconcileNotes(saved: { tabId: string; filePath: string | null; markdown: string }): Promise<boolean>
  /** SAVE-TARGET-IDENTITY1: clean を書いた本文にし、その場の本文で未保存を計算し直す。 */
  complete(target: DocumentIdentity, markdown: string): void
  refreshActiveStat(filePath: string, identity: DocumentIdentity): Promise<unknown>
  patchSavedStat(tabId: string, filePath: string, identity: DocumentIdentity): Promise<unknown>
}

export type DocumentSaveCompletionInput = {
  identity: DocumentIdentity
  filePath: string
  /** 改行コードを当てる前の本文（行の clean になる）。 */
  markdown: string
  /** ディスクへ書いた本文（改行コードを当てた後）。 */
  diskMarkdown: string
}

export async function completeDocumentSave(deps: DocumentSaveCompletionDeps, input: DocumentSaveCompletionInput): Promise<void> {
  await deps.reconcileNotes({ tabId: input.identity.tabId, filePath: input.filePath, markdown: input.diskMarkdown })
  deps.complete(input.identity, input.markdown)
  await Promise.all([
    deps.refreshActiveStat(input.filePath, input.identity),
    deps.patchSavedStat(input.identity.tabId, input.filePath, input.identity),
  ])
}
