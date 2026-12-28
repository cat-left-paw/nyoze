/**
 * PUBLICATION-EXPORT-PV-1a・PV-1d: Book の章の開始ページの目安（純粋）。設計 §13 の 3、§15 の 1・3、PV0 の報告 §2.6（M5）。
 *
 * PV-1d から、章ごとの文書を 1 つの Core に並べ、この値を Core の `startPage` で渡す（`exportPreviewBookLayout.ts`）。紙面の CSS の
 * 後ろに `@page :first { counter-reset: page N }` を足す形（PV-1a〜1c）はやめた。
 *
 * 推定の式:
 * - 章の重み w = frontmatter を除いた Markdown の、空白でない字（code point）の数。
 * - 1 ページあたりの重み p = 組み終えた章（この読み込みで、全部を組んだ章）の重みの和 ÷ そのページ数の和。組み終えた章が
 *   無ければ、版面の字数（1 行の字数 × 1 段の行数 × 段数）× `FALLBACK_FILL_RATIO`。
 * - 前の章のページ数は、組み終えた章はそのページ数、ほかは max(1, ⌈w ÷ p⌉)。奇数ページ起こしでは、章の前で偶数へ
 *   切り上げる（次の章が奇数のページから始まる）。
 * - 最初のページのノンブル = 前の章のページ数の和 ＋ 1。
 *
 * 書き出しのノンブルは本文の 1 ページ目を 1 とする（扉・目次は数えない）ので、扉・目次のページは足さない。
 */
import { splitLeadingFrontmatter } from "../src/editor-core/io/frontmatter";

/**
 * 組み終えた章が無いときの、版面の字数に対する 1 ページの字の割合の目安（段落の終わり・見出し・ルビの空きを見込む）。
 * PV0 の 30 万字・30 章・文庫（版面 38 字 × 16 行 = 608 字に対し、30.2 万字が 720 ページで 1 ページ約 420 字。比 0.69）
 * からの丸めた値。
 */
export const FALLBACK_FILL_RATIO = 0.7;

/** 章の重み（字数の目安）。読めなかった章は 0。 */
export function measureChapterWeight(markdown: string | null): number {
  if (markdown === null) return 0;
  const body = splitLeadingFrontmatter(markdown).body;
  let count = 0;
  for (const character of body) {
    if (!/\s/u.test(character)) count += 1;
  }
  return count;
}

export type ChapterStartEstimateInput = {
  /** 選んだ章（0 から）。 */
  chapterIndex: number;
  /** 章ごとの重み（`books.json` v3 の順）。 */
  weights: readonly number[];
  /** 全部を組み終えた章のページ数（章の番号 → ページ数）。 */
  measuredPages: ReadonlyMap<number, number>;
  /** 版面の字数（1 行の字数 × 1 段の行数 × 段数）。 */
  pageCapacity: number;
  /** 奇数ページ起こし（Book の設定）。 */
  oddPageStart: boolean;
};

/** 選んだ章の最初のページのノンブルの目安（1 以上の整数）。 */
export function estimateChapterStartPage(input: ChapterStartEstimateInput): number {
  const { chapterIndex, weights, measuredPages } = input;
  let measuredWeight = 0;
  let measuredTotal = 0;
  for (const [index, pages] of measuredPages) {
    const weight = weights[index] ?? 0;
    if (pages > 0 && weight > 0) {
      measuredWeight += weight;
      measuredTotal += pages;
    }
  }
  const perPage = measuredTotal > 0
    ? measuredWeight / measuredTotal
    : Math.max(1, input.pageCapacity * FALLBACK_FILL_RATIO);
  let before = 0;
  for (let index = 0; index < Math.min(chapterIndex, weights.length); index += 1) {
    const measured = measuredPages.get(index);
    before += measured !== undefined && measured > 0 ? measured : Math.max(1, Math.ceil(weights[index] / perPage));
    if (input.oddPageStart && before % 2 === 1) before += 1;
  }
  return before + 1;
}
