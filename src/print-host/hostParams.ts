/**
 * PUBLICATION-EXPORT-S5a: 印刷のホストのページが、URL の引数から読むもの（純粋。DOM に依存しない）。
 *
 * - `src`: 文書の URL。**ホストのページからの相対 URL だけを受ける**（`../doc/book.xhtml`）。Core 2.46.0 は、
 *   ハイフンを含む scheme（`nyoze-print:`）の絶対 URL を解決できない（設計 §15 の第 4 版）。scheme・`//`・
 *   `\`・制御文字を含むものは受けない（main が組み立てた URL 以外で開かれたときに、外の文書を読ませない）。
 * - `renderAllPages`: 全ページを組むか。PDF の書き出しは常に `true`。将来のプレビュー（表示しているページの
 *   近くだけを組む）のために引数で受ける（依頼文 §2.12）。
 * - `startPage`（PUBLICATION-EXPORT-PV-1d）: 文書ごとの開始ページ（`src` と同じ数だけ、同じ順に並べる）。Core の
 *   `loadDocument` へ `{ url, startPage }` で渡す（その文書の最初のページの `page` の数を、その値にする）。1 以上
 *   `PRINT_HOST_MAX_START_PAGE` 以下の整数だけを受け、数が `src` と違えば受けない。無ければ今のまま（文書の URL だけを渡す）。
 *   プレビューの Book（章ごとの文書を並べる形）だけが使う。PDF の書き出しは使わない。
 * - `standby`（PUBLICATION-EXPORT-PV-1b）: `true` なら、読み込んだ後に組み始めず、main が後から
 *   `window.__nyozePrintStart(search)` で 1 回だけ始める（プレビューの予備の view。renderer の起動とホストの読み込みを
 *   先に済ませておく）。`search` は上の 2 つと同じ形で、同じ関数で検査する。PDF の書き出しは使わない。
 */
export type PrintHostParams = {
  /** 文書の相対 URL（1 つ以上）。 */
  sources: readonly string[]
  renderAllPages: boolean
  /** PV-1d: 文書ごとの開始ページ（`sources` と同じ数。引数が無ければ、この key も無い）。 */
  startPages?: readonly number[]
}

export type PrintHostParamsResult =
  | { ok: true; params: PrintHostParams }
  | { ok: false; reason: 'missing-source' | 'invalid-source' | 'invalid-render-all-pages' | 'invalid-start-page' }

/** PV-1d: 開始ページの上限（長い本でも届かない大きさ。Core の数の扱いを外れない範囲）。 */
export const PRINT_HOST_MAX_START_PAGE = 1_000_000

/** 開始ページの値の文字列として受ける形（先頭の 0 なしの 10 進の整数）。 */
const START_PAGE_TEXT = /^[1-9][0-9]{0,6}$/

/** 文書の URL として受ける形: `../doc/` で始まり、その後ろは ASCII の英数字・`.`・`_`・`-`・`/` だけ（`..` の区間なし）。 */
const RELATIVE_DOCUMENT_URL = /^\.\.\/doc\/[A-Za-z0-9._\-/]+$/

export function isPrintHostDocumentUrl(value: string): boolean {
  if (!RELATIVE_DOCUMENT_URL.test(value)) return false
  return value.slice('../doc/'.length).split('/').every((part) => part.length > 0 && part !== '.' && part !== '..')
}

export function parsePrintHostParams(search: string): PrintHostParamsResult {
  const params = new URLSearchParams(search)
  const sources = params.getAll('src')
  if (sources.length === 0) return { ok: false, reason: 'missing-source' }
  if (!sources.every(isPrintHostDocumentUrl)) return { ok: false, reason: 'invalid-source' }
  const renderAllPages = params.get('renderAllPages')
  if (renderAllPages !== 'true' && renderAllPages !== 'false') return { ok: false, reason: 'invalid-render-all-pages' }
  const startPageTexts = params.getAll('startPage')
  if (startPageTexts.length === 0) return { ok: true, params: { sources, renderAllPages: renderAllPages === 'true' } }
  if (startPageTexts.length !== sources.length) return { ok: false, reason: 'invalid-start-page' }
  const startPages: number[] = []
  for (const text of startPageTexts) {
    if (!START_PAGE_TEXT.test(text)) return { ok: false, reason: 'invalid-start-page' }
    const value = Number(text)
    if (!Number.isSafeInteger(value) || value < 1 || value > PRINT_HOST_MAX_START_PAGE) return { ok: false, reason: 'invalid-start-page' }
    startPages.push(value)
  }
  return { ok: true, params: { sources, renderAllPages: renderAllPages === 'true', startPages } }
}

/** 待機の形（`standby=true`）で開かれたか（PV-1b のプレビューの予備の view）。 */
export function isPrintHostStandby(search: string): boolean {
  return new URLSearchParams(search).get('standby') === 'true'
}
