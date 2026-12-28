/**
 * PUBLICATION-EXPORT-PV-4a: プレビューの Web Book の view の CSP（設計 §13 の 8・10、`security-hardening-spec.md` SEC-7.2）。
 *
 * - 付けるのは、Web Book の job の `doc/index.html` の応答だけ（`pdfPrintWindow.ts` の `respond`）。ホストのページ（`host/*.html`）
 *   の CSP と、PDF の job（`pdf`・`preview`）の `doc/` に CSP が無いことは変えない。
 * - script は、見せる HTML の中の inline の `<script>` の中身の hash だけを許す（固定の値にしない。見せる HTML から毎回 main で
 *   計算する）。inline の script がちょうど 1 つ（属性なし）でなければ、CSP を作らない（`null`。見せない）。
 * - 画像・書体は `data:` だけ（単一 HTML の形）。style は読み手の CSS と、読み手が書く style のため `'unsafe-inline'`。
 */
import { createHash } from "node:crypto";

/** Web Book の job が持つ、ただ 1 つのファイル。 */
export const WEB_BOOK_PREVIEW_DOCUMENT_PATH = "doc/index.html";

const SCRIPT_OPEN = /<script\b/gi;
const SCRIPT_ELEMENT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

/** inline の script の中身の hash（CSP の `'sha256-…'`）。ちょうど 1 つ・属性なしでなければ `null`。 */
export function webBookPreviewScriptHash(html: string): string | null {
  const opens = html.match(SCRIPT_OPEN)?.length ?? 0;
  const elements = [...html.matchAll(SCRIPT_ELEMENT)];
  if (opens !== 1 || elements.length !== 1) return null;
  const [, attributes, body] = elements[0];
  if (attributes.trim() !== "") return null;
  return "'sha256-" + createHash("sha256").update(body, "utf8").digest("base64") + "'";
}

/** 見せる HTML の CSP。inline の script がちょうど 1 つでなければ `null`（見せない）。 */
export function buildWebBookPreviewCsp(html: string): string | null {
  const hash = webBookPreviewScriptHash(html);
  if (!hash) return null;
  return (
    "default-src 'none'; script-src " + hash + "; style-src 'unsafe-inline'; img-src data:; font-src data:; " +
    "base-uri 'none'; form-action 'none'; object-src 'none'"
  );
}
