/**
 * PUBLICATION-EXPORT-PV-1c: プレビューの窓の上の帯（設計 §14、決定案の画面）。
 *
 * 並び: 対象の名前 → 原稿を読み直す（と「元の文書が閉じられました」）→（間）→ ページ送り（横書きは 最初・前・「N ページ目」・
 * 次・最後、縦書きは左右を逆にした 最後・次・「N ページ目」・前・最初。`pageButtonOrder`）→ 1 ページ・見開き → 縮小・画面に
 * 合わせる・拡大（拡大率）→（間）→ 既定として保存 → 設定の欄を隠す・出す → 書き出す（アイコンと文字）。選んでいるもの（1 ページ・
 * 見開き・画面に合わせる・設定の欄）は `aria-pressed` と、枠と背景（編集の窓の上の帯の `toggle-active` と同じ考え）。
 *
 * PV-1c 追記 1:
 * - タイトルバーを取り除いた（編集の窓・ページビューアと同じ形）。窓を閉じるのは窓の閉じるボタン（上の帯の「閉じる」は無い）。
 *   左に Mac の 3 つの丸の分、右に Windows・Linux の窓のボタンの分（`useWindowControlsOverlayReservation`。編集の窓と同じ hook）
 *   を空ける。帯の余白で窓を動かせる（`-webkit-app-region: drag`）。押せるもの（ボタン・名前・知らせ）は動かせない。
 * - ボタンの名前は、編集の窓と同じ見た目のチップで、ボタンの下に出す（中身の view の上にはみ出すので、main の透明な view に
 *   描いてもらう。`useExportPreviewToolbarTooltip`）。`title` 属性は使わない。名前は `aria-label` にも入れる。
 *
 * PV-1d 追記 9（作者の決定）: 既定として保存と書き出す（出力）のボタンは、下の帯の右端へ移した（`ExportPreviewFooter`）。
 * 右の端は設定の欄を隠す・出すのボタンだけ。チップの hook は窓の UI の根で 1 つだけ使い、ここは受けた関数で名前を渡す。
 *
 * PV-4a（作者の判断、案 1）: 出力の形のタブ（PDF｜EPUB｜Web Book）を右の端の zone の、設定の欄の開閉ボタンの左に置く。左の zone
 * （名前・原稿を読み直す）と真ん中（ページ・見開き・倍率）は変えない（左右の zone は同じ割合で伸び縮みするので、真ん中の位置は
 * タブに依らない）。タブと開閉ボタンの間は右の zone の間（4px）。Web Book のタブでは真ん中を空にする。
 *
 * PV-4b: EPUB のタブでは、真ん中に EPUB の道具（前・次と位置、文字の大きさ、背景。`ExportPreviewEpubTools`）を置く。左右の zone は
 * 変えない。
 */
import {
  IconBook,
  IconChevronLeft,
  IconChevronRight,
  IconChevronsLeft,
  IconChevronsRight,
  IconFile,
  IconLayoutSidebarRight,
  IconMaximize,
  IconRefresh,
  IconZoomIn,
  IconZoomOut,
} from '@tabler/icons-react'
import { useMemo, useRef, type ReactNode } from 'react'
import { ExportPreviewEpubTools } from './ExportPreviewEpubTools'
import { ExportPreviewFormatTabs } from './ExportPreviewFormatTabs'
import { useWindowControlsOverlayReservation } from '../hooks/useWindowControlsOverlayReservation'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import type { ExportPreviewCommand, ExportPreviewState } from './exportPreviewProtocol'
import { pageButtonOrder, type PageButtonIcon, type PageButtonSpec } from './exportPreviewToolbarModel'
import type { ToolbarTooltipAlign, ToolbarTooltipHandlers, ToolbarTooltipSide } from './useExportPreviewToolbarTooltip'

/** チップの関数（窓の UI の根の `useExportPreviewToolbarTooltip` の `tooltipProps`）。 */
export type ExportPreviewTooltipProps = (text: string, align?: ToolbarTooltipAlign, side?: ToolbarTooltipSide) => ToolbarTooltipHandlers

type Props = {
  state: ExportPreviewState | null
  ready: boolean
  pageText: string
  canReload: boolean
  inspectorVisible: boolean
  onToggleInspector: () => void
  send: (command: ExportPreviewCommand) => void
  tooltipProps: ExportPreviewTooltipProps
  t: (key: UiTextKey, variant?: UiTextVariant) => string
}

const ICON = { size: 16, stroke: 1.6 } as const

