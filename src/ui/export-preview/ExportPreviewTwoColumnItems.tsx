/**
 * PUBLICATION-EXPORT-LAYOUT1: プレビューの右の欄の「改ページ」の分類の最後に、版面が 2 段組のときだけ出す 2 つの項目
 * （章の題の置き方・見出しの前の区切り）。「2 段組のとき」の小さな見出しでまとめ、段組の項目と同じく絵で選ぶ。
 *
 * - 出すかどうかは `inspectorItems` の `twoColumns`（`isPdfTwoColumnLayout`）。1 段組の間は隠し、値は選択に残す。
 * - 「見出しの前」は「見出しの前で改ページ」が効かない間は無効（`isPdfTwoColumnHeadingBreakEnabled`。書き出しの対話と同じ）。
 * - 絵の形は `exportPreviewInspectorModel.ts`（純粋）。書字方向は版面の計算の書字方向。
 */
import { useId } from 'react'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import {
  isPdfTwoColumnHeadingBreakEnabled,
  PDF_TWO_COLUMN_HEADING_BREAK_OPTIONS,
  pdfTwoColumnChapterTitleOptions,
} from '../utils/pdfTwoColumnSelection'
import { InfoTip, InspectorRow, PictureGrid } from './ExportPreviewControls'
import {
  TWO_COLUMN_PICTURE_SIZE,
  twoColumnChapterTitlePicture,
  twoColumnHeadingBreakPicture,
  type InspectorItem,
  type TwoColumnPicture,
} from './exportPreviewInspectorModel'
import type { ExportPreviewSettings } from './useExportPreviewSettings'
import type { ExportPreviewInspectorState } from './useExportPreviewInspector'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

function TwoColumnPictureView({ picture }: { picture: TwoColumnPicture }) {
  return (
    <span className='export-preview-page-picture export-preview-page-picture--two-column' style={TWO_COLUMN_PICTURE_SIZE} aria-hidden='true'>
      {picture.lines.map((line, index) => (
        <span key={'l' + index} className='export-preview-page-picture__line' style={{ left: line.left, top: line.top, width: line.width, height: line.height }} />
      ))}
      {picture.marks.map((mark, index) => (
        <span key={'m' + index} className='export-preview-page-picture__mark' style={{ left: mark.left, top: mark.top, width: mark.width, height: mark.height }} />
      ))}
    </span>
  )
}

export function ExportPreviewTwoColumnItems({ items, settings, inspector, t }: {
  items: readonly InspectorItem[]
  settings: ExportPreviewSettings
  inspector: ExportPreviewInspectorState
  t: Text
}) {
  const { selection, setSelection, pdfLayout: form } = settings
  const writingMode = form.writingMode ?? 'vertical-rl'
  const titleLabelId = useId()
  const breakLabelId = useId()
  const patch = (next: Partial<ExternalExportOptionsSelection>) => setSelection((current) => ({ ...current, ...next }))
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
  if (items.length === 0) return null
  const titleLabel = t('exportPreview.itemTwoColumnChapterTitle')
  const breakLabel = t('exportPreview.itemTwoColumnHeadingBreak')
  return (
    <div className='export-preview-inspector__group export-preview-two-column' data-testid='export-preview-two-column'>
      <span className='export-preview-two-column__heading' role='heading' aria-level={4}>{t('exportPreview.groupTwoColumn')}</span>
      {items.includes('twoColumnChapterTitle') && (
        <div className='export-preview-inspector__block'>
          <InspectorRow
            label={titleLabel}
            labelId={titleLabelId}
            info={info('twoColumnChapterTitle', titleLabel, t('exportPreview.infoTwoColumnChapterTitle'))}
          />
          <PictureGrid
            labelId={titleLabelId}
            columns={2}
            testId='export-preview-two-column-chapter-title'
            value={selection.pdfTwoColumnChapterTitle}
            onChange={(value) => patch({ pdfTwoColumnChapterTitle: value })}
            items={pdfTwoColumnChapterTitleOptions(writingMode).map(([value, key]) => ({
              value,
              label: t(key),
              picture: <TwoColumnPictureView picture={twoColumnChapterTitlePicture(writingMode, value)} />,
            }))}
          />
        </div>
      )}
      {items.includes('twoColumnHeadingBreak') && (
        <div className='export-preview-inspector__block'>
          <InspectorRow
            label={breakLabel}
            labelId={breakLabelId}
            info={info('twoColumnHeadingBreak', breakLabel, t('exportPreview.infoTwoColumnHeadingBreak'))}
          />
          <PictureGrid
            labelId={breakLabelId}
            columns={2}
            testId='export-preview-two-column-heading-break'
            value={selection.pdfTwoColumnHeadingBreak}
            disabled={!isPdfTwoColumnHeadingBreakEnabled(selection)}
            onChange={(value) => patch({ pdfTwoColumnHeadingBreak: value })}
            items={PDF_TWO_COLUMN_HEADING_BREAK_OPTIONS.map(([value, key]) => ({
              value,
              label: t(key),
              picture: <TwoColumnPictureView picture={twoColumnHeadingBreakPicture(writingMode, value)} />,
            }))}
          />
        </div>
      )}
    </div>
  )
}
