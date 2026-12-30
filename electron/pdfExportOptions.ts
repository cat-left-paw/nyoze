/**
 * PUBLICATION-EXPORT-S5a: PDF の出力の設定の型と検査（IPC で受けた `unknown`）。純粋な関数。S5b の IPC
 * （`dialog:exportDocumentPublication`・`dialog:exportBook` の `format: 'pdf'`）が使う。
 *
 * `epubExportOptions.ts` と同じ流儀: renderer から来た値は未検証の入力として扱い、知らない key・`__proto__` などの
 * key・getter・型の違う値・範囲の外の値は、黙って落とさずに拒否する（呼び出し側が書き出しを止める）。
 *
 * PDF の設定に、書体の項目は無い（表示設定の書体の写し `PublicationTypography` を使う。設計 §15 の第 5 版・第 21 版）。
 * 版面（S6a-2a）: 判型・用紙の向き・組・文字の大きさ・ルビの大きさは、版面のモデルの検査（`parsePagedLayoutRequest`。
 * `composition` の中も data property だけを読む）を通す（第二の定義を書かない）。置き方・行間の決め方は受けない
 * （既定の B・`standard`。見本の道具のためだけ。設計 §15 の第 28 版）。行間・余白は main が版面のモデルで計算する。
 * 柱・ノンブルの位置・奇数ページ起こし（S6a-2b）: 5 つとも必須。検査は `parsePagedFurniture`（第二の定義を書かない）。
 * 2 段組の 2 つ（LAYOUT1。章の始まりの題の置き方・見出しの前の区切り）: 2 つとも必須。検査は `pagedTwoColumn.ts` の関数。
 * 1 段組でも値は受ける（効かない）。
 * 印刷の形と原稿の形の 6 つ（PV-2b-1）: 6 つとも必須。検査は `pagedLayout.ts`（印刷の形・行間・余白）と `pagedManuscript.ts`
 * （ノンブルの位置・柱の位置・柱の中身）の関数。本の形でも原稿の形の値は受ける（効かない。版面の要求には足さない）。
 */
import {
  isPdfPaperSize,
  isPdfRubyOverhang,
  type PdfPaperSize,
  type PdfRubyOverhang,
} from "../src/editor-core/export/pagedMediaCss";
import { parsePagedFurniture, type PagedFurniture } from "../src/editor-core/export/pagedFurniture";
import {
  isPagedTwoColumnChapterTitle,
  isPagedTwoColumnHeadingBreak,
  type PagedTwoColumnChapterTitle,
  type PagedTwoColumnHeadingBreak,
} from "../src/editor-core/export/pagedTwoColumn";
import {
  isPagedFurnitureGapChoice,
  isPagedFurnitureSizeChoice,
  isPagedRunningHeadAlignChoice,
  type PagedFurnitureGapChoice,
  type PagedFurnitureSizeChoice,
  type PagedRunningHeadAlignChoice,
} from "../src/editor-core/export/pagedFurnitureStyleChoice";
import {
  isPagedManuscriptLineSpacing,
  isPagedManuscriptMargins,
  isPagedPrintForm,
  parsePagedLayoutRequest,
  type PagedComposition,
  type PagedManuscriptLineSpacing,
  type PagedManuscriptMargins,
  type PagedOrientation,
  type PagedPrintForm,
  type PdfRubySize,
} from "../src/editor-core/export/pagedLayout";
import {
  isPagedManuscriptPageNumberPosition,
  isPagedManuscriptRunningHeadContent,
  isPagedManuscriptRunningHeadPosition,
  pagedPrintFormLayoutRequest,
  type PagedManuscriptPageNumberPosition,
  type PagedManuscriptRunningHeadContent,
  type PagedManuscriptRunningHeadPosition,
} from "../src/editor-core/export/pagedManuscript";
import type { PublicationTypography } from "../src/editor-core/export/publicationTypography";
import {
  EPUB_EXPORT_OPTION_KEYS,
  EPUB_ONLY_OPTION_KEYS,
  parseEpubExportOptions,
  readKnownRecord,
  type EpubExportOptions,
  type EpubOnlyOptionKey,
} from "./epubExportOptions";
import { parsePublicationTypography } from "./publicationTypographyValidation";

