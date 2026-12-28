/**
 * PUBLICATION-EXPORT-PV-4a: プレビューの Web Book のタブを作る値（編集の窓の側。純粋）。
 *
 * 開く要求（`useExportPreviewLauncher.ts`）と読み直しの答え（`useExportPreviewEditorPort.ts`）が、この 1 つの関数を使う。値は
 * S7a の書き出し（編集の窓の `useWebBookExport.ts`。PV-4c で消した）と同じ関数で作る（題・作品情報の題・表示設定の色・見出し・
 * 縦中横・保存の dialog の初めの場所）。写しを作れない（表示設定が壊れている）ときは `null`（プレビューの Web Book のタブは押せない）。
 *
 * PV-4a2: Book の開く要求の値（`buildExportPreviewBookWebBookFields`）も、Book の Web Book の書き出し（編集の窓の
 * `useBookExport.ts` の webBook の枝。PV-4c で消した）と同じ関数・同じ元の値（表示設定の色・見出し・縦中横と、開いているタブの
 * 書字方向）で作る。題は main が本の名前にする。PV-4c から、PDF・EPUB・Web Book の書き出しはプレビューの窓の「出力」だけ。
 */
import { normalizeWebBookPaletteSnapshot } from '../../editor-core/export/webBookPaletteSnapshot'
import { resolveWebBookTypographySnapshotFromDisplay } from '../../editor-core/export/webBookTypographySnapshot'
import { resolveWebBookAutoTcySnapshotFromDisplay } from '../../editor-core/export/webBookAutoTcySnapshot'
import type { DisplaySettings, DocumentColorSettings, DocumentHeadingFont, WritingMode } from '../../settings/types'
import type { ExportPreviewBookWebBookFields, ExportPreviewWebBookFields } from '../export-preview/exportPreviewProtocol'
import { deriveExportTitleFromTabTitle } from './singleDocumentExportRequestBuilder'
import { suggestWebBookExportPath } from './suggestWebBookExportPath'

export type ExportPreviewWebBookFieldsInput = {
  tab: { title: string; filePath?: string | null; frontmatterFields: { title?: string } }
  docColorSettings: Pick<DocumentColorSettings, 'pageColor' | 'textColor' | 'headingColor'>
  docHeadingFont: DocumentHeadingFont
  displaySettings: DisplaySettings
}

export function buildExportPreviewWebBookFields(input: ExportPreviewWebBookFieldsInput): ExportPreviewWebBookFields | null {
  try {
    return {
      htmlTitle: deriveExportTitleFromTabTitle(input.tab.title),
      documentInfoTitle: input.tab.frontmatterFields.title ?? '',
      authorPaletteSnapshot: normalizeWebBookPaletteSnapshot({
        pageColor: input.docColorSettings.pageColor,
        textColor: input.docColorSettings.textColor,
        headingColor: input.docColorSettings.headingColor,
      }),
      typographySnapshot: resolveWebBookTypographySnapshotFromDisplay({
        docHeadingFont: input.docHeadingFont,
        displaySettings: input.displaySettings,
      }),
      autoTcySnapshot: resolveWebBookAutoTcySnapshotFromDisplay(input.displaySettings),
      suggestedPath: suggestWebBookExportPath(input.tab.filePath ?? null) ?? null,
    }
  } catch {
    return null
  }
}

export type ExportPreviewBookWebBookFieldsInput = Omit<ExportPreviewWebBookFieldsInput, 'tab'> & {
  /** 開いているタブの書字方向（Book の Web Book の書き出しと同じ値）。 */
  writingMode: WritingMode
}

export function buildExportPreviewBookWebBookFields(input: ExportPreviewBookWebBookFieldsInput): ExportPreviewBookWebBookFields | null {
  try {
    return {
      authorPaletteSnapshot: normalizeWebBookPaletteSnapshot({
        pageColor: input.docColorSettings.pageColor,
        textColor: input.docColorSettings.textColor,
        headingColor: input.docColorSettings.headingColor,
      }),
      typographySnapshot: resolveWebBookTypographySnapshotFromDisplay({
        docHeadingFont: input.docHeadingFont,
        displaySettings: input.displaySettings,
      }),
      autoTcySnapshot: resolveWebBookAutoTcySnapshotFromDisplay(input.displaySettings),
      writingMode: input.writingMode,
    }
  } catch {
    return null
  }
}
