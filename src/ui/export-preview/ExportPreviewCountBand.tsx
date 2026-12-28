/**
 * PUBLICATION-EXPORT-PV-1d 段階 B: 中央の上の帯（高さ 40px。上の帯の下、ページの上）。数えている間だけ出す（依頼文 §3.2、
 * `mock-counting.png`）。出ている間は中身の矩形がこの高さだけ下がる（矩形の知らせの仕組みのまま。「画面に合わせる」は合わせ直す）。
 */
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { countBandOf } from './exportPreviewCountModel'
import type { ExportPreviewCommand, ExportPreviewState } from './exportPreviewProtocol'

type Props = {
  state: ExportPreviewState | null
  send: (command: ExportPreviewCommand) => void
  t: (key: UiTextKey, variant?: UiTextVariant) => string
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

export function ExportPreviewCountBand({ state, send, t }: Props) {
  const band = countBandOf(state)
  if (!band) return null
  const progress = fill(t('exportPreview.countBandProgress'), { done: band.done, total: band.total })
  return (
    <div className='export-preview__count-band' data-testid='export-preview-count-band' role='status' aria-live='polite'>
      <span className='export-preview__count-band-label' id='export-preview-count-band-label'>{t('exportPreview.countBand')}</span>
      <div
        className='export-preview__count-band-bar'
        role='progressbar'
        aria-labelledby='export-preview-count-band-label'
        aria-valuemin={0}
        aria-valuemax={band.total}
        aria-valuenow={band.done}
        aria-valuetext={progress}
      >
        <div className='export-preview__count-band-fill' style={{ width: `${band.fraction * 100}%` }} />
      </div>
      <span className='export-preview__count-band-progress' data-testid='export-preview-count-progress'>{progress}</span>
      <button
        type='button'
        className='export-preview__count-band-cancel'
        data-testid='export-preview-count-cancel'
        onClick={() => send({ kind: 'count', action: 'cancel' })}
      >
        {t('exportPreview.countCancel')}
      </button>
    </div>
  )
}
