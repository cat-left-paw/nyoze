/**
 * PUBLICATION-EXPORT-PV-1a: PDF のプレビューの窓を開く入口（メニュー「書き出しのプレビュー…」「Book の書き出しのプレビュー…」）。
 *
 * 設定は、今の設定の対話が保存してある値（単体の文書は `document.pdf`、Book は `book.pdf` の枠）を、対話を開かずに使う。
 * PV-1b から、その値（設定の欄の初期値）をそのまま要求に入れ、main が書き出しと同じ関数で PDF の設定へ変えて検査する。
 * 単体の文書は、開いたときのタブ（tab id と `documentInstanceId`）も渡し、開けたら覚える（`previewSourceRef`。読み直しの
 * 頼みと、タブが閉じられたときの知らせ（`useExportPreviewEditorPort.ts`）が使う）。ここでは設定を書かない。
 *
 * 単体の文書:
 *   PDF の書き出しと同じ gate（`exportDocumentActionGate.ts` の 1 つの関数に reason `export-pdf-preview` を足しただけ。
 *   組み込みの文書・Source Mode・Paragraph Plain・変換中は開かない。知らせは PDF の書き出しと同じ）→ S1 の部品
 *   （`buildSingleDocumentExportRequest`: gate → `flushDeferredUiSync` → `documentIdentity` の照合 → `peekMarkdown()`）
 *   で開いた時点の写しを作る → IPC。プレビューの窓から編集の窓の文書を読む口は無い。
 * Book:
 *   PDF の書き出しと同じ（`resolveBookExportTarget`、未保存のタブがあるときの注意）。章は main が disk から読む。
 *
 * 編集の経路（transaction・plugin・入力の処理）には何も入れない。開いた後も、編集・保存・タブの切り替えを止めない。
 *
 * PV-1c: 開くときに 1 回、編集の窓のテーマの計算済みの値を読み（ページビューアと同じ方法）、開く要求に入れる。読めない・
 * 検査を通らない値なら `null`（プレビューは mist の色で表示する）。
 *
 * PV-2b-2: 開く要求に、自分のプリセットの今の一覧（`usePdfPresets` の値。正規化した形）を入れる。
 */
