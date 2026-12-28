/**
 * PUBLICATION-EXPORT-PV-1b: 書き出しの設定の対話の本体（`export-options-body` の中）を、部品に切り出したもの
 * （`ExportOptionsModal.tsx` が使う）。項目の出し分けの規則は `ExportOptionsModal.tsx` の説明のとおり。
 *
 * PUBLICATION-EXPORT-PV-4c: テキストの 3 形式（LeME・でんでん・青空文庫風）だけの部品にした。PDF・EPUB・Web Book の項目は
 * プレビューの窓の右の欄にある（この部品は使っていない）。テキストの 3 形式の DOM は変えていない（変える前の記録
 * `tests/fixtures/publication-export-pv4c-text-dialog-baseline.json` と比べる試験 `tests/publication-export-pv4c-text-dialog.test.ts`）。
 *
 * 選択の状態は呼び出し側が持つ（`setSelection` は React の `useState` の setter と同じ形）。
 */
import type { Dispatch, SetStateAction } from 'react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import type {
  ExternalExportOptionsScope,
  ExternalExportOptionsSelection,
} from '../../settings/externalExportOptionsDefaults'
import type { TextExportDialogFormat } from '../hooks/useExternalExportOptionsPrompt'

type TextGetter = (key: UiTextKey, variant?: UiTextVariant) => string

export type ExportOptionsFieldsProps = {
  format: TextExportDialogFormat
  scope: ExternalExportOptionsScope
  selection: ExternalExportOptionsSelection
  setSelection: Dispatch<SetStateAction<ExternalExportOptionsSelection>>
  t: TextGetter
}

const HEADING_LEVEL_OPTIONS = [1, 2, 3, 4, 5, 6] as const
const TCY_DIGIT_OPTIONS = [1, 2, 3, 4] as const

function headingLevelOptionLabel(t: TextGetter, level: number): string {
  if (level === 1) return t('export.optionsHeadingLevelH1Only')
  return t('export.optionsHeadingLevelUpTo').replace('{level}', String(level))
}

