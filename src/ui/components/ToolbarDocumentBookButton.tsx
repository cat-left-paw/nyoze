import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { IconChevronDown } from '@tabler/icons-react'

export type ToolbarDocumentBookButtonProps = {
  /** `data-toolbar-action` の値。メニューの項目は、この値に `-document`・`-book` を付ける。 */
  action: string
  icon: ReactNode
  label: string
  disabled: boolean
  /** Book の章を開いているとき true。押すと対象を選ぶメニューを出す。false なら、押すとすぐにこの文書を開く。 */
  bookAvailable: boolean
  menuLabel: string
  documentLabel: string
  bookLabel: string
  onOpenDocument: () => void
  onOpenBook: () => void
}

/**
 * 「この文書」と「Book 全体」のどちらかを別の窓で開く、ツールバーの 1 つのボタン（ページビューア・書き出しのプレビュー）。
 * SMALL-FIXES1: Book の章では、開くボタンと対象を選ぶ▼の 2 つに分かれていたものを 1 つにした。
 */
export function ToolbarDocumentBookButton({
  action,
  icon,
  label,
  disabled,
  bookAvailable,
  menuLabel,
  documentLabel,
  bookLabel,
  onOpenDocument,
  onOpenBook,
}: ToolbarDocumentBookButtonProps) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const menuOpen = open && bookAvailable && !disabled

  useEffect(() => {
    if (!open) return
    const onMouseDown = (event: MouseEvent) => {
      if (wrapRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', onMouseDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  // 開いたまま別の文書へ移ったら閉じる（Book の章へ戻ったときに、開いたまま現れないように）。
  useEffect(() => {
    if (!bookAvailable || disabled) setOpen(false)
  }, [bookAvailable, disabled])

  const choose = (run: () => void) => {
    run()
    setOpen(false)
    buttonRef.current?.focus()
  }
  const item = (suffix: 'document' | 'book', text: string, run: () => void) => (
    <button
      type='button'
      role='menuitem'
      className='toolbar-select-menu-item'
      data-toolbar-action={`${action}-${suffix}`}
      onClick={() => choose(run)}
    >
      <span className='toolbar-select-menu-label'>{text}</span>
      <span className='toolbar-select-menu-check-slot' aria-hidden />
    </button>
  )

  return (
    <div className='toolbar-target-menu-wrap' ref={wrapRef}>
      <button
        ref={buttonRef}
        className={`toolbar-btn-icon-only${bookAvailable ? ' toolbar-target-menu-trigger' : ''}${menuOpen ? ' open' : ''}`}
        onClick={bookAvailable ? () => setOpen((current) => !current) : onOpenDocument}
        disabled={disabled}
        type='button'
        data-toolbar-action={action}
        data-tooltip={label}
        aria-label={label}
        aria-haspopup={bookAvailable ? 'menu' : undefined}
        aria-expanded={bookAvailable ? menuOpen : undefined}
      >
        {icon}
        {bookAvailable && <IconChevronDown size={12} stroke={1.1} />}
      </button>
      {menuOpen && (
        <div className='toolbar-select-menu' role='menu' aria-label={menuLabel}>
          {item('document', documentLabel, onOpenDocument)}
          {item('book', bookLabel, onOpenBook)}
        </div>
      )}
    </div>
  )
}
