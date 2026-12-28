/**
 * Visual Focus の非編集中の領域に、エディタの下地色の幕を2枚重ねる。
 * 書き込みは幕に限り、PM の DOM・root・祖先とスクロール範囲を保つ。
 * タイマーを使わず、transaction の直後に矩形を読まない。
 * 編集・変換、寸法・属性・組版の変化、画像・フォントの読み込みを受け、
 * 描画前に root と編集中のブロックの矩形を読む。
 * 帯の先頭は、編集中のブロックの最初のルビの読みまで広げる。
 * 末尾は、次のブロックの読みを避けて、編集中の行の余りまで縮める。
 * 帯の末尾から出る編集中の読みは、許容範囲として扱う。
 * 規則と残る制限は docs/visual-focus-dim-curtain1-2026-11.md。
 */
import type { Editor } from '@tiptap/core'
import type { Node as PmNode, ResolvedPos } from '@tiptap/pm/model'
import { resolveVisualFocusActiveTextblockRange } from '../extensions/visualFocusDecorationHelpers'
import { resolveReadingFontSize } from './rubyOverlay/copiedStyle'
import {
  curtainBlockInterval, resolveDimCurtains, rubyReadingOuterDistance,
  type CurtainRect, type CurtainWritingMode,
} from './visualFocusDimCurtainGeometry'

const METADATA_SELECTOR = '.frontmatter-view, .project-document-start-group'
const RUBY_SELECTOR = '.tategaki-aozora-ruby'

type CurtainDiagnostics = { elements: number; observers: number; reads: number; writes: number }

declare global {
  interface Window {
    __NYOZE_VISUAL_FOCUS_DIM_DIAGNOSTICS__?: (root: HTMLElement) => CurtainDiagnostics | null
  }
}

const diagnostics = new WeakMap<HTMLElement, () => CurtainDiagnostics>()

type CurtainOptions = Parameters<typeof resolveVisualFocusActiveTextblockRange>[1] & {
  editor: Editor
  surface: HTMLElement | null
  getEnabled(): boolean
}

function firstTextblock(node: PmNode, pos: number): number | null {
  if (node.isTextblock) return pos
  if (node.isAtom) return null
  let childPos = pos + 1
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i)
    const found = firstTextblock(child, childPos)
    if (found !== null) return found
    childPos += child.nodeSize
  }
  return null
}

/** 編集中のブロックの次の兄弟から探し、兄弟が尽きたときだけ親へ上がる。 */
export function nextCurtainTextblock(head: ResolvedPos, activeFrom: number): number | null {
  let depth = head.depth
  while (depth > 0 && head.before(depth) !== activeFrom) depth--
  for (; depth > 0; depth--) {
    const parent = head.node(depth - 1)
    let pos = head.after(depth)
    for (let index = head.indexAfter(depth - 1); index < parent.childCount; index++) {
      const sibling = parent.child(index)
      const found = firstTextblock(sibling, pos)
      if (found !== null) return found
      pos += sibling.nodeSize
    }
  }
  return null
}

function readRubyStart(block: HTMLElement, mode: CurtainWritingMode, win: Window): number | null {
  const ruby = block.querySelector(RUBY_SELECTOR)
  if (!ruby) return null
  const rect = ruby.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return null
  const style = win.getComputedStyle(ruby)
  const baseSize = parseFloat(style.fontSize)
  const readingSize = resolveReadingFontSize(style.getPropertyValue('--editor-ruby-size'), baseSize, win)
  const offset = style.getPropertyValue('--editor-ruby-offset').trim()
  // 設定の em は読みの文字サイズを基準に換算する。
  const offsetPx = (parseFloat(offset) || 0) * (offset.endsWith('px') ? 1 : readingSize)
  const axis = curtainBlockInterval(rect, mode)
  return (axis.start + axis.end) / 2 - rubyReadingOuterDistance(baseSize, readingSize, offsetPx)
}

