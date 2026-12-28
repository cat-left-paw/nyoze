/**
 * PUBLICATION-EXPORT-PV-2b-1: プレビューの右の欄の、印刷の形と原稿の形の項目（印刷の形・余白・行間・柱の位置と中身・
 * ノンブルの位置）。`ExportPreviewInspector.tsx` の項目の分岐から呼ばれる（1 項目ずつ）。
 *
 * - 出す項目と押せる・押せないの規則は `exportPreviewInspectorModel.ts`（純粋。余白・柱とノンブルの位置は版面のモデル・紙面の CSS と
 *   同じ関数を通る）。値の扱いは対話と同じ hook（`usePdfLayoutForm`・`usePdfFurnitureForm`）。
 * - 印刷の形を本から原稿へ変えたときは、上の帯の「1 ページ」と同じ `view-mode` の要求を 1 回送る
 *   （`viewModeAfterPrintFormChange`）。その後に見開きを選ぶのは自由。
 * - 柱の位置の絵は、効く位置を押した形で見せ、ノンブルと同じ位置は押せなくする（値は保つ）。
 * - PV-2b-2: 原稿の形のときだけ、印刷の形の絵の直下に組み込みのプリセット（`ExportPreviewPresets.tsx`）。
 * - PV-2b-5: 柱の中身の後に、章の始まりのページの柱（原稿の形の値。既定 出す）。柱を出さないとき押せない（値は保つ）。
 */
import { useId } from 'react'
import type { PagedOrientation, PagedPrintForm } from '../../editor-core/export/pagedLayout'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import {
  PDF_MANUSCRIPT_PAGE_NUMBER_POSITION_OPTIONS,
  PDF_MANUSCRIPT_RUNNING_HEAD_CONTENT_OPTIONS,
  PDF_MANUSCRIPT_RUNNING_HEAD_POSITION_OPTIONS,
} from '../utils/pdfFurnitureSelection'
import { InfoTip, InspectorMarkPicture, InspectorRow, InspectorSegmented, InspectorSwitch, PictureGrid } from './ExportPreviewControls'
import { ExportPreviewBuiltinPresets } from './ExportPreviewPresets'
import {
  inspectorItemEnabled,
  MANUSCRIPT_PAGE_NUMBER_MARKS,
  MANUSCRIPT_RUNNING_HEAD_MARKS,
  manuscriptPageNumberPositionEnabled,
  manuscriptRunningHeadPositionEnabled,
  PRINT_FORM_PICTURE_SIZE,
  printFormPictureSheets,
  viewModeAfterPrintFormChange,
  type InspectorItem,
} from './exportPreviewInspectorModel'
import type { ExportPreviewSettings } from './useExportPreviewSettings'
import type { ExportPreviewInspectorState } from './useExportPreviewInspector'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

const PRINT_FORM_OPTIONS: readonly (readonly [PagedPrintForm, UiTextKey])[] = [
  ['book', 'exportPreview.printFormBook'],
  ['manuscript', 'exportPreview.printFormManuscript'],
]

/** 印刷の形の絵（本は見開き、原稿は重ねた片面の紙）。 */
function PrintFormPicture({ form, orientation }: { form: PagedPrintForm; orientation: PagedOrientation }) {
  return (
    <span className='export-preview-print-form-picture' style={PRINT_FORM_PICTURE_SIZE} data-print-form={form} aria-hidden='true'>
      {printFormPictureSheets(form, orientation).map((sheet, index) => (
        <span key={index} className='export-preview-print-form-picture__sheet' style={{ left: sheet.left, top: sheet.top, width: sheet.width, height: sheet.height }} />
      ))}
    </span>
  )
}

