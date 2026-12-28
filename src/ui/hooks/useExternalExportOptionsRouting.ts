import { useCallback } from 'react'
import { getExternalExportOptionsInitialSelection } from '../../settings/externalExportOptionsDefaults'
import { useExternalExportOptionsDefaults } from './useExternalExportOptionsDefaults'
import {
  useExternalExportOptionsPrompt,
  type ExternalExportFormat,
  type ExternalExportOptionsScope,
  type ExternalExportOptionsSelection,
  type TextExportDialogFormat,
} from './useExternalExportOptionsPrompt'
import type { ExportMetadataOverLimit } from '../utils/singleDocumentExportRequestBuilder'

/**
 * `useExternalExportOptionsPrompt()` を 1 つだけ生成し、active document export
 * (LeME / でんでん / 青空文庫風) と Book export のそれぞれが使う、scope 済みの
 * request 関数へ bind する。両者とも `format` はそれぞれの呼び出し hook 内部で
 * 決め打ちにするため、ここでは scope ごとに 1 つずつの関数があれば足りる。
 * `App.tsx` の配線を薄く保つための routing 用 hook。
 *
 * Confirm 時は scope + format 別の選択値を `settings.json` へ保存する。
 * Cancel では保存しない。保存は export 成否に依存しない（modal Confirm は
 * 「この option で書き出す」意思表示のため）。
 */
export function useExternalExportOptionsRouting() {
  const { store, saveDefault } = useExternalExportOptionsDefaults()

  // 保存してある設定（`settings.json` の scope・形式ごとの枠）。対話の初期値と、プレビューの窓の起動
  // （PDF・Web Book・EPUB の枠。対話は開かない）の両方が読む。PUBLICATION-EXPORT-PV-4c: 対話はテキストの 3 形式だけに
  // なったので、プレビューの窓の起動は対話の状態を通さず、これを直接読む（`readSavedSelection`。読む値は今と同じ）。
  const resolveInitialSelection = useCallback(
    (prompt: { scope: ExternalExportOptionsScope; format: ExternalExportFormat }) =>
      getExternalExportOptionsInitialSelection(store, prompt.scope, prompt.format),
    [store],
  )

  const {
    prompt,
    requestExportOptions,
    confirmExportOptions,
    cancelExportOptions,
    getInitialSelection,
  } = useExternalExportOptionsPrompt({ resolveInitialSelection })

  const confirmExportOptionsWithPersist = useCallback(
    (selection: ExternalExportOptionsSelection) => {
      const current = prompt
      confirmExportOptions(selection)
      if (current) {
        saveDefault(current.scope, current.format, selection)
      }
    },
    [confirmExportOptions, prompt, saveDefault],
  )

  // PUBLICATION-EXPORT-S7b: 単体の文書は、題名・著者・訳者の上限を超えた項目を対話へ渡す（対話の中で理由を出す）。
  const requestDocumentExportOptions = useCallback(
    (format: TextExportDialogFormat, metadataOverLimit?: readonly ExportMetadataOverLimit[]) =>
      requestExportOptions('document', format, metadataOverLimit),
    [requestExportOptions],
  )
  const requestBookExportOptions = useCallback(
    (format: TextExportDialogFormat) => requestExportOptions('book', format),
    [requestExportOptions],
  )

  return {
    prompt,
    // PUBLICATION-EXPORT-PV-1b: PDF のプレビューの「既定として保存」も、この保存を使う（設定の書き手を 1 つにする）。
    saveDefault,
    resolveInitialSelection: getInitialSelection,
    readSavedSelection: resolveInitialSelection,
    confirmExportOptions: confirmExportOptionsWithPersist,
    cancelExportOptions,
    requestDocumentExportOptions,
    requestBookExportOptions,
  }
}
