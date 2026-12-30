/**
 * PUBLICATION-EXPORT-S4b: EPUB の出力の設定と表紙の token の検査（IPC で受けた `unknown`）。純粋な関数。
 *
 * renderer から来た値は未検証の入力として扱う（`security-hardening-spec.md` SEC-2）。知らない key・`__proto__` などの
 * key・getter・型の違う値・範囲の外の値は、黙って落とさずに拒否する（呼び出し側が書き出しを止める）。
 * 単体の文書の要求（`publicationExportOperation.ts`）と、Book の `dialog:exportBook`（`bookExportOperation.ts`）の
 * 両方が使う。
 */
import { isEpubBlankPageMode, type EpubBlankPageMode } from "../src/editor-core/export/epubBlankPageMode";
import { isEpubBodyFont, isEpubHeadingFont, type EpubBodyFont, type EpubHeadingFont } from "../src/editor-core/export/epubFonts";
import {
  DEFAULT_PUBLICATION_TYPESETTING,
  isPublicationHangingPunctuation,
  isPublicationLineBreak,
  type PublicationHangingPunctuation,
  type PublicationLineBreak,
  type PublicationTypesetting,
} from "../src/editor-core/export/publicationTypesetting";
import type { PublicationTypography } from "../src/editor-core/export/publicationTypography";
import { parsePublicationTypography } from "./publicationTypographyValidation";
import { EPUB_COVER_TOKEN_PATTERN } from "./epubCover";

// ─── 設定（EPUB の節）────────────────────────────────────────────────────────────────

/** EPUB の出力の設定（設定の画面の、今の Web Book と同じ共通の項目）。 */
export type EpubExportOptions = {
  blankPageMode?: EpubBlankPageMode;
  pageBreak?: boolean;
  pageBreakBeforeHeading?: boolean;
  pageBreakBeforeHeadingMaxLevel?: number;
  /** 文書情報（Book では作品情報）。 */
  includeDocumentInfo?: boolean;
  includeTableOfContents?: boolean;
  tableOfContentsMaxLevel?: number;
  showRoleLabels?: boolean;
  /** Book だけ。 */
  includeChapterInfo?: boolean;
  breakAfterDocumentInfo?: boolean;
  documentInfoTitlePage?: boolean;
  documentInfoTitlePageWritingMode?: "inherit" | "vertical-rl" | "horizontal-tb";
  documentInfoTitlePageLayout?: "normal" | "center";
  /** 書き出しの組版の設定（PDF と共通。S5b）。省くと既定（ぶら下げ「なし」）。 */
  hangingPunctuation?: PublicationHangingPunctuation;
  /** 禁則の強さ（PDF と共通。S5b）。省くと既定（「強い」= `strict`）。 */
  lineBreak?: PublicationLineBreak;
  /** 本文の書体（SMALL-FIXES2）。省くと既定（表示設定に合わせる）。 */
  bodyFont?: EpubBodyFont;
  /** 見出しの書体（SMALL-FIXES2）。省くと既定（表示設定に合わせる）。 */
  headingFont?: EpubHeadingFont;
};

/** `options` に書ける key（どれも省ける。書いたら型を検査する）。 */
export const EPUB_EXPORT_OPTION_KEYS = [
  "blankPageMode",
  "pageBreak",
  "pageBreakBeforeHeading",
  "pageBreakBeforeHeadingMaxLevel",
  "includeDocumentInfo",
  "includeTableOfContents",
  "tableOfContentsMaxLevel",
  "showRoleLabels",
  "includeChapterInfo",
  "breakAfterDocumentInfo",
  "documentInfoTitlePage",
  "documentInfoTitlePageWritingMode",
  "documentInfoTitlePageLayout",
  "hangingPunctuation",
  "lineBreak",
  "bodyFont",
  "headingFont",
] as const satisfies readonly (keyof EpubExportOptions)[];

/** EPUB だけの項目（PDF の要求では受けず、出力パッケージの HTML の設定にも入れない）。 */
export const EPUB_ONLY_OPTION_KEYS = ["blankPageMode", "bodyFont", "headingFont"] as const satisfies readonly (keyof EpubExportOptions)[];

export type EpubOnlyOptionKey = (typeof EPUB_ONLY_OPTION_KEYS)[number];

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * plain object の data property を、決めた key の中から読む（どの key も省ける）。`__proto__` などの key・symbol の
 * key・getter・知らない key は拒否する（getter は呼ばない）。
 */
export function readKnownRecord(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;
  const allowed = new Set(keys);
  const values: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === "symbol" || FORBIDDEN_KEYS.has(key) || !allowed.has(key)) return null;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor)) return null;
    values[key] = descriptor.value;
  }
  return values;
}

function isHeadingLevel(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6;
}

/**
 * EPUB の設定を検査する。知らない key・型の違う値・範囲の外の段があれば `null`（黙って落とさない）。
 * `allowChapterInfo` が false（単体の文書）のとき、`includeChapterInfo` は書けない。
 */
