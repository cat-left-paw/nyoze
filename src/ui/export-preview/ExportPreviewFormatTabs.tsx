/**
 * PUBLICATION-EXPORT-PV-4a: 上の帯の出力の形のタブ（PDF｜EPUB｜Web Book）。上の帯の右の端、設定の欄の開閉ボタンの左に置く
 * （作者の判断、案 1）。
 *
 * - tablist と同じ扱い（`role='tablist'`・`role='tab'`・`aria-selected`）。← → で押せるタブの間を移り、移った先を選ぶ。
 *   Home・End で先頭・最後の押せるタブ。focus は選んでいるタブだけが Tab の順に入る。
 * - 押せないタブ（Web Book・EPUB を作る値が無い文書・Book）は `aria-disabled` で、
 *   チップに理由を出す（`disabled` にするとマウスの事象が届かず、チップが出ないため）。
 * - 選ぶのは main（`format` の操作）。表示は状態の `format` に従う。
 * - PV-4b: ← → の基準は focus のあるタブ（← → で focus は先に移る）。main の状態が窓の UI に届く前に続けて押しても、押した数だけ
 *   移る（3 つ目のタブで、EPUB を組み始める間に状態の反映が遅れ、次のキーが同じタブを選び直して消えていた）。
 */
import { useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import type { ExportPreviewCommand, ExportPreviewState } from './exportPreviewProtocol'
import { exportPreviewFormatTabs, type ExportPreviewFormatTabId } from './exportPreviewWebBookModel'
import type { ExportPreviewTooltipProps } from './ExportPreviewToolbar'

type Props = {
  state: ExportPreviewState | null
  send: (command: ExportPreviewCommand) => void
  tooltipProps: ExportPreviewTooltipProps
  t: (key: UiTextKey, variant?: UiTextVariant) => string
}

export function ExportPreviewFormatTabs({ state, send, tooltipProps, t }: Props) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const tabs = exportPreviewFormatTabs(state)
  const selected: ExportPreviewFormatTabId = state?.format ?? 'pdf'
  const enabled = tabs.filter((tab) => tab.disabledReasonKey === null)

  const choose = (id: ExportPreviewFormatTabId) => {
    if (id === selected) return
    send({ kind: 'format', format: id })
  }
  const focusTab = (id: ExportPreviewFormatTabId) => {
    listRef.current?.querySelector<HTMLButtonElement>(`[data-format='${id}']`)?.focus()
  }
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const focused = (event.target as HTMLElement | null)?.closest?.('[role="tab"]')?.getAttribute('data-format')
    const base = enabled.find((tab) => tab.id === focused)?.id ?? selected
    const index = enabled.findIndex((tab) => tab.id === base)
    let next: ExportPreviewFormatTabId | null = null
    if (event.key === 'ArrowRight') next = enabled[(index + 1) % enabled.length]?.id ?? null
    else if (event.key === 'ArrowLeft') next = enabled[(index - 1 + enabled.length) % enabled.length]?.id ?? null
    else if (event.key === 'Home') next = enabled[0]?.id ?? null
    else if (event.key === 'End') next = enabled[enabled.length - 1]?.id ?? null
    if (!next) return
    // ページの操作（窓の UI の ← →）へ渡さない。
    event.preventDefault()
    event.stopPropagation()
    focusTab(next)
    // 窓の UI の状態は遅れることがあるので、基準のタブと違えば送る（main は今の形と同じ形の操作を何もせず受ける）。
    if (next !== base) send({ kind: 'format', format: next })
  }

  return (
    <div
      className='export-preview-segmented export-preview-format-tabs'
      role='tablist'
      aria-label={t('exportPreview.formatTabs')}
      data-testid='export-preview-format-tabs'
      ref={listRef}
      onKeyDown={onKeyDown}
    >
      {tabs.map((tab) => {
        const isSelected = tab.id === selected
        const reason = tab.disabledReasonKey ? t(tab.disabledReasonKey) : null
        return (
          <button
            key={tab.id}
            type='button'
            role='tab'
            data-format={tab.id}
            data-testid={'export-preview-format-' + tab.id}
            aria-selected={isSelected}
            aria-disabled={reason !== null ? true : undefined}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => {
              if (reason === null) choose(tab.id)
            }}
            {...(reason !== null ? tooltipProps(reason, 'center', 'below') : {})}
          >
            {t(tab.labelKey)}
          </button>
        )
      })}
    </div>
  )
}