/**
 * PDF と EPUB で共通の項目（今の Web Book と同じ項目と、組版の設定のぶら下げ・禁則の強さ）。EPUB だけの項目
 * （白紙のページの出し方・書体の選択）は含まない。
 */
export type PdfCommonExportOptions = Omit<EpubExportOptions, EpubOnlyOptionKey>;

export type PdfExportOptions = PdfCommonExportOptions & {
  /** 判型（必須。S6a-2a から 7 つ）。 */
  paperSize: PdfPaperSize;
  /** 用紙の向き（必須。S6a-2a）。 */
  orientation: PagedOrientation;
  /** 組（必須。S6a-2a）。`'default'` は判型と書字方向の既定の組（書字方向は main が決める）。 */
  composition: "default" | PagedComposition;
  /** 文字の大きさ（必須。S6a-2a）。`'auto'` か pt（0.25pt 単位）。 */
  fontSize: "auto" | number;
  /** ルビの大きさ（必須。S6a-2a。PDF だけ）。 */
  rubySize: PdfRubySize;
  /** ノンブルを出すか（必須）。 */
  pageNumbers: boolean;
  /** ルビの掛け方（必須。PDF だけ。S5b）。 */
  rubyOverhang: PdfRubyOverhang;
  /** 2 段組のときの章の始まりの題の置き方（必須。LAYOUT1）。 */
  twoColumnChapterTitle: PagedTwoColumnChapterTitle;
  /** 2 段組のときの「見出しの前で改ページ」の区切り（必須。LAYOUT1）。 */
  twoColumnHeadingBreak: PagedTwoColumnHeadingBreak;
  /** 柱・ノンブルの大きさ（必須。PV-2）。 */
  furnitureSize: PagedFurnitureSizeChoice;
  /** 柱・ノンブルと本文の間（必須。PV-2）。 */
  furnitureGap: PagedFurnitureGapChoice;
  /** 天・地の柱の左右の位置（必須。PV-2）。 */
  runningHeadAlign: PagedRunningHeadAlignChoice;
  /** 印刷の形（必須。PV-2b-1）。 */
  printForm: PagedPrintForm;
  /** 原稿の形の行間（必須。PV-2b-1。本の形では効かない）。 */
  manuscriptLineSpacing: PagedManuscriptLineSpacing;
  /** 原稿の形の余白（必須。PV-2b-1。本の形・文字の大きさが数字のときは効かない）。 */
  manuscriptMargins: PagedManuscriptMargins;
  /** 原稿の形のノンブルの位置（必須。PV-2b-1）。 */
  manuscriptPageNumberPosition: PagedManuscriptPageNumberPosition;
  /** 原稿の形の柱の位置（必須。PV-2b-1）。 */
  manuscriptRunningHeadPosition: PagedManuscriptRunningHeadPosition;
  /** 原稿の形の柱の中身（必須。PV-2b-1）。 */
  manuscriptRunningHeadContent: PagedManuscriptRunningHeadContent;
  /** 原稿の形の、章の始まりのページの柱（必須。PV-2b-5）。 */
  manuscriptRunningHeadOnChapterStart: boolean;
} & PagedFurniture;

const PDF_COMMON_OPTION_KEYS = EPUB_EXPORT_OPTION_KEYS.filter((key) => !(EPUB_ONLY_OPTION_KEYS as readonly string[]).includes(key));

/** 版面の key（S6a-2a。すべて必須）。 */
const PDF_LAYOUT_OPTION_KEYS = ["paperSize", "orientation", "composition", "fontSize", "rubySize"] as const;

/** 柱・ノンブルの位置・奇数ページ起こし（S6a-2b）・章の始まりのページの柱（PV-2b-5）の key（すべて必須）。 */
const PDF_FURNITURE_OPTION_KEYS = [
  "pageNumberPosition", "runningHeadPosition", "runningHeadEven", "runningHeadOdd", "oddPageStart", "runningHeadOnChapterStart",
] as const;

