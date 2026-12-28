/**
 * PUBLICATION-EXPORT-PV-4b: プレビューの EPUB の view の CSP（設計 `docs/export-preview-design-2026-11.md` §5、
 * `security-hardening-spec.md` SEC-7.2）。
 *
 * - 付けるのは、EPUB の job の XHTML（`doc/` の下の `.xhtml`）の応答だけ（`pdfPrintWindow.ts` の `respond`）。ほかの job（`pdf`・
 *   `preview`・`webBook`）の応答と CSP は変えない。
 * - script は許さない（`script-src` を書かず、`default-src 'none'` で止める）。EPUB の中身に script は無く、プレビューの view は
 *   script を走らせない。main が評価する読むだけの固定の式（`executeJavaScript`）と、表示の CSS（`insertCSS`）は、ページの CSP
 *   の外の経路。
 * - 表示に要るもの: 同じ job の CSS（`style-src 'self'`）、本文の `style` 属性（`'unsafe-inline'`。字下げの段など）、同じ job の画像
 *   （`img-src 'self'`）。書体は同じ job の分だけ（今の EPUB は書体を持たない）。外への要求は、表の `onBeforeRequest` も止める。
 */

/** EPUB の job の XHTML に付ける CSP（固定の文字列）。 */
export const EPUB_PREVIEW_CSP =
  "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; " +
  "base-uri 'none'; form-action 'none'; object-src 'none'";

/** CSP を付けるファイルか（EPUB の job の `doc/` の下の XHTML）。 */
export function isEpubPreviewDocumentPath(filePath: string): boolean {
  return filePath.startsWith("doc/") && filePath.endsWith(".xhtml");
}
