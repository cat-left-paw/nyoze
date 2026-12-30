/**
 * PUBLICATION-EXPORT-PV-1c: プレビューの窓の右の欄の部品（切り替え・区切ったボタン・− ＋ の欄・ⓘ の説明・絵のボタン）。
 *
 * - 色だけで状態を分けない: 選んでいるボタンは背景に加えて枠（内側の線）と文字の太さを変える。切り替えは丸の位置も変わる。
 * - アイコン・絵だけのボタンは `aria-label` と、編集の窓と同じ見た目のチップ（`export-preview-tip` と `data-tooltip`。PV-1c
 *   追記 1 で `title` から替えた。右寄りの部品は `data-tip-align="end"` で右に寄せる）を持つ。切り替えは `role="switch"`・`aria-checked`。区切ったボタン・
 *   絵のボタンは `aria-pressed`。ⓘ は `aria-expanded`・`aria-controls` で吹き出しと対応する。
 * - 吹き出しは右の欄の中（その行の下）に出す（中身の view の上にはみ出させない）。閉じ方（Esc・外側のクリック）は右の欄
 *   （`ExportPreviewInspector.tsx`）が持つ。
 */
import { IconInfoCircle, IconMinus, IconPlus } from '@tabler/icons-react'
import { useId, useState, type ReactNode } from 'react'
import type { PagedOrientation } from '../../editor-core/export/pagedLayout'
import { markPictureGeometry, type MiniRect } from './exportPreviewInspectorModel'

export function InspectorRow({ label, labelId, info, children, indent, wrapLabel, testId }: {
  label: string
  labelId?: string
  info?: ReactNode
  children?: ReactNode
  indent?: boolean
  /** 名前が長いとき、名前を語の切れ目で折る（切り替え）。無ければ、入り切らない部品を次の行の右へ送る（SMALL-FIXES2）。 */
  wrapLabel?: boolean
  testId?: string
}) {
  return (
    <div className={'export-preview-inspector__row' + (indent ? ' export-preview-inspector__row--indent' : '') + (wrapLabel ? ' export-preview-inspector__row--wrap-label' : '')} data-testid={testId}>
      <span className='export-preview-inspector__label' id={labelId}>{label}</span>
      {info}
      <span className='export-preview-inspector__spacer' />
      {children}
    </div>
  )
}

export function InspectorSwitch({ label, checked, disabled, onChange, testId, indent, info }: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
  testId?: string
  indent?: boolean
  info?: ReactNode
}) {
  const labelId = useId()
  return (
    <InspectorRow label={label} labelId={labelId} indent={indent} info={info} wrapLabel>
      <button
        type='button'
        role='switch'
        className='export-preview-switch'
        aria-checked={checked}
        aria-labelledby={labelId}
        disabled={disabled}
        data-testid={testId}
        onClick={() => onChange(!checked)}
      >
        <span className='export-preview-switch__knob' aria-hidden='true' />
      </button>
    </InspectorRow>
  )
}

export type SegmentOption<T extends string | number> = { value: T; label: ReactNode; ariaLabel?: string }

export function InspectorSegmented<T extends string | number>({ label, options, value, disabled, onChange, testId, info, compact }: {
  label: string
  options: readonly SegmentOption<T>[]
  value: T
  disabled?: boolean
  onChange: (value: T) => void
  testId?: string
  info?: ReactNode
  compact?: boolean
}) {
  const labelId = useId()
  return (
    <InspectorRow label={label} labelId={labelId} info={info}>
      <SegmentedButtons labelId={labelId} options={options} value={value} disabled={disabled} onChange={onChange} testId={testId} compact={compact} />
    </InspectorRow>
  )
}

export function SegmentedButtons<T extends string | number>({ labelId, options, value, disabled, onChange, testId, compact }: {
  labelId?: string
  options: readonly SegmentOption<T>[]
  value: T
  disabled?: boolean
  onChange: (value: T) => void
  testId?: string
  compact?: boolean
}) {
  return (
    <span className={'export-preview-segmented' + (compact ? ' export-preview-segmented--icons' : '')} role='group' aria-labelledby={labelId} data-testid={testId}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type='button'
          aria-pressed={option.value === value}
          aria-label={option.ariaLabel}
          className={option.ariaLabel ? 'export-preview-tip' : undefined}
          data-tooltip={option.ariaLabel}
          data-tip-align='end'
          disabled={disabled}
          data-value={String(option.value)}
          onClick={() => {
            if (option.value !== value) onChange(option.value)
          }}
        >
          {option.label}
        </button>
      ))}
    </span>
  )
}

