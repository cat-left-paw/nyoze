import type { Plugin } from '@tiptap/pm/state'

/**
 * PUBLICATION-EXPORT-S1-DEPS: Tiptap を 3.26.0 から 3.34.0 へ上げたときに、StarterKit の子の既定に加わった動きの
 * うち、キー操作・貼り付けで文書を変えるものを、更新の前の動きのまま止める（依存の更新で製品の動きを変えない）。
 *
 * - `listKeymap` の Tab（3.30.0）: リストの直後の段落の先頭で Tab を押すと、その段落をリストの最後の項目へ移す。
 *   Nyoze では、リストの外の Tab はエディタの外へ focus を移す（以前の入力方式）・入力面で止める（PIS）。
 * - `orderedList` の貼り付けの plugin（3.27.0）: HTML のない貼り付けで、すべての行が `1.`・`a)`・`i.` などの
 *   番号つきの行なら番号つきリストとして入れる。Nyoze の貼り付けの handler（`editorPropsPaste.ts`）が受けない
 *   場面（コードブロックの中など）で、文字の貼り付けがリストになる。
 *
 * コードブロックの ArrowUp（3.29.0 の `exitOnArrowUp`）は `codeBlockHighlight.ts` の `configure` で止める。
 * 止めた動きを使うかどうかは、製品の判断として別に決める。
 */

type ShortcutMap = Record<string, unknown>

type PinnableExtension = {
  name: string
  extend: (config: Record<string, unknown>) => unknown
}

/** `listKeymap` から外すキー。 */
export const PINNED_LIST_KEYMAP_REMOVED_SHORTCUTS = ['Tab'] as const

/**
 * StarterKit の子の拡張を、更新の前の動きに保つ形にする。対象でない拡張は同じものを返す
 * （名前・順序・schema は変わらない）。
 */
export function keepPreUpdateTiptapBehavior<T>(extension: T): T {
  const target = extension as unknown as PinnableExtension
  if (target.name === 'listKeymap') {
    return target.extend({
      addKeyboardShortcuts(this: { parent?: () => ShortcutMap }) {
        const shortcuts: ShortcutMap = { ...(this.parent?.() ?? {}) }
        for (const key of PINNED_LIST_KEYMAP_REMOVED_SHORTCUTS) delete shortcuts[key]
        return shortcuts
      },
    }) as T
  }
  if (target.name === 'orderedList') {
    return target.extend({
      addProseMirrorPlugins(this: { parent?: () => Plugin[] }) {
        return (this.parent?.() ?? []).filter((plugin) => typeof plugin.props.handlePaste !== 'function')
      },
    }) as T
  }
  return extension
}
