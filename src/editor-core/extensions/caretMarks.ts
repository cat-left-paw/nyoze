import { Extension } from '@tiptap/core'
import { createCaretMarksPlugin } from '../features/caretMarks'

/** CARET-MARKS1: 範囲を選ばずに入れた装飾を、切るまで続ける（`features/caretMarks.ts`）。 */
export const CaretMarks = Extension.create<{ onChange: () => void }>({
  name: 'caretMarks',
  addOptions: () => ({ onChange: () => {} }),
  addProseMirrorPlugins() {
    return [createCaretMarksPlugin(this.options.onChange)]
  },
})
