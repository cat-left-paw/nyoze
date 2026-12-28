import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PmNode } from '@tiptap/pm/model'
import type { EditorState } from '@tiptap/pm/state'
import { resolveVisualFocusActiveTextblockRange } from './visualFocusDecorationHelpers'

const ACTIVE_BLOCK_CLASS = 'nyoze-visual-focus-active-block'

export const visualFocusBlockDecorationKey = new PluginKey('nyozeVisualFocusBlock')

export type VisualFocusBlockDecorationOptions = {
  getBlockHighlightEnabled: () => boolean
  getSourceModeActive: () => boolean
  getParagraphPlainActive: () => boolean
  /**
   * Live IME composition (PM/DOM). Used only to treat composition-range selection like collapsed:
   * conversion underline spans are non-empty selections but should keep the active block highlight.
   */
  getComposing: () => boolean
}

const decorationCache = new WeakMap<PmNode, { key: string; decorations: DecorationSet }>()

export function buildVisualFocusBlockDecorations(
  state: EditorState,
  options: VisualFocusBlockDecorationOptions,
): DecorationSet {
  if (!options.getBlockHighlightEnabled()) {
    return DecorationSet.empty
  }

  const activeRange = resolveVisualFocusActiveTextblockRange(state, {
    getSourceModeActive: options.getSourceModeActive,
    getParagraphPlainActive: options.getParagraphPlainActive,
    getComposing: options.getComposing,
  })
  if (!activeRange) {
    return DecorationSet.empty
  }

  const key = `${activeRange.from}:${activeRange.to}`
  const cached = decorationCache.get(state.doc)
  if (cached?.key === key) return cached.decorations
  const decorations = DecorationSet.create(state.doc, [
    Decoration.node(activeRange.from, activeRange.to, {
      class: ACTIVE_BLOCK_CLASS,
      'data-visual-focus-active-block': 'true',
    }),
  ])
  decorationCache.set(state.doc, { key, decorations })
  return decorations
}

function createVisualFocusBlockDecorationPlugin(
  options: VisualFocusBlockDecorationOptions,
): Plugin {
  return new Plugin({
    key: visualFocusBlockDecorationKey,
    props: {
      decorations(state) {
        return buildVisualFocusBlockDecorations(state, options)
      },
    },
  })
}

export const VisualFocusBlockDecoration = Extension.create<VisualFocusBlockDecorationOptions>({
  name: 'visualFocusBlockDecoration',

  addOptions() {
    return {
      getBlockHighlightEnabled: () => false,
      getSourceModeActive: () => false,
      getParagraphPlainActive: () => false,
      getComposing: () => false,
    }
  },

  addProseMirrorPlugins() {
    return [createVisualFocusBlockDecorationPlugin(this.options)]
  },
})
