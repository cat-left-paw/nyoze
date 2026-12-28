/**
 * PUBLICATION-EXPORT-PV-1c 追記 1: 上の帯のボタンのチップ（編集の窓と同じ見た目を、main の透明な view に描いてもらう）。
 *
 * - ポインタを置いた（`pointerenter`）・キーボードで focus した（`:focus-visible`）ときに出し、離れた・focus が外れた・押した・
 *   窓が focus を失った・窓の大きさが変わったときに消す。押せないボタン（`disabled`）には出さない（編集の窓と同じ）。
 * - 出すときは、ボタンの矩形と名前に、吹き出しの大きさ（この窓で同じ書体・余白の見えない要素で測った値）を添えて main へ送る。
 *   main が値を検査して、ボタンの下に置く。新しい timer は使わない（fade は main の view の CSS）。
 * - PV-1d 追記 9: 下の帯のボタン（保存・出力）は、ボタンの上に出す（`side: 'above'`）。窓の UI の根で 1 つだけ使い、上の帯と
 *   下の帯の両方へ渡す（測る要素も 1 つ）。
 */
import { useCallback, useEffect, useRef, type FocusEvent, type PointerEvent } from 'react'

export type ToolbarTooltipAlign = 'center' | 'end'
export type ToolbarTooltipSide = 'below' | 'above'

/** main が受ける文字の上限（`EXPORT_PREVIEW_TOOLTIP_MAX_TEXT_LENGTH` と同じ）。 */
export const TOOLBAR_TOOLTIP_MAX_TEXT_LENGTH = 200

/**
 * チップの文字を main が受ける形にする（対象の名前はファイル名・Book の名前なので長いことがある）。制御文字は空白にし、
 * 長ければ末尾を「…」にする（書記素の途中で切らないように、code point で数える）。
 */
export function toolbarTooltipText(text: string): string {
  // eslint-disable-next-line no-control-regex
  const flat = text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
  const points = Array.from(flat)
  if (flat.length <= TOOLBAR_TOOLTIP_MAX_TEXT_LENGTH) return flat
  let out = ''
  for (const point of points) {
    if (out.length + point.length > TOOLBAR_TOOLTIP_MAX_TEXT_LENGTH - 1) break
    out += point
  }
  return out + '…'
}

export type ToolbarTooltipHandlers = {
  onPointerEnter: (event: PointerEvent<HTMLElement>) => void
  onPointerLeave: () => void
  onPointerDown: () => void
  onFocus: (event: FocusEvent<HTMLElement>) => void
  onBlur: () => void
}

export function useExportPreviewToolbarTooltip() {
  const measureRef = useRef<HTMLSpanElement | null>(null)
  const shownRef = useRef<HTMLElement | null>(null)

  const hide = useCallback(() => {
    if (!shownRef.current) return
    shownRef.current = null
    window.nyozeExportPreview?.tooltip({ kind: 'hide' })
  }, [])

  const show = useCallback((element: HTMLElement, text: string, align: ToolbarTooltipAlign, side: ToolbarTooltipSide) => {
    const bridge = window.nyozeExportPreview
    const measure = measureRef.current
    const value = toolbarTooltipText(text)
    if (!bridge || !measure || !value.trim() || (element as HTMLButtonElement).disabled) return
    measure.textContent = value
    const size = measure.getBoundingClientRect()
    const rect = element.getBoundingClientRect()
    shownRef.current = element
    bridge.tooltip({
      kind: 'show',
      text: value,
      anchor: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      // 少しの余裕（main の view の文字の幅が、ここで測った幅よりわずかに広くても切らない）。
      size: { width: Math.ceil(size.width) + 2, height: Math.ceil(size.height) },
      align,
      side,
    })
  }, [])

  useEffect(() => {
    window.addEventListener('blur', hide)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('blur', hide)
      window.removeEventListener('resize', hide)
      hide()
    }
  }, [hide])

  const tooltipProps = useCallback((text: string, align: ToolbarTooltipAlign = 'center', side: ToolbarTooltipSide = 'below'): ToolbarTooltipHandlers => ({
    onPointerEnter: (event) => show(event.currentTarget, text, align, side),
    onPointerLeave: hide,
    onPointerDown: hide,
    onFocus: (event) => {
      if (event.currentTarget.matches(':focus-visible')) show(event.currentTarget, text, align, side)
    },
    onBlur: hide,
  }), [hide, show])

  return { measureRef, tooltipProps, hide }
}
