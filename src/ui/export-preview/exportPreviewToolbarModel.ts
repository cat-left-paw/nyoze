/**
 * PUBLICATION-EXPORT-PV-1c 追記 1: プレビューの窓の上の帯の形（純粋。React・DOM に依存しない）。
 *
 * - ページ送りのボタンの並び（`pageButtonOrder`）: 横書きは左から 最初・前・「N ページ目」・次・最後。縦書きは左右を逆にして
 *   左から 最後・次・「N ページ目」・前・最初（左向きの矢印で進む。キーの ← → と同じ向き）。名前は操作ごとに同じ。
 * - 上の帯の最小の幅（`exportPreviewToolbarMinimumWidth`）: 窓の CSS と同じ寸法で、どれだけの幅があれば 1 段に収まるか。
 *   タイトルバーを取り除いたので、左に Mac の 3 つの丸の分、右に Windows・Linux の窓のボタンの分を空ける。PV-1d 追記 9: 右の
 *   端は設定の欄を隠す・出すのボタンだけ（既定として保存と出力は下の帯へ移した）。PV-4a（作者の判断、案 1）: 右の端の、設定の
 *   欄の開閉ボタンの左に、出力の形のタブ（PDF｜EPUB｜Web Book）を置いた。
 */
import type { UiTextKey } from '../i18n/uiTextRegistry'
import type { ExportPreviewPageAction, ExportPreviewState } from './exportPreviewProtocol'

export type PageButtonIcon = 'chevrons-left' | 'chevron-left' | 'chevron-right' | 'chevrons-right'

export type PageButtonSpec = { action: ExportPreviewPageAction; icon: PageButtonIcon; testId: string; labelKey: UiTextKey }

const FIRST: Omit<PageButtonSpec, 'icon'> = { action: 'first', testId: 'export-preview-first', labelKey: 'exportPreview.firstPage' }
const PREVIOUS: Omit<PageButtonSpec, 'icon'> = { action: 'previous', testId: 'export-preview-previous', labelKey: 'exportPreview.previousPage' }
const NEXT: Omit<PageButtonSpec, 'icon'> = { action: 'next', testId: 'export-preview-next', labelKey: 'exportPreview.nextPage' }
const LAST: Omit<PageButtonSpec, 'icon'> = { action: 'last', testId: 'export-preview-last', labelKey: 'exportPreview.lastPage' }

/** 「N ページ目」の左（`before`）と右（`after`）のボタン（見た目の左から右の順。Tab の順も同じ）。 */
export function pageButtonOrder(writingMode: 'vertical-rl' | 'horizontal-tb' | null): { before: PageButtonSpec[]; after: PageButtonSpec[] } {
  if (writingMode === 'vertical-rl') {
    return {
      before: [{ ...LAST, icon: 'chevrons-left' }, { ...NEXT, icon: 'chevron-left' }],
      after: [{ ...PREVIOUS, icon: 'chevron-right' }, { ...FIRST, icon: 'chevrons-right' }],
    }
  }
  return {
    before: [{ ...FIRST, icon: 'chevrons-left' }, { ...PREVIOUS, icon: 'chevron-left' }],
    after: [{ ...NEXT, icon: 'chevron-right' }, { ...LAST, icon: 'chevrons-right' }],
  }
}

