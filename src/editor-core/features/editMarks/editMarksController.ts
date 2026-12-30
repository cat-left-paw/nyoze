import type { Editor } from '@tiptap/core'
import { resolveSupportedEditorWritingMode, type SupportedEditorWritingMode } from '../writingModeNavigationMapping'
import type { Band } from '../rubyOverlay/blockRange'
import { observeRubyOverlayLayout } from '../rubyOverlay/observeLayout'
import { collectTextblocks, TEXTBLOCK_SELECTOR, type ChangeStamp } from './collectTextblocks'
import { editMarkPath, type EditMark } from './markShapes'
import { measureTextblockMarks, type CodeLineMarks } from './measureTextblockMarks'
import { editMarksVisibility } from './visibility'

/**
 * EDIT-MARKS1: 編集記号（空白・タブ・段落の終わり・段落の中の改行）を、画面の近くの分だけ、`.editor-surface` の子の
 * 1 枚の SVG へ描く。本文の DOM・PM Doc・Markdown・clipboard・文字の位置は変えない。
 *
 * - 文字を持つブロック（段落・見出し・コード）1 つにつき path を 1 本だけ持つ。記号ごとの要素は作らない（英文では空白が画面に数百ある）。
 * - 測った位置はブロックの左上からの座標で覚え、DOM が変わらず大きさも同じブロックは測り直さない（打鍵で測るのは、打った段落だけ）。
 * - 描く範囲より長いブロックは、画面の近くの行だけを測る（覚えた範囲が足りなくなったら測り直す）。
 * - 層は scroll する host の子の `position: absolute`（内容の座標）で、scroll に付いて動く。scroll では足りない分だけを足す。
 * - 表示しない間は、層も購読も作らない。
 */
const DRAW_BUFFER_RATIO = 1
const REFILL_MARGIN_RATIO = 0.5
const POSITION_EPSILON = 0.01
const STROKE_WIDTH_EM = 0.055
const MIN_STROKE_WIDTH_PX = 0.8
const SVG_NS = 'http://www.w3.org/2000/svg'
const LAYER_ATTRIBUTE = 'data-nyoze-edit-marks'

/** `live`: scroll（足りない分を足す）。`content`: 本文・大きさの変更。`style`: 見た目の設定（全部を測り直す）。 */
type UpdateKind = 'live' | 'content' | 'style'
const RANK: Record<UpdateKind, number> = { live: 0, content: 1, style: 2 }
/** `near`: 長いブロックで測った範囲（読み進める向きの、ブロックの左上からの px）。null は全部。 */
type Measured = { width: number; height: number; epoch: number; stamp: ChangeStamp; near: Band | null; lines: CodeLineMarks; d: string; strokeWidth: number }
type Drawn = { path: SVGPathElement; measured: Measured; x: number; y: number }

const differs = (a: number, b: number) => Math.abs(a - b) > POSITION_EPSILON
const strokeWidthOf = (marks: readonly EditMark[]) => Math.max(MIN_STROKE_WIDTH_PX, (marks[0]?.em ?? 0) * STROKE_WIDTH_EM)

/** editor を作った直後に 1 回だけ呼ぶ。表示の切り替えは `editMarksVisibility` に従う。戻り値は後始末。 */
export function attachEditMarks(editor: Editor): () => void {
  let stop: (() => void) | null = null
  const apply = () => {
    if (editMarksVisibility.get()) stop ??= startEditMarks(editor)
    else { stop?.(); stop = null }
  }
  const unsubscribe = editMarksVisibility.subscribe(apply)
  apply()
  return () => { unsubscribe(); stop?.(); stop = null }
}

