/**
 * PUBLICATION-EXPORT-S6a-2b: 本文の 1 ページ目を奇数ページ（recto）から始める（扉・目次があるとき。作者の判断、2026-11-20）。
 * 純粋な判定と、印刷用の窓で読む固定の式。
 *
 * Vivliostyle Core 2.46.0 は、本文の前に足した白紙のページを本文のページとして数える（白紙のページは、次の内容の
 * ページの種類になる）ので、`break-before: recto` で本文を送ると、本文の 1 ページ目のノンブルが 2 になる。そこで、
 * 扉・目次のページ数が奇数のときだけ、扉・目次の包みの最後に空の要素（`break-before: verso`）を足した文書で組む
 * （その要素のページは扉・目次の種類になり、ノンブル・柱を出さず、ページ番号を進めない）。
 *
 * 1. 先に、扉・目次だけの文書を組んで（PDF にしない）、ページ数を数える（`frontPaddingNeeded`）。
 * 2. 選んだ文書で組んだ後、窓の中で扉・目次のページと本文の始まりのページを読み（`PDF_FRONT_PAGES_SCRIPT`）、本文の
 *    1 ページ目が recto で、扉・目次と本文の間のページが、空の要素を足したときだけちょうど 1 つかを確かめる
 *    （`isFrontPaddingCorrect`）。合わなければ（目次のページ番号の桁で扉・目次のページ数が変わったなど）、読んだ
 *    ページ数で選び直して、1 回だけ組み直す。
 */

/**
 * 窓で評価する固定の式（読むだけ）。ページの箱の番号は 0 から。扉・目次の節（扉・目次の種類の class の要素。ページを
 * またぐと、ページごとに写しがある）のあるページの数と最後のページ、本文の包みの最初のページ。見つからなければ -1。
 */
export const PDF_FRONT_PAGES_SCRIPT = `(() => {
  const pages = Array.from(document.querySelectorAll('[data-vivliostyle-page-container]'));
  const index = new Map(pages.map((page, position) => [page, position]));
  const pageOf = (element) => {
    const page = element.closest('[data-vivliostyle-page-container]');
    const position = page ? index.get(page) : undefined;
    return position === undefined ? -1 : position;
  };
  const front = new Set();
  for (const element of document.querySelectorAll('.nyoze-print-front-title, .nyoze-print-front-toc')) {
    const position = pageOf(element);
    if (position >= 0) front.add(position);
  }
  const body = document.getElementsByClassName('nyoze-print-body')[0];
  return {
    pageCount: pages.length,
    frontPages: front.size,
    frontLast: front.size > 0 ? Math.max(...front) : -1,
    bodyStart: body ? pageOf(body) : -1,
  };
})()`;

export type PdfFrontPages = {
  pageCount: number;
  /** 扉・目次の節のあるページの数。 */
  frontPages: number;
  /** その最後のページの番号（0 から）。無ければ -1。 */
  frontLast: number;
  /** 本文の包みの最初のページの番号（0 から）。無ければ -1。 */
  bodyStart: number;
};

const isIndex = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= -1;

/** 窓の返事を検査する。形が違えば `null`。 */
export function readPdfFrontPagesReply(raw: unknown): PdfFrontPages | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (!isIndex(record.pageCount) || !isIndex(record.frontPages) || !isIndex(record.frontLast) || !isIndex(record.bodyStart)) return null;
  if (record.pageCount < 0 || record.frontPages < 0) return null;
  return { pageCount: record.pageCount, frontPages: record.frontPages, frontLast: record.frontLast, bodyStart: record.bodyStart };
}

/** 扉・目次のページ数から、空の要素を足すか（奇数なら足す）。 */
export function frontPaddingNeeded(frontPages: number): boolean {
  return frontPages % 2 === 1;
}

/**
 * 組んだ結果が正しいか: 本文の 1 ページ目が recto（番号が偶数）で、扉・目次の最後のページと本文の始まりの間のページが、
 * 空の要素を足したときはちょうど 1 つ、足していないときは 0。
 */
export function isFrontPaddingCorrect(padded: boolean, info: PdfFrontPages): boolean {
  if (info.bodyStart < 0 || info.frontLast < 0) return false;
  return info.bodyStart % 2 === 0 && info.bodyStart - info.frontLast === (padded ? 2 : 1);
}
