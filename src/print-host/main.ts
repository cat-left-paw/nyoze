/**
 * PUBLICATION-EXPORT-S5a: 印刷のホストのページ（B1。Vivliostyle Core 単体）。設計 §5.3、§15 の第 4 版。
 *
 * 印刷用の窓（専用の session・専用の protocol・preload なし）の中でだけ動く。React を使わない。
 * `@vivliostyle/core` を import するのは `src/print-host/` だけ（エディタの renderer の bundle に入れない）。
 *
 * main が読むのは、次の 3 つだけ（`webContents.executeJavaScript` で、読むだけ。PV-1b の待機の形では、main が
 * `window.__nyozePrintStart` を 1 回呼ぶ）:
 * - `window.coreViewer.readyState`（`loading`・`interactive`・`complete`）
 * - `window.__nyozePrintProgress`（`paginationprogress` の最後の `fraction` と `pages`）
 * - `window.__nyozePrintError`（エラーの文字列。無ければ `undefined`）
 * - PV-1d 追記 1: `window.__nyozePageCounterContinuity`（開始ページがあるときだけ。page counter の補いの状態）
 */
import { CoreViewer } from '@vivliostyle/core'
import { isPrintHostStandby, parsePrintHostParams } from './hostParams'
import { installPageCounterContinuity, type PageCounterContinuityState } from './pageCounterContinuity'
import './printHost.css'

type PrintHostProgress = { fraction: number; pages: number }

declare global {
  interface Window {
    coreViewer?: CoreViewer
    __nyozePrintProgress?: PrintHostProgress
    __nyozePrintError?: string
    /** PV-1b: 待機の形で開いたときだけ、1 回だけ呼べる（呼んだら消す）。 */
    __nyozePrintStart?: (search: string) => void
    /** PREVIEW-RESIZE-HANG1: Core に大きさの変化を渡していない間だけ `true`（プレビューの Book だけ）。 */
    __nyozeResizeHeld?: boolean
    /** PV-1d 追記 1: page counter の補いの状態（開始ページがあるときだけ置く。main が読む）。 */
    __nyozePageCounterContinuity?: PageCounterContinuityState
  }
}

function start(search: string): void {
  const parsed = parsePrintHostParams(search)
  if (!parsed.ok) {
    window.__nyozePrintError = 'print-host: ' + parsed.reason
    return
  }
  const viewportElement = document.getElementById('nyoze-print-viewport')
  if (!viewportElement) {
    window.__nyozePrintError = 'print-host: missing-viewport'
    return
  }
  // 文書の中のスクリプトは動かさない（出力パッケージは raw HTML を文字として出すので、スクリプトの要素は入らない）。
  // PREVIEW-RESIZE-HANG1: 開始ページがある（プレビューの Book）ときは、最初のページが出るまで Core に大きさの変化を渡さない。
  // Core 2.46 は、複数の文書を並べた本で最初のページを組んでいる途中に大きさの変化を受けると、組みかけの処理を打ち切ったまま
  // 進まなくなる（プレビューが「組んでいます」のまま止まる）。最初のページを待つ式（`electron/exportPreviewPageScripts.ts`）が、
  // ページが出た後に入れ直す。
  const holdResize = parsed.params.startPages !== undefined
  const viewer = new CoreViewer(
    { viewportElement },
    { renderAllPages: parsed.params.renderAllPages, allowScripts: false, ...(holdResize ? { autoResize: false } : {}) },
  )
  window.coreViewer = viewer
  if (holdResize) window.__nyozeResizeHeld = true
  // PV-1d 追記 1: 開始ページがある（プレビューの Book）ときだけ、組み始める前（`loadDocument` の前）に page counter の補いを入れる。
  // PDF の書き出し・単体の文書のプレビューでは入れない。
  if (parsed.params.startPages) {
    const installed = installPageCounterContinuity(viewer, (state) => {
      window.__nyozePageCounterContinuity = state
    })
    if (installed === 'unavailable' || window.__nyozePageCounterContinuity === undefined) window.__nyozePageCounterContinuity = installed
  }
  window.__nyozePrintProgress = { fraction: 0, pages: 0 }
  viewer.addListener('paginationprogress', ({ fraction, pages }) => {
    window.__nyozePrintProgress = { fraction, pages }
  })
  viewer.addListener('error', ({ content }) => {
    // 最初のエラーを残す（後のエラーは、最初のエラーの結果であることが多い）。
    if (window.__nyozePrintError !== undefined) return
    const error = content?.error
    const messages = content?.messages
    window.__nyozePrintError = error !== undefined && error !== null
      ? String(error instanceof Error ? error.message : error)
      : Array.isArray(messages) && messages.length > 0 ? messages.map(String).join('\n') : 'CoreViewer error'
  })
  // PV-1d: 開始ページがあれば、文書ごとに `{ url, startPage }` で渡す（プレビューの Book だけ。PDF の書き出しは今のまま）。
  const startPages = parsed.params.startPages
  viewer.loadDocument(startPages
    ? parsed.params.sources.map((url, index) => ({ url, startPage: startPages[index] }))
    : [...parsed.params.sources])
}

function startSafely(search: string): void {
  try {
    start(search)
  } catch (error) {
    window.__nyozePrintError = 'print-host: ' + (error instanceof Error ? error.message : String(error))
  }
}

// PUBLICATION-EXPORT-PV-1b: 待機の形（プレビューの予備の view）では、main が文書を決めた後に 1 回だけ始める。
// PDF の書き出しは待機の形を使わない（読み込んだらすぐ始める。今までと同じ）。
if (isPrintHostStandby(window.location.search)) {
  window.__nyozePrintStart = (search: string) => {
    delete window.__nyozePrintStart
    startSafely(search)
  }
} else {
  startSafely(window.location.search)
}
