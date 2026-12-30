/**
 * PUBLICATION-EXPORT-S5b で作った、編集の窓の PDF の書き出しの入口（hook `usePublicationPdfExport`）の module。
 *
 * PUBLICATION-EXPORT-PV-4c: 編集の窓からの PDF の書き出し（メニュー「PDF として書き出す…」と設定の対話、右下の進み具合の枠）は
 * 消した（作者の判断。設計 §15 の第 71 版）。PDF はプレビューの窓（「PDF・EPUB・Web Book に書き出す…」）の「出力」だけ。
 * この module には、プレビューの窓・原稿用紙の換算と共有している部品だけを残した（import 先を変えないため）:
 * - `PublicationExportPanelState`（進み具合・結果の枠の状態。プレビューの窓の「出力」と `PublicationExportProgressPanel`）
 * - `displayExportWritingMode`（画面の表示の書字方向 → 出力の書字方向。プレビューの窓の起動・原稿用紙の換算）
 * - `toPdfExportOptions`（選択 → PDF の設定。純粋な module `pdfExportSelection.ts` の再 export）
 */
import type { PublicationExportStage } from '../../../electron/publicationExportJobs'
import type { ExportWritingMode } from '../../editor-core/export/singleDocumentExportRequest'
import type { WritingMode } from '../../settings/types'
import type { ExportedFile } from '../utils/exportedFileKinds'

// PV-1b: 選択 → PDF の設定の関数は、プレビューの main と共有する純粋な module へ移した（今の import 先を保つ）。
export { toPdfExportOptions } from '../utils/pdfExportSelection'

/** 右下の枠の状態。 */
export type PublicationExportPanelState =
  | {
      kind: 'running'
      stage: PublicationExportStage
      pages: number
      /** job の id が届いた（キャンセルできる）。 */
      canCancel: boolean
      canceling: boolean
    }
  | {
      kind: 'finished'
      tone: 'success' | 'warning' | 'error' | 'info'
      message: string
      hasDetails: boolean
      /** EXPORT-OPEN-FILE1: 保存できたときの、書き出したファイル（「開く」「フォルダで表示」）。 */
      file: ExportedFile | null
    }

/** 画面の表示の書字方向（PDF の書き出しの書字方向の素。`WritingMode` を出力の 2 つへ寄せる。PV-1a のプレビューも使う）。 */
export function displayExportWritingMode(writingMode: WritingMode): ExportWritingMode {
  return writingMode === 'horizontal-tb' ? 'horizontal-tb' : 'vertical-rl'
}
