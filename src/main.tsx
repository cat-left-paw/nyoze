import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { PageViewerWindowRoot } from './ui/page-viewer/PageViewerWindowRoot.tsx'
import { PageViewerTextProvider } from './ui/page-viewer/PageViewerTextProvider.tsx'
import { parsePageViewerWindowQuery } from './ui/page-viewer/pageViewerTypes'
import { ExportPreviewWindowRoot } from './ui/export-preview/ExportPreviewWindowRoot.tsx'
import { isExportPreviewWindowQuery } from './ui/export-preview/exportPreviewProtocol'
import {
  applyE2eThemeBootstrap,
  installE2eFirstEditorPaintProbe,
} from './ui/utils/e2eThemeBootstrap'
import { installRendererErrorDiagnostics } from './ui/diagnostics/rendererDiagnostics'
import './styles.css'

const pageViewerQuery = parsePageViewerWindowQuery(window.location.search)
// PUBLICATION-EXPORT-PV-1a: PDF のプレビューの窓（専用の preload。編集の窓の `nyozeBridge` は無い）。
const exportPreviewWindow = !pageViewerQuery && isExportPreviewWindowQuery(window.location.search)

// E2E-UX1b: E2E gate 内の theme / document color bootstrap を `createRoot()` より
// 前に同期適用し、初回 paint で明色既定（`mist` と `#e9e6e1` 系 docColor）が
// 一瞬描かれるのを防ぐ。観測器も同じ gate 内で createRoot 前に設置する。
// 非 E2E / packaged では bridge 自体が無いのでどちらも何もしない。
//
// **メインエディタ window だけ**が対象。Page Viewer は「独立 window には
// `data-theme` を持たせず、snapshot と専用 fallback で描画する」という既存契約
// なので、ここで E2E 専用の `data-theme` / CSS 変数を注入すると production と
// 異なる状態になり、fallback の不具合を E2E が隠してしまう。
// Page Viewer は native 暗色背景と payload 由来の reader theme に任せる。
if (!pageViewerQuery && !exportPreviewWindow) {
  applyE2eThemeBootstrap()
  installE2eFirstEditorPaintProbe()
}
// DIAG-LOG1: 編集の窓の例外を、診断ログへ送る（main が許可の一覧で確かめ、伏せてから書く）。
// ページビューア・出力プレビューの窓では入れない（main もその窓からは受けない）。
if (!pageViewerQuery && !exportPreviewWindow) {
  installRendererErrorDiagnostics()
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {pageViewerQuery ? (
      <PageViewerTextProvider mode={pageViewerQuery.uiLanguageMode}>
        <PageViewerWindowRoot payloadId={pageViewerQuery.payloadId} />
      </PageViewerTextProvider>
    ) : exportPreviewWindow ? (
      <ExportPreviewWindowRoot />
    ) : (
      <App />
    )}
  </React.StrictMode>,
)