/** 2 段組の 2 つの key（LAYOUT1。すべて必須）。 */
const PDF_TWO_COLUMN_OPTION_KEYS = ["twoColumnChapterTitle", "twoColumnHeadingBreak"] as const;

/** 柱・ノンブルの体裁の 3 つの key（PV-2。すべて必須）。 */
const PDF_FURNITURE_STYLE_OPTION_KEYS = ["furnitureSize", "furnitureGap", "runningHeadAlign"] as const;

/** 印刷の形と原稿の形の 7 つの key（PV-2b-1。PV-2b-5 で章の始まりのページの柱を足した。すべて必須）。 */
const PDF_PRINT_FORM_OPTION_KEYS = [
  "printForm", "manuscriptLineSpacing", "manuscriptMargins",
  "manuscriptPageNumberPosition", "manuscriptRunningHeadPosition", "manuscriptRunningHeadContent", "manuscriptRunningHeadOnChapterStart",
] as const;

/**
 * `options` に書ける key。版面の 5 つ・`pageNumbers`・`rubyOverhang` は必須、ほかは省ける（書いたら型を検査する）。
 * ぶら下げ・禁則の強さ（`hangingPunctuation`・`lineBreak`）は、EPUB と共通の key（`EPUB_EXPORT_OPTION_KEYS`）から来る。
 */
export const PDF_EXPORT_OPTION_KEYS = [
  ...PDF_COMMON_OPTION_KEYS, ...PDF_LAYOUT_OPTION_KEYS, "pageNumbers", "rubyOverhang", ...PDF_FURNITURE_OPTION_KEYS,
  ...PDF_TWO_COLUMN_OPTION_KEYS, ...PDF_FURNITURE_STYLE_OPTION_KEYS, ...PDF_PRINT_FORM_OPTION_KEYS,
] as const;

/**
 * PDF の設定を検査する。知らない key・型の違う値・範囲の外の値・必須の項目の欠けがあれば `null`。
 * `allowChapterInfo` が false（単体の文書）のとき、`includeChapterInfo` は書けない。
 */
