/**
 * PUBLICATION-EXPORT-PV-1d: プレビューの窓の左の欄（目次）の形（純粋。React・DOM に依存しない）。設計 §15 の 2。
 *
 * Book は本全体のアウトライン 1 本（扉・目次を出す設定なら先頭に「扉・目次」、章が 1 段目、見出しが 2 段目から）。章は畳む・開く。
 * 今見ている章と見出しを示す。章・見出しの右にページ番号（追記 3: 目安でも「約」を付けない。`exact` は番号の枠の判定に使う。
 * 見出しの番号は、その章を組んで分かったものだけ）。
 * 単体の文書は見出しの一覧だけ（今のまま）。
 */
import type { ExportPreviewState } from './exportPreviewProtocol'

/** ページ番号（ノンブルと同じ）と、正確か。 */
export type NavNumber = { page: number; exact: boolean }

export type NavRow =
  | { kind: 'front'; key: 'front'; current: boolean }
  | {
      kind: 'chapter'
      key: `chapter:${number}`
      index: number
      title: string
      available: boolean
      number: NavNumber | null
      current: boolean
      /** 見出しがある（山形のボタンを出す）。 */
      expandable: boolean
      expanded: boolean
    }
  | {
      kind: 'heading'
      key: `heading:${number}:${string}`
      chapterIndex: number
      id: string
      text: string
      level: number
      number: NavNumber | null
      current: boolean
    }

export type NavModel = { kind: 'book'; rows: NavRow[]; numbersExact: boolean } | { kind: 'document' }

/** 今見ている章の番号（扉・目次・単体の文書・見せていないときは `null`）。 */
export function currentChapterIndex(state: Pick<ExportPreviewState, 'scope' | 'location'> | null): number | null {
  if (!state || state.scope !== 'book' || !state.location) return null
  return state.location.part.kind === 'chapter' ? state.location.part.index : null
}

/** 今見ている項目の key（欄の中で見えるように scroll する。開いていない章の見出しは、その章）。 */
export function currentNavKey(model: NavModel): string | null {
  if (model.kind !== 'book') return null
  let found: string | null = null
  for (const row of model.rows) {
    if (row.kind === 'heading' && row.current) return row.key
    if (row.current) found = row.key
  }
  return found
}

/**
 * 左の欄の形。`expanded` は開いている章の番号（窓の UI が持つ。最初は今の章だけ）。今見ている見出しは、今の章の中の
 * `location.headingId` の項目。
 */
export function buildNavModel(
  state: Pick<ExportPreviewState, 'scope' | 'outline' | 'location'> | null,
  expanded: ReadonlySet<number>,
): NavModel {
  if (!state || state.scope !== 'book' || !state.outline) return { kind: 'document' }
  const outline = state.outline
  const location = state.location
  const currentChapter = currentChapterIndex(state)
  const rows: NavRow[] = []
  if (outline.front) rows.push({ kind: 'front', key: 'front', current: location?.part.kind === 'front' })
  outline.chapters.forEach((chapter, index) => {
    const expandable = chapter.available && chapter.headings.length > 0
    const isExpanded = expandable && expanded.has(index)
    const current = currentChapter === index
    rows.push({
      kind: 'chapter',
      key: `chapter:${index}`,
      index,
      title: chapter.title,
      available: chapter.available,
      number: chapter.available && chapter.startPage !== null ? { page: chapter.startPage, exact: chapter.exact } : null,
      current,
      expandable,
      expanded: isExpanded,
    })
    if (!isExpanded) return
    for (const heading of chapter.headings) {
      rows.push({
        kind: 'heading',
        key: `heading:${index}:${heading.id}`,
        chapterIndex: index,
        id: heading.id,
        text: heading.text,
        level: heading.level,
        number: heading.page !== null ? { page: heading.page, exact: chapter.exact } : null,
        current: current && location?.headingId === heading.id,
      })
    }
  })
  return { kind: 'book', rows, numbersExact: outline.numbersExact }
}

/**
 * 開いている章の次の値: 今の章が変わったら、その章を開く（利用者が開いたほかの章は畳まない）。同じなら同じ集合を返す。
 */
export function expandCurrentChapter(expanded: ReadonlySet<number>, current: number | null): ReadonlySet<number> {
  if (current === null || expanded.has(current)) return expanded
  const next = new Set(expanded)
  next.add(current)
  return next
}

/** 章を畳む・開く。 */
export function toggleChapter(expanded: ReadonlySet<number>, index: number): ReadonlySet<number> {
  const next = new Set(expanded)
  if (next.has(index)) next.delete(index)
  else next.add(index)
  return next
}
