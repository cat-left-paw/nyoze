/**
 * PUBLICATION-EXPORT-S5a（S6a-1 で `pagedMediaCss.ts` から移した）: PDF の紙の大きさの丸め（純粋）。
 *
 * PDF のページの大きさは、CSS の単位（mm・pt・px・in・q・cm・`A5` などの名前）に依らず、次の 2 段の丸めで決まる
 * （S5a の調べ。`docs/publication-export-s5a-2026-11.md` の §5）。
 * 1. Vivliostyle Core 2.46.0 は、紙の大きさを**整数の pt へ切り上げて**（`Math.ceil(px × 0.75)`）、印刷用の
 *    `@page { size }` に書く。
 * 2. Chromium は、その大きさを **1/300 inch（0.24pt）の整数倍へ四捨五入**する。
 */

/** Chromium の印刷が紙の大きさを丸める単位（1 inch あたりの dot の数）。 */
const PRINT_DOTS_PER_INCH = 300
const POINTS_PER_INCH = 72
const MM_PER_INCH = 25.4

/** 整数の pt の紙の大きさが、PDF でどの大きさ（pt）になるか（Chromium は 1/300 inch へ四捨五入する）。 */
export function pagedSheetOutputPt(sheetPt: number): number {
  return Math.round(sheetPt * PRINT_DOTS_PER_INCH / POINTS_PER_INCH) * POINTS_PER_INCH / PRINT_DOTS_PER_INCH
}

/**
 * 公称の長さ（mm）に対して、PDF の紙の長さにする整数の pt を選ぶ。公称の pt を挟む 2 つの整数のうち、2 段の丸めの
 * 後に公称に近いほう。
 */
export function resolvePagedSheetPt(nominalMm: number): number {
  const nominalPt = nominalMm * POINTS_PER_INCH / MM_PER_INCH
  const candidates = [Math.floor(nominalPt), Math.ceil(nominalPt)]
  return candidates.reduce((best, candidate) =>
    Math.abs(pagedSheetOutputPt(candidate) - nominalPt) < Math.abs(pagedSheetOutputPt(best) - nominalPt)
      ? candidate
      : best)
}

/**
 * Core の切り上げが、浮動小数の誤差で 1pt 大きい整数にならないように、整数の pt からわずかに引いて指定する
 * （紙の箱が 0.01pt = 0.0035mm 小さくなるだけ）。Vivliostyle が組む紙の箱は、この分だけ右と下で短い。
 */
export const SHEET_CEIL_GUARD_PT = 0.01

/** `@page` の `size` の値（整数の pt から、切り上げの守りの分を引いた pt）。 */
export function pagedPageSizeValue(sheetWidthPt: number, sheetHeightPt: number): string {
  const length = (pt: number): string => (pt - SHEET_CEIL_GUARD_PT).toFixed(2) + 'pt'
  return length(sheetWidthPt) + ' ' + length(sheetHeightPt)
}
