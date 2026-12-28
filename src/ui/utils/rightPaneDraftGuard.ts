import type { UiTextKey } from '../i18n/uiText'

/**
 * 右ペインの中の、保存していない下書き（作品タブの資料・作品名・Book、付箋の編集）を、欄を外す・窓を閉じる前に確かめる口。
 *
 * 右ペインは選んだタブの欄だけを描くので、タブを替えると欄ごと外れて下書きが消える。欄の側がここへ登録し、離れる側
 * （タブの切り替え・右ペインを閉じる・窓を閉じる）が聞く。下書きの中身は受け取らず、保存・破棄もしない。
 */
export type RightPaneDraft = {
  /** 保存していない下書きがあれば、窓を閉じるのを止めた時の知らせの文。無ければ null。何も変えない。 */
  unsavedNotice(): UiTextKey | null
  /** 離れる前の確認。保存していない下書きがあれば、欄の中に知らせを出して true（離れない）。 */
  requestLeave(): boolean
}

const drafts = new Set<RightPaneDraft>()

export function registerRightPaneDraft(draft: RightPaneDraft): () => void {
  drafts.add(draft)
  return () => { drafts.delete(draft) }
}

/** true は「離れない」。 */
export function requestRightPaneLeave(): boolean {
  for (const draft of [...drafts]) if (draft.requestLeave()) return true
  return false
}

export function readUnsavedRightPaneNotice(): UiTextKey | null {
  for (const draft of drafts) {
    const notice = draft.unsavedNotice()
    if (notice) return notice
  }
  return null
}
