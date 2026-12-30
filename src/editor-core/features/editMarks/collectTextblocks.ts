import { findBlockRange, isAfterBand, isBeforeBand, isEmptyRect, type Band } from '../rubyOverlay/blockRange'
import { PARAGRAPH_PLAIN_TARGET_SELECTOR } from '../rubyOverlay/constants'

/**
 * EDIT-MARKS1: 画面の近くの帯に交わる、文字を持つブロック（段落・見出し・コード）を集める。
 * リスト・引用・`:::` の中も、子が多ければ二分探索で帯の分だけを見る（3,000 項目のリストでも、全部の項目は見ない）。
 */
export const TEXTBLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, pre'
/** 子がこの数までなら、探さずに全部を見る。 */
const SMALL_CHILD_COUNT = 32

/** その要素か祖先が最後に変わった時の番号（大きいほど新しい）。`content` は中身も含む全部の変更、`style` は属性・見た目の変更だけ。 */
export type ChangeStamp = { content: number; style: number }
export type NearTextblock = { el: Element; rect: DOMRect; stamp: ChangeStamp }

export function collectTextblocks(
  root: Element,
  band: Band,
  vertical: boolean,
  changeOf: (el: Element) => ChangeStamp | undefined,
): NearTextblock[] {
  const win = root.ownerDocument.defaultView!
  const found: NearTextblock[] = []
  const visit = (parent: Element, inherited: ChangeStamp) => {
    const { children } = parent
    // 表の行の中（横に並ぶマス）と、書字方向が本文と違う箱の中は、読み進める向きに並ばないので全部を見る。
    const ordered = children.length > SMALL_CHILD_COUNT && parent.nodeName !== 'TR'
      && win.getComputedStyle(parent).writingMode.startsWith('vertical') === vertical
    const [start, end] = ordered
      ? findBlockRange(children.length, (index) => children[index]!.getBoundingClientRect(), band, vertical)
      : [0, children.length]
    for (let i = start; i < end; i += 1) {
      const el = children[i]!
      // 編集できない箱の中と、段落プレーン編集の入力欄が重なっている段落には描かない。
      if (el.getAttribute('contenteditable') === 'false' || el.matches(PARAGRAPH_PLAIN_TARGET_SELECTOR)) continue
      const rect = el.getBoundingClientRect()
      if (isEmptyRect(rect) || isBeforeBand(rect, band, vertical) || isAfterBand(rect, band, vertical)) continue
      const own = changeOf(el)
      const stamp = own ? { content: Math.max(inherited.content, own.content), style: Math.max(inherited.style, own.style) } : inherited
      if (el.matches(TEXTBLOCK_SELECTOR)) found.push({ el, rect, stamp })
      else visit(el, stamp)
    }
  }
  visit(root, { content: 0, style: 0 })
  return found
}
