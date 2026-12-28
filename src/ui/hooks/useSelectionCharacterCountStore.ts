import { useEffect, useState } from 'react'
import type { EditorCoreHandle } from '../../editor-core/types'
import { createSelectionCharacterCountStore, type SelectionCharacterCountStore } from './selectionCharacterCountStore'

/**
 * EDITOR-SELECTION-CHARCOUNT1: 選択範囲の文字数の store を 1 つ作り、editor の state の変化（`onViewStateUpdate`）を渡す。
 * App の state は持たない。数えるかどうか（購読）は表示の部品が決める。
 */
export function useSelectionCharacterCountStore(
  coreRef: { current: EditorCoreHandle | null },
  coreReady: boolean,
): SelectionCharacterCountStore {
  const [store] = useState(() => createSelectionCharacterCountStore({ readState: () => coreRef.current?.getEditorState() ?? null }))
  useEffect(() => {
    const core = coreRef.current
    if (!coreReady || !core) return
    const unsubscribe = core.onViewStateUpdate(store.noteStateChange)
    store.noteStateChange()
    return unsubscribe
  }, [coreReady, coreRef, store])
  return store
}
