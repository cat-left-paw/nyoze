/**
 * PUBLICATION-EXPORT-S1（段階 C）: 単体の文書の出力の入口の判定（テキストの書き出し 3 つ・ページビューア・書き出しの
 * プレビューの窓・原稿用紙の換算）。PUBLICATION-EXPORT-PV-4c: 編集の窓からの Web Book・EPUB・PDF の書き出しの入口
 * （`'web-book' | 'epub' | 'pdf'`）は消した。Web Book・EPUB・PDF は、プレビューの窓（`'pdf-preview'`）からだけ書き出す。
 *
 * 保存と同じく document-action barrier の判定に従わせる。順は次のとおりで、入れ替えない:
 *   1. 組み込みの文書 → 何もしない（`internal-document`）。
 *   2. Source Mode・Paragraph Plain → 止める（`plain-mode`。形式ごとの hint は呼び出し側が出す）。
 *      ページビューアは、今どおりこの判定を持たない。
 *   3. barrier → `requestDocumentAction(reason)` が `ready` でなければ止める。止めたときは、入力面の既存の通知
 *      （変換中・確定できなかった文字）が出る。保存と違い、変換の確定の後に続けて実行する仕組み（continuation）は使わない。
 *
 * 以前の入力方式の起動（入力面を一度も作っていない）では participant が 0 なので、barrier は常に `ready`。
 * Book の書き出しと Book のページビューアは disk の章を読むので、対象外。
 */
import { requestDocumentAction } from '../../editor-core/features/documentActionBarrier'
import type { DocumentActionPreparation } from '../../editor-core/features/documentActionPreparation'

export type ExportGateEntry = 'leme' | 'denden' | 'aozora' | 'page-viewer' | 'pdf-preview' | 'manuscript-count'

/**
 * barrier へ渡す reason（形式ごと）。PDF のプレビューは PV-1a で足した（第二の判定は作らない）。
 */
export const EXPORT_GATE_REASONS = {
  leme: 'export-leme',
  denden: 'export-denden',
  aozora: 'export-aozora',
  'page-viewer': 'page-viewer-open',
  'pdf-preview': 'export-pdf-preview',
  'manuscript-count': 'manuscript-count',
} as const satisfies Record<ExportGateEntry, string>

/** Source Mode・Paragraph Plain の間を止める入口（ページビューアは今どおり止めない）。 */
export const EXPORT_GATE_REFUSES_PLAIN_MODE = {
  leme: true,
  denden: true,
  aozora: true,
  'page-viewer': false,
  'pdf-preview': true,
  'manuscript-count': true,
} as const satisfies Record<ExportGateEntry, boolean>

export type ExportGateState = {
  internalDocActive: boolean
  sourceModeActive: boolean
  paragraphPlainActive: boolean
}

export type ExportGateBlockReason =
  | 'internal-document'
  | 'plain-mode'
  | Exclude<DocumentActionPreparation['status'], 'ready'>

export type ExportGateResult = { kind: 'ready' } | { kind: 'blocked'; reason: ExportGateBlockReason }

export function resolveExportDocumentActionGate(
  entry: ExportGateEntry,
  state: ExportGateState,
  request: (reason: string) => DocumentActionPreparation = requestDocumentAction,
): ExportGateResult {
  if (state.internalDocActive) return { kind: 'blocked', reason: 'internal-document' }
  if (EXPORT_GATE_REFUSES_PLAIN_MODE[entry] && (state.sourceModeActive || state.paragraphPlainActive)) {
    return { kind: 'blocked', reason: 'plain-mode' }
  }
  const status = request(EXPORT_GATE_REASONS[entry]).status
  return status === 'ready' ? { kind: 'ready' } : { kind: 'blocked', reason: status }
}
