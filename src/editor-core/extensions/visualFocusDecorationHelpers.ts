import type { EditorState } from '@tiptap/pm/state'

/** Resolved innermost textblock containing the selection head (Visual Focus active block). */
export type VisualFocusActiveTextblockRange = { from: number; to: number }

type ActiveResolveOpts = {
  getSourceModeActive: () => boolean
  getParagraphPlainActive: () => boolean
  getComposing: () => boolean
}

/**
 * Single source of truth for Phase 1 highlight and Phase 2 dimming: same guards as legacy block highlight.
 */
export function resolveVisualFocusActiveTextblockRange(
  state: EditorState,
  opts: ActiveResolveOpts,
): VisualFocusActiveTextblockRange | null {
  if (opts.getSourceModeActive() || opts.getParagraphPlainActive()) {
    return null
  }
  if (!state.selection.empty && !opts.getComposing()) {
    return null
  }

  const $head = state.selection.$head
  for (let ad = $head.depth; ad > 0; ad -= 1) {
    if ($head.node(ad).type.name === 'codeBlock') {
      return null
    }
  }

  for (let d = $head.depth; d > 0; d -= 1) {
    const node = $head.node(d)
    if (!node.isTextblock) {
      continue
    }
    const from = $head.before(d)
    const to = $head.after(d)
    return { from, to }
  }
  return null
}
