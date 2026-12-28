/**
 * PUBLICATION-EXPORT-S4a: EPUB の識別子（`dc:identifier`。設計 §6.1 の D14）。
 *
 * - Book: books.json v3 の `book.id`（`ExportPublicationMetadata.stableId`）から作る、名前ベースの UUID（v5。RFC 9562）。
 *   同じ Book を出し直しても同じ値になる。
 * - 単体の文書（`stableId === null`）: 出すたびに新しい UUID（v4）。生成の関数は呼び出し側が渡す（試験で固定できる）。
 */
import crypto from "node:crypto";

/**
 * 名前ベースの UUID の名前空間。Nyoze の EPUB の識別子のためだけに決めた固定の値（乱数で 1 回作った v4）。
 * 変えると、同じ Book の識別子が変わる（リーダーが別の本として扱う）。変えないこと。
 */
export const NYOZE_EPUB_IDENTIFIER_NAMESPACE = "ae7635bb-b203-4a21-962c-7fc73f471440";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidToBytes(uuid: string): Buffer {
  if (!UUID_PATTERN.test(uuid)) throw new Error("epubIdentifier: invalid UUID");
  return Buffer.from(uuid.replace(/-/g, ""), "hex");
}

function bytesToUuid(bytes: Uint8Array): string {
  const hex = Buffer.from(bytes).toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join("-");
}

/** RFC 9562 の UUID v5（SHA-1。名前は UTF-8）。 */
export function uuidV5(name: string, namespace: string): string {
  const hash = crypto.createHash("sha1").update(uuidToBytes(namespace)).update(Buffer.from(name, "utf8")).digest();
  const bytes = Uint8Array.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytesToUuid(bytes);
}

/** `urn:uuid:…` の形の識別子を返す。`randomUuid` は単体の文書のときだけ呼ぶ。 */
export function resolveEpubIdentifier(stableId: string | null, randomUuid: () => string): string {
  if (stableId !== null && stableId.length > 0) {
    return "urn:uuid:" + uuidV5(stableId, NYOZE_EPUB_IDENTIFIER_NAMESPACE);
  }
  const uuid = randomUuid();
  if (!UUID_PATTERN.test(uuid)) throw new Error("epubIdentifier: the generator returned an invalid UUID");
  return "urn:uuid:" + uuid.toLowerCase();
}
