import { useCallback, useRef } from 'react'
import {
  resolveExportDocumentActionGate,
  type ExportGateEntry,
  type ExportGateResult,
  type ExportGateState,
} from './exportDocumentActionGate'

/**
 * PUBLICATION-EXPORT-S1（段階 C）: 出力の入口の判定（`exportDocumentActionGate.ts`）を、入口の hook から呼ぶ形。
 * 返す関数は、呼ぶたびに最新の描画の状態で判定する（設定の対話を `await` した後の 2 回目の判定でも、
 * 描画の時点の closure の値を使わない）。`plain-mode` で止めたときだけ `onPlainModeBlocked`（形式ごとの hint）を呼ぶ。
 */
export function useExportDocumentActionGate(
  entry: ExportGateEntry,
  state: ExportGateState,
  onPlainModeBlocked?: () => void,
): () => ExportGateResult {
  const latest = useRef({ state, onPlainModeBlocked })
  latest.current = { state, onPlainModeBlocked }
  return useCallback(() => {
    const result = resolveExportDocumentActionGate(entry, latest.current.state)
    if (result.kind === 'blocked' && result.reason === 'plain-mode') latest.current.onPlainModeBlocked?.()
    return result
  }, [entry])
}
