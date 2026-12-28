export type CurtainWritingMode = 'horizontal-tb' | 'vertical-rl'
export type CurtainBounds = { left: number; top: number; right: number; bottom: number }
export type CurtainRect = { left: number; top: number; width: number; height: number }

export const RUBY_READING_LINE_HEIGHT = 1.2

/** Block-axis coordinates increase in the direction of reading. */
export function curtainBlockInterval(rect: CurtainBounds, mode: CurtainWritingMode) {
  return mode === 'vertical-rl'
    ? { start: -rect.right, end: -rect.left }
    : { start: rect.top, end: rect.bottom }
}

export function rubyReadingOuterDistance(baseSize: number, readingSize: number, offsetPx: number): number {
  return baseSize / 2 + RUBY_READING_LINE_HEIGHT * readingSize - offsetPx
}

export function resolveDimCurtains(
  root: CurtainBounds,
  active: CurtainBounds,
  mode: CurtainWritingMode,
  activeRubyStart: number | null,
  nextRubyStart: number | null,
  lineSlack: number,
): [CurtainRect, CurtainRect] {
  const rootAxis = curtainBlockInterval(root, mode)
  const activeAxis = curtainBlockInterval(active, mode)
  const clamp = (point: number) => Math.max(rootAxis.start, Math.min(point, rootAxis.end))
  const start = clamp(Math.min(activeAxis.start, activeRubyStart ?? activeAxis.start))
  const shrink = Math.min(Math.max(0, activeAxis.end - (nextRubyStart ?? activeAxis.end)), Math.max(0, lineSlack))
  const end = Math.max(start, clamp(activeAxis.end - shrink))

  if (mode === 'vertical-rl') {
    const height = root.bottom - root.top
    return [
      { left: -start, top: root.top, width: start - rootAxis.start, height },
      { left: root.left, top: root.top, width: rootAxis.end - end, height },
    ]
  }
  const width = root.right - root.left
  return [
    { left: root.left, top: root.top, width, height: start - rootAxis.start },
    { left: root.left, top: end, width, height: rootAxis.end - end },
  ]
}
