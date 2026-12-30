import { useCallback, useEffect, useRef } from 'react'
import { editMarksVisibility } from '../../editor-core/features'
import { loadSettingsJson, patchSettingsJson } from '../../settings/storage'

/**
 * EDIT-MARKS1: 「表示 > 編集記号を表示」。値は `settings.json` の `editMarksVisible`（既定は表示しない。全部のタブで共通）。
 * 切り替えは表示だけなので、文書の barrier は通さない。メニューのチェックは、main が設定の書き込みを受けて合わせる。
 */
export function useEditMarks(): (command: string) => boolean {
  const loadedRef = useRef<Promise<void> | null>(null)
  useEffect(() => {
    let cancelled = false
    loadedRef.current = loadSettingsJson().then((settings) => {
      if (!cancelled) editMarksVisibility.set(settings?.editMarksVisible === true)
    })
    return () => { cancelled = true }
  }, [])
  return useCallback((command) => {
    if (command !== 'menu:toggle-edit-marks') return false
    // 起動の直後に押されても、保存した値を読み終えてから反対にする（メニューのチェックは、もう保存した値を出している）。
    void Promise.resolve(loadedRef.current).then(() => {
      const next = !editMarksVisibility.get()
      editMarksVisibility.set(next)
      return patchSettingsJson({ editMarksVisible: next })
    })
    return true
  }, [])
}
