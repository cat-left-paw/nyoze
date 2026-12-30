import type { AnyExtension } from '@tiptap/core'
import { HARD_BREAK_NODE_NAME } from '../io/hardBreakSource'

/**
 * LINEBREAK-SOURCE1: StarterKit の `hardBreak` に、ファイルでの書き方（改行の前の半角空白、または `\`）を持つ
 * 属性 `raw` を足す。既定は空（通常の改行）。エディタの DOM には出さない（表示は変わらない）。
 */
export function withHardBreakSource(extension: AnyExtension): AnyExtension {
  if (extension.name !== HARD_BREAK_NODE_NAME) return extension
  return extension.extend({
    addAttributes: () => ({ raw: { default: '', rendered: false } }),
  })
}
