import { useCallback, useRef, useState } from 'react'
import {
  DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  type ExternalExportFormat,
  type ExternalExportOptionsScope,
  type ExternalExportOptionsSelection,
} from '../../settings/externalExportOptionsDefaults'
import type { ExportMetadataOverLimit } from '../utils/singleDocumentExportRequestBuilder'

export {
  DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  type CommonExternalExportOptionsSelection,
  type ExternalExportFormat,
  type ExternalExportOptionsScope,
  type ExternalExportOptionsSelection,
} from '../../settings/externalExportOptionsDefaults'

/**
 * 書き出しの設定の対話を開ける形式（PUBLICATION-EXPORT-PV-4c）。テキストの 3 形式だけで、PDF・EPUB・Web Book の設定は
 * プレビューの窓の右の欄にある。設定の保存の key（`ExternalExportFormat`）はプレビューの窓も使うので、別の型にした
 * （PDF などで対話を開くコードは、型の検査で落ちる）。
 */
export type TextExportDialogFormat = Extract<ExternalExportFormat, 'leme' | 'denden' | 'aozora'>

export type ExternalExportOptionsPromptState = {
  scope: ExternalExportOptionsScope
  format: TextExportDialogFormat
  /**
   * PUBLICATION-EXPORT-S7b: 単体の文書の題名・著者・訳者のうち、上限を超えたもの（`findExportMetadataOverLimit`）。あるときだけ
   * 持つ（無いときの対話の markup は変えない）。対話は理由を出して「書き出す」を押せなくする。
   */
  metadataOverLimit?: readonly ExportMetadataOverLimit[]
}

/**
 * active document export (LeME / でんでん / 青空文庫風) と Book 全体 export の
 * options 確認 UI 用の open/resolve 状態。Save failure modal 等と同じ
 * 「request が Promise を返し、モーダル側が resolve する」パターンで、
 * scope / format ごとに個別の state を持たず 1 つの pending request だけを扱う
 * （新しい request は前回の pending request を `null` で解決してから開始する）。
 */
export function useExternalExportOptionsPrompt(options?: {
  resolveInitialSelection?: (
    prompt: ExternalExportOptionsPromptState,
  ) => ExternalExportOptionsSelection
}) {
  const resolveInitialSelection = options?.resolveInitialSelection
  const [prompt, setPrompt] = useState<ExternalExportOptionsPromptState | null>(null)
  const resolverRef = useRef<((selection: ExternalExportOptionsSelection | null) => void) | null>(
    null,
  )

  const requestExportOptions = useCallback(
    (
      scope: ExternalExportOptionsScope,
      format: TextExportDialogFormat,
      metadataOverLimit: readonly ExportMetadataOverLimit[] = [],
    ): Promise<ExternalExportOptionsSelection | null> =>
      new Promise((resolve) => {
        resolverRef.current?.(null)
        resolverRef.current = resolve
        setPrompt(metadataOverLimit.length > 0 ? { scope, format, metadataOverLimit } : { scope, format })
      }),
    [],
  )

  const confirmExportOptions = useCallback((selection: ExternalExportOptionsSelection) => {
    setPrompt(null)
    const resolve = resolverRef.current
    resolverRef.current = null
    resolve?.(selection)
  }, [])

  const cancelExportOptions = useCallback(() => {
    setPrompt(null)
    const resolve = resolverRef.current
    resolverRef.current = null
    resolve?.(null)
  }, [])

  const getInitialSelection = useCallback(
    (state: ExternalExportOptionsPromptState) =>
      resolveInitialSelection?.(state) ?? DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
    [resolveInitialSelection],
  )

  return {
    prompt,
    requestExportOptions,
    confirmExportOptions,
    cancelExportOptions,
    getInitialSelection,
  }
}
