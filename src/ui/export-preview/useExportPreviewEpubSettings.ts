/**
 * PUBLICATION-EXPORT-PV-4b: EPUB のタブの設定の欄の値（窓の UI が持つ）。
 *
 * - 開くたび（`sessionId` が変わったら）に、編集の窓が渡した値（`settings.json` の `document.epub`・`book.epub` の枠。対話の初期値と
 *   同じ）へ戻す。変えた値は main へ送り（`epub-settings`）、main が 300 ms まとめて作り直す。
 * - PDF・Web Book の設定の欄とは別の値（ほかの形の値を変えない）。PDF だけの動き（簡易表紙で「情報の後で改ページ」を覚えて戻す、
 *   奇数ページ起こしなど）は持たない。簡易表紙と「情報の後で改ページ」の連動は、右の欄（`ExportPreviewEpubInspector`）が対話と同じ
 *   向きで行う。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  type ExternalExportOptionsSelection,
} from '../../settings/externalExportOptionsDefaults'
import type { ExportPreviewState } from './exportPreviewProtocol'

export type ExportPreviewEpubSettings = {
  selection: ExternalExportOptionsSelection
  patch: (next: Partial<ExternalExportOptionsSelection>) => void
  ready: boolean
}

export function useExportPreviewEpubSettings(state: ExportPreviewState | null): ExportPreviewEpubSettings {
  const sessionId = state?.sessionId ?? 0
  const initial = state?.epub?.initialSettings ?? null
  const [session, setSession] = useState<{ id: number; selection: ExternalExportOptionsSelection | null }>({ id: 0, selection: null })
  /** 最後に main へ送った値（開いたときの値を含む。同じ値を送り直さない）。 */
  const sentRef = useRef<ExternalExportOptionsSelection | null>(null)

  // 開き直したら、開いたときの値へ戻す（描画の中で 1 回だけ置き直す）。
  const current = session.id === sessionId ? session : { id: sessionId, selection: initial }
  if (current !== session) {
    setSession(current)
    sentRef.current = initial
  }
  const selection = current.selection ?? DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION

  const patch = useCallback((next: Partial<ExternalExportOptionsSelection>) => {
    setSession((previous) => ({ id: previous.id, selection: { ...(previous.selection ?? DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION), ...next } }))
  }, [])

  const changed = current.selection
  useEffect(() => {
    if (!changed || changed === sentRef.current) return
    sentRef.current = changed
    void window.nyozeExportPreview?.command({ kind: 'epub-settings', selection: changed })
  }, [changed])

  return { selection, patch, ready: current.selection !== null }
}