export function InspectorSelect<T extends string | number>({ label, options, value, disabled, onChange, testId, indent, info }: {
  label: string
  info?: ReactNode
  options: readonly { value: T; label: string }[]
  value: T
  disabled?: boolean
  onChange: (value: T) => void
  testId?: string
  indent?: boolean
}) {
  const labelId = useId()
  return (
    <InspectorRow label={label} labelId={labelId} indent={indent} info={info}>
      <select
        className='export-preview-select'
        aria-labelledby={labelId}
        value={String(value)}
        disabled={disabled}
        data-testid={testId}
        onChange={(event) => {
          const next = options.find((option) => String(option.value) === event.target.value)
          if (next) onChange(next.value)
        }}
      >
        {options.map((option) => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}
      </select>
    </InspectorRow>
  )
}

/** − ＋ の付いた数の欄（打っている途中の文字は呼び出し側の hook が持つ）。 */
export function InspectorStepper({ text, unit, inputLabel, decreaseLabel, increaseLabel, invalid, disabled, onText, onStep, testId, inputMode }: {
  text: string
  unit: string
  inputLabel: string
  decreaseLabel: string
  increaseLabel: string
  invalid: boolean
  disabled?: boolean
  onText: (text: string) => void
  onStep: (direction: -1 | 1) => void
  testId: string
  inputMode: 'numeric' | 'decimal'
}) {
  return (
    <span className='export-preview-stepper' data-invalid={invalid ? 'true' : undefined}>
      <button type='button' className='export-preview-tip' aria-label={decreaseLabel} data-tooltip={decreaseLabel} data-tip-align='end' disabled={disabled} onClick={() => onStep(-1)} data-testid={testId + '-decrease'}>
        <IconMinus size={13} stroke={1.8} aria-hidden='true' />
      </button>
      <input
        type='text'
        inputMode={inputMode}
        aria-label={inputLabel}
        aria-invalid={invalid}
        value={text}
        disabled={disabled}
        data-testid={testId}
        size={Math.max(2, text.length)}
        onChange={(event) => onText(event.target.value)}
      />
      <span className='export-preview-stepper__unit' aria-hidden='true'>{unit}</span>
      <button type='button' className='export-preview-tip' aria-label={increaseLabel} data-tooltip={increaseLabel} data-tip-align='end' disabled={disabled} onClick={() => onStep(1)} data-testid={testId + '-increase'}>
        <IconPlus size={13} stroke={1.8} aria-hidden='true' />
      </button>
    </span>
  )
}

/**
 * ⓘ の説明（行の下に小さな吹き出しで出す）。PV-1d 追記 5 §3.1（作者の判断）: アイコンだけの ⓘ は、名前のチップを出さず、
 * マウスを ⓘ に載せたら吹き出しを出し、ⓘ から外れたら消す。押すと吹き出しを固定し（マウスが外れても消えない）、もう一度押すと
 * 消す。固定した吹き出しは、呼び出し側が Esc と外側のクリックで消す（今のまま）。固定が外れたとき、マウスが ⓘ に載ったまま・
 * focus があるままなら、マウスが一度外れるまで（focus が外れるまで）載せた・focus の表示をしない。Tab で focus したとき
 * （`:focus-visible`）も出し、focus が外れたら消す（固定していなければ）。focus で出ている間の Esc でも消す。名前（`aria-label`
 * 「…の説明」）はスクリーンリーダーのために残す。名前を見せる ⓘ（「この PDF について」）は、押したときだけ（今のまま）。
 */
export function InfoTip({ id, label, text, open, onToggle, upward, visibleLabel, allowTransient = true }: {
  id: string
  label: string
  text: ReactNode
  /** 押して固定しているか（呼び出し側の状態。Esc と外側のクリックで外す）。 */
  open: boolean
  onToggle: () => void
  /** 吹き出しを上に出す（右の欄の下の端）。 */
  upward?: boolean
  /** アイコンの横に出す名前（「この PDF について」）。無ければアイコンだけ（名前は `aria-label`）。 */
  visibleLabel?: string
  allowTransient?: boolean
}) {
  const popoverId = 'export-preview-info-' + id
  const [hovered, setHovered] = useState(false)
  const [keyboardFocused, setKeyboardFocused] = useState(false)
  // INFO-TIP-ESC1: 押したら（固定・解除）、載せた・focus の表示はそこで終わりにする。固定している間に載せ直しても数えない。
  // そのため、固定が外れた後（押した・Esc・外側のクリック）に載せたまま・focus があるままでも出ない。次に出るのは、離れて載せ直した時。
  // 「固定が外れたら止める」印を描画の途中で付ける形にしない（載せた知らせが処理待ちの間に外れると、印が落ちて吹き出しが戻った）。
  const endTransient = () => {
    setHovered(false)
    setKeyboardFocused(false)
  }
  const transient = allowTransient && !visibleLabel && (hovered || keyboardFocused)
  const shown = open || transient
  return (
    <span className='export-preview-info' data-info-id={id}>
      <button
        type='button'
        className={'export-preview-info__button' + (visibleLabel ? ' export-preview-info__button--labeled' : '')}
        aria-label={visibleLabel ? undefined : label}
        aria-expanded={shown}
        aria-controls={popoverId}
        data-testid={'export-preview-info-' + id}
        data-pinned={open ? 'true' : 'false'}
        onMouseEnter={() => setHovered(!open)}
        onMouseLeave={() => setHovered(false)}
        onFocus={(event) => setKeyboardFocused(!open && event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setKeyboardFocused(false)}
        onKeyDown={(event) => {
          // focus・載せた表示だけで出ている間の Esc（固定しているときは呼び出し側が消す）。
          if (event.key === 'Escape' && !open) endTransient()
        }}
        onClick={() => {
          endTransient()
          onToggle()
        }}
      >
        <IconInfoCircle size={14} stroke={1.6} aria-hidden='true' />
        {visibleLabel}
      </button>
      {shown && (
        <span
          className={'export-preview-info__popover' + (upward ? ' export-preview-info__popover--up' : '')}
          id={popoverId}
          role='tooltip'
          data-testid={'export-preview-info-popover-' + id}
          data-pinned={open ? 'true' : 'false'}
        >
          {text}
        </span>
      )}
    </span>
  )
}

export function InspectorMarkPicture({ mark, orientation }: { mark: MiniRect | null; orientation: PagedOrientation }) {
  const geometry = markPictureGeometry(mark, orientation)
  return (
    <span className='export-preview-page-picture-box' style={geometry.box} aria-hidden='true'>
      <span className='export-preview-page-picture' style={geometry.paper}>
        {geometry.mark && <span className='export-preview-page-picture__mark' style={geometry.mark} />}
      </span>
    </span>
  )
}

/** 絵のボタンの格子（判型・柱の位置・ノンブルの位置）。名前は絵の下。 */
export function PictureGrid<T extends string>({ items, value, disabled, onChange, columns, labelId, testId, firstItemOnSeparateRow }: {
  /** PV-2b-1: `disabled` は、その選択肢だけを押せなくする。 */
  items: readonly { value: T; label: string; picture: ReactNode; disabled?: boolean }[]
  value: T
  disabled?: boolean
  onChange: (value: T) => void
  columns: number
  firstItemOnSeparateRow?: boolean
  labelId?: string
  testId?: string
}) {
  return (
    <div className='export-preview-pictures' style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} role='group' aria-labelledby={labelId} data-testid={testId}>
      {items.map((item, index) => (
        <button
          key={item.value}
          type='button'
          className='export-preview-pictures__item'
          style={firstItemOnSeparateRow && index === 1 ? { gridColumnStart: 1 } : undefined}
          aria-pressed={item.value === value}
          disabled={disabled || item.disabled}
          data-value={item.value}
          onClick={() => {
            if (item.value !== value) onChange(item.value)
          }}
        >
          {item.picture}
          <span className='export-preview-pictures__label'>{item.label}</span>
        </button>
      ))}
    </div>
  )
}