function mountCurtain(options: CurtainOptions & { surface: HTMLElement }, measure: boolean) {
  const { editor, surface } = options
  const { view } = editor
  const root = view.dom
  const doc = root.ownerDocument
  const win = doc.defaultView!
  const panel = surface.closest('.editor-panel')
  const layer = doc.createElement('div')
  layer.className = 'nyoze-visual-focus-dim-curtain'
  layer.setAttribute('aria-hidden', 'true')
  layer.hidden = true
  const before = layer.appendChild(doc.createElement('div'))
  const after = layer.appendChild(doc.createElement('div'))
  const halves = [before, after]
  surface.appendChild(layer)

  let raf = 0
  let active: HTMLElement | null = null
  let destroyed = false
  const metadata = new Set<Element>()
  const written = ['', '']
  const abort = new win.AbortController()
  let reads = 0
  let writes = 0

  const write = (rects: [CurtainRect, CurtainRect] | null, originX = 0, originY = 0) => {
    if (rects) rects.forEach((rect, index) => {
      const css = `left:${rect.left - originX}px;top:${rect.top - originY}px;width:${rect.width}px;height:${rect.height}px`
      if (written[index] === css) return
      if (measure) writes++
      halves[index].style.cssText = css
      written[index] = css
    })
    if (layer.hidden === Boolean(rects)) layer.hidden = !rects
  }

  const render = () => {
    if (destroyed) return
    const state = view.state
    const range = resolveVisualFocusActiveTextblockRange(state, options)
    const node = range ? view.nodeDOM(range.from) : null
    const block = node instanceof win.HTMLElement && root.contains(node) ? node : null
    if (active !== block) {
      if (active) sizes.unobserve(active)
      active = block
      if (active) sizes.observe(active, { box: 'border-box' })
    }
    if (!block || !range) { write(null); return }

    const mode = win.getComputedStyle(root).writingMode
    if (mode !== 'horizontal-tb' && mode !== 'vertical-rl') { write(null); return }
    if (measure) reads++
    const rootRect = root.getBoundingClientRect()
    const blockRect = block.getBoundingClientRect()
    if (rootRect.width === 0 || rootRect.height === 0 || (blockRect.width === 0 && blockRect.height === 0)) {
      write(null)
      return
    }
    let activeRuby = null
    let nextRuby = null
    let slack = 0
    if (panel?.getAttribute('data-ruby-visible') !== '0') {
      activeRuby = readRubyStart(block, mode, win)
      const nextPos = nextCurtainTextblock(state.selection.$head, range.from)
      const next = nextPos === null ? null : view.nodeDOM(nextPos)
      if (next instanceof win.HTMLElement && root.contains(next)) nextRuby = readRubyStart(next, mode, win)
      if (nextRuby !== null && nextRuby < curtainBlockInterval(blockRect, mode).end) {
        const style = win.getComputedStyle(block)
        slack = Math.max(0, (parseFloat(style.lineHeight) - parseFloat(style.fontSize)) / 2) || 0
      }
    }
    const surfaceRect = surface.getBoundingClientRect()
    const originX = surfaceRect.left + surface.clientLeft - surface.scrollLeft
    const originY = surfaceRect.top + surface.clientTop - surface.scrollTop
    write(resolveDimCurtains(rootRect, blockRect, mode, activeRuby, nextRuby, slack), originX, originY)
  }

  const schedule = () => {
    if (destroyed || raf) return
    raf = win.requestAnimationFrame(() => {
      raf = 0
      render()
    })
  }

  // ResizeObserver はレイアウト後、描画前に実行される。書き込み先は
  // 監視対象のレイアウトから独立した、大きさゼロの幕の入れ物だけ。
  const sizes = new win.ResizeObserver(render)
  sizes.observe(surface, { box: 'border-box' })
  sizes.observe(root, { box: 'border-box' })
  const reconcileMetadata = () => {
    const current = new Set(Array.from(surface.children).filter(child => child.matches(METADATA_SELECTOR)))
    for (const el of metadata) if (!current.has(el)) { sizes.unobserve(el); metadata.delete(el); schedule() }
    for (const el of current) if (!metadata.has(el)) { sizes.observe(el, { box: 'border-box' }); metadata.add(el); schedule() }
  }
  const children = new win.MutationObserver(reconcileMetadata)
  children.observe(surface, { childList: true })
  reconcileMetadata()
  const style = new win.MutationObserver(schedule)
  for (const el of [doc.documentElement, panel, surface]) if (el) style.observe(el, { attributes: true })

  const listener = { signal: abort.signal }
  const onImage = (event: Event) => { if (event.target instanceof win.HTMLImageElement) schedule() }
  root.addEventListener('load', onImage, { ...listener, capture: true })
  root.addEventListener('error', onImage, { ...listener, capture: true })
  // 見出しの折りたたみの印（`transition: all`）の大きさが変わり終わった後の位置合わせ。途中の frame は、root か編集中の
  // ブロックの大きさが変われば ResizeObserver が受ける。
  root.addEventListener('transitionend', schedule, listener)
  root.addEventListener('transitioncancel', schedule, listener)
  win.addEventListener('resize', schedule, listener)
  doc.fonts.addEventListener('loadingdone', schedule, listener)
  editor.on('transaction', schedule)

  const observers = [sizes, children, style]
  return {
    schedule,
    snapshot: () => ({ elements: 1 + halves.length, observers: observers.length, reads, writes }),
    destroy() {
      destroyed = true
      if (raf) win.cancelAnimationFrame(raf)
      editor.off('transaction', schedule)
      abort.abort()
      for (const observer of observers) observer.disconnect()
      layer.remove()
    },
  }
}

/** 設定を有効にしたときに幕の DOM と購読を作る。 */
export function createVisualFocusDimCurtain(options: CurtainOptions) {
  let curtain: ReturnType<typeof mountCurtain> | null = null
  const root = options.editor.view.dom
  const win = root.ownerDocument.defaultView
  const measure = !!win?.nyozeBridge?.e2e
  if (measure && win) {
    diagnostics.set(root, () => curtain?.snapshot() ?? { elements: 0, observers: 0, reads: 0, writes: 0 })
    win.__NYOZE_VISUAL_FOCUS_DIM_DIAGNOSTICS__ = el => diagnostics.get(el)?.() ?? null
  }
  return {
    scheduleUpdate() {
      if (options.surface && options.getEnabled()) {
        curtain ??= mountCurtain({ ...options, surface: options.surface }, measure)
        curtain.schedule()
      } else if (curtain) {
        curtain.destroy()
        curtain = null
      }
    },
    destroy() {
      if (measure) diagnostics.delete(root)
      curtain?.destroy()
      curtain = null
    },
  }
}