export function parseEpubExportOptions(raw: unknown, allowChapterInfo: boolean): EpubExportOptions | null {
  const keys = allowChapterInfo
    ? EPUB_EXPORT_OPTION_KEYS
    : EPUB_EXPORT_OPTION_KEYS.filter((key) => key !== "includeChapterInfo");
  const record = readKnownRecord(raw, keys);
  if (!record) return null;
  const options: EpubExportOptions = {};
  if ("blankPageMode" in record) {
    if (!isEpubBlankPageMode(record.blankPageMode)) return null;
    options.blankPageMode = record.blankPageMode;
  }
  for (const key of [
    "pageBreak", "pageBreakBeforeHeading", "includeDocumentInfo", "includeTableOfContents", "showRoleLabels",
    "includeChapterInfo", "breakAfterDocumentInfo", "documentInfoTitlePage",
  ] as const) {
    const value = record[key];
    if (value === undefined) continue;
    if (typeof value !== "boolean") return null;
    options[key] = value;
  }
  for (const key of ["pageBreakBeforeHeadingMaxLevel", "tableOfContentsMaxLevel"] as const) {
    const value = record[key];
    if (value === undefined) continue;
    if (!isHeadingLevel(value)) return null;
    options[key] = value;
  }
  const titlePageWritingMode = record.documentInfoTitlePageWritingMode;
  if (titlePageWritingMode !== undefined) {
    if (titlePageWritingMode !== "inherit" && titlePageWritingMode !== "vertical-rl" && titlePageWritingMode !== "horizontal-tb") {
      return null;
    }
    options.documentInfoTitlePageWritingMode = titlePageWritingMode;
  }
  const titlePageLayout = record.documentInfoTitlePageLayout;
  if (titlePageLayout !== undefined) {
    if (titlePageLayout !== "normal" && titlePageLayout !== "center") return null;
    options.documentInfoTitlePageLayout = titlePageLayout;
  }
  // 組版の設定の値の判定は、`publicationTypesetting.ts` の関数の 1 つずつ（第二の検査を書かない）。
  if ("hangingPunctuation" in record) {
    if (!isPublicationHangingPunctuation(record.hangingPunctuation)) return null;
    options.hangingPunctuation = record.hangingPunctuation;
  }
  if ("lineBreak" in record) {
    if (!isPublicationLineBreak(record.lineBreak)) return null;
    options.lineBreak = record.lineBreak;
  }
  if ("bodyFont" in record) {
    if (!isEpubBodyFont(record.bodyFont)) return null;
    options.bodyFont = record.bodyFont;
  }
  if ("headingFont" in record) {
    if (!isEpubHeadingFont(record.headingFont)) return null;
    options.headingFont = record.headingFont;
  }
  return options;
}

/**
 * 設定の組版の 2 つの項目を、出力の部品へ渡す形にする（省いた項目は既定）。既定の設定では
 * `DEFAULT_PUBLICATION_TYPESETTING` と同じ値になり、EPUB・PDF の CSS は S5a までとバイト単位で同じ。
 */
export function resolveExportTypesetting(
  options: Pick<EpubExportOptions, "hangingPunctuation" | "lineBreak">,
): PublicationTypesetting {
  return {
    hangingPunctuation: options.hangingPunctuation ?? DEFAULT_PUBLICATION_TYPESETTING.hangingPunctuation,
    lineBreak: options.lineBreak ?? DEFAULT_PUBLICATION_TYPESETTING.lineBreak,
  };
}

/** 表紙の token（`null` は表紙なし）。形の違う値は `undefined`。 */
export function parseEpubCoverToken(raw: unknown): string | null | undefined {
  if (raw === null) return null;
  return typeof raw === "string" && EPUB_COVER_TOKEN_PATTERN.test(raw) ? raw : undefined;
}

// ─── Book の要求（`dialog:exportBook` の `format: 'epub'`）──────────────────────────

/** Book の EPUB の設定（`options.epub`）。 */
export type BookEpubExportOptions = EpubExportOptions & {
  /** 画面の表示の書字方向。本（books.json v3）に `writingMode` が無いときだけ使う（あれば本の値が先）。 */
  writingMode: "vertical-rl" | "horizontal-tb";
  coverToken: string | null;
  typography: PublicationTypography;
};

/** `options.epub` を検査する。`writingMode` と `coverToken` は必須。 */
export function parseBookEpubExportOptions(raw: unknown): BookEpubExportOptions | null {
  const record = readKnownRecord(raw, [...EPUB_EXPORT_OPTION_KEYS, "writingMode", "coverToken", "typography"]);
  if (!record) return null;
  const { writingMode, coverToken: rawCoverToken, typography: rawTypography, ...rest } = record;
  if (writingMode !== "vertical-rl" && writingMode !== "horizontal-tb") return null;
  if (!("coverToken" in record)) return null;
  const coverToken = parseEpubCoverToken(rawCoverToken);
  if (coverToken === undefined) return null;
  const typography = parsePublicationTypography(rawTypography);
  if (!typography) return null;
  const options = parseEpubExportOptions({ ...rest }, true);
  if (!options) return null;
  return { ...options, writingMode, coverToken, typography };
}