import { useCallback, useRef, type RefObject } from 'react'
import type { ExportPreviewSourceTab } from '../export-preview/exportPreviewProtocol'
import {
  captureExportPreviewUiTheme,
  validateExportPreviewUiTheme,
  type ExportPreviewUiTheme,
} from '../export-preview/exportPreviewUiTheme'
import { resolvePublicationTypographyFromDisplay } from '../../editor-core/export/publicationTypography'
import { resolveWebBookAutoTcySnapshotFromDisplay } from '../../editor-core/export/webBookAutoTcySnapshot'
import type { EditorCoreHandle, LineBreakPolicy } from '../../editor-core/types'
import type { ExternalExportOptionsScope, ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import type { PdfPreset } from '../../settings/pdfPresets'
import type { DisplaySettings, DocumentColorSettings, DocumentFontPreset, DocumentHeadingFont, UiLanguageMode, WritingMode } from '../../settings/types'
import { getUiText } from '../i18n/uiText'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import { mapBookExportLoaderFailureToKey, mapBookExportTargetFailureToKey } from '../utils/mapBookExportResultToNotice'
import { resolveBookExportTarget } from '../utils/resolveBookExportTarget'
import { buildExportPreviewBookWebBookFields, buildExportPreviewWebBookFields } from '../utils/exportPreviewWebBookFields'
import type { DocumentIdentity } from '../utils/saveTargetIdentity'
import { formatExportMetadataOverLimit } from '../utils/exportMetadataOverLimitText'
import { buildSingleDocumentExportRequest, findExportMetadataOverLimit } from '../utils/singleDocumentExportRequestBuilder'
import type { EditorTab } from './useAppUiState'
import { useExportDocumentActionGate } from './useExportDocumentActionGate'
import { displayExportWritingMode } from './usePublicationPdfExport'

export type UseExportPreviewLauncherInput = {
  onRecoveryOutput?: (kind: 'preview') => void
  coreRef: RefObject<EditorCoreHandle | null>
  activeTab: EditorTab
  internalDocActive: boolean
  fullPlainEditActive: boolean
  paragraphPlainModeActive: boolean
  uiLanguageMode: UiLanguageMode
  writingMode: WritingMode
  displaySettings: DisplaySettings
  docFontPreset: DocumentFontPreset
  selectedFont: string | null
  docHeadingFont: DocumentHeadingFont
  defaultLineBreakPolicy: LineBreakPolicy
  readTabs: () => readonly EditorTab[]
  readActiveTabId: () => string
  readEditorDocument: () => DocumentIdentity | null
  flushDeferredUiSync: (reason: string) => unknown
  showEditorInlineHint: (message: string) => void
  /** 保存してある設定（対話の初期値と同じもの。`settings.json` の PDF の枠）。 */
  readSavedPdfSelection: (scope: ExternalExportOptionsScope) => ExternalExportOptionsSelection
  /** PV-2b-2: 自分のプリセットの今の一覧（`usePdfPresets` の `readPresets`）。 */
  readPdfPresets: () => Promise<readonly PdfPreset[]>
  /**
   * PV-4a: Web Book のタブの初期値（`settings.json` の `document.webBook` の枠。対話の初期値と同じもの）。PV-4a2: Book の窓は
   * `book.webBook` の枠。
   */
  readSavedWebBookSelection: (scope: ExternalExportOptionsScope) => ExternalExportOptionsSelection
  /**
   * PV-4b: EPUB のタブの初期値（`settings.json` の `document.epub`・`book.epub` の枠。対話の初期値と同じもの）。EPUB を作る値は PDF と
   * 共用する。
   */
  readSavedEpubSelection: (scope: ExternalExportOptionsScope) => ExternalExportOptionsSelection
  /** PV-4a: Web Book を作る値（S7a の書き出しと同じ表示設定の色）。 */
  docColorSettings: Pick<DocumentColorSettings, 'pageColor' | 'textColor' | 'headingColor'>
}

/** PV-1c: 編集の窓のテーマの計算済みの値（ページビューアの `capturePageViewerUiThemeSnapshotFromMainWindow` と同じ方法）。 */
export function captureExportPreviewUiThemeFromMainWindow(): ExportPreviewUiTheme | null {
  const rootStyle = getComputedStyle(document.documentElement)
  return validateExportPreviewUiTheme(captureExportPreviewUiTheme((cssVarName) => rootStyle.getPropertyValue(cssVarName)))
}

export const EXPORT_PREVIEW_MENU_COMMANDS = {
  document: 'menu:export-preview',
  book: 'menu:export-book-preview',
} as const

export function useExportPreviewLauncher(input: UseExportPreviewLauncherInput) {
  const latest = useRef(input)
  latest.current = input
  /** 開いた単体の文書のプレビューのタブ（Book のプレビューを開いたら `null`）。 */
  const previewSourceRef = useRef<ExportPreviewSourceTab | null>(null)
  const { coreRef, readTabs, readActiveTabId, readEditorDocument, flushDeferredUiSync, showEditorInlineHint } = input
  const text = useCallback((key: UiTextKey) => getUiText(latest.current.uiLanguageMode, key), [])

  // PDF の書き出しと同じ gate（reason だけが違う）。止めたときの知らせも同じ。
  const checkGate = useExportDocumentActionGate('pdf-preview', {
    internalDocActive: input.internalDocActive,
    sourceModeActive: input.fullPlainEditActive,
    paragraphPlainActive: input.paragraphPlainModeActive,
  }, () => showEditorInlineHint(text('export.pdfPlainModeBlocked')))

  const openDocumentPreview = useCallback(async (): Promise<void> => {
    if (checkGate().kind !== 'ready') return
    latest.current.onRecoveryOutput?.('preview')
    const bridge = window.nyozeBridge?.exportPreview
    if (!bridge) return
    const tab = readTabs().find((candidate) => candidate.id === readActiveTabId())
    if (!tab) return
    const current = latest.current
    // PUBLICATION-EXPORT-S7b: 題名・著者・訳者の上限（要求と同じ値）。超えていれば開かずに理由を知らせる（main は理由を返さない
    // ので、知らせないと「プレビューを開けませんでした。」だけになる）。main の検査は安全網として残す。
    const metadataOverLimit = findExportMetadataOverLimit(tab)
    if (metadataOverLimit.length > 0) {
      showEditorInlineHint(formatExportMetadataOverLimit(current.uiLanguageMode, 'export.metadataOverLimitPreview', metadataOverLimit))
      return
    }
    const writingMode = displayExportWritingMode(current.writingMode)
    let autoTcySnapshot
    try {
      autoTcySnapshot = resolveWebBookAutoTcySnapshotFromDisplay(current.displaySettings)
    } catch {
      showEditorInlineHint(text('export.pdfAutoTcyInvalid'))
      return
    }
    const selection = current.readSavedPdfSelection('document')
    // S1 の部品で、開いた時点の写しを作る（gate → flushDeferredUiSync → documentIdentity の照合 → peekMarkdown()）。
    const built = buildSingleDocumentExportRequest(
      {
        tab: { id: tab.id, documentInstanceId: tab.documentInstanceId, title: tab.title, frontmatterFields: tab.frontmatterFields },
        writingMode,
      },
      {
        gate: () => {
          const gate = checkGate()
          return gate.kind === 'ready' ? gate : { kind: 'blocked', reason: gate.reason }
        },
        flushDeferredUiSync: (reason) => { flushDeferredUiSync(reason) },
        readEditorDocument,
        readCore: () => coreRef.current,
      },
    )
    if (!built.ok) {
      if (built.reason !== 'gate-blocked') showEditorInlineHint(text('export.pdfFailureNotReady'))
      return
    }
    const sourceTab: ExportPreviewSourceTab = { tabId: tab.id, documentInstanceId: tab.documentInstanceId }
    // PV-4a: Web Book のタブ（S7a の書き出しと同じ値。作れなければタブは押せない）。
    const webBookFields = buildExportPreviewWebBookFields({
      tab: { title: tab.title, filePath: tab.filePath ?? null, frontmatterFields: tab.frontmatterFields },
      docColorSettings: current.docColorSettings,
      docHeadingFont: current.docHeadingFont,
      displaySettings: current.displaySettings,
    })
    const webBook = webBookFields ? { selection: current.readSavedWebBookSelection('document'), fields: webBookFields } : null
    const pdfPresets = await current.readPdfPresets()
    const result = await bridge.openDocument({
      format: 'pdf',
      request: built.request,
      documentPath: tab.filePath ?? null,
      autoTcySnapshot,
      typography: resolvePublicationTypographyFromDisplay(current),
      // 設定の欄の初期値（対話と同じ保存してある値）。main が書き出しと同じ関数で PDF の設定へ変えて検査する。
      selection,
      sourceTab,
      uiTheme: captureExportPreviewUiThemeFromMainWindow(),
      pdfPresets,
      webBook,
      // PV-4b: EPUB のタブの初期値（作る値は上の写し・文書のパス・縦中横・書体を共用する）。
      epub: { selection: current.readSavedEpubSelection('document') },
    })
    if (result.kind !== 'opened') showEditorInlineHint(text('export.previewFailed'))
    else previewSourceRef.current = sourceTab
  }, [checkGate, coreRef, flushDeferredUiSync, readActiveTabId, readEditorDocument, readTabs, showEditorInlineHint, text])

  const openBookPreview = useCallback(async (): Promise<void> => {
    const current = latest.current
    if (current.internalDocActive) return
    current.onRecoveryOutput?.('preview')
    const filePath = current.activeTab.filePath
    const projectBridge = window.nyozeBridge?.project
    const bridge = window.nyozeBridge?.exportPreview
    if (!filePath || !projectBridge || !bridge) {
      showEditorInlineHint(text('export.bookFailureUnavailable'))
      return
    }
    const typography = resolvePublicationTypographyFromDisplay(current)
    const target = await resolveBookExportTarget(projectBridge, filePath)
    if (!target.ok) {
      showEditorInlineHint(text(target.reason === 'loader-failed'
        ? mapBookExportLoaderFailureToKey(target.failure)
        : mapBookExportTargetFailureToKey(target.reason)))
      return
    }
    // Book は disk の章を読む。未保存の編集は入らない（書き出しと同じ注意）。
    if (current.activeTab.dirty) showEditorInlineHint(text('export.bookDirtyNotice'))
    let autoTcySnapshot
    try {
      autoTcySnapshot = resolveWebBookAutoTcySnapshotFromDisplay(latest.current.displaySettings)
    } catch {
      showEditorInlineHint(text('export.pdfAutoTcyInvalid'))
      return
    }
    const selection = latest.current.readSavedPdfSelection('book')
    // PV-4a2: Web Book のタブ（Book の Web Book の書き出しと同じ値。作れなければタブは押せない）。
    const webBookFields = buildExportPreviewBookWebBookFields({
      docColorSettings: latest.current.docColorSettings,
      docHeadingFont: latest.current.docHeadingFont,
      displaySettings: latest.current.displaySettings,
      writingMode: latest.current.writingMode,
    })
    const webBook = webBookFields ? { selection: latest.current.readSavedWebBookSelection('book'), fields: webBookFields } : null
    const pdfPresets = await latest.current.readPdfPresets()
    const result = await bridge.openBook({
      filePath,
      bookId: target.bookId,
      // 設定の欄の初期値。main が書き出しと同じ関数（`toBookPdfExportOptions`）で PDF の設定へ変えて検査する。
      selection,
      uiTheme: captureExportPreviewUiThemeFromMainWindow(),
      pdfPresets,
      options: {
        autoTcySnapshot,
        lineBreakPolicy: latest.current.defaultLineBreakPolicy,
        typography,
        // 画面の表示の書字方向。main は、本（books.json v3）に書字方向が決めてあれば、そちらを先に使う。
        writingMode: displayExportWritingMode(latest.current.writingMode),
      },
      webBook,
      // PV-4b: EPUB のタブの初期値（作る値は上の `options` を共用する）。
      epub: { selection: latest.current.readSavedEpubSelection('book') },
    })
    switch (result.kind) {
      case 'opened':
        previewSourceRef.current = null
        return
      case 'loader-failed':
        showEditorInlineHint(text(mapBookExportLoaderFailureToKey(result.failure)))
        return
      case 'not-in-project':
        showEditorInlineHint(text('export.bookFailureNotInProject'))
        return
      default:
        showEditorInlineHint(text('export.previewFailed'))
    }
  }, [showEditorInlineHint, text])

  /** メニューの command を受けたら実行して `true` を返す（`App.tsx` の menu の listener から呼ぶ）。 */
  const handleMenuCommand = useCallback((command: string): boolean => {
    if (command === EXPORT_PREVIEW_MENU_COMMANDS.document) void openDocumentPreview()
    else if (command === EXPORT_PREVIEW_MENU_COMMANDS.book) void openBookPreview()
    else return false
    return true
  }, [openBookPreview, openDocumentPreview])

  return { openDocumentPreview, openBookPreview, handleMenuCommand, previewSourceRef }
}
