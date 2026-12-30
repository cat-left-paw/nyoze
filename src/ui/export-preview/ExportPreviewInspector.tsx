/**
 * PUBLICATION-EXPORT-PV-1c: プレビューの窓の右の欄（設定の欄）。設計 §14、決定案の画面。
 *
 * 並び: 小さなページの図と概要 → 保存したプリセット → 版面が収まらないときの文 → scroll 内の 6 つの
 * 分類（最初はすべて畳む。各行はアイコン・名前・今の値の要約・開閉の印）→ 「この PDF について」（ⓘ）。
 *
 * - 値は PV-1b のまま: 選択（`ExternalExportOptionsSelection`）は `useExportPreviewSettings` が持ち、版面・柱・ノンブルの計算と
 *   収まるかの判定は対話と同じ hook（`usePdfLayoutForm`・`usePdfFurnitureForm`）を使う。この部品は値を表示して、hook の操作か
 *   `setSelection` を呼ぶだけ（第二の判定・正規化を書かない）。
 * - 項目の割り振りは `exportPreviewInspectorModel.ts` の `inspectorItems`（画面と単体の試験が同じ表を見る）。
 * - 説明文は最初から出さない（ⓘ を押したときだけ。Esc・外側のクリックで閉じる）。
 * - PV-2b-1: 印刷の形と原稿の形の項目は `ExportPreviewManuscriptItems.tsx`（ここは分岐と接続だけ）。
 * - PV-2b-3: 概要と分類の要約は現在の選択と版面から出す。詳細・ⓘ・プリセット一覧は同じ開閉状態を使う。
 */
import {
  IconChevronRight,
  IconHash,
  IconLayoutNavbar,
  IconList,
  IconPageBreak,
  IconRectangleVertical,
  IconTypography,
} from '@tabler/icons-react'
import { useEffect, useId, type ReactNode } from 'react'
import {
  PAGED_FONT_SIZE_MAX_PT,
  PAGED_FONT_SIZE_MIN_PT,
  PAGED_FONT_SIZE_STEP_PT,
  PDF_RUBY_SIZES,
} from '../../editor-core/export/pagedLayout'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import {
  describePdfLayoutDoesNotFit,
  effectivePdfComposition,
  pdfCompositionFormOf,
  formatPdfPt,
  parsePdfFontSizeDraft,
  parsePdfIntegerDraft,
  PDF_CHARS_PER_LINE_RANGE,
  PDF_COMPOSITION_CUSTOM,
  PDF_LINES_PER_COLUMN_RANGE,
} from '../utils/pdfLayoutSelection'
import {
  PDF_PAGE_NUMBER_POSITION_OPTIONS,
  PDF_RUNNING_HEAD_CONTENT_OPTIONS,
  PDF_RUNNING_HEAD_POSITION_OPTIONS,
} from '../utils/pdfFurnitureSelection'
import {
  InfoTip,
  InspectorRow,
  InspectorMarkPicture,
  InspectorSegmented,
  InspectorSelect,
  InspectorStepper,
  InspectorSwitch,
  PictureGrid,
  SegmentedButtons,
} from './ExportPreviewControls'
import {
  COLUMNS_PICTURE_SIZE,
  columnsPictureLines,
  INSPECTOR_SECTION_LABEL_KEYS,
  inspectorOverview,
  inspectorSectionSummaries,
  FURNITURE_STYLE_INSPECTOR_ITEMS,
  HEAD_MARKS,
  NUMBER_MARKS,
  SAVED_PRESETS_POPUP_ID,
  SAVED_PRESETS_TRIGGER_ID,
  inspectorItemEnabled,
  inspectorItems,
  miniPageGeometry,
  PAPER_SIZE_SHORT_LABEL_KEYS,
  paperPictures,
  TWO_COLUMN_INSPECTOR_ITEMS,
  type InspectorItem,
  type InspectorSection,
  type MiniRect,
} from './exportPreviewInspectorModel'
import type { ExportPreviewCommand, ExportPreviewState } from './exportPreviewProtocol'
import { ExportPreviewFurnitureStyleItems } from './ExportPreviewFurnitureStyleItems'
import { ExportPreviewManuscriptItem } from './ExportPreviewManuscriptItems'
import { ExportPreviewMyPresets } from './ExportPreviewPresets'
import type { ExportPreviewTooltipProps } from './ExportPreviewToolbar'
import { ExportPreviewTwoColumnItems } from './ExportPreviewTwoColumnItems'
import { isPdfTwoColumnLayout } from '../utils/pdfTwoColumnSelection'
import type { ExportPreviewSettings } from './useExportPreviewSettings'
import type { ExportPreviewInspectorState } from './useExportPreviewInspector'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

