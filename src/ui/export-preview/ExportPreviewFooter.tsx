/**
 * PUBLICATION-EXPORT-PV-1d 追記 9（作者の決定）: プレビューの窓の下の帯。
 *
 * - 中央の欄の下と、右の欄の下にまたがる 1 本の帯（窓の grid の最後の行。左の欄は下まで続く）。1 つの要素なので、2 つの欄の
 *   下で高さ・背景・上の線が同じになる。
 * - 左の部分は、今までの中央の下の状態の行（進み具合・押したときの説明・知らせ・書き出しの進みの欄）をそのまま受ける
 *   （`children`）。右の部分は [既定として保存（アイコンだけ）] [出力（アイコンと「出力」）]。右の欄を開いている間は右の部分を
 *   右の欄と同じ幅にして、ボタンを右の欄の下の右端に置く。閉じている間は右の部分はボタンの幅だけで、状態の行の右に並ぶ。
 *   どちらでも、ボタンは窓の右下に出る（常に表示）。
 * - 出力のボタンは、ほかのボタンと同じ系統の塗りの無いボタン（追記 6 のアクセントの塗りはやめた）。名前とチップは
 *   「PDFを出力する」のまま（見える字「出力」を含む）。
 * - チップはボタンの上に出す（右の欄を閉じている間はボタンの上が中身の view なので、上の帯と同じく main の透明な view に描く）。
 * - PV-4a: Web Book のタブでは、出力のボタンの名前とチップを「Web Book を出力する」にする（`exportLabelKey`）。見える字は
 *   どちらも「出力」。
 */
import { IconDeviceFloppy, IconFileExport } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import type { ExportPreviewCommand } from './exportPreviewProtocol'
import { ExportPreviewIconButton, type ExportPreviewTooltipProps } from './ExportPreviewToolbar'

type Props = {
  /** 左の部分（中央の欄の下の状態の行）。 */
  children: ReactNode
  canSave: boolean
  canExport: boolean
  onExport: () => void
  /** PV-4a: 出力のボタンの名前とチップ（既定は「PDFを出力する」）。 */
  exportLabelKey?: UiTextKey
  send: (command: ExportPreviewCommand) => void
  tooltipProps: ExportPreviewTooltipProps
  t: (key: UiTextKey, variant?: UiTextVariant) => string
}

const ICON = { size: 16, stroke: 1.6 } as const

export function ExportPreviewFooter(props: Props) {
  const { t, send } = props
  // 下の帯のボタンのチップは、ボタンの上・右の端を揃えて出す（窓の右下なので、窓の外へはみ出さない向き）。
  const tip = (text: string) => props.tooltipProps(text, 'end', 'above')
  const exportLabel = t(props.exportLabelKey ?? 'exportPreview.export')
  return (
    <div className='export-preview__footer' data-testid='export-preview-footer'>
      {props.children}
      <div className='export-preview__footer-actions' data-testid='export-preview-footer-actions'>
        <ExportPreviewIconButton
          testId='export-preview-save-default'
          label={t('exportPreview.saveDefault')}
          icon={<IconDeviceFloppy {...ICON} aria-hidden='true' />}
          disabled={!props.canSave}
          onClick={() => send({ kind: 'save-default' })}
          tooltip={tip(t('exportPreview.saveDefault'))}
        />
        <button
          type='button'
          className='export-preview__footer-export'
          data-testid='export-preview-export'
          aria-label={exportLabel}
          disabled={!props.canExport}
          onClick={props.onExport}
          {...tip(exportLabel)}
        >
          <IconFileExport {...ICON} aria-hidden='true' />
          <span className='export-preview__footer-export-label'>{t('exportPreview.exportButton')}</span>
        </button>
      </div>
    </div>
  )
}
