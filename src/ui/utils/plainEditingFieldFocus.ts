import { isEditingFocusHandoffAllowed } from '../../editor-core/features/editingFocusOwnerRestore'

const PARAGRAPH_PLAIN_FIELD = 'textarea.tategaki-plain-overlay'

/**
 * 文書を開く操作の後の focus: Source Mode・段落プレーン編集のまま（同じ文書を開き直して、読み込まなかった時）なら、
 * その入力欄へ戻して true。隠れた本文へ focus を渡すと、続けて打った字がそこへ入る。どちらでもなければ false。
 * 奪ってよいかの規則は、本文へ戻す時（`focusCurrentEditingOwner`）と同じ。
 */
export function focusPlainEditingField(source: { focus(): void } | null, handoffFrom: Element | null, doc: Document = document): boolean {
  const field = source ?? doc.querySelector<HTMLTextAreaElement>(PARAGRAPH_PLAIN_FIELD)
  if (!field) return false
  if (isEditingFocusHandoffAllowed(doc.activeElement, handoffFrom, doc.hasFocus())) field.focus()
  return true
}