export function ExportPreviewManuscriptItem({ item, settings, inspector, t }: {
  item: InspectorItem
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  t: Text
}) {
  const { selection, pdfLayout: form, pdfFurniture: furniture } = settings
  const labelId = useId()
  const info = (id: string, itemLabel: string, text: string) => (
    <InfoTip
      id={id}
      label={t('exportPreview.infoButton').replace('{item}', itemLabel)}
      text={text}
      open={inspector.info === id}
      allowTransient={inspector.info === null}
      onToggle={() => inspector.setInfo(inspector.info === id ? null : id)}
    />
  )

  switch (item) {
    case 'printForm': {
      const itemLabel = t('exportPreview.itemPrintForm')
      return (
        <div className='export-preview-inspector__block'>
          <InspectorRow label={itemLabel} labelId={labelId} info={info('printForm', itemLabel, t('exportPreview.infoPrintForm'))} />
          <PictureGrid
            labelId={labelId}
            columns={2}
            testId='export-preview-print-form'
            value={selection.pdfPrintForm}
            onChange={(next) => {
              const viewMode = viewModeAfterPrintFormChange(selection.pdfPrintForm, next)
              form.setPrintForm(next)
              if (viewMode !== null) inspector.setViewMode(viewMode)
            }}
            items={PRINT_FORM_OPTIONS.map(([value, key]) => ({ value, label: t(key), picture: <PrintFormPicture form={value} orientation={selection.pdfOrientation} /> }))}
          />
          {/* PV-2b-2: 組み込みのプリセット（原稿の形のときだけ、絵の直下）。 */}
          {selection.pdfPrintForm === 'manuscript' && <ExportPreviewBuiltinPresets settings={settings} inspector={inspector} t={t} />}
        </div>
      )
    }
    case 'manuscriptMargins': {
      const itemLabel = t('exportPreview.itemManuscriptMargins')
      return (
        <InspectorSegmented
          label={itemLabel}
          info={info('manuscriptMargins', itemLabel, t('exportPreview.infoManuscriptMargins'))}
          testId='export-preview-manuscript-margins'
          value={selection.pdfManuscriptMargins}
          disabled={!inspectorItemEnabled('manuscriptMargins', selection)}
          onChange={(value) => form.setManuscriptMargins(value)}
          options={[
            { value: 'standard', label: t('exportPreview.manuscriptMarginsStandard') },
            { value: 'narrow', label: t('exportPreview.manuscriptMarginsNarrow') },
          ]}
        />
      )
    }
    case 'manuscriptLineSpacing': {
      const itemLabel = t('exportPreview.itemManuscriptLineSpacing')
      return (
        <InspectorSegmented
          label={itemLabel}
          info={info('manuscriptLineSpacing', itemLabel, t('exportPreview.infoManuscriptLineSpacing'))}
          testId='export-preview-manuscript-line-spacing'
          value={selection.pdfManuscriptLineSpacing}
          onChange={(value) => form.setManuscriptLineSpacing(value)}
          options={[
            { value: 'standard', label: t('exportPreview.manuscriptLineSpacingStandard') },
            { value: 'wide', label: t('exportPreview.manuscriptLineSpacingWide') },
          ]}
        />
      )
    }
    case 'manuscriptRunningHeadPosition':
      return (
        <div className='export-preview-inspector__block'>
          <span className='export-preview-inspector__label' id={labelId}>{t('exportPreview.itemRunningHeadPosition')}</span>
          <PictureGrid
            labelId={labelId}
            columns={3}
            firstItemOnSeparateRow
            testId='export-preview-manuscript-running-head-position'
            value={furniture.manuscript.effectiveRunningHeadPosition}
            onChange={(value) => furniture.manuscript.setRunningHeadPosition(value)}
            items={PDF_MANUSCRIPT_RUNNING_HEAD_POSITION_OPTIONS.map(([value, key]) => ({
              value,
              label: t(key),
              picture: <InspectorMarkPicture mark={MANUSCRIPT_RUNNING_HEAD_MARKS[value]} orientation={selection.pdfOrientation} />,
              disabled: !manuscriptRunningHeadPositionEnabled(value, selection),
            }))}
          />
        </div>
      )
    case 'manuscriptRunningHeadContent':
      return (
        <InspectorSegmented
          label={t('exportPreview.itemManuscriptRunningHeadContent')}
          testId='export-preview-manuscript-running-head-content'
          value={furniture.manuscript.value.runningHeadContent}
          disabled={!furniture.manuscript.enabled.runningHeadContent}
          onChange={(value) => furniture.manuscript.setRunningHeadContent(value)}
          options={PDF_MANUSCRIPT_RUNNING_HEAD_CONTENT_OPTIONS.map(([value, key]) => ({ value, label: t(key) }))}
        />
      )
    case 'manuscriptRunningHeadOnChapterStart': {
      const itemLabel = t('exportPreview.itemRunningHeadOnChapterStart')
      return (
        <InspectorSwitch
          label={itemLabel}
          testId='export-preview-manuscript-running-head-on-chapter-start'
          checked={furniture.manuscript.value.runningHeadOnChapterStart}
          disabled={!inspectorItemEnabled('manuscriptRunningHeadOnChapterStart', selection)}
          onChange={(checked) => furniture.manuscript.setRunningHeadOnChapterStart(checked)}
          info={info('manuscriptRunningHeadOnChapterStart', itemLabel, t('exportPreview.infoRunningHeadOnChapterStart'))}
        />
      )
    }
    case 'manuscriptPageNumberPosition':
      return (
        <div className='export-preview-inspector__block'>
          <span className='export-preview-inspector__label' id={labelId}>{t('exportPreview.itemPageNumberPosition')}</span>
          <PictureGrid
            labelId={labelId}
            columns={3}
            testId='export-preview-manuscript-page-number-position'
            value={furniture.manuscript.value.pageNumberPosition}
            disabled={!furniture.manuscript.enabled.pageNumberPosition}
            onChange={(value) => furniture.manuscript.setPageNumberPosition(value)}
            items={PDF_MANUSCRIPT_PAGE_NUMBER_POSITION_OPTIONS.map(([value, key]) => ({
              value,
              label: t(key),
              picture: <InspectorMarkPicture mark={MANUSCRIPT_PAGE_NUMBER_MARKS[value]} orientation={selection.pdfOrientation} />,
              disabled: !manuscriptPageNumberPositionEnabled(value, selection),
            }))}
          />
        </div>
      )
    default:
      return null
  }
}
