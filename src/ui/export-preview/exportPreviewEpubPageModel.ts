/**
 * PUBLICATION-EXPORT-PV-4b2: EPUB のタブのページの表示の送りと位置（純粋。React・DOM・Electron に触れない）。
 *
 * 窓の UI（上の帯・キー）と main（中身の view の `before-input-event`・pane の送り）の両方が使う。
 *
 * - キー: PDF のタブ（画面に合わせる）と同じ関数 `resolveExportPreviewKeyAction(input, writingMode, { fitToScreen: true })`
 *   （第二の定義を書かない）。スクロールの表示では受けない（`null`。PV-4b のまま Chromium に任せる）。
 * - 送り: `next`・`previous` は 1 ページ。章（spine のファイル）の境目では、次のファイルの最初のページ・前のファイルの**最後の**
 *   ページ。`first`・`last` は本の最初のページ・最後のページ。本の最初・最後では何もしない（ボタンは使えない形）。
 * - 位置の比率: ページの番号 ÷（数 − 1）。作り直し・表示の変更・大きさの変更・種類の切り替えで保つ（PV-4a の Web Book と同じ考え）。
 */
import { resolveExportPreviewKeyAction, type ExportPreviewKeyInput } from './exportPreviewKeys'
import type { ExportPreviewEpubDisplayKind, ExportPreviewEpubPagePosition, ExportPreviewPageAction } from './exportPreviewProtocol'

/** ページの表示のキー → 送り。スクロールの表示・受けないキーは `null`（呼び出し側は `preventDefault` しない）。 */
export function resolveEpubPageKeyAction(
  input: ExportPreviewKeyInput,
  writingMode: 'vertical-rl' | 'horizontal-tb',
  kind: ExportPreviewEpubDisplayKind,
): ExportPreviewPageAction | null {
  if (kind !== 'page') return null
  return resolveExportPreviewKeyAction(input, writingMode, { fitToScreen: true })
}

/** 今いる所（spine の中のファイルの番号と数、ファイルの中のページ）。 */
export type EpubPageSpot = { file: number; fileCount: number; page: ExportPreviewEpubPagePosition }

/** 送りの行き先。`page` は同じファイルの中のページ、`file` は別のファイル（着く所は最初か最後のページ）。 */
export type EpubPageStep =
  | { kind: 'page'; index: number }
  | { kind: 'file'; file: number; landing: 'first' | 'last' }
  | { kind: 'none' }

/** 送りの行き先を決める（純粋）。 */
export function resolveEpubPageStep(spot: EpubPageSpot, action: ExportPreviewPageAction): EpubPageStep {
  const lastFile = spot.fileCount - 1
  const lastPage = Math.max(0, spot.page.count - 1)
  const index = Math.min(lastPage, Math.max(0, spot.page.index))
  switch (action) {
    case 'next':
      if (index < lastPage) return { kind: 'page', index: index + 1 }
      return spot.file < lastFile ? { kind: 'file', file: spot.file + 1, landing: 'first' } : { kind: 'none' }
    case 'previous':
      if (index > 0) return { kind: 'page', index: index - 1 }
      return spot.file > 0 ? { kind: 'file', file: spot.file - 1, landing: 'last' } : { kind: 'none' }
    case 'first':
      if (spot.file > 0) return { kind: 'file', file: 0, landing: 'first' }
      return index > 0 ? { kind: 'page', index: 0 } : { kind: 'none' }
    case 'last':
      if (spot.file < lastFile) return { kind: 'file', file: lastFile, landing: 'last' }
      return index < lastPage ? { kind: 'page', index: lastPage } : { kind: 'none' }
    default:
      return { kind: 'none' }
  }
}

/** 位置の比率（先頭 0・最後 1）。ページが 1 つなら 0。 */
export function epubPagePositionRatio(page: ExportPreviewEpubPagePosition): number {
  if (page.count <= 1) return 0
  return Math.min(1, Math.max(0, page.index / (page.count - 1)))
}

/** 比率 → ページの番号（数が 1 以下なら 0）。 */
export function epubRatioPageIndex(ratio: number, count: number): number {
  if (!(count > 1) || !Number.isFinite(ratio)) return 0
  return Math.min(count - 1, Math.max(0, Math.round(Math.min(1, Math.max(0, ratio)) * (count - 1))))
}

/** 上の帯の前・次が押せるか（ページの表示。ページを数えていなければ、ファイルの前・次で決める）。 */
export function epubPageStepAvailability(
  location: { file: number; fileCount: number; page: ExportPreviewEpubPagePosition | null } | null,
): { previous: boolean; next: boolean } {
  if (!location) return { previous: false, next: false }
  const page = location.page
  if (!page) return { previous: location.file > 0, next: location.file < location.fileCount - 1 }
  return {
    previous: location.file > 0 || page.index > 0,
    next: location.file < location.fileCount - 1 || page.index < page.count - 1,
  }
}
