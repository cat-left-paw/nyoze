/**
 * PUBLICATION-EXPORT-PV-2: プレビューの右の欄の「柱」「ノンブル」の分類の最後に出す、柱・ノンブルの体裁の項目（大きさ・
 * 本文との間・柱の左右の位置）。小さな見出しでまとめる。
 *
 * - 「柱」の分類は 3 項目（見出し「柱とノンブルの体裁」）、「ノンブル」の分類は大きさと本文との間だけ（見出し「体裁（柱と共通）」）。
 *   どちらの分類も**同じ値**（選択の `pdfFurnitureSize`・`pdfFurnitureGap`）を操作する。
 * - 効く・効かない（効かない項目は無効にし、値は保つ）は `usePdfFurnitureForm` の `style.enabled`（`pdfFurnitureSelection.ts`。
 *   左右の位置は紙面の CSS と同じ `effectivePagedRunningHeadAlign`）。出す項目は `inspectorItems`（純粋）。
 * - 選択肢 → 計算の値の写しは `pagedFurnitureStyleChoice.ts`（ここは選ぶだけ）。
 */
import { useId } from 'react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import {
  PDF_FURNITURE_GAP_OPTIONS,
  PDF_FURNITURE_SIZE_OPTIONS,
  PDF_RUNNING_HEAD_ALIGN_OPTIONS,
} from '../utils/pdfFurnitureSelection'
import { InfoTip, InspectorRow, InspectorSegmented, PictureGrid } from './ExportPreviewControls'
import { runningHeadAlignMark, type InspectorItem } from './exportPreviewInspectorModel'
import type { ExportPreviewSettings } from './useExportPreviewSettings'
import type { ExportPreviewInspectorState } from './useExportPreviewInspector'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

export function ExportPreviewFurnitureStyleItems({ section, items, settings, inspector, t }: {
  section: 'running-head' | 'page-number'
  items: readonly InspectorItem[]
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  t: Text
}) {
  const { style } = settings.pdfFurniture
  const alignLabelId = useId()
  const shared = section === 'page-number'
  const infoId = (name: string) => name + (shared ? 'Shared' : '')
  const info = (name: string, itemLabel: string, text: string) => (
    <InfoTip
      id={infoId(name)}
      label={t('exportPreview.infoButton').replace('{item}', itemLabel)}
      text={text}
      open={inspector.info === infoId(name)}
      allowTransient={inspector.info === null}
      onToggle={() => inspector.setInfo(inspector.info === infoId(name) ? null : infoId(name))}
    />
  )
  if (items.length === 0) return null
  const sizeLabel = t('exportPreview.itemFurnitureSize')
  const gapLabel = t('exportPreview.itemFurnitureGap')
  const alignLabel = t('exportPreview.itemRunningHeadAlign')
  const testSuffix = shared ? '-shared' : ''
  return (
    <div className='export-preview-inspector__group export-preview-furniture-style' data-testid={'export-preview-furniture-style' + testSuffix}>
      <span className='export-preview-furniture-style__heading' role='heading' aria-level={4}>
        {t(shared ? 'exportPreview.groupFurnitureStyleShared' : 'exportPreview.groupFurnitureStyle')}
      </span>
      {items.includes('furnitureSize') && (
        <InspectorSegmented
          label={sizeLabel}
          info={info('furnitureSize', sizeLabel, t('exportPreview.infoFurnitureSize'))}
          testId={'export-preview-furniture-size' + testSuffix}
          value={style.value.size}
          disabled={!style.enabled.sizeAndGap}
          onChange={(value) => style.setSize(value)}
          options={PDF_FURNITURE_SIZE_OPTIONS.map(([value, key]) => ({ value, label: t(key) }))}
        />
      )}
      {items.includes('furnitureGap') && (
        <InspectorSegmented
          label={gapLabel}
          info={info('furnitureGap', gapLabel, t('exportPreview.infoFurnitureGap'))}
          testId={'export-preview-furniture-gap' + testSuffix}
          value={style.value.gap}
          disabled={!style.enabled.sizeAndGap}
          onChange={(value) => style.setGap(value)}
          options={PDF_FURNITURE_GAP_OPTIONS.map(([value, key]) => ({ value, label: t(key) }))}
        />
      )}
      {items.includes('furnitureAlign') && (
        <div className='export-preview-inspector__block'>
          <InspectorRow
            label={alignLabel}
            labelId={alignLabelId}
            info={info('runningHeadAlign', alignLabel, t('exportPreview.infoRunningHeadAlign'))}
          />
          <PictureGrid
            labelId={alignLabelId}
            columns={2}
            testId='export-preview-running-head-align'
            value={style.value.align}
            disabled={!style.enabled.runningHeadAlign}
            onChange={(value) => style.setRunningHeadAlign(value)}
            items={PDF_RUNNING_HEAD_ALIGN_OPTIONS.map(([value, key]) => {
              const mark = runningHeadAlignMark(value)
              return {
                value,
                label: t(key),
                picture: (
                  <span className='export-preview-page-picture' style={{ width: 24, height: 34 }} aria-hidden='true'>
                    <span className='export-preview-page-picture__mark' style={{ left: mark.left, top: mark.top, width: mark.width, height: mark.height }} />
                  </span>
                ),
              }
            })}
          />
        </div>
      )}
    </div>
  )
}
