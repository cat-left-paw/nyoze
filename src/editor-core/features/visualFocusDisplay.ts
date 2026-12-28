import type { Editor } from '@tiptap/core'
import { createVisualFocusCurrentLineController } from './visualFocusCurrentLine'
import { createVisualFocusDimCurtain } from './visualFocusDimCurtain'

export function createVisualFocusDisplay(
  options: Omit<Parameters<typeof createVisualFocusCurrentLineController>[0], 'view'> & {
    editor: Editor
    getDimEnabled(): boolean
  },
) {
  const currentLine = createVisualFocusCurrentLineController({ ...options, view: options.editor.view })
  const curtain = createVisualFocusDimCurtain({
    editor: options.editor,
    surface: options.editorSurface,
    getEnabled: options.getDimEnabled,
    getSourceModeActive: options.getIsSourceModeActive,
    getParagraphPlainActive: options.getIsParagraphPlainActive,
    getComposing: options.getIsComposing,
  })
  return {
    scheduleUpdate() {
      currentLine.scheduleUpdate()
      curtain.scheduleUpdate()
    },
    noteInputSurfaceDisplayChange(reason?: 'geometry') {
      currentLine.noteInputSurfaceDisplayChange()
      if (reason !== 'geometry') curtain.scheduleUpdate()
    },
    setCompositionCaretSource: currentLine.setCompositionCaretSource,
    destroy() {
      curtain.destroy()
      currentLine.destroy()
    },
  }
}
