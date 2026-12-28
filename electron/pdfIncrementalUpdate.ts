/**
 * PUBLICATION-EXPORT-TOUNICODE1: PDF の後ろへの追記（incremental update）。純粋（`pdf-lib` を使わない）。
 *
 * 元の bytes は先頭にそのまま残し、後ろに「定義し直す object」と、新しい xref の区画（表の形）と、`/Prev` を持つ trailer
 * を 1 つ足す。ページの中身・書体の埋め込みは変わらない。**1 回に 1 つの区画を足す**（S6 のしおり・ページラベルも、
 * 同じ関数で区画を足せる）。
 *
 * - 元の PDF の最後の xref は表の形（`xref` の語）であること（Chromium の PDF は PDF 1.4 で、表の形）。xref stream・
 *   暗号化（`/Encrypt`）の PDF には足さない（`PdfIncrementalUpdateError`）。
 * - 新しい trailer は、元の最後の trailer の `/Root`・`/Info`・`/ID` を引き継ぎ、`/Size` は元の値と足した object の番号の
 *   大きい方。
 */

export class PdfIncrementalUpdateError extends Error {
  constructor(readonly reason: "no-startxref" | "xref-stream" | "no-trailer" | "encrypted" | "invalid-object") {
    super("pdfIncrementalUpdate: " + reason);
  }
}

/** 定義し直す（または足す）object。`content` は `obj` と `endobj` の間（辞書と stream）。 */
export type PdfUpdateObject = { objectNumber: number; generation: number; content: Uint8Array };

const encoder = new TextEncoder();
const latin1 = (bytes: Uint8Array): string => {
  let text = "";
  for (let index = 0; index < bytes.length; index += 1) text += String.fromCharCode(bytes[index]);
  return text;
};

/** 末尾の近くを読む量（`startxref` と trailer を探す）。 */
const TAIL_BYTES = 4096;

type TrailerInfo = { prev: number; size: number; root: string; info: string | null; id: string | null };

/** 元の PDF の最後の `startxref` と trailer を読む。 */
export function readPdfTrailer(original: Uint8Array): TrailerInfo {
  const tail = latin1(original.subarray(Math.max(0, original.length - TAIL_BYTES)));
  const startxrefAt = tail.lastIndexOf("startxref");
  if (startxrefAt === -1) throw new PdfIncrementalUpdateError("no-startxref");
  const prevMatch = /^startxref\s+(\d+)/.exec(tail.slice(startxrefAt));
  if (!prevMatch) throw new PdfIncrementalUpdateError("no-startxref");
  const prev = Number(prevMatch[1]);
  if (!Number.isSafeInteger(prev) || prev < 0 || prev >= original.length) throw new PdfIncrementalUpdateError("no-startxref");
  if (latin1(original.subarray(prev, prev + 4)) !== "xref") throw new PdfIncrementalUpdateError("xref-stream");
  const trailerAt = tail.lastIndexOf("trailer", startxrefAt);
  if (trailerAt === -1) throw new PdfIncrementalUpdateError("no-trailer");
  const dictionary = tail.slice(trailerAt + "trailer".length, startxrefAt);
  if (/\/Encrypt\b/.test(dictionary)) throw new PdfIncrementalUpdateError("encrypted");
  const size = /\/Size\s+(\d+)/.exec(dictionary);
  const root = /\/Root\s+(\d+\s+\d+\s+R)/.exec(dictionary);
  if (!size || !root) throw new PdfIncrementalUpdateError("no-trailer");
  const info = /\/Info\s+(\d+\s+\d+\s+R)/.exec(dictionary);
  const id = /\/ID\s*(\[[^\]]*\])/.exec(dictionary);
  return { prev, size: Number(size[1]), root: root[1], info: info ? info[1] : null, id: id ? id[1] : null };
}

/** stream の object の中身（辞書と stream）。`dictionary` は `/Length` 以外の項目（例: `/Filter /FlateDecode`）。 */
export function buildPdfStreamContent(dictionary: string, data: Uint8Array): Uint8Array {
  const head = encoder.encode("<< /Length " + data.length + (dictionary ? " " + dictionary : "") + " >>\nstream\n");
  const foot = encoder.encode("\nendstream");
  const content = new Uint8Array(head.length + data.length + foot.length);
  content.set(head, 0);
  content.set(data, head.length);
  content.set(foot, head.length + data.length);
  return content;
}

/**
 * 元の PDF の後ろに、1 つの更新の区画を足す。足す object が無ければ、元の bytes をそのまま返す（同じ object）。
 * `trailer.info` は、Info を新しく作ったときの `/Info`（`n g R`。省くと元の値を引き継ぐ）。
 */
export function appendPdfUpdateSection(
  original: Uint8Array,
  objects: readonly PdfUpdateObject[],
  trailerChanges: { info?: string } = {},
): Uint8Array {
  if (objects.length === 0) return original;
  const numbers = new Set<number>();
  for (const object of objects) {
    if (!Number.isSafeInteger(object.objectNumber) || object.objectNumber <= 0 || !Number.isSafeInteger(object.generation) ||
        object.generation < 0 || object.generation > 65535 || numbers.has(object.objectNumber)) {
      throw new PdfIncrementalUpdateError("invalid-object");
    }
    numbers.add(object.objectNumber);
  }
  const trailer = readPdfTrailer(original);
  const parts: Uint8Array[] = [original];
  let length = original.length;
  const push = (bytes: Uint8Array): void => {
    parts.push(bytes);
    length += bytes.length;
  };
  // 元の PDF の終わりが改行でなければ、改行を足してから始める。
  if (original[original.length - 1] !== 0x0a && original[original.length - 1] !== 0x0d) push(encoder.encode("\n"));
  const sorted = [...objects].sort((left, right) => left.objectNumber - right.objectNumber);
  const offsets = new Map<number, number>();
  for (const object of sorted) {
    offsets.set(object.objectNumber, length);
    push(encoder.encode(object.objectNumber + " " + object.generation + " obj\n"));
    push(object.content);
    push(encoder.encode("\nendobj\n"));
  }
  const xrefAt = length;
  let xref = "xref\n";
  for (let index = 0; index < sorted.length;) {
    let end = index;
    while (end + 1 < sorted.length && sorted[end + 1].objectNumber === sorted[end].objectNumber + 1) end += 1;
    xref += sorted[index].objectNumber + " " + (end - index + 1) + "\n";
    for (let item = index; item <= end; item += 1) {
      const object = sorted[item];
      xref += String(offsets.get(object.objectNumber)).padStart(10, "0") + " " + String(object.generation).padStart(5, "0") + " n\r\n";
    }
    index = end + 1;
  }
  const size = Math.max(trailer.size, sorted[sorted.length - 1].objectNumber + 1);
  const info = trailerChanges.info ?? trailer.info;
  if (info !== null && !/^\d+ \d+ R$/.test(info)) throw new PdfIncrementalUpdateError("invalid-object");
  const dictionary = "<< /Size " + size + " /Root " + trailer.root + (info ? " /Info " + info : "") +
    (trailer.id ? " /ID " + trailer.id : "") + " /Prev " + trailer.prev + " >>";
  push(encoder.encode(xref + "trailer\n" + dictionary + "\nstartxref\n" + xrefAt + "\n%%EOF\n"));
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
