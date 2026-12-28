/**
 * DOCUMENT-AUTOSAVE1: 利用者が始めた保存・未保存の確認・閉じる流れと、自動保存の順（設計 §3.4、規則 (d)）。
 *
 * - 利用者が始めた保存（保存・名前を付けて保存・閉じる前の保存・タブを閉じる時の保存）の間は、自動保存を始めない
 *   （`otherSaveInFlight`）。保存は、保存先を固定した後、進行中の自動保存の終わりを待ってから stat と本文を読む。
 * - 未保存の確認（保存・破棄・キャンセル）が出ている間も始めない。破棄を選んだ文書は、行が閉じる・置き換わる・
 *   きれいになるまで書かない（破棄した内容を、離脱の途中で元のファイルへ書かない）。
 * - 窓の閉じる流れ（main の知らせ）の間も始めない（`closing`）。
 *
 * ここは自動保存を「始めない」ための印だけを持つ。保存・離脱・閉じる・終了の判断はしない。
 */
import type { DocumentAutoSavePlanner } from './documentAutoSavePlanner'
import type { DocumentIdentity } from '../utils/saveTargetIdentity'

type GatePlanner = Pick<DocumentAutoSavePlanner, 'settled' | 'isWriting' | 'conditionsChanged'>
type GateRow = { id: string; documentInstanceId: string; dirty?: boolean; savedStat: unknown }

export function createDocumentSaveGate(planner: GatePlanner, readTabs: () => readonly GateRow[]) {
  let saves = 0
  let asking = 0
  let closeFlow = false
  const discarded = new Set<string>()

  return {
    otherSaveInFlight: () => saves > 0 || asking > 0,
    closing: () => closeFlow,
    /** main の知らせ（閉じる流れの始まり・窓を閉じずに終わった）と、保存・破棄を頼まれた時。 */
    setCloseFlow(open: boolean) {
      if (closeFlow === open) return
      closeFlow = open
      if (!open) planner.conditionsChanged()
    },
    /**
     * 利用者が始めた保存を包む。`run` は同期に呼ぶ（保存先の固定・barrier は今までと同じ同期の処理のまま）。
     * 終わったら条件を見直す（成功の時の再開は、完了の処理が `manualSaveSucceeded` で伝える）。
     */
    async runManualSave<T>(run: () => Promise<T>): Promise<T> {
      saves += 1
      try {
        return await run()
      } finally {
        saves -= 1
        planner.conditionsChanged()
      }
    },
    isWriting: () => planner.isWriting(),
    /** 進行中の自動保存の終わりを待ってから、押した時点で固定した保存先を返す。 */
    async settledWith<T>(captured: T): Promise<T> {
      await planner.settled()
      return captured
    },
    /**
     * 閉じる前の保存。同期に取った行の写し（`tabs`）は、進行中の自動保存が終わった後の stat へ直してから使う
     * （直さないと、自動保存が書いた直後の stat を古い基準と比べて、偽の衝突になる）。
     */
    async runCloseSave<T extends GateRow, R>(tabs: T[], attempt: () => Promise<R>): Promise<R> {
      saves += 1
      try {
        if (planner.isWriting()) {
          await planner.settled()
          const rows = readTabs()
          tabs.forEach((tab, index) => {
            const row = rows.find(candidate => candidate.id === tab.id && candidate.documentInstanceId === tab.documentInstanceId)
            if (row) tabs[index] = { ...tab, savedStat: row.savedStat }
          })
        }
        return await attempt()
      } finally {
        saves -= 1
        planner.conditionsChanged()
      }
    },
    /** 未保存の確認（保存・破棄・キャンセル）と、その後の保存・後始末の間。終わりでは条件を見直さない（離脱の続きを待つ）。 */
    async holdDuring<T>(run: () => Promise<T>): Promise<T> {
      asking += 1
      try {
        return await run()
      } finally {
        asking -= 1
      }
    },
    /** 確認で破棄を選んだ文書。 */
    discarding(document: DocumentIdentity) {
      discarded.add(document.documentInstanceId)
    },
    /** 破棄を選んだ文書が、まだ未保存のまま残っている（行が閉じた・置き換わった・きれいになったら外す）。 */
    isDiscarding(document: DocumentIdentity): boolean {
      if (!discarded.has(document.documentInstanceId)) return false
      const row = readTabs().find(tab => tab.documentInstanceId === document.documentInstanceId)
      if (row && row.dirty === true) return true
      discarded.delete(document.documentInstanceId)
      return false
    },
    saved(document: DocumentIdentity) {
      discarded.delete(document.documentInstanceId)
    },
    /**
     * ファイルをエディタへ読み込み終えた。同じファイルの読み直しでは `documentInstanceId` が変わらないので、
     * 残っていた破棄の印を外す（外さないと、次に打った時から手動の保存まで自動保存が止まる）。
     */
    loaded(document: DocumentIdentity) {
      discarded.delete(document.documentInstanceId)
    },
  }
}

export type DocumentSaveGate = ReturnType<typeof createDocumentSaveGate>
