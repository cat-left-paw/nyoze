/**
 * EDIT-MARKS1: 編集記号の形（pure）。
 *
 * 形は「行の進む向き u」と「次の行の向き v」の座標で 1 つだけ持ち、縦書き・横書きは座標の写し方だけで変える
 * （横書き: u は右・v は下。縦書き: u は下・v は左）。矢印は、どちらの組でも読み進める向きを指す。
 */
export type EditMarkKind = 'space' | 'wideSpace' | 'tab' | 'break' | 'end' | 'backslash'

/** `u`・`v` は、記号の中心（ブロックの左上からの px）。`em` は文字の大きさ（px）。`advance` は空白・タブの送り（px）。 */
export type EditMark = { kind: EditMarkKind; x: number; y: number; em: number; advance: number; vertical: boolean }

const round = (value: number) => Math.round(value * 100) / 100

/** 1 つの記号の path（線だけ。塗らない）。 */
export function editMarkPath(mark: EditMark): string {
  const { em } = mark
  const at = (u: number, v: number) => (mark.vertical
    ? `${round(mark.x - v * em)} ${round(mark.y + u * em)}`
    : `${round(mark.x + u * em)} ${round(mark.y + v * em)}`)
  switch (mark.kind) {
    case 'space': {
      // 線だけで描くので、輪の内側を長さ 0 の線（丸い端）で埋めて点にする。
      const r = round(em * 0.04)
      const sweep = (sign: number) => `a${r} ${r} 0 1 0 ${mark.vertical ? `0 ${sign * 2 * r}` : `${sign * 2 * r} 0`}`
      return `M${at(-0.04, 0)}${sweep(1)}${sweep(-1)}M${at(0, 0)}h0`
    }
    case 'wideSpace':
      return `M${at(-0.3, -0.3)}L${at(0.3, -0.3)}L${at(0.3, 0.3)}L${at(-0.3, 0.3)}Z`
    case 'tab': {
      const half = Math.max(0.3, Math.min(0.9, mark.advance / em / 2 - 0.12))
      return `M${at(-half, 0)}L${at(half, 0)}M${at(half - 0.2, -0.18)}L${at(half, 0)}L${at(half - 0.2, 0.18)}`
    }
    case 'break':
      return `M${at(0, -0.34)}L${at(0, 0.34)}M${at(-0.2, 0.14)}L${at(0, 0.34)}L${at(0.2, 0.14)}`
    case 'end':
      return `M${at(0.28, -0.32)}L${at(0.28, 0.16)}L${at(-0.28, 0.16)}M${at(-0.08, -0.04)}L${at(-0.28, 0.16)}L${at(-0.08, 0.36)}`
    case 'backslash':
      return `M${at(-0.14, -0.34)}L${at(0.14, 0.34)}`
  }
}
