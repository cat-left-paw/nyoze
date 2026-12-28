import { useEffect, useRef, useState } from 'react'
import type { UiLanguageMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'
import { useFocusTrap } from '../hooks/useFocusTrap'
import {
  DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  type ExternalExportOptionsPromptState,
  type ExternalExportOptionsSelection,
} from '../hooks/useExternalExportOptionsPrompt'
import { formatExportMetadataOverLimit } from '../utils/exportMetadataOverLimitText'
import { ExportOptionsFields } from './ExportOptionsFields'

type ExportOptionsModalProps = {
  prompt: ExternalExportOptionsPromptState | null
  uiLanguageMode: UiLanguageMode
  resolveInitialSelection?: (
    prompt: ExternalExportOptionsPromptState,
  ) => ExternalExportOptionsSelection
  onConfirm: (selection: ExternalExportOptionsSelection) => void
  onCancel: () => void
}

/**
 * active document export（LeME / でんでん / 青空文庫風）と Book 全体 export（LeME / でんでん / 青空文庫風）の両方で
 * 共有する options 確認 UI（MVP）。
 * `pageBreak` / `pageBreakBeforeHeading` / `pageBreakBeforeHeadingMaxLevel` は
 * scope に関わらず共通。`insertPageBreakBetweenChapters`（章の境界に改ページを
 * 入れる）は `scope === 'book'` のときだけ表示する（章という概念が Book にしか
 * 無いため）。
 *
 * 「文書情報を表示」（`includeDocumentInfo`、frontmatter 由来）は
 * `!isBookScope`（単独文書 export の 3 形式）のときだけ表示する。
 *
 * 「作品情報を表示」（`includeBookInfo`）「章ファイル情報を表示」
 * （`includeChapterInfo`）は `isBookScope` のときだけ表示する（2026-07-09、
 * `docs/book-export-design-2026-07.md` §7.4）。単独文書 export には一切表示しない。
 *
 * 「役割ラベルを表示」（`showRoleLabels`）は checked 状態・payload の option 名を
 * scope 間で共有しつつ、説明文言（label/helper）と disabled 条件だけ scope で
 * 出し分ける（`roleLabelsTextKey`）。単独文書 export では「文書情報を表示」
 * が、Book 全体 export では「作品情報を表示」または「章ファイル情報を表示」の
 * どちらかが ON のときだけ有効にする。
 *
 * 「自動 TCY を反映する」系（`autoTcy` / `tcyMinDigits` / `tcyMaxDigits` /
 * `tcyNumbersOnly`）は `format === 'leme' | 'denden'` のときだけ表示する。
 * Display Settings の auto TCY とは独立で、OFF の間は従属設定を disabled にする。
 * helper 文言は形式別に出し分ける（LeME は記号3種を span.tcy、でんでんは `^...^`）。
 *
 * PUBLICATION-EXPORT-PV-1b: 本体（`export-options-body` の中）は `ExportOptionsFields`。
 * PUBLICATION-EXPORT-PV-4c: 対話はテキストの 3 形式だけ（`prompt.format` の型 `TextExportDialogFormat`）。Web Book・
 * EPUB・PDF の設定・表紙の選択・版面の計算は、プレビューの窓の右の欄にある。テキストの 3 形式の DOM・確定の値は
 * 変えていない（変える前の記録と比べる試験 `tests/publication-export-pv4c-text-dialog.test.ts`）。
 *
 * PUBLICATION-EXPORT-S7b: 単体の文書の題名・著者・訳者が上限を超えている（`prompt.metadataOverLimit`）ときは、ボタンの上に理由を
 * 出し、「書き出す」を押せなくする（理由は閉じるまで残る）。超えていないときの markup は変えない。
 */
export function ExportOptionsModal({
  prompt,
  uiLanguageMode,
  resolveInitialSelection,
  onConfirm,
  onCancel,
}: ExportOptionsModalProps) {
  const t = createUiTextGetter(uiLanguageMode)
  const overlayRef = useRef<HTMLDivElement>(null)
  useFocusTrap(overlayRef, prompt !== null)

  const [selection, setSelection] = useState<ExternalExportOptionsSelection>(
    DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  )

  useEffect(() => {
    if (prompt) {
      setSelection(resolveInitialSelection?.(prompt) ?? DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION)
    }
  }, [prompt, resolveInitialSelection])

  if (!prompt) return null

  const isBookScope = prompt.scope === 'book'
  const metadataOverLimit = isBookScope ? [] : (prompt.metadataOverLimit ?? [])
  const blocked = metadataOverLimit.length > 0

  return (
    <div ref={overlayRef} className='prompt-overlay' onClick={onCancel}>
      <section
        className='prompt-dialog export-options-dialog'
        role='dialog'
        aria-modal='true'
        aria-labelledby='export-options-modal-title'
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id='export-options-modal-title' className='prompt-title'>
          {t(isBookScope ? 'export.optionsTitleBook' : 'export.optionsTitleDocument')}
        </h2>

        <div className='export-options-body'>
          <ExportOptionsFields
            format={prompt.format}
            scope={prompt.scope}
            selection={selection}
            setSelection={setSelection}
            t={t}
          />
        </div>

        {blocked ? (
          <p className='export-options-metadata-over-limit' role='alert' data-testid='export-options-metadata-over-limit'>
            {formatExportMetadataOverLimit(uiLanguageMode, 'export.metadataOverLimitDialog', metadataOverLimit)}
          </p>
        ) : null}

        <div className='prompt-buttons'>
          <button type='button' onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type='button'
            data-testid='export-options-confirm'
            disabled={blocked}
            onClick={() => onConfirm(selection)}
          >
            {t('export.optionsConfirm')}
          </button>
        </div>
      </section>
    </div>
  )
}