/** 上の帯の寸法（`ExportPreviewWindowRoot.css` と同じ値。単体の試験が CSS との一致を確かめる）。 */
export const TOOLBAR_LAYOUT = {
  padding: 12,
  zoneGap: 6,
  startGap: 6,
  groupGap: 2,
  /** アイコンのボタンの一辺（PV-1c 追記 2 で 30 → 26。上の帯が 46px → 36px になったため）。 */
  button: 26,
  /**
   * 「N ページ目」・PV-1d の「24〜25 ページ」（CSS の `min-width`。追記 3 で「約」を無くしたが、幅は変えない）。PV-4b2 追記
   * （直し 2）: EPUB のタブの位置（本全体のページの番号「9999 / 9999」まで）は、この幅に固定（`export-preview-toolbar__page--epub`）。
   */
  pageText: 112,
  zoomText: 36,
  separator: 13,
  titleMin: 48,
  /** Mac の 3 つの丸の分（ページビューアと同じ）。左の余白の代わり。 */
  macTrafficLights: 78,
  /** Windows・Linux の窓のボタンの分（実測が無いときの値。`useWindowControlsOverlayReservation` と同じ）。右の余白に足す。 */
  windowControlsFallback: 138,
  /** 右の端の zone の間（`.export-preview-toolbar__end` の gap）。PV-4a: タブと開閉ボタンの間。 */
  endGap: 4,
  /**
   * PV-4a: 出力の形のタブの幅（PDF を選んでいるとき。ボタン 3 つの文字の幅に依るので CSS からは決まらない。Mac の既定の書体で
   * 測った値で、E2E の重なりの試験が実際の幅との一致を確かめる）。真ん中の道具は PDF のタブだけに出るので、PDF を選んだ幅で数える。
   */
  formatTabs: 173,
} as const

/** 窓のボタンの分の予約（CSS の `[data-platform]` の規則と同じ）。 */
export function toolbarWindowControlsReserve(platform: string): { left: number; right: number } {
  if (platform === 'darwin') return { left: TOOLBAR_LAYOUT.macTrafficLights, right: 0 }
  if (platform === 'win32' || platform === 'linux') return { left: 0, right: TOOLBAR_LAYOUT.windowControlsFallback }
  return { left: 0, right: 0 }
}

/**
 * 上の帯が 1 段に収まる最小の幅。左右の zone は同じ幅を分け合う（CSS の `flex: 1 1 0`）ので、広い方（右の端のまとまり）の
 * 2 倍を数える。対象の名前は `titleMin` まで縮む。元の文書が閉じられた知らせは 0 まで縮む。左の余白は Mac では 3 つの丸の分に
 * 置き換わり、右の余白には Windows・Linux の窓のボタンの分が足される。
 */
export function exportPreviewToolbarMinimumWidth(reserve: { left: number; right: number }): number {
  const l = TOOLBAR_LAYOUT
  const start = l.titleMin + l.startGap + l.button
  const pageGroup = 4 * l.button + l.pageText + 4 * l.groupGap
  const viewGroup = 5 * l.button + l.zoomText + 5 * l.groupGap
  const middle = pageGroup + l.separator + viewGroup
  // PV-1d 追記 9: 右の端は設定の欄を隠す・出すのボタンだけ。PV-4a: その左に出力の形のタブ。
  const end = l.formatTabs + l.endGap + l.button
  const side = Math.max(start, end)
  return Math.max(l.padding, reserve.left) + side + l.zoneGap + middle + l.zoneGap + side + l.padding + reserve.right
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

/**
 * PV-1d: Book の上の帯の位置（ノンブルと同じ番号。見開きは範囲、扉・目次だけのページは「扉・目次」）。追記 3: 目安でも「約」を
 * 付けない（目安か正確かは左の欄の番号の枠だけで示す）。
 */
export function bookPageText(
  state: Pick<ExportPreviewState, 'location' | 'page'>,
  t: (key: UiTextKey) => string,
): string {
  const location = state.location
  if (!state.page || !location) return ''
  const numbers = [...location.numbers].sort((a, b) => a - b)
  if (numbers.length === 0) return location.part.kind === 'front' ? t('exportPreview.frontMatter') : ''
  if (numbers.length === 1 || numbers[0] === numbers[numbers.length - 1]) {
    return fill(t('exportPreview.bookPagePosition'), { page: numbers[0] })
  }
  return fill(t('exportPreview.bookPagePositionSpread'), {
    from: numbers[0], to: numbers[numbers.length - 1],
  })
}