export function ExportOptionsFields({
  format,
  scope,
  selection,
  setSelection,
  t,
}: ExportOptionsFieldsProps) {
  const isBookScope = scope === 'book'
  const isAutoTcyFormat = format === 'leme' || format === 'denden'
  const autoTcyHelperKey =
    format === 'leme' ? 'export.optionsAutoTcyLeme' : 'export.optionsAutoTcyDenden'
  // 役割ラベルの説明文言・disabled 条件だけ scope で出し分ける。checked 状態・
  // payload の option 名（`showRoleLabels`）自体は共通のまま変更しない。
  const roleLabelsTextKey = isBookScope
    ? 'export.htmlOptionsShowRoleLabelsBook'
    : 'export.htmlOptionsShowRoleLabels'
  const roleLabelsDisabled = isBookScope
    ? !selection.includeBookInfo && !selection.includeChapterInfo
    : !selection.includeDocumentInfo

  return (
    <>
    <label className='setting-checkbox-label export-options-row'>
      <input
        type='checkbox'
        checked={selection.pageBreak}
        onChange={(event) =>
          setSelection((current) => ({ ...current, pageBreak: event.target.checked }))
        }
      />
      {t('export.optionsPageBreak')}
    </label>
    <p className='setting-item-note'>{t('export.optionsPageBreak', 'helper')}</p>

    <label className='setting-checkbox-label export-options-row'>
      <input
        type='checkbox'
        checked={selection.pageBreakBeforeHeading}
        disabled={!selection.pageBreak}
        onChange={(event) =>
          setSelection((current) => ({
            ...current,
            pageBreakBeforeHeading: event.target.checked,
          }))
        }
      />
      {t('export.optionsPageBreakBeforeHeading')}
    </label>
    <p className='setting-item-note'>
      {t('export.optionsPageBreakBeforeHeading', 'helper')}
    </p>

    <label className='export-options-row export-options-select-row'>
      <span>{t('export.optionsPageBreakBeforeHeadingMaxLevel')}</span>
      <select
        value={selection.pageBreakBeforeHeadingMaxLevel}
        disabled={!selection.pageBreakBeforeHeading}
        onChange={(event) =>
          setSelection((current) => ({
            ...current,
            pageBreakBeforeHeadingMaxLevel: Number(event.target.value),
          }))
        }
      >
        {HEADING_LEVEL_OPTIONS.map((level) => (
          <option key={level} value={level}>
            {headingLevelOptionLabel(t, level)}
          </option>
        ))}
      </select>
    </label>
    <p className='setting-item-note'>
      {t('export.optionsPageBreakBeforeHeadingMaxLevel', 'helper')}
    </p>

    {isAutoTcyFormat && (
      <>
        <label className='setting-checkbox-label export-options-row'>
          <input
            type='checkbox'
            checked={selection.autoTcy}
            onChange={(event) =>
              setSelection((current) => ({ ...current, autoTcy: event.target.checked }))
            }
          />
          {t('export.optionsAutoTcy')}
        </label>
        <p className='setting-item-note'>{t(autoTcyHelperKey, 'helper')}</p>

        <label className='setting-checkbox-label export-options-row'>
          <input
            type='checkbox'
            checked={selection.tcyNumbersOnly}
            disabled={!selection.autoTcy}
            onChange={(event) =>
              setSelection((current) => ({
                ...current,
                tcyNumbersOnly: event.target.checked,
              }))
            }
          />
          {t('export.optionsTcyNumbersOnly')}
        </label>
        <p className='setting-item-note'>{t('export.optionsTcyNumbersOnly', 'helper')}</p>

        <label className='export-options-row export-options-select-row'>
          <span>{t('export.optionsTcyMinDigits')}</span>
          <select
            value={selection.tcyMinDigits}
            disabled={!selection.autoTcy}
            onChange={(event) =>
              setSelection((current) => ({
                ...current,
                tcyMinDigits: Number(event.target.value),
              }))
            }
          >
            {TCY_DIGIT_OPTIONS.map((digits) => (
              <option key={digits} value={digits}>
                {digits}
              </option>
            ))}
          </select>
        </label>
        <p className='setting-item-note'>{t('export.optionsTcyMinDigits', 'helper')}</p>

        <label className='export-options-row export-options-select-row'>
          <span>{t('export.optionsTcyMaxDigits')}</span>
          <select
            value={selection.tcyMaxDigits}
            disabled={!selection.autoTcy}
            onChange={(event) =>
              setSelection((current) => ({
                ...current,
                tcyMaxDigits: Number(event.target.value),
              }))
            }
          >
            {TCY_DIGIT_OPTIONS.map((digits) => (
              <option key={digits} value={digits}>
                {digits}
              </option>
            ))}
          </select>
        </label>
        <p className='setting-item-note'>{t('export.optionsTcyMaxDigits', 'helper')}</p>
      </>
    )}

    {!isBookScope && (
      <>
        <label className='setting-checkbox-label export-options-row'>
          <input
            type='checkbox'
            checked={selection.includeDocumentInfo}
            onChange={(event) =>
              setSelection((current) => ({
                ...current,
                includeDocumentInfo: event.target.checked,
              }))
            }
          />
          {t('export.htmlOptionsIncludeDocumentInfo')}
        </label>
        <p className='setting-item-note'>
          {t('export.htmlOptionsIncludeDocumentInfo', 'helper')}
        </p>
      </>
    )}

    {isBookScope && (
      <>
        <label className='setting-checkbox-label export-options-row'>
          <input
            type='checkbox'
            checked={selection.includeBookInfo}
            onChange={(event) =>
              setSelection((current) => ({
                ...current,
                includeBookInfo: event.target.checked,
              }))
            }
          />
          {t('export.htmlOptionsIncludeBookInfo')}
        </label>
        <p className='setting-item-note'>
          {t('export.htmlOptionsIncludeBookInfo', 'helper')}
        </p>

        <label className='setting-checkbox-label export-options-row'>
          <input
            type='checkbox'
            checked={selection.includeChapterInfo}
            onChange={(event) =>
              setSelection((current) => ({
                ...current,
                includeChapterInfo: event.target.checked,
              }))
            }
          />
          {t('export.htmlOptionsIncludeChapterInfo')}
        </label>
        <p className='setting-item-note'>
          {t('export.htmlOptionsIncludeChapterInfo', 'helper')}
        </p>
      </>
    )}

    <>
      <label className='setting-checkbox-label export-options-row'>
        <input
          type='checkbox'
          checked={selection.showRoleLabels}
          disabled={roleLabelsDisabled}
          onChange={(event) =>
            setSelection((current) => ({
              ...current,
              showRoleLabels: event.target.checked,
            }))
          }
        />
        {t(roleLabelsTextKey)}
      </label>
      <p className='setting-item-note'>{t(roleLabelsTextKey, 'helper')}</p>
    </>

    {isBookScope && (
      <>
        <label className='setting-checkbox-label export-options-row'>
          <input
            type='checkbox'
            checked={selection.insertPageBreakBetweenChapters}
            onChange={(event) =>
              setSelection((current) => ({
                ...current,
                insertPageBreakBetweenChapters: event.target.checked,
              }))
            }
          />
          {t('export.bookOptionsInsertBetweenChapters')}
        </label>
        <p className='setting-item-note'>
          {t('export.bookOptionsInsertBetweenChapters', 'helper')}
        </p>
      </>
    )}
    </>
  )
}
