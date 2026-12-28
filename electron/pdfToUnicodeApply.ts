/**
 * PUBLICATION-EXPORT-TOUNICODE1: ToUnicode の書き換えを、PDF の後ろへの追記で当てる。
 *
 * 1. 書き換える stream ごとに、CMap の対応の部分を `bfchar` に書き直し（前後は元のまま）、読み直して期待どおりかを確かめる。
 * 2. FlateDecode で圧縮し、同じ object 番号で定義し直す object として、1 つの更新の区画を足す（`pdfIncrementalUpdate.ts`）。
 * 3. 元の bytes が先頭にそのまま残っていることと、`pdf-lib` で読み直した ToUnicode の値が期待どおりであることを確かめる。
 *
 * どこかで失敗したら、書き換えない元の PDF を返し、`failed` にする（PDF の書き出しは失敗にしない。呼び出し側が警告を
 * 1 つ出す。設計 §5.9）。書き換えが 0 なら、元の bytes をそのまま返す（何も足さない）。
 */
import { deflateSync } from "node:zlib";
import { parseToUnicodeCMap } from "./pdfCMap";
import { appendPdfUpdateSection, buildPdfStreamContent } from "./pdfIncrementalUpdate";
import { verifyPdfToUnicodeStreams } from "./pdfPostprocess";
import { rewriteToUnicodeCMap, sameToUnicodeMap, type PdfToUnicodeFixPlan } from "./pdfToUnicodeFix";

export type PdfToUnicodeApplyResult = {
  bytes: Uint8Array;
  /** 書き換えを当てた（書き換えが 0 のときも `true`）。 */
  applied: boolean;
  /** 書き換えに失敗し、元の PDF を返した。 */
  failed: boolean;
};

export type PdfToUnicodeApplyDeps = {
  /** 追記した PDF を読み直して確かめる（試験で失敗を注入する）。 */
  verify?: typeof verifyPdfToUnicodeStreams;
};

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.length < prefix.length) return false;
  for (let index = 0; index < prefix.length; index += 1) if (bytes[index] !== prefix[index]) return false;
  return true;
}

/** 書き換えを当てる。例外は投げない。 */
export async function applyToUnicodeFix(
  original: Uint8Array,
  plan: PdfToUnicodeFixPlan,
  deps: PdfToUnicodeApplyDeps = {},
): Promise<PdfToUnicodeApplyResult> {
  if (plan.streams.length === 0) return { bytes: original, applied: true, failed: false };
  try {
    const objects = plan.streams.map((stream) => {
      const text = rewriteToUnicodeCMap(stream.text, stream.map);
      if (text === null) throw new Error("the CMap has no bfchar or bfrange section");
      if (!sameToUnicodeMap(parseToUnicodeCMap(text), stream.map)) throw new Error("the rewritten CMap does not read back");
      const data = deflateSync(Buffer.from(text, "latin1"));
      return {
        objectNumber: stream.objectNumber,
        generation: stream.generation,
        content: buildPdfStreamContent("/Filter /FlateDecode", data),
      };
    });
    const bytes = appendPdfUpdateSection(original, objects);
    if (!startsWith(bytes, original)) throw new Error("the original bytes are not kept");
    const verified = await (deps.verify ?? verifyPdfToUnicodeStreams)(bytes, plan.streams.map((stream) => ({
      objectNumber: stream.objectNumber, generation: stream.generation, map: stream.map,
    })));
    if (!verified) throw new Error("the appended ToUnicode does not read back");
    return { bytes, applied: true, failed: false };
  } catch (error) {
    console.warn("[Nyoze] PDF ToUnicode fix failed:", error instanceof Error ? error.message : String(error));
    return { bytes: original, applied: false, failed: true };
  }
}
