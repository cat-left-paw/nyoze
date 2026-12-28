/**
 * PUBLICATION-EXPORT-S6b: しおり・文書の情報・ページ番号の表示・右綴じ・行き先の名前を、PDF の後ろへの追記で付ける。
 *
 * 1. PDF の構造を読む（`pdfPostprocess.ts` の `readPdfNavigationStructure`。読むだけ）。
 * 2. 追記する object を作る（`pdfNavigation.ts` の `planPdfNavigation`。Catalog・Info・`/Dests`・リンクの注釈は同じ番号で
 *    定義し直し、元の項目をすべて引き継ぐ。しおりは trailer の `/Size` からの新しい番号）。
 * 3. 1 つの区画として追記する（`pdfIncrementalUpdate.ts`）。TOUNICODE1 の区画の後ろ。
 * 4. 元の bytes が先頭に残ること、足した区画に印刷用の窓の URL が無いこと、`pdf-lib` で読み直した項目が期待どおりで
 *    あることを確かめる。
 *
 * どこかで失敗したら、区画を足す前の PDF を返し、`failed` にする（一部だけ付けることはしない。呼び出し側が警告を 1 つ
 * 出す。PDF の書き出しは失敗にしない）。
 */
import { appendPdfUpdateSection, readPdfTrailer } from "./pdfIncrementalUpdate";
import { containsPrintWindowUrl, planPdfNavigation, type PdfNavigationInput, type PdfPageInfo } from "./pdfNavigation";
import { readPdfNavigationStructure, verifyPdfNavigation } from "./pdfPostprocess";

export type PdfNavigationApplyResult = {
  bytes: Uint8Array;
  applied: boolean;
  failed: boolean;
};

export type PdfNavigationApplyDeps = {
  /** 追記した PDF を読み直して確かめる（試験で失敗を注入する）。 */
  verify?: typeof verifyPdfNavigation;
};

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.length < prefix.length) return false;
  for (let index = 0; index < prefix.length; index += 1) if (bytes[index] !== prefix[index]) return false;
  return true;
}

function latin1(bytes: Uint8Array): string {
  let text = "";
  for (let index = 0; index < bytes.length; index += 1) text += String.fromCharCode(bytes[index]);
  return text;
}

/** 付ける。例外は投げない。ページの情報が無い（段が判定なし・読めない）ときも失敗として扱う。 */
export async function applyPdfNavigation(
  original: Uint8Array,
  input: Omit<PdfNavigationInput, "pageInfo" | "nextObjectNumber"> & { pageInfo: PdfPageInfo | null },
  deps: PdfNavigationApplyDeps = {},
): Promise<PdfNavigationApplyResult> {
  try {
    if (input.pageInfo === null) throw new Error("the page information could not be read");
    const structure = await readPdfNavigationStructure(original);
    const plan = planPdfNavigation(structure, { ...input, pageInfo: input.pageInfo, nextObjectNumber: readPdfTrailer(original).size });
    const bytes = appendPdfUpdateSection(original, plan.objects, plan.infoRef ? { info: plan.infoRef } : {});
    if (!startsWith(bytes, original)) throw new Error("the original bytes are not kept");
    if (containsPrintWindowUrl(latin1(bytes.subarray(original.length)))) throw new Error("the appended section has the print window URL");
    if (!(await (deps.verify ?? verifyPdfNavigation)(bytes, plan.expectation))) throw new Error("the appended navigation does not read back");
    return { bytes, applied: true, failed: false };
  } catch (error) {
    console.warn("[Nyoze] PDF navigation postprocess failed:", error instanceof Error ? error.message : String(error));
    return { bytes: original, applied: false, failed: true };
  }
}