const PAGE_ICONS: Record<PageButtonIcon, ReactNode> = {
  'chevrons-left': <IconChevronsLeft {...ICON} aria-hidden='true' />,
  'chevron-left': <IconChevronLeft {...ICON} aria-hidden='true' />,
  'chevron-right': <IconChevronRight {...ICON} aria-hidden='true' />,
  'chevrons-right': <IconChevronsRight {...ICON} aria-hidden='true' />,
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

/** アイコンのボタン（上の帯と下の帯で同じ見た目。名前は `aria-label` とチップ）。 */
export function ExportPreviewIconButton({ testId, label, icon, onClick, disabled, pressed, outlined, tooltip }: {
  testId: string
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
  pressed?: boolean
  outlined?: boolean
  tooltip: ToolbarTooltipHandlers
}) {
  return (
    <button
      type='button'
      className={'export-preview-toolbar__icon' + (outlined ? ' export-preview-toolbar__icon--outlined' : '')}
      data-testid={testId}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      {...tooltip}
    >
      {icon}
    </button>
  )
}

export function ExportPreviewToolbar(props: Props) {
  const { state, ready, send, t } = props
  const headerRef = useRef<HTMLElement | null>(null)
  const platform = useMemo(() => window.nyozeExportPreview?.platform ?? 'unknown', [])
  // Windows・Linux の窓のボタン（titleBarOverlay）の分を、帯の右に空ける（編集の窓・ページビューアと同じ hook）。
  useWindowControlsOverlayReservation({ headerRef, platform, usesNativeWindowControls: platform === 'win32' || platform === 'linux' })
  const tip = (text: string, align: ToolbarTooltipAlign = 'center') => props.tooltipProps(text, align, 'below')

  const writingMode = state?.summary?.writingMode ?? state?.layoutWritingMode ?? null
  const order = pageButtonOrder(writingMode)
  const page = (spec: PageButtonSpec) => (
    <ExportPreviewIconButton
      key={spec.testId}
      testId={spec.testId}
      label={t(spec.labelKey)}
      icon={PAGE_ICONS[spec.icon]}
      disabled={!ready}
      onClick={() => send({ kind: 'page', action: spec.action })}
      tooltip={tip(t(spec.labelKey))}
    />
  )
  const zoomPercent = state?.zoom.mode === 'manual' ? fill(t('exportPreview.zoomPercent'), { percent: state.zoom.percent }) : ''
  const title = state?.title ?? ''
  return (
    <header className='export-preview-toolbar' data-testid='export-preview-toolbar' data-platform={platform} data-writing-mode={writingMode ?? ''} ref={headerRef}>
      <div className='export-preview-toolbar__start'>
        <span className='export-preview-toolbar__title' data-testid='export-preview-title' {...tip(title)}>{title}</span>
        <ExportPreviewIconButton testId='export-preview-reload' label={t('exportPreview.reload')} icon={<IconRefresh {...ICON} aria-hidden='true' />} outlined disabled={!props.canReload} onClick={() => send({ kind: 'reload' })} tooltip={tip(t('exportPreview.reload'))} />
        {state?.scope === 'document' && state.sourceClosed && (
          <span className='export-preview-toolbar__source-closed' data-testid='export-preview-source-closed' {...tip(t('exportPreview.sourceClosed'))}>
            {t('exportPreview.sourceClosed')}
          </span>
        )}
      </div>
      {/* PV-4a: ページ・見開き・倍率は PDF のタブだけ（Web Book のタブは道具を出さない）。PV-4b: EPUB のタブは EPUB の道具。 */}
      {state?.format === 'epub' ? <ExportPreviewEpubTools state={state} send={send} tip={tip} t={t} /> : state?.format !== 'webBook' ? <div className='export-preview-toolbar__middle'>
        <div className='export-preview-toolbar__group' role='group' data-testid='export-preview-page-buttons'>
          {order.before.map(page)}
          <span className='export-preview-toolbar__page' data-testid='export-preview-page' aria-live='polite'>{props.pageText}</span>
          {order.after.map(page)}
        </div>
        <span className='export-preview-toolbar__separator' role='separator' aria-orientation='vertical' />
        <div className='export-preview-toolbar__group' role='group'>
          <ExportPreviewIconButton testId='export-preview-single' label={t('exportPreview.singlePage')} icon={<IconFile {...ICON} aria-hidden='true' />} pressed={state?.viewMode !== 'spread'} disabled={!ready} onClick={() => send({ kind: 'view-mode', mode: 'single' })} tooltip={tip(t('exportPreview.singlePage'))} />
          <ExportPreviewIconButton testId='export-preview-spread' label={t('exportPreview.spread')} icon={<IconBook {...ICON} aria-hidden='true' />} pressed={state?.viewMode === 'spread'} disabled={!ready} onClick={() => send({ kind: 'view-mode', mode: 'spread' })} tooltip={tip(t('exportPreview.spread'))} />
          <ExportPreviewIconButton testId='export-preview-zoom-out' label={t('exportPreview.zoomOut')} icon={<IconZoomOut {...ICON} aria-hidden='true' />} disabled={!ready} onClick={() => send({ kind: 'zoom', action: 'out' })} tooltip={tip(t('exportPreview.zoomOut'))} />
          <ExportPreviewIconButton testId='export-preview-zoom-fit' label={t('exportPreview.zoomFit')} icon={<IconMaximize {...ICON} aria-hidden='true' />} pressed={state?.zoom.mode === 'fit'} disabled={!ready} onClick={() => send({ kind: 'zoom', action: 'fit' })} tooltip={tip(t('exportPreview.zoomFit'))} />
          <ExportPreviewIconButton testId='export-preview-zoom-in' label={t('exportPreview.zoomIn')} icon={<IconZoomIn {...ICON} aria-hidden='true' />} disabled={!ready} onClick={() => send({ kind: 'zoom', action: 'in' })} tooltip={tip(t('exportPreview.zoomIn'))} />
          <span className='export-preview-toolbar__zoom' data-testid='export-preview-zoom'>{zoomPercent}</span>
        </div>
      </div> : <div className='export-preview-toolbar__middle' />}
      <div className='export-preview-toolbar__end'>
        {/* PV-4a（作者の判断、案 1）: 出力の形のタブは右の端、設定の欄の開閉ボタンの左（PDF・Web Book のタブで同じ場所）。 */}
        <ExportPreviewFormatTabs state={state} send={send} tooltipProps={props.tooltipProps} t={t} />
        <ExportPreviewIconButton testId='export-preview-toggle-inspector' label={t('exportPreview.toggleInspector')} icon={<IconLayoutSidebarRight {...ICON} aria-hidden='true' />} pressed={props.inspectorVisible} onClick={props.onToggleInspector} tooltip={tip(t('exportPreview.toggleInspector'), 'end')} />
      </div>
    </header>
  )
}
