/**
 * PUBLICATION-EXPORT-S7a: 単体 Web Book の IPC の入力を検査して、main 用の値を作る。
 *
 * PV-4a: プレビューの Web Book のタブも、ここの検査を使う（第二の検査を書かない）。開く要求・読み直しの答えの Web Book を作る
 * 値は `parseSingleDocumentWebBookFields`、作った設定の全体は `parseSingleDocumentWebBookOptions`、書き出しの要求は
 * `parseWebBookDocumentExportPayload`。
 */
import {
  MAX_EXPORT_REQUEST_TEXT_LENGTH,
  type SingleDocumentExportRequest,
} from "../src/editor-core/export/singleDocumentExportRequest";
import type { SingleDocumentWebBookOptions } from "../src/editor-core/export/singleDocumentWebBook";
import type { WebBookOutputProfile } from "../src/editor-core/export/webBookAssetPlan";
import { normalizeWebBookAutoTcySnapshot } from "../src/editor-core/export/webBookAutoTcySnapshot";
import { normalizeWebBookPaletteSnapshot } from "../src/editor-core/export/webBookPaletteSnapshot";
import { normalizeWebBookTypographySnapshot } from "../src/editor-core/export/webBookTypographySnapshot";
import { parseEpubExportOptions } from "./epubExportOptions";
import { validatePathArg } from "./ipcSecurity";
import { readExactRecord, validateSingleDocumentExportRequest } from "./singleDocumentExportRequestValidation";

export type WebBookDocumentExportPayload = {
  request: SingleDocumentExportRequest;
  options: SingleDocumentWebBookOptions;
  documentPath: string | null;
  suggestedPath: string | null;
  outputProfile: WebBookOutputProfile;
  capacityWarningsAcknowledged: boolean;
};

const PAYLOAD_KEYS = ["request", "options", "documentPath", "suggestedPath", "outputProfile", "capacityWarningsAcknowledged"] as const;
const HTML_KEYS = [
  "pageBreak", "pageBreakBeforeHeading", "pageBreakBeforeHeadingMaxLevel",
  "includeDocumentInfo", "includeTableOfContents", "tableOfContentsMaxLevel", "showRoleLabels",
  "breakAfterDocumentInfo", "documentInfoTitlePage", "documentInfoTitlePageWritingMode", "documentInfoTitlePageLayout",
] as const;
const FIELD_KEYS = ["htmlTitle", "documentInfoTitle", "authorPaletteSnapshot", "typographySnapshot", "autoTcySnapshot"] as const;
const OPTION_KEYS = [...FIELD_KEYS, ...HTML_KEYS] as const;
const PALETTE_KEYS = ["pageColor", "textColor", "headingColor"] as const;
const TYPOGRAPHY_KEYS = [
  "headingFont", "headingAlignHorizontal", "headingAlignVertical", "headingMarginAfter", "headingFontScale", "headingDividerLevels",
] as const;
const DIVIDER_KEYS = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
const AUTO_TCY_KEYS = ["enabled", "numbersOnly", "minDigits", "maxDigits"] as const;

/** 題・作品情報の題・3 つの写し（表示設定の色・見出し・縦中横）。PV-4a: プレビューの開く要求・読み直しの答えも使う。 */
export type SingleDocumentWebBookFields = Pick<SingleDocumentWebBookOptions, typeof FIELD_KEYS[number]>;

/** 題・作品情報の題・3 つの写しを、過不足なく検査する（形が違えば `null`）。 */
export function parseSingleDocumentWebBookFields(value: unknown): SingleDocumentWebBookFields | null {
  const read = readExactRecord(value, FIELD_KEYS);
  if (!read.ok) return null;
  const { htmlTitle, documentInfoTitle, authorPaletteSnapshot, typographySnapshot, autoTcySnapshot } = read.values;
  if (typeof htmlTitle !== "string" || htmlTitle.length > MAX_EXPORT_REQUEST_TEXT_LENGTH) return null;
  if (typeof documentInfoTitle !== "string" || documentInfoTitle.length > MAX_EXPORT_REQUEST_TEXT_LENGTH) return null;
  const palette = readExactRecord(authorPaletteSnapshot, PALETTE_KEYS);
  const typography = readExactRecord(typographySnapshot, TYPOGRAPHY_KEYS);
  const autoTcy = readExactRecord(autoTcySnapshot, AUTO_TCY_KEYS);
  if (!palette.ok || !typography.ok || !autoTcy.ok) return null;
  const dividers = readExactRecord(typography.values.headingDividerLevels, DIVIDER_KEYS);
  if (!dividers.ok) return null;
  try {
    return {
      htmlTitle,
      documentInfoTitle,
      authorPaletteSnapshot: normalizeWebBookPaletteSnapshot(palette.values),
      typographySnapshot: normalizeWebBookTypographySnapshot({ ...typography.values, headingDividerLevels: dividers.values }),
      autoTcySnapshot: normalizeWebBookAutoTcySnapshot(autoTcy.values),
    };
  } catch {
    return null;
  }
}

/** 設定の全体（題などと、共通の HTML 設定）を検査する。PV-4a: プレビューが作った設定も、これを通す。 */
export function parseSingleDocumentWebBookOptions(value: unknown): SingleDocumentWebBookOptions | null {
  const read = readExactRecord(value, OPTION_KEYS);
  if (!read.ok) return null;
  const { htmlTitle, documentInfoTitle, authorPaletteSnapshot, typographySnapshot, autoTcySnapshot, ...html } = read.values;
  // 共通の HTML 設定は EPUB と同じ範囲。Web Book では全項目が必須。
  if (Object.values(html).includes(undefined)) return null;
  const parsed = parseEpubExportOptions(html, false);
  if (!parsed) return null;
  const fields = parseSingleDocumentWebBookFields({ htmlTitle, documentInfoTitle, authorPaletteSnapshot, typographySnapshot, autoTcySnapshot });
  if (!fields) return null;
  return { ...(parsed as Pick<SingleDocumentWebBookOptions, typeof HTML_KEYS[number]>), ...fields };
}

export function parseWebBookDocumentExportPayload(value: unknown): WebBookDocumentExportPayload | null {
  const read = readExactRecord(value, PAYLOAD_KEYS);
  if (!read.ok) return null;
  const raw = read.values;
  const built = validateSingleDocumentExportRequest(raw.request);
  if (!built.ok) return null;
  const options = parseSingleDocumentWebBookOptions(raw.options);
  if (!options) return null;
  const documentPath = raw.documentPath === null ? null : validatePathArg(raw.documentPath);
  const suggestedPath = raw.suggestedPath === null ? null : validatePathArg(raw.suggestedPath);
  if ((raw.documentPath !== null && !documentPath) || (raw.suggestedPath !== null && !suggestedPath)) return null;
  const { outputProfile, capacityWarningsAcknowledged } = raw;
  if (outputProfile !== "singleHtml" && outputProfile !== "package") return null;
  if (typeof capacityWarningsAcknowledged !== "boolean") return null;
  return {
    request: built.request, options, documentPath, suggestedPath, outputProfile, capacityWarningsAcknowledged,
  };
}
