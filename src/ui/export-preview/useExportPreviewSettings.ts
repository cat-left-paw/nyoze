/**
 * PUBLICATION-EXPORT-PV-1b: プレビューの窓の設定の欄の状態（設定の対話と同じ hook を使う）。
 *
 * - 値は窓の UI が持ち、開くたび（`sessionId` が変わったら）に、編集の窓が渡した値（対話と同じ保存してある値）へ戻す。
 * - 版面（`usePdfLayoutForm`）と柱・ノンブル（`usePdfFurnitureForm`）は、対話と同じ hook。版面の計算に使う書字方向は、
 *   main が決めた値（単体の文書は要求、Book は本の書字方向 ?? 画面の表示）。
 * - 利用者が変えた値は、版面が紙に収まる間（`blocked` でない間）だけ main へ送る（main が 300 ms まとめて作り直す）。
 *   収まらない間は送らない（作り直さない）。対話と同じ文は、版面の項目の部品が出す。
 */
import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import {
  DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  type ExternalExportOptionsSelection,
} from '../../settings/externalExportOptionsDefaults'
import { usePdfFurnitureForm, type PdfFurnitureForm } from '../hooks/usePdfFurnitureForm'
import { usePdfLayoutForm, type PdfLayoutForm } from '../hooks/usePdfLayoutForm'
import type { ExportPreviewState } from './exportPreviewProtocol'

export type ExportPreviewSettings = {
  selection: ExternalExportOptionsSelection
  setSelection: Dispatch<SetStateAction<ExternalExportOptionsSelection>>
  breakAfterBeforeTitlePageRef: MutableRefObject<boolean | null>
  pdfLayout: PdfLayoutForm
  pdfFurniture: PdfFurnitureForm
  /** 版面が紙に収まらない・範囲の外の文字がある（作り直さない。「書き出す…」と「既定として保存」を押せない）。 */
  blocked: boolean
  /** 設定の欄の値を受け取った（開いた後）。 */
  ready: boolean
}

export function useExportPreviewSettings(state: ExportPreviewState | null): ExportPreviewSettings {
  const sessionId = state?.sessionId ?? 0
  const initial = state?.initialSettings ?? null
  const [session, setSession] = useState<{ id: number; selection: ExternalExportOptionsSelection | null }>({ id: 0, selection: null })
  const breakAfterBeforeTitlePageRef = useRef<boolean | null>(null)
  /** 最後に main へ送った値（開いたときの値を含む。同じ値を送り直さない）。 */
  const sentRef = useRef<ExternalExportOptionsSelection | null>(null)

  // 開き直したら、開いたときの値へ戻す（描画の中で 1 回だけ置き直す）。
  const current = session.id === sessionId ? session : { id: sessionId, selection: initial }
  if (current !== session) {
    setSession(current)
    breakAfterBeforeTitlePageRef.current = null
    sentRef.current = initial
  }
  const selection = current.selection ?? DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION

  const setSelection = useCallback<Dispatch<SetStateAction<ExternalExportOptionsSelection>>>((next) => {
    setSession((previous) => {
      const base = previous.selection ?? DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION
      return { id: previous.id, selection: typeof next === 'function' ? next(base) : next }
    })
  }, [])
  const onChange = useCallback((patch: Partial<ExternalExportOptionsSelection>) => {
    setSelection((previous) => ({ ...previous, ...patch }))
  }, [setSelection])

  const pdfLayout = usePdfLayoutForm({ prompt: sessionId, selection, writingMode: state?.layoutWritingMode, onChange })
  const pdfFurniture = usePdfFurnitureForm({ selection, scope: state?.scope ?? 'document', onChange })
  const blocked = pdfLayout.blocked

  // 利用者が変えた値を、収まる間だけ main へ送る（main がまとめて作り直す）。
  const changed = current.selection
  useEffect(() => {
    if (!changed || changed === sentRef.current || blocked) return
    sentRef.current = changed
    void window.nyozeExportPreview?.command({ kind: 'settings', selection: changed })
  }, [changed, blocked])

  return { selection, setSelection, breakAfterBeforeTitlePageRef, pdfLayout, pdfFurniture, blocked, ready: current.selection !== null }
}
