/**
 * DOCUMENT-AUTOSAVE1: 自動保存の書き込み（係の `write` の port の中身）。
 *
 * 手動の保存と同じ確かめ（保存先の行と `documentInstanceId`、改行コード、ディスクの stat、外の変更）を、
 * 確認の画面を出さずに通す。画面が要る場面（外で変更された・書けなかった）では書かずに結果だけを返し、
 * 係がその文書を止める。使わないもの: 確認の画面、`saveAs`、`allowConflictOverwrite`、
 * `commitParagraphPlainIfActive`、Source Mode の下書きの適用、barrier。
 *
 * - 今のタブ: 本文は、係が書くと決めた時の `peekMarkdown()`（依頼の `markdown`）。
 * - 離れたタブ: 行の `markdownSnapshot`（離れた時に確定した正本）。依頼の後に行が変わっていたら書かない。
 * - 成功では、共有の完了の処理（付箋 → clean → stat）が済んでから `'ok'` を返す（手動の保存は、これを待ってから
 *   stat と本文を読む）。
 */
import { applyEol, type EolKind } from '../../editor-core/io/eolHelper'
import {
  buildConflictAwareWriteFileOptions, detectExternalEditConflict, resolveStaleSaveBaselineAfterConflict,
  type ConflictAwareWriteFileOptions, type ConflictAwareWriteFileResult, type SavedFileStat,
} from '../utils/externalEditConflict'
import { buildExpectedDiskMarkdown } from '../utils/saveDocumentFirstWins'
import type { DocumentIdentity } from '../utils/saveTargetIdentity'
import type { DocumentAutoSaveResult, DocumentAutoSaveWrite } from './documentAutoSavePlanner'
import type { DocumentSaveCompletionInput } from './documentSaveCompletion'

export type DocumentAutoSaveRow = {
  id: string
  documentInstanceId: string
  internalDocId?: unknown
  filePath: string | null
  savedStat: SavedFileStat
  eol: EolKind
  markdownSnapshot: string
  cleanMarkdownSnapshot: string
}

export type DocumentAutoSaveFs = {
  getFileStat(filePath: string): Promise<{ mtimeMs: number; size: number } | null>
  readFile?(filePath: string): Promise<{ ok: true; content: string } | { ok: false } | null>
  writeFile(filePath: string, content: string, options?: ConflictAwareWriteFileOptions): Promise<ConflictAwareWriteFileResult | null>
}

export type DocumentAutoSaveWriterDeps = {
  readTabs(): readonly DocumentAutoSaveRow[]
  readActiveTabId(): string
  /** 保存先の行があり、同じ文書のまま（`saveTargetRefusal` と同じ判定。知らせは出さない）。 */
  canWrite(target: DocumentIdentity): boolean
  /** 待ちの間に始まった、書いてはいけない場面（閉じる流れ・未保存の確認・破棄を選んだ文書）。 */
  mustNotWrite(target: DocumentIdentity): boolean
  fs(): DocumentAutoSaveFs | null
  /** 手動の保存と共有の完了の処理。 */
  complete(input: DocumentSaveCompletionInput): Promise<void>
  /** 試験の口（製品では何もしない）。 */
  beforeCompletion?(): Promise<void>
}

export function createDocumentAutoSaveWriter(deps: DocumentAutoSaveWriterDeps) {
  async function run(request: DocumentAutoSaveWrite): Promise<DocumentAutoSaveResult> {
    const identity: DocumentIdentity = { tabId: request.tabId, documentInstanceId: request.documentInstanceId }
    const row = deps.readTabs().find(tab => tab.id === request.tabId)
    // 書く前に条件が外れていた: 行が無い・別の文書・無題・組み込み、今のタブ／離れたタブの別が依頼と違う。
    if (!row || row.documentInstanceId !== request.documentInstanceId || row.internalDocId || row.filePath === null) return 'skipped'
    if ((request.target === 'active') !== (row.id === deps.readActiveTabId())) return 'skipped'
    if (request.target === 'background' && row.markdownSnapshot !== request.markdown) return 'skipped'
    if (deps.mustNotWrite(identity)) return 'skipped'
    const fs = deps.fs()
    if (!fs) return 'failed'
    const filePath = row.filePath
    const diskMarkdown = applyEol(request.markdown, row.eol)
    // 基準の stat が無い保存先は、外の変更を確かめられない。確認なしでは上書きしない（手動の保存に任せる）。
    let baseline = row.savedStat
    if (!baseline) return 'failed'
    const current = await fs.getFileStat(filePath).catch(() => null)
    const liveStat = current ? { mtimeMs: current.mtimeMs, size: current.size } : null
    const conflict = detectExternalEditConflict(baseline, liveStat)
    if (conflict) {
      const disk = fs.readFile ? await fs.readFile(filePath).catch(() => null) : null
      const stale = resolveStaleSaveBaselineAfterConflict({
        conflict, currentStat: liveStat,
        diskMarkdown: disk?.ok === true ? disk.content : null,
        expectedDiskMarkdown: buildExpectedDiskMarkdown(row.cleanMarkdownSnapshot, row.eol),
      })
      // 本当の衝突: 書かずに止める（確認の画面は、次の手動の保存が出す）。
      if (stale.kind !== 'stale-baseline') return 'conflict'
      baseline = stale.baseline
    }
    // 書き込みの直前: 保存先の行と文書（待ちの間に閉じられた・置き換わった）と、待ちの間に始まった流れ。
    if (!deps.canWrite(identity) || deps.mustNotWrite(identity)) return 'skipped'
    const result = await fs.writeFile(filePath, diskMarkdown, buildConflictAwareWriteFileOptions(baseline, false, { backup: request.backup })).catch(() => null)
    if (!result?.saved) return result?.conflictKind ? 'conflict' : 'failed'
    if (result.backupWarning) console.warn('[Nyoze] autosave:', result.backupWarning)
    await deps.beforeCompletion?.()
    await deps.complete({ identity, filePath, markdown: request.markdown, diskMarkdown })
    return 'ok'
  }

  return (request: DocumentAutoSaveWrite, done: (result: DocumentAutoSaveResult) => void): void => {
    run(request).then(done, () => done('failed'))
  }
}