function startEditMarks(editor: Editor): (() => void) | null {
  const view = editor.view
  const surface = view.dom.closest('.editor-surface') as HTMLElement | null
  if (!surface) return null
  const doc = view.dom.ownerDocument
  const win = doc.defaultView!

  const svg = doc.createElementNS(SVG_NS, 'svg')
  svg.setAttribute(LAYER_ATTRIBUTE, '')
  svg.setAttribute('aria-hidden', 'true')
  surface.appendChild(svg)

  const cache = new WeakMap<Element, Measured>()
  const drawn = new Map<Element, Drawn>()
  // 最後に変わった時の番号。測った時の番号と違えば、測り直す。
  const changes = new WeakMap<Element, ChangeStamp>()
  let tick = 0
  let covered: Band | null = null
  let mode: SupportedEditorWritingMode | null = null
  let epoch = 0
  let raf = 0
  let pending: UpdateKind | null = null
  let stopped = false

  const clear = () => { svg.replaceChildren(); drawn.clear(); covered = null }

  const coversViewport = (): boolean => {
    if (!covered || !mode) return false
    const lo = mode === 'vertical-rl' ? surface.scrollLeft : surface.scrollTop
    const size = mode === 'vertical-rl' ? surface.clientWidth : surface.clientHeight
    return lo - size * REFILL_MARGIN_RATIO >= covered.lo && lo + size * (1 + REFILL_MARGIN_RATIO) <= covered.hi
  }

  /** `band` は描く範囲、`needed` は覚えた範囲が足りるかを見る範囲（どちらも viewport 座標）。 */
  const measure = (block: Element, rect: DOMRect, stamp: ChangeStamp, band: Band, needed: Band, vertical: boolean): Measured => {
    const known = cache.get(block)
    const origin = vertical ? rect.left : rect.top
    const length = vertical ? rect.width : rect.height
    const sameStyle = known?.epoch === epoch && known.stamp.style === stamp.style && !(vertical ? differs(known.height, rect.height) : differs(known.width, rect.width))
    if (known && sameStyle && known.stamp.content === stamp.content && !differs(known.width, rect.width) && !differs(known.height, rect.height)
      && (!known.near || (Math.max(needed.lo - origin, 0) >= known.near.lo && Math.min(needed.hi - origin, length) <= known.near.hi))) return known
    const near = length > band.hi - band.lo ? { lo: Math.max(band.lo - origin, 0), hi: Math.min(band.hi - origin, length) } : null
    const { marks, lines } = measureTextblockMarks(view, block, rect, near && band, sameStyle ? known.lines : null)
    const measured = { width: rect.width, height: rect.height, epoch, stamp, near, lines, d: marks.map(editMarkPath).join(''), strokeWidth: strokeWidthOf(marks) }
    cache.set(block, measured)
    return measured
  }

  const run = (kind: UpdateKind) => {
    if (kind === 'style') epoch += 1
    // Source Mode は `.editor-surface` を隠す（display: none）。
    if (surface.clientWidth === 0 || surface.clientHeight === 0) { clear(); return }
    if (kind === 'live' && coversViewport()) return
    mode = resolveSupportedEditorWritingMode(win.getComputedStyle(view.dom).writingMode)
    if (!mode) { clear(); return }
    const vertical = mode === 'vertical-rl'

    // ---- 読み取り（書き込みと混ぜない） ----
    const surfaceRect = surface.getBoundingClientRect()
    const originX = surfaceRect.left + surface.clientLeft - surface.scrollLeft
    const originY = surfaceRect.top + surface.clientTop - surface.scrollTop
    const viewportLo = vertical ? surfaceRect.left + surface.clientLeft : surfaceRect.top + surface.clientTop
    const viewportSize = vertical ? surface.clientWidth : surface.clientHeight
    const band: Band = { lo: viewportLo - viewportSize * DRAW_BUFFER_RATIO, hi: viewportLo + viewportSize * (1 + DRAW_BUFFER_RATIO) }
    const needed: Band = { lo: viewportLo - viewportSize * REFILL_MARGIN_RATIO, hi: viewportLo + viewportSize * (1 + REFILL_MARGIN_RATIO) }
    const drawnBand = { ...band }
    const next = new Map<Element, { measured: Measured; x: number; y: number }>()
    for (const { el: block, rect, stamp } of collectTextblocks(view.dom, band, vertical, (el) => changes.get(el))) {
      const measured = measure(block, rect, stamp, band, needed, vertical)
      if (measured.d) next.set(block, { measured, x: rect.left - originX, y: rect.top - originY })
      // 長いブロックを覚えた範囲で済ませた時は、足りなくなる所を、その範囲に合わせる。
      const { near } = measured
      const blockLo = vertical ? rect.left : rect.top
      if (near && near.lo > 0) drawnBand.lo = Math.max(drawnBand.lo, blockLo + near.lo)
      if (near && near.hi < (vertical ? rect.width : rect.height)) drawnBand.hi = Math.min(drawnBand.hi, blockLo + near.hi)
    }

    // ---- 書き込み ----
    for (const [block, { path }] of drawn) if (!next.has(block)) { path.remove(); drawn.delete(block) }
    const fragment = doc.createDocumentFragment()
    for (const [block, { measured, x, y }] of next) {
      const known = drawn.get(block)
      const path = known?.path ?? doc.createElementNS(SVG_NS, 'path')
      if (known?.measured !== measured) {
        path.setAttribute('d', measured.d)
        path.setAttribute('stroke-width', String(measured.strokeWidth))
      }
      if (!known || differs(known.x, x) || differs(known.y, y)) path.setAttribute('transform', `translate(${x} ${y})`)
      if (!known) fragment.appendChild(path)
      drawn.set(block, { path, measured, x, y })
    }
    if (fragment.firstChild) svg.appendChild(fragment)
    const origin = vertical ? originX : originY
    covered = { lo: drawnBand.lo - origin, hi: drawnBand.hi - origin }
  }

  /** 描き直しを次の frame に 1 回だけ頼む（rAF は表示のためだけ）。強い種類が勝つ。 */
  const schedule = (kind: UpdateKind) => {
    if (stopped) return
    if (!pending || RANK[kind] > RANK[pending]) pending = kind
    if (!raf) raf = win.requestAnimationFrame(() => { raf = 0; flush('live') })
  }
  /** 待っている要求と合わせて、その場で描き直す（ResizeObserver の通知は layout の後・paint の前に届く）。 */
  const flush = (kind: UpdateKind) => {
    if (stopped) return
    const merged = pending && RANK[pending] > RANK[kind] ? pending : kind
    pending = null
    if (raf) { win.cancelAnimationFrame(raf); raf = 0 }
    run(merged)
  }
  /** `node` を含むブロック（段落の外の要素なら、その中の全部のブロック）を、次に測り直す。`style` は、行の折り返しも変わり得る変更。 */
  const touch = (node: Node | null, style: boolean) => {
    const el = node?.nodeType === 1 ? node as Element : node?.parentElement
    if (!el || el === view.dom || !view.dom.contains(el)) return
    const target = el.closest(TEXTBLOCK_SELECTOR) ?? el
    tick += 1
    changes.set(target, { content: tick, style: style ? tick : changes.get(target)?.style ?? 0 })
  }

  const disposers: (() => void)[] = []
  const listen = (target: EventTarget, type: string, listener: (event: Event) => void, options?: AddEventListenerOptions) => {
    target.addEventListener(type, listener, options)
    disposers.push(() => target.removeEventListener(type, listener, options))
  }

  // 本文の変更: transaction と、transaction を伴わない DOM の変更（変換中の文字・折りたたみ・段落プレーン編集の印）。
  const onTransaction = () => schedule('content')
  editor.on('transaction', onTransaction)
  disposers.push(() => editor.off('transaction', onTransaction))
  const content = new win.MutationObserver((records) => { for (const record of records) touch(record.target, record.type === 'attributes'); schedule('content') })
  content.observe(view.dom, { childList: true, subtree: true, characterData: true, attributes: true })
  // DOM も大きさも変えずに位置が動くもの: 画像の読み込み、CSS の transition・animation の終わり。
  for (const type of ['load', 'error', 'transitionend', 'transitioncancel', 'animationend', 'animationcancel']) {
    listen(view.dom, type, (event) => { touch(event.target as Node, true); schedule('content') }, { capture: true })
  }
  disposers.push(observeRubyOverlayLayout({ surface, root: view.dom, schedule: () => schedule('content'), afterLayout: () => flush('content') }))

  // 大きさ・scroll。
  const size = new win.ResizeObserver(() => flush('content'))
  size.observe(surface)
  size.observe(view.dom)
  listen(win, 'resize', () => schedule('content'))
  listen(surface, 'scroll', () => schedule('live'), { passive: true })

  // 見た目の設定（文字の大きさ・字間・フォント・書字方向・テーマ）とフォントの読み込み。
  const style = new win.MutationObserver(() => schedule('style'))
  for (const target of [doc.documentElement, surface.closest('.editor-panel'), surface]) if (target) style.observe(target, { attributes: true })
  if (doc.fonts) listen(doc.fonts, 'loadingdone', () => schedule('style'))

  disposers.push(() => { content.disconnect(); size.disconnect(); style.disconnect() })
  schedule('style')

  return () => {
    stopped = true
    if (raf) win.cancelAnimationFrame(raf)
    for (const dispose of disposers.splice(0)) dispose()
    svg.remove()
    drawn.clear()
  }
}