const SECTION_ICONS: Record<InspectorSection, ReactNode> = {
  paper: <IconRectangleVertical size={18} stroke={1.5} aria-hidden='true' />,
  body: <IconTypography size={18} stroke={1.5} aria-hidden='true' />,
  'running-head': <IconLayoutNavbar size={18} stroke={1.5} aria-hidden='true' />,
  'page-number': <IconHash size={18} stroke={1.5} aria-hidden='true' />,
  front: <IconList size={18} stroke={1.5} aria-hidden='true' />,
  breaks: <IconPageBreak size={18} stroke={1.5} aria-hidden='true' />,
}

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const

function headingLevelLabel(t: Text, level: number): string {
  return level === 1 ? t('export.optionsHeadingLevelH1Only') : t('export.optionsHeadingLevelUpTo').replace('{level}', String(level))
}

type Props = {
  state: ExportPreviewState | null
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  send: (command: ExportPreviewCommand) => void
  tooltipProps: ExportPreviewTooltipProps
  t: Text
}

export function ExportPreviewInspector({ state, settings, inspector, send, tooltipProps, t }: Props) {
  const scope = state?.scope ?? null
  const { selection } = settings
  const { info, setInfo } = inspector

  // ⓘ の説明: Esc と外側のクリックで閉じる。
  useEffect(() => {
    if (info === null) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target && target.closest(`[data-info-id="${info}"]`)) return
      setInfo(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setInfo(null)
      if (info === SAVED_PRESETS_POPUP_ID) document.getElementById(SAVED_PRESETS_TRIGGER_ID)?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [info, setInfo])

  if (!inspector.visible) return null

  const { preview, writingMode } = settings.pdfLayout
  const twoColumnSummary = isPdfTwoColumnLayout(preview) && writingMode ? { writingMode } : null
  const blockedText = preview === null
    ? t('export.pdfOptionsLayoutUnavailable')
    : preview.kind === 'layout-does-not-fit'
      ? describePdfLayoutDoesNotFit(preview, t)
      : preview.kind === 'ok'
        ? null
        : preview.kind === 'invalid-layout' && preview.field === 'fontSize'
          ? fill(t('export.pdfOptionsFontSizeRange'), { min: PAGED_FONT_SIZE_MIN_PT, max: PAGED_FONT_SIZE_MAX_PT })
          : t('export.pdfFailureValidation')

  const bodySummary = preview?.kind === 'ok'
    ? fill(t('exportPreview.summaryBody'), {
        columns: preview.layout.composition.columns,
        chars: preview.layout.composition.charsPerLine,
        lines: preview.layout.composition.linesPerColumn,
        size: formatPdfPt(preview.layout.fontSizePt),
      })
    : blockedText ?? ''
  const details = scope && settings.ready
    ? inspectorSectionSummaries(selection, scope, bodySummary, t, twoColumnSummary)
    : []
  const overview = settings.ready && writingMode
    ? inspectorOverview(selection, writingMode, preview?.kind === 'ok'
        ? preview.layout.composition
        : effectivePdfComposition(selection.pdfComposition, selection.pdfPaperSize, writingMode, selection.pdfOrientation, pdfCompositionFormOf(selection)), t)
    : null
  const overviewOpen = info === 'summary'
  const overviewId = 'export-preview-info-summary'

  return (
    <aside className='export-preview-inspector' data-testid='export-preview-inspector' aria-label={t('exportPreview.settings')}>
      <div className='export-preview-inspector__head'>
        <MiniPage selection={selection} open={inspector.openSection} openOnly={inspector.openOnly} t={t} />
        {overview && (
          <div className='export-preview-inspector__summary' data-info-id='summary'>
            <button
              type='button'
              data-testid='export-preview-summary'
              aria-expanded={overviewOpen}
              aria-controls={overviewId}
              onClick={() => setInfo(overviewOpen ? null : 'summary')}
            >
              {overview.text}
              <IconChevronRight size={14} stroke={1.8} aria-hidden='true' />
            </button>
            {overviewOpen && (
              <div className='export-preview-info__popover export-preview-inspector__details' id={overviewId} data-testid='export-preview-info-popover-summary'>
                <strong>{overview.heading}</strong>
                <dl>
                  {details.map(({ section, label, summary }) => (
                    <div key={section} data-testid={'export-preview-detail-' + section}>
                      <dt>{label}</dt>
                      <dd>{summary}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        )}
      </div>
      {scope && settings.ready && <ExportPreviewMyPresets state={state} settings={settings} inspector={inspector} send={send} tooltipProps={tooltipProps} t={t} />}
      {settings.ready && blockedText !== null && (
        <p className='export-preview-inspector__blocked' role='alert' data-testid='export-preview-layout-blocked'>{blockedText}</p>
      )}
      <div className='export-preview-inspector__scroll'>
        {scope && settings.ready && (
          <div className='export-preview-inspector__sections' data-testid='export-preview-sections'>
            {details.map(({ section, summary }) => (
              <SectionBlock
                key={section}
                section={section}
                open={inspector.openSection === section}
                summary={summary}
                onToggle={() => inspector.toggle(section)}
                t={t}
              >
                <SectionItems section={section} scope={scope} settings={settings} inspector={inspector} t={t} />
              </SectionBlock>
            ))}
          </div>
        )}
        <div className='export-preview-inspector__about'>
          <InfoTip
            id='about'
            label={t('exportPreview.aboutPdf')}
            text={(
              <>
                <span className='export-preview-info__line'>{t('exportPreview.aboutPdfBody')}</span>
                {scope && (
                  <span className='export-preview-info__line' data-testid='export-preview-export-input'>
                    {t(scope === 'book' ? 'exportPreview.exportInputBook' : 'exportPreview.exportInputDocument')}
                  </span>
                )}
              </>
            )}
            open={info === 'about'}
            allowTransient={info === null}
            onToggle={() => setInfo(info === 'about' ? null : 'about')}
            upward
            visibleLabel={t('exportPreview.aboutPdf')}
          />
        </div>
      </div>
    </aside>
  )
}

function SectionBlock({ section, open, summary, onToggle, t, children }: {
  section: InspectorSection
  open: boolean
  summary: string
  onToggle: () => void
  t: Text
  children: ReactNode
}) {
  const panelId = useId()
  return (
    <div className='export-preview-section' data-section={section} data-open={open ? 'true' : 'false'}>
      <button
        type='button'
        className='export-preview-section__row'
        aria-expanded={open}
        aria-controls={panelId}
        data-testid={'export-preview-section-' + section}
        onClick={onToggle}
      >
        <span className='export-preview-section__icon'>{SECTION_ICONS[section]}</span>
        <span className='export-preview-section__name'>{t(INSPECTOR_SECTION_LABEL_KEYS[section])}</span>
        <span className='export-preview-section__summary' data-testid={'export-preview-section-summary-' + section}>{summary}</span>
        <IconChevronRight className='export-preview-section__chevron' size={14} stroke={1.8} aria-hidden='true' />
      </button>
      <div className='export-preview-section__body' id={panelId} hidden={!open} role='region' aria-label={t(INSPECTOR_SECTION_LABEL_KEYS[section])}>
        {open ? children : null}
      </div>
    </div>
  )
}

/** 小さなページの図（紙面・柱・本文・ノンブルを押すとその分類が開く）。 */
function MiniPage({ selection, open, openOnly, t }: {
  selection: ExternalExportOptionsSelection
  open: InspectorSection | null
  openOnly: (section: InspectorSection | null) => void
  t: Text
}) {
  const geometry = miniPageGeometry(selection)
  const label = (section: InspectorSection) => fill(t('exportPreview.openSection'), { section: t(INSPECTOR_SECTION_LABEL_KEYS[section]) })
  const rect = (value: MiniRect) => ({ left: value.left, top: value.top, width: value.width, height: value.height })
  return (
    <div className='export-preview-mini' style={{ width: geometry.width, height: geometry.height }} data-open={open ?? ''} data-testid='export-preview-mini'>
      <button type='button' className='export-preview-mini__paper export-preview-tip' aria-label={label('paper')} data-tooltip={label('paper')} aria-pressed={open === 'paper'} data-testid='export-preview-mini-paper' onClick={() => openOnly('paper')} />
      {geometry.head && (
        <button type='button' className='export-preview-mini__part export-preview-tip' data-part='running-head' style={rect(geometry.head)} aria-label={label('running-head')} data-tooltip={label('running-head')} aria-pressed={open === 'running-head'} data-testid='export-preview-mini-running-head' onClick={() => openOnly('running-head')} />
      )}
      <button type='button' className='export-preview-mini__part export-preview-mini__body export-preview-tip' data-part='body' style={rect(geometry.body)} aria-label={label('body')} data-tooltip={label('body')} aria-pressed={open === 'body'} data-testid='export-preview-mini-body' onClick={() => openOnly('body')} />
      {geometry.pageNumber && (
        <button type='button' className='export-preview-mini__part export-preview-tip' data-part='page-number' style={rect(geometry.pageNumber)} aria-label={label('page-number')} data-tooltip={label('page-number')} aria-pressed={open === 'page-number'} data-testid='export-preview-mini-page-number' onClick={() => openOnly('page-number')} />
      )}
    </div>
  )
}

/** 小さなページの絵（柱の位置・ノンブルの位置・向きのボタンの中）。紙の上の印は紙の上の墨・紙の上のアクセントの色（CSS）。 */
function PagePicture({ landscape }: { landscape?: boolean }) {
  const size = landscape ? { width: 34, height: 24 } : { width: 24, height: 34 }
  return <span className='export-preview-page-picture' style={size} aria-hidden='true' />
}

/** 段の絵（行を表す細い線。書字方向は右の欄の今の組の書字方向）。PV-1c 追記 1。 */
function ColumnsPicture({ writingMode, columns }: { writingMode: 'vertical-rl' | 'horizontal-tb'; columns: 1 | 2 }) {
  return (
    <span className='export-preview-page-picture export-preview-page-picture--columns' style={COLUMNS_PICTURE_SIZE} data-writing-mode={writingMode} data-columns={columns} aria-hidden='true'>
      {columnsPictureLines(writingMode, columns).map((line, index) => (
        <span key={index} className='export-preview-page-picture__line' style={{ left: line.left, top: line.top, width: line.width, height: line.height }} />
      ))}
    </span>
  )
}

function SectionItems({ section, scope, settings, inspector, t }: {
  section: InspectorSection
  scope: 'document' | 'book'
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  t: Text
}) {
  const items = inspectorItems(section, scope, isPdfTwoColumnLayout(settings.pdfLayout.preview), settings.selection.pdfPrintForm)
  // LAYOUT1: 2 段組のときだけの項目は、分類の最後に「2 段組のとき」の見出しでまとめる。
  const twoColumnItems = items.filter((item) => TWO_COLUMN_INSPECTOR_ITEMS.includes(item))
  // PV-2: 「柱」「ノンブル」の分類の最後に、柱・ノンブルの体裁の項目を小さな見出しでまとめる。
  const furnitureStyleItems = items.filter((item) => FURNITURE_STYLE_INSPECTOR_ITEMS.includes(item))
  return (
    <div className='export-preview-section__items' data-testid={'export-preview-section-items-' + section}>
      {items.filter((item) => !TWO_COLUMN_INSPECTOR_ITEMS.includes(item) && !FURNITURE_STYLE_INSPECTOR_ITEMS.includes(item))
        .map((item) => <Item key={item} item={item} scope={scope} settings={settings} inspector={inspector} t={t} />)}
      {(section === 'running-head' || section === 'page-number') && (
        <ExportPreviewFurnitureStyleItems section={section} items={furnitureStyleItems} settings={settings} inspector={inspector} t={t} />
      )}
      <ExportPreviewTwoColumnItems items={twoColumnItems} settings={settings} inspector={inspector} t={t} />
    </div>
  )
}

function Item({ item, scope, settings, inspector, t }: {
  item: InspectorItem
  scope: 'document' | 'book'
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  t: Text
}) {
  const { selection, setSelection, pdfLayout: form, pdfFurniture: furniture } = settings
  const patch = (next: Partial<ExternalExportOptionsSelection>) => setSelection((current) => ({ ...current, ...next }))
  const paperLabelId = useId()
  const info = (id: string, itemLabel: string, text: string) => (
    <InfoTip
      id={id}
      label={fill(t('exportPreview.infoButton'), { item: itemLabel })}
      text={text}
      open={inspector.info === id}
      allowTransient={inspector.info === null}
      onToggle={() => inspector.setInfo(inspector.info === id ? null : id)}
    />
  )
  const book = scope === 'book'

  switch (item) {
    case 'paperSize':
      return (
        <div className='export-preview-inspector__block'>
          <span className='export-preview-inspector__label' id={paperLabelId}>{t('exportPreview.itemPaperSize')}</span>
          <PictureGrid
            labelId={paperLabelId}
            columns={4}
            testId='export-preview-paper-sizes'
            value={selection.pdfPaperSize}
            onChange={(value) => form.setPaperSize(value)}
            items={paperPictures(selection.pdfOrientation).map((paper) => ({
              value: paper.paperSize,
              label: t(PAPER_SIZE_SHORT_LABEL_KEYS[paper.paperSize]),
              picture: <span className='export-preview-paper-picture' style={{ width: paper.width, height: paper.height }} aria-hidden='true' />,
            }))}
          />
        </div>
      )
    case 'orientation':
      return (
        <InspectorSegmented
          label={t('exportPreview.itemOrientation')}
          testId='export-preview-orientation'
          compact
          value={selection.pdfOrientation}
          onChange={(value) => form.setOrientation(value)}
          options={[
            { value: 'portrait', ariaLabel: t('export.pdfOptionsOrientationPortrait'), label: <PagePicture /> },
            { value: 'landscape', ariaLabel: t('export.pdfOptionsOrientationLandscape'), label: <PagePicture landscape /> },
          ]}
        />
      )
    case 'composition': {
      const custom = form.compositionChoice !== 'preset-0'
      const composition = effectivePdfComposition(selection.pdfComposition, selection.pdfPaperSize, form.writingMode ?? 'vertical-rl', selection.pdfOrientation, pdfCompositionFormOf(selection))
      const auto = form.presets[0]?.composition ?? composition
      const step = (field: 'charsPerLine' | 'linesPerColumn', direction: -1 | 1) => {
        const range = field === 'charsPerLine' ? PDF_CHARS_PER_LINE_RANGE : PDF_LINES_PER_COLUMN_RANGE
        const base = parsePdfIntegerDraft(form.fieldText[field], range) ?? composition[field]
        form.setDraft(field, String(Math.min(range.max, Math.max(range.min, base + direction))))
      }
      return (
        <div className='export-preview-inspector__block'>
          <InspectorSegmented
            label={t('exportPreview.itemComposition')}
            info={info('composition', t('exportPreview.itemComposition'), t('exportPreview.infoComposition'))}
            testId='export-preview-composition'
            value={custom ? 'custom' : 'auto'}
            disabled={!form.writingMode}
            onChange={(value) => form.chooseComposition(value === 'custom' ? PDF_COMPOSITION_CUSTOM : 'preset-0')}
            options={[{ value: 'auto', label: t('exportPreview.choiceAuto') }, { value: 'custom', label: t('exportPreview.choiceCustom') }]}
          />
          {!custom ? (
            <p className='export-preview-inspector__note' data-testid='export-preview-composition-auto'>
              {fill(t('exportPreview.compositionAutoNote'), { columns: auto.columns, chars: auto.charsPerLine, lines: auto.linesPerColumn })}
            </p>
          ) : (
            <div className='export-preview-inspector__composition' data-testid='export-preview-composition-fields'>
              <SegmentedButtons
                compact
                testId='export-preview-columns'
                value={composition.columns}
                onChange={(value) => form.setColumns(value === 2 ? 2 : 1)}
                options={[
                  { value: 1, ariaLabel: t('exportPreview.columnsOne'), label: <ColumnsPicture writingMode={form.writingMode ?? 'vertical-rl'} columns={1} /> },
                  { value: 2, ariaLabel: t('exportPreview.columnsTwo'), label: <ColumnsPicture writingMode={form.writingMode ?? 'vertical-rl'} columns={2} /> },
                ]}
              />
              <span className='export-preview-inspector__steppers'>
                <InspectorStepper
                  testId='export-preview-chars-per-line'
                  inputMode='numeric'
                  text={form.fieldText.charsPerLine}
                  unit={fill(t('exportPreview.charsUnit'), { value: '' }).trim()}
                  inputLabel={t('exportPreview.charsPerLine')}
                  decreaseLabel={t('exportPreview.charsFewer')}
                  increaseLabel={t('exportPreview.charsMore')}
                  invalid={form.invalid.charsPerLine}
                  onText={(text) => form.setDraft('charsPerLine', text)}
                  onStep={(direction) => step('charsPerLine', direction)}
                />
                <InspectorStepper
                  testId='export-preview-lines-per-column'
                  inputMode='numeric'
                  text={form.fieldText.linesPerColumn}
                  unit={fill(t('exportPreview.linesUnit'), { value: '' }).trim()}
                  inputLabel={t('exportPreview.linesPerColumn')}
                  decreaseLabel={t('exportPreview.linesFewer')}
                  increaseLabel={t('exportPreview.linesMore')}
                  invalid={form.invalid.linesPerColumn}
                  onText={(text) => form.setDraft('linesPerColumn', text)}
                  onStep={(direction) => step('linesPerColumn', direction)}
                />
              </span>
            </div>
          )}
          {custom && (form.invalid.charsPerLine || form.invalid.linesPerColumn) && (
            <p className='export-preview-inspector__error' role='alert' data-testid='export-preview-composition-invalid'>
              {[
                form.invalid.charsPerLine ? t('exportPreview.charsPerLine') + ': ' + fill(t('export.pdfOptionsNumberRange'), PDF_CHARS_PER_LINE_RANGE) : null,
                form.invalid.linesPerColumn ? t('exportPreview.linesPerColumn') + ': ' + fill(t('export.pdfOptionsNumberRange'), PDF_LINES_PER_COLUMN_RANGE) : null,
              ].filter((text): text is string => text !== null).join(' ')}
            </p>
          )}
        </div>
      )
    }
    case 'fontSize': {
      const custom = selection.pdfFontSize !== 'auto'
      const computed = form.preview?.kind === 'ok' ? form.preview.layout.fontSizePt : form.preview?.kind === 'layout-does-not-fit' ? form.preview.fontSizePt : null
      const step = (direction: -1 | 1) => {
        const base = parsePdfFontSizeDraft(form.fieldText.fontSize) ?? (selection.pdfFontSize === 'auto' ? computed ?? 9 : selection.pdfFontSize)
        const next = Math.min(PAGED_FONT_SIZE_MAX_PT, Math.max(PAGED_FONT_SIZE_MIN_PT, Math.round((base + direction * PAGED_FONT_SIZE_STEP_PT) / PAGED_FONT_SIZE_STEP_PT) * PAGED_FONT_SIZE_STEP_PT))
        form.setDraft('fontSize', String(next))
      }
      return (
        <div className='export-preview-inspector__block'>
          <InspectorRow label={t('exportPreview.itemFontSize')} info={info('fontSize', t('exportPreview.itemFontSize'), t('exportPreview.infoFontSize'))}>
            <SegmentedButtons
              testId='export-preview-font-size-mode'
              value={custom ? 'custom' : 'auto'}
              onChange={(value) => form.setFontSizeMode(value === 'custom' ? 'custom' : 'auto')}
              options={[{ value: 'auto', label: t('exportPreview.choiceAuto') }, { value: 'custom', label: t('exportPreview.choiceCustom') }]}
            />
            {!custom && (
              <span className='export-preview-inspector__value' data-testid='export-preview-font-size-auto'>
                {computed !== null ? fill(t('exportPreview.fontSizeValue'), { size: formatPdfPt(computed) }) : ''}
              </span>
            )}
          </InspectorRow>
          {custom && (
            <div className='export-preview-inspector__stepper-row'>
              <InspectorStepper
                testId='export-preview-font-size'
                inputMode='decimal'
                text={form.fieldText.fontSize}
                unit='pt'
                inputLabel={t('exportPreview.itemFontSize')}
                decreaseLabel={t('exportPreview.fontSmaller')}
                increaseLabel={t('exportPreview.fontLarger')}
                invalid={form.invalid.fontSize}
                onText={(text) => form.setDraft('fontSize', text)}
                onStep={step}
              />
            </div>
          )}
          {custom && form.invalid.fontSize && (
            <p className='export-preview-inspector__error' role='alert' data-testid='export-preview-font-size-invalid'>
              {fill(t('export.pdfOptionsFontSizeRange'), { min: PAGED_FONT_SIZE_MIN_PT, max: PAGED_FONT_SIZE_MAX_PT })}
            </p>
          )}
        </div>
      )
    }
    case 'rubySize':
      return (
        <InspectorSegmented
          label={t('exportPreview.itemRubySize')}
          testId='export-preview-ruby-size'
          value={selection.pdfRubySize}
          onChange={(value) => form.setRubySize(value)}
          options={PDF_RUBY_SIZES.map((size) => ({
            value: size,
            label: fill(t('exportPreview.rubySizeRatio'), { tenths: Math.round(size * 10), percent: Math.round(size * 100) }),
          }))}
        />
      )
    case 'rubyOverhang':
      return (
        <InspectorSwitch
          label={t('exportPreview.itemRubyOverhang')}
          info={info('rubyOverhang', t('exportPreview.itemRubyOverhang'), t('exportPreview.infoRubyOverhang'))}
          testId='export-preview-ruby-overhang'
          checked={selection.pdfRubyOverhang === 'auto'}
          onChange={(checked) => patch({ pdfRubyOverhang: checked ? 'auto' : 'none' })}
        />
      )
    case 'hanging':
      return (
        <InspectorSegmented
          label={t('exportPreview.itemHanging')}
          info={info('hanging', t('exportPreview.itemHanging'), t('exportPreview.infoHanging'))}
          testId='export-preview-hanging'
          value={selection.publicationHangingPunctuation}
          onChange={(value) => patch({ publicationHangingPunctuation: value })}
          options={[
            { value: 'none', label: t('export.publicationOptionsHangingNone') },
            { value: 'allow-end', label: t('export.publicationOptionsHangingAllowEnd') },
            { value: 'force-end', label: t('export.publicationOptionsHangingForceEnd') },
          ]}
        />
      )
    case 'lineBreak':
      return (
        <InspectorSegmented
          label={t('exportPreview.itemLineBreak')}
          info={info('lineBreak', t('exportPreview.itemLineBreak'), t('exportPreview.infoLineBreak'))}
          testId='export-preview-line-break'
          value={selection.publicationLineBreak}
          onChange={(value) => patch({ publicationLineBreak: value })}
          options={[
            { value: 'loose', label: t('export.publicationOptionsLineBreakLoose') },
            { value: 'normal', label: t('export.publicationOptionsLineBreakNormal') },
            { value: 'strict', label: t('export.publicationOptionsLineBreakStrict') },
          ]}
        />
      )
    case 'runningHeadPosition':
      return (
        <div className='export-preview-inspector__block'>
          <span className='export-preview-inspector__label' id={paperLabelId}>{t('exportPreview.itemRunningHeadPosition')}</span>
          <PictureGrid
            labelId={paperLabelId}
            columns={4}
            testId='export-preview-running-head-position'
            value={furniture.value.runningHeadPosition}
            onChange={(value) => furniture.setRunningHeadPosition(value)}
            items={PDF_RUNNING_HEAD_POSITION_OPTIONS.map(([value, key]) => ({ value, label: t(key), picture: <InspectorMarkPicture mark={HEAD_MARKS[value]} orientation={selection.pdfOrientation} /> }))}
          />
        </div>
      )
    case 'runningHeadOdd':
    case 'runningHeadEven': {
      const odd = item === 'runningHeadOdd'
      return (
        <InspectorSelect
          label={t(odd ? 'exportPreview.itemRunningHeadOdd' : 'exportPreview.itemRunningHeadEven')}
          testId={odd ? 'export-preview-running-head-odd' : 'export-preview-running-head-even'}
          value={odd ? furniture.value.runningHeadOdd : furniture.value.runningHeadEven}
          disabled={!furniture.enabled.runningHeadContents}
          onChange={(value) => (odd ? furniture.setRunningHeadOdd(value) : furniture.setRunningHeadEven(value))}
          options={PDF_RUNNING_HEAD_CONTENT_OPTIONS.map(([value, key]) => ({ value, label: t(key) }))}
        />
      )
    }
    case 'runningHeadOnChapterStart': {
      // PV-2b-5: 本の形の、章の始まりのページの柱（既定 出さない）。柱を出さないとき押せない（値は保つ）。
      const itemLabel = t('exportPreview.itemRunningHeadOnChapterStart')
      return (
        <InspectorSwitch
          label={itemLabel}
          testId='export-preview-running-head-on-chapter-start'
          checked={furniture.value.runningHeadOnChapterStart}
          disabled={!inspectorItemEnabled('runningHeadOnChapterStart', selection)}
          onChange={(checked) => furniture.setRunningHeadOnChapterStart(checked)}
          info={info('runningHeadOnChapterStart', itemLabel, t('exportPreview.infoRunningHeadOnChapterStart'))}
        />
      )
    }
    case 'pageNumbers':
      return (
        <InspectorSwitch
          label={t('exportPreview.itemPageNumbers')}
          testId='export-preview-page-numbers'
          checked={selection.pdfPageNumbers}
          onChange={(checked) => patch({ pdfPageNumbers: checked })}
        />
      )
    case 'pageNumberPosition':
      return (
        <div className='export-preview-inspector__block'>
          <span className='export-preview-inspector__label' id={paperLabelId}>{t('exportPreview.itemPageNumberPosition')}</span>
          <PictureGrid
            labelId={paperLabelId}
            columns={3}
            testId='export-preview-page-number-position'
            value={furniture.value.pageNumberPosition}
            disabled={!furniture.enabled.pageNumberPosition}
            onChange={(value) => furniture.setPageNumberPosition(value)}
            items={PDF_PAGE_NUMBER_POSITION_OPTIONS.map(([value, key]) => ({ value, label: t(key), picture: <InspectorMarkPicture mark={NUMBER_MARKS[value]} orientation={selection.pdfOrientation} /> }))}
          />
        </div>
      )
    case 'documentInfo':
      return (
        <InspectorSwitch label={t('exportPreview.itemDocumentInfo')} testId='export-preview-document-info' checked={selection.includeDocumentInfo} onChange={(checked) => patch({ includeDocumentInfo: checked })} />
      )
    case 'bookInfo':
      return (
        <InspectorSwitch label={t('exportPreview.itemBookInfo')} testId='export-preview-book-info' checked={selection.includeBookInfo} onChange={(checked) => patch({ includeBookInfo: checked })} />
      )
    case 'titlePage': {
      const infoOff = book ? !selection.includeBookInfo : !selection.includeDocumentInfo
      return (
        <>
          <InspectorSwitch
            label={t('exportPreview.itemTitlePage')}
            testId='export-preview-title-page'
            checked={selection.documentInfoTitlePage}
            disabled={infoOff}
            onChange={(checked) => {
              // 対話と同じ: 簡易表紙をオンにする直前の「情報の後で改ページ」を覚え、オフで戻す。
              setSelection((current) => {
                if (checked) {
                  settings.breakAfterBeforeTitlePageRef.current = current.breakAfterDocumentInfo
                  return { ...current, documentInfoTitlePage: true, breakAfterDocumentInfo: true }
                }
                const restored = settings.breakAfterBeforeTitlePageRef.current
                settings.breakAfterBeforeTitlePageRef.current = null
                return { ...current, documentInfoTitlePage: false, breakAfterDocumentInfo: restored ?? current.breakAfterDocumentInfo }
              })
            }}
          />
          {selection.documentInfoTitlePage && (
            <div className='export-preview-inspector__group' data-testid='export-preview-title-page-options'>
              <InspectorSelect
                indent
                label={t('exportPreview.itemTitlePageWritingMode')}
                testId='export-preview-title-page-writing-mode'
                value={selection.documentInfoTitlePageWritingMode}
                disabled={infoOff}
                onChange={(value) => patch({ documentInfoTitlePageWritingMode: value })}
                options={[
                  { value: 'inherit', label: t('export.webBookOptionsTitlePageWritingModeInherit') },
                  { value: 'vertical-rl', label: t('export.webBookOptionsTitlePageWritingModeVertical') },
                  { value: 'horizontal-tb', label: t('export.webBookOptionsTitlePageWritingModeHorizontal') },
                ]}
              />
              <InspectorSelect
                indent
                label={t('exportPreview.itemTitlePageLayout')}
                testId='export-preview-title-page-layout'
                value={selection.documentInfoTitlePageLayout}
                disabled={infoOff}
                onChange={(value) => patch({ documentInfoTitlePageLayout: value })}
                options={[
                  { value: 'normal', label: t('export.webBookOptionsTitlePageLayoutNormal') },
                  { value: 'center', label: t('export.webBookOptionsTitlePageLayoutCenter') },
                ]}
              />
            </div>
          )}
        </>
      )
    }
    case 'breakAfterInfo': {
      // 簡易表紙のときは「表紙の後ろで改ページ」（対話と同じく、いつもオンで変えられない）として表紙の下に字下げして出す。
      const infoOff = book ? !selection.includeBookInfo : !selection.includeDocumentInfo
      const titlePage = selection.documentInfoTitlePage
      return (
        <InspectorSwitch
          indent={titlePage}
          label={t(titlePage ? 'exportPreview.itemBreakAfterTitlePage' : book ? 'exportPreview.itemBreakAfterBookInfo' : 'exportPreview.itemBreakAfterDocumentInfo')}
          testId='export-preview-break-after-info'
          checked={selection.breakAfterDocumentInfo}
          disabled={infoOff || titlePage}
          onChange={(checked) => patch({ breakAfterDocumentInfo: checked })}
        />
      )
    }
    case 'tableOfContents':
      return (
        <>
          <InspectorSwitch label={t('exportPreview.itemToc')} testId='export-preview-toc' checked={selection.includeTableOfContents} onChange={(checked) => patch({ includeTableOfContents: checked })} />
          <InspectorSelect
            label={t('exportPreview.itemTocLevel')}
            testId='export-preview-toc-level'
            value={selection.tableOfContentsMaxLevel}
            disabled={!selection.includeTableOfContents}
            onChange={(value) => patch({ tableOfContentsMaxLevel: value })}
            options={HEADING_LEVELS.map((level) => ({ value: level, label: headingLevelLabel(t, level) }))}
          />
        </>
      )
    case 'chapterInfo':
      return (
        <InspectorSwitch label={t('exportPreview.itemChapterInfo')} testId='export-preview-chapter-info' checked={selection.includeChapterInfo} onChange={(checked) => patch({ includeChapterInfo: checked })} />
      )
    case 'roleLabels': {
      const disabled = book ? !selection.includeBookInfo && !selection.includeChapterInfo : !selection.includeDocumentInfo
      return (
        <InspectorSwitch label={t('exportPreview.itemRoleLabels')} testId='export-preview-role-labels' checked={selection.showRoleLabels} disabled={disabled} onChange={(checked) => patch({ showRoleLabels: checked })} />
      )
    }
    case 'pageBreak':
      return (
        <InspectorSwitch label={t('exportPreview.itemPageBreak')} testId='export-preview-page-break' checked={selection.pageBreak} onChange={(checked) => patch({ pageBreak: checked })} />
      )
    case 'pageBreakBeforeHeading':
      // 対話の 2 つの値（する・しない、とレベル）を 1 つの選択にまとめる（しない → オフ。レベル → オンとそのレベル）。
      return (
        <InspectorSelect
          label={t('exportPreview.itemPageBreakBeforeHeading')}
          testId='export-preview-page-break-before-heading'
          value={selection.pageBreakBeforeHeading ? selection.pageBreakBeforeHeadingMaxLevel : 0}
          disabled={!selection.pageBreak}
          onChange={(value) => patch(value === 0 ? { pageBreakBeforeHeading: false } : { pageBreakBeforeHeading: true, pageBreakBeforeHeadingMaxLevel: value })}
          options={[{ value: 0, label: t('exportPreview.headingBreakOff') }, ...HEADING_LEVELS.map((level) => ({ value: level as number, label: headingLevelLabel(t, level) }))]}
        />
      )
    case 'chapterBreak':
      return (
        <InspectorSwitch label={t('exportPreview.itemChapterBreak')} testId='export-preview-chapter-break' checked={selection.insertPageBreakBetweenChapters} onChange={(checked) => patch({ insertPageBreakBetweenChapters: checked })} />
      )
    case 'oddPageStart':
      return (
        <InspectorSwitch
          label={t('exportPreview.itemOddPageStart')}
          testId='export-preview-odd-page-start'
          checked={furniture.value.oddPageStart}
          disabled={!inspectorItemEnabled('oddPageStart', selection)}
          onChange={(checked) => furniture.setOddPageStart(checked)}
        />
      )
    case 'twoColumnChapterTitle':
    case 'twoColumnHeadingBreak':
      // 「2 段組のとき」のまとまり（`ExportPreviewTwoColumnItems`）が描く。
      return null
    case 'furnitureSize':
    case 'furnitureGap':
    case 'furnitureAlign':
      // 柱・ノンブルの体裁のまとまり（`ExportPreviewFurnitureStyleItems`）が描く。
      return null
    case 'printForm':
    case 'manuscriptMargins':
    case 'manuscriptLineSpacing':
    case 'manuscriptRunningHeadPosition':
    case 'manuscriptRunningHeadContent':
    case 'manuscriptRunningHeadOnChapterStart':
    case 'manuscriptPageNumberPosition':
      return <ExportPreviewManuscriptItem item={item} settings={settings} inspector={inspector} t={t} />
  }
}