export function parsePdfExportOptions(raw: unknown, allowChapterInfo: boolean): PdfExportOptions | null {
  const keys = allowChapterInfo
    ? PDF_EXPORT_OPTION_KEYS
    : PDF_EXPORT_OPTION_KEYS.filter((key) => key !== "includeChapterInfo");
  const record = readKnownRecord(raw, keys);
  if (!record) return null;
  const {
    paperSize, orientation, composition, fontSize, rubySize, pageNumbers, rubyOverhang,
    pageNumberPosition, runningHeadPosition, runningHeadEven, runningHeadOdd, oddPageStart, runningHeadOnChapterStart,
    twoColumnChapterTitle, twoColumnHeadingBreak, furnitureSize, furnitureGap, runningHeadAlign,
    printForm, manuscriptLineSpacing, manuscriptMargins,
    manuscriptPageNumberPosition, manuscriptRunningHeadPosition, manuscriptRunningHeadContent, manuscriptRunningHeadOnChapterStart, ...common
  } = record;
  if (!isPdfPaperSize(paperSize) || typeof pageNumbers !== "boolean" || !isPdfRubyOverhang(rubyOverhang)) return null;
  // 2 段組の 2 つ（LAYOUT1。2 つとも必須。知らない値は拒否する）。
  if (!isPagedTwoColumnChapterTitle(twoColumnChapterTitle) || !isPagedTwoColumnHeadingBreak(twoColumnHeadingBreak)) return null;
  // 柱・ノンブルの体裁の 3 つ（PV-2。3 つとも必須。知らない値は拒否する。検査は `pagedFurnitureStyleChoice.ts` の関数）。
  if (!isPagedFurnitureSizeChoice(furnitureSize) || !isPagedFurnitureGapChoice(furnitureGap) || !isPagedRunningHeadAlignChoice(runningHeadAlign)) return null;
  // 印刷の形と原稿の形の 6 つ（PV-2b-1。6 つとも必須。知らない値は拒否する）。
  if (!isPagedPrintForm(printForm) || !isPagedManuscriptLineSpacing(manuscriptLineSpacing) || !isPagedManuscriptMargins(manuscriptMargins)) return null;
  if (!isPagedManuscriptPageNumberPosition(manuscriptPageNumberPosition) || !isPagedManuscriptRunningHeadPosition(manuscriptRunningHeadPosition)
    || !isPagedManuscriptRunningHeadContent(manuscriptRunningHeadContent)) return null;
  // 原稿の形の章の始まりのページの柱（PV-2b-5。必須）。
  if (typeof manuscriptRunningHeadOnChapterStart !== "boolean") return null;
  // 版面の検査は、版面のモデルの関数（`composition` の中も data property だけを読み、getter を呼ばない）。原稿の形では、
  // 設定 → 要求の写し（`pagedPrintFormLayoutRequest`。書き出し・プレビュー・renderer と同じ関数）で作った要求を検査する。
  const layout = parsePagedLayoutRequest(pagedPrintFormLayoutRequest(
    { paperSize, orientation, composition, fontSize, rubySize },
    printForm,
    { lineSpacing: manuscriptLineSpacing, margins: manuscriptMargins },
  ));
  if (!layout) return null;
  // 柱・ノンブルの位置・奇数ページ起こし・章の始まりのページの柱の検査も、1 つの関数（S6a-2b・PV-2b-5。6 つとも必須）。
  const furniture = parsePagedFurniture({
    pageNumberPosition, runningHeadPosition, runningHeadEven, runningHeadOdd, oddPageStart, runningHeadOnChapterStart,
  });
  if (!furniture) return null;
  // 共通の項目の検査は、EPUB と同じ関数（第二の検査を書かない）。EPUB だけの項目は、上の key の表に無いので来ない。
  const parsed = parseEpubExportOptions({ ...common }, allowChapterInfo);
  if (!parsed) return null;
  return {
    ...parsed,
    paperSize: layout.paperSize,
    orientation: layout.orientation,
    composition: layout.composition,
    fontSize: layout.fontSize,
    rubySize: layout.rubySize,
    pageNumbers,
    rubyOverhang,
    ...furniture,
    twoColumnChapterTitle,
    twoColumnHeadingBreak,
    furnitureSize,
    furnitureGap,
    runningHeadAlign,
    printForm,
    manuscriptLineSpacing,
    manuscriptMargins,
    manuscriptPageNumberPosition,
    manuscriptRunningHeadPosition,
    manuscriptRunningHeadContent,
    manuscriptRunningHeadOnChapterStart,
  };
}

// ─── Book の要求（`dialog:exportBook` の `format: 'pdf'`。S5b）──────────────────────────

/** Book の PDF の設定（`options.pdf`）。表紙は無い。 */
export type BookPdfExportOptions = PdfExportOptions & {
  /** 画面の表示の書字方向。本（books.json v3）に `writingMode` が無いときだけ使う（あれば本の値が先）。 */
  writingMode: "vertical-rl" | "horizontal-tb";
  typography: PublicationTypography;
};

/** `options.pdf` を検査する。`writingMode`・`typography` と、PDF の必須の項目は必須。 */
export function parseBookPdfExportOptions(raw: unknown): BookPdfExportOptions | null {
  const record = readKnownRecord(raw, [...PDF_EXPORT_OPTION_KEYS, "writingMode", "typography"]);
  if (!record) return null;
  const { writingMode, typography: rawTypography, ...rest } = record;
  if (writingMode !== "vertical-rl" && writingMode !== "horizontal-tb") return null;
  const typography = parsePublicationTypography(rawTypography);
  if (!typography) return null;
  const options = parsePdfExportOptions({ ...rest }, true);
  if (!options) return null;
  return { ...options, writingMode, typography };
}
