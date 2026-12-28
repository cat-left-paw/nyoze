/**
 * PUBLICATION-EXPORT-PV-2b-2: プレビューの右の欄のプリセット。設計 §16、依頼文 §1.1〜§1.3・§1.5。
 *
 * - 保存したプリセットは概要の下の1行から開く。名前・削除・保存を同じ一覧に置き、入力欄と確認は一覧を閉じて表示する。
 * - 組み込みのプリセット（`ExportPreviewBuiltinPresets`）: 原稿の形のときだけ、印刷の形の絵の直下に 3 つのボタンと ⓘ。
 * - 押したとき（`applyPreviewPreset`）: 入れる key だけを変え（`selectionAfterPreset`）、版面の欄の打っている途中の文字と
 *   「指定する」の印を捨てる。本 → 原稿に変わるときは 1 ページの表示へ 1 回切り替える。値は今の経路（`setSelection` → main）で
 *   送る。settings.json には書かない。
 * - 保存・消すは main への要求を送るだけ（書き手は編集の窓。結果は状態の一覧と知らせで返る）。名前の拒否は、送る前に同じ
 *   純粋な関数（`checkPdfPresetSave`）で欄の下に出す。
 */
import { IconChevronDown, IconPlus, IconTrash } from '@tabler/icons-react'
import { useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import {
  checkPdfPresetSave,
  PDF_BUILTIN_PRESET_IDS,
  PDF_PRESET_MAX_COUNT,
  pdfBuiltinPresetValues,
  type PdfBuiltinPresetId,
  type PdfPreset,
  type PdfPresetAddRefusal,
} from '../../settings/pdfPresets'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { InfoTip, InspectorRow, SegmentedButtons } from './ExportPreviewControls'
import {
  BUILTIN_PRESET_LABEL_KEYS,
  customPresetPressed,
  matchingBuiltinPreset,
  PRESET_REFUSAL_KEYS,
  selectionAfterPreset,
} from './exportPreviewPresetModel'
import { SAVED_PRESETS_POPUP_ID, SAVED_PRESETS_TRIGGER_ID } from './exportPreviewInspectorModel'
import type { ExportPreviewCommand, ExportPreviewState } from './exportPreviewProtocol'
import type { ExportPreviewTooltipProps } from './ExportPreviewToolbar'
import type { ExportPreviewSettings } from './useExportPreviewSettings'
import type { ExportPreviewInspectorState } from './useExportPreviewInspector'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

/** プリセットを押したとき（組み込み・保存したプリセットで同じ）。 */
function applyPreviewPreset<K extends keyof ExternalExportOptionsSelection>(
  settings: ExportPreviewSettings,
  inspector: ExportPreviewInspectorState,
  values: Pick<ExternalExportOptionsSelection, K>,
): void {
  const { viewMode } = selectionAfterPreset(settings.selection, values)
  settings.pdfLayout.clearDrafts()
  settings.setSelection((current) => selectionAfterPreset(current, values).selection)
  if (viewMode !== null) inspector.setViewMode(viewMode)
}

/** 組み込みのプリセット（原稿の形のときだけ、印刷の形の絵の直下）。書字方向が分からない間は押せない。 */
export function ExportPreviewBuiltinPresets({ settings, inspector, t }: {
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  t: Text
}) {
  const writingMode = settings.pdfLayout.writingMode
  const pressed = matchingBuiltinPreset(settings.selection, writingMode)
  const label = t('exportPreview.presetsBuiltin')
  const labelId = useId()
  // 名前の行の下に 3 つのボタンを欄の幅で並べる（名前・ⓘ と同じ行には収まらない）。
  return (
    <div className='export-preview-inspector__block export-preview-builtin-presets'>
      <InspectorRow
        label={label}
        labelId={labelId}
        info={(
          <InfoTip
            id='builtinPresets'
            label={t('exportPreview.infoButton').replace('{item}', label)}
            text={t('exportPreview.infoBuiltinPresets')}
            open={inspector.info === 'builtinPresets'}
            allowTransient={inspector.info === null}
            onToggle={() => inspector.setInfo(inspector.info === 'builtinPresets' ? null : 'builtinPresets')}
          />
        )}
      />
      <SegmentedButtons<string>
        labelId={labelId}
        testId='export-preview-builtin-presets'
        value={pressed ?? ''}
        disabled={writingMode === null}
        onChange={(id) => {
          if (writingMode === null || !(PDF_BUILTIN_PRESET_IDS as readonly string[]).includes(id)) return
          applyPreviewPreset(settings, inspector, pdfBuiltinPresetValues(id as PdfBuiltinPresetId, writingMode))
        }}
        options={PDF_BUILTIN_PRESET_IDS.map((id) => ({ value: id, label: t(BUILTIN_PRESET_LABEL_KEYS[id]) }))}
      />
    </div>
  )
}

const NO_PRESETS: readonly PdfPreset[] = []

type Panel =
  | { kind: 'idle' }
  | { kind: 'naming'; text: string; refusal: PdfPresetAddRefusal | null }
  | { kind: 'confirm-delete'; id: string; name: string }

export function ExportPreviewMyPresets({ state, settings, inspector, send, tooltipProps, t }: {
  state: ExportPreviewState | null
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  send: (command: ExportPreviewCommand) => void
  /** 名前の全体と消すボタンの名前のチップ（上の帯と同じ、main の view に描くチップ。一覧の scroll で切れない）。 */
  tooltipProps: ExportPreviewTooltipProps
  t: Text
}) {
  const sessionId = state?.sessionId ?? 0
  const presets = state?.pdfPresets ?? NO_PRESETS
  const writingMode = settings.pdfLayout.writingMode
  const [panelState, setPanelState] = useState<{ sessionId: number; panel: Panel }>({ sessionId, panel: { kind: 'idle' } })
  // 開き直したら、その場の欄と確かめを閉じる（描画の中で 1 回だけ置き直す）。
  const current = panelState.sessionId === sessionId ? panelState : { sessionId, panel: { kind: 'idle' } as Panel }
  if (current !== panelState) setPanelState(current)
  const panel = current.panel
  const setPanel = (next: Panel) => setPanelState({ sessionId, panel: next })

  const triggerRef = useRef<HTMLButtonElement>(null)
  const open = inspector.info === SAVED_PRESETS_POPUP_ID
  const selected = presets.find((preset) => customPresetPressed(settings.selection, preset, writingMode))

  const headingId = useId()
  const errorId = useId()
  const limitId = useId()
  const full = presets.length >= PDF_PRESET_MAX_COUNT
  const saveDisabled = full || settings.blocked || !settings.ready
  const label = t('exportPreview.myPresets')

  const triggerLabel = selected?.name ?? t(presets.length ? 'exportPreview.savedPresetChoose' : 'exportPreview.savedPresetEmpty')
  const closeList = () => {
    inspector.setInfo(null)
    triggerRef.current?.focus()
  }
  const closePanel = () => {
    setPanel({ kind: 'idle' })
    triggerRef.current?.focus()
  }

  const submitName = () => {
    if (panel.kind !== 'naming' || saveDisabled) return
    const checked = checkPdfPresetSave(presets, panel.text)
    if (!checked.ok) {
      setPanel({ ...panel, refusal: checked.reason })
      return
    }
    send({ kind: 'save-preset', name: checked.name, selection: settings.selection })
    closePanel()
  }

  const onNameKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      submitName()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closePanel()
    }
  }

  const onConfirmKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || panel.kind !== 'confirm-delete') return
    event.preventDefault()
    event.stopPropagation()
    closePanel()
  }

  return (
    <section className='export-preview-presets' data-testid='export-preview-my-presets' aria-labelledby={headingId}>
      <div className='export-preview-presets__head'>
        <span className='export-preview-presets__title' id={headingId}>{label}</span>
        <InfoTip
          id='myPresets'
          label={t('exportPreview.infoButton').replace('{item}', label)}
          text={t('exportPreview.infoMyPresets')}
          open={inspector.info === 'myPresets'}
          allowTransient={inspector.info === null}
          onToggle={() => inspector.setInfo(inspector.info === 'myPresets' ? null : 'myPresets')}
        />
        <div className='export-preview-presets__dropdown' data-info-id={SAVED_PRESETS_POPUP_ID}>
          <button
            type='button'
            className='export-preview-presets__trigger'
            id={SAVED_PRESETS_TRIGGER_ID}
            data-testid='export-preview-saved-presets-trigger'
            ref={triggerRef}
            aria-expanded={open}
            aria-controls={SAVED_PRESETS_POPUP_ID}
            {...(!open && tooltipProps(triggerLabel, 'end', 'below'))}
            onClick={() => {
              if (open) closeList()
              else {
                setPanel({ kind: 'idle' })
                inspector.setInfo(SAVED_PRESETS_POPUP_ID)
              }
            }}
          >
            <span>{triggerLabel}</span>
            <IconChevronDown size={14} stroke={1.8} aria-hidden='true' />
          </button>
          {open && (
            <div className='export-preview-info__popover' id={SAVED_PRESETS_POPUP_ID} role='group' aria-labelledby={headingId} data-testid='export-preview-saved-presets-popup'>
              {presets.length > 0 && (
                <ul className='export-preview-presets__list' data-testid='export-preview-my-presets-list'>
                  {presets.map((preset) => (
                    <li key={preset.id} className='export-preview-presets__item'>
                      <button
                        type='button'
                        className='export-preview-presets__apply'
                        data-testid='export-preview-my-preset'
                        data-preset-id={preset.id}
                        aria-pressed={customPresetPressed(settings.selection, preset, writingMode)}
                        disabled={!settings.ready}
                        {...tooltipProps(preset.name, 'center', 'below')}
                        onClick={() => {
                          applyPreviewPreset(settings, inspector, preset.values)
                          closeList()
                        }}
                      >
                        {preset.name}
                      </button>
                      <button
                        type='button'
                        className='export-preview-presets__delete'
                        data-testid='export-preview-my-preset-delete'
                        data-preset-id={preset.id}
                        aria-label={fill(t('exportPreview.presetDelete'), { name: preset.name })}
                        {...tooltipProps(fill(t('exportPreview.presetDelete'), { name: preset.name }), 'end', 'below')}
                        onClick={() => {
                          inspector.setInfo(null)
                          setPanel({ kind: 'confirm-delete', id: preset.id, name: preset.name })
                        }}
                      >
                        <IconTrash size={13} stroke={1.6} aria-hidden='true' />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className='export-preview-presets__save-row'>
                <button
                  type='button'
                  className='export-preview-presets__save'
                  data-testid='export-preview-preset-save'
                  disabled={saveDisabled}
                  aria-describedby={full ? limitId : undefined}
                  onClick={() => {
                    inspector.setInfo(null)
                    setPanel({ kind: 'naming', text: '', refusal: null })
                  }}
                >
                  <IconPlus size={13} stroke={1.8} aria-hidden='true' />
                  {t('exportPreview.presetSaveCurrent')}
                </button>
                {full && (
                  <span className='export-preview-presets__chip' id={limitId} data-testid='export-preview-preset-limit'>
                    {t('exportPreview.presetLimit')}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {panel.kind === 'naming' ? (
        <div className='export-preview-presets__form' data-testid='export-preview-preset-form'>
          <div className='export-preview-presets__form-row'>
            <input
              type='text'
              className='export-preview-presets__name'
              data-testid='export-preview-preset-name'
              aria-label={t('exportPreview.presetName')}
              placeholder={t('exportPreview.presetName')}
              aria-invalid={panel.refusal !== null}
              aria-describedby={panel.refusal !== null ? errorId : undefined}
              value={panel.text}
              autoFocus
              onChange={(event) => setPanel({ kind: 'naming', text: event.target.value, refusal: null })}
              onKeyDown={onNameKeyDown}
            />
            <button type='button' className='export-preview-presets__action' data-testid='export-preview-preset-name-save' disabled={saveDisabled} onClick={submitName}>
              {t('exportPreview.presetNameSave')}
            </button>
            <button type='button' className='export-preview-presets__action' data-testid='export-preview-preset-name-cancel' onClick={closePanel}>
              {t('exportPreview.presetCancel')}
            </button>
          </div>
          {panel.refusal !== null && (
            <p className='export-preview-presets__error' id={errorId} role='alert' data-testid='export-preview-preset-name-error' data-reason={panel.refusal}>
              {t(PRESET_REFUSAL_KEYS[panel.refusal])}
            </p>
          )}
        </div>
      ) : panel.kind === 'confirm-delete' ? (
        <div className='export-preview-presets__confirm' role='group' aria-label={fill(t('exportPreview.presetDeleteConfirm'), { name: panel.name })} data-testid='export-preview-preset-delete-confirm' data-preset-id={panel.id} onKeyDown={onConfirmKeyDown}>
          <span className='export-preview-presets__confirm-text'>
            {fill(t('exportPreview.presetDeleteConfirm'), { name: panel.name })}
          </span>
          <span className='export-preview-presets__confirm-actions'>
            <button
              type='button'
              className='export-preview-presets__action'
              data-testid='export-preview-preset-delete-yes'
              onClick={() => {
                send({ kind: 'delete-preset', id: panel.id })
                closePanel()
              }}
            >
              {t('exportPreview.presetDeleteYes')}
            </button>
            <button
              type='button'
              className='export-preview-presets__action'
              data-testid='export-preview-preset-delete-cancel'
              autoFocus
              onClick={closePanel}
            >
              {t('exportPreview.presetCancel')}
            </button>
          </span>
        </div>
      ) : null}
    </section>
  )
}
