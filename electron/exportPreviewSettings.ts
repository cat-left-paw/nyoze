/**
 * PUBLICATION-EXPORT-PV-1b: プレビューの設定の欄の値の扱い（main。純粋）。
 *
 * - 検査（`parseExportPreviewSelection`）: 設定の欄の値（`ExternalExportOptionsSelection`）を、知らない key を拒否する
 *   厳密な検査（`readExactRecord`）で読み、正規化の 1 つの関数（`normalizeExternalExportOptionsSelection`。`settings.json`
 *   の読み込みと main の sanitizer と同じ）を通して、正規化で値が変わらないときだけ受ける（黙って既定へ倒さない）。
 * - 当てる（`applySelectionToSource`）: 選択 → PDF の設定は、編集の窓の書き出しと同じ関数（`pdfExportSelection.ts`）で
 *   作り、書き出しと同じ `parseDocumentPublicationExportPayload`（中で `parsePdfExportOptions`）・
 *   `parseBookPdfExportOptions` で検査してから使う。合わなければ `null`（作り直さない）。
 * - 前段の数（扉・目次だけの文書のページ数）を使い回してよいか（`canReuseFrontPageCount`）: 扉・目次のページ数に
 *   影響しないと示せる項目だけが変わったとき。迷う項目は数え直す側に入れる（下の表の理由）。
 */
import {
  DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION,
  normalizeExternalExportOptionsSelection,
  type ExternalExportOptionsSelection,
} from "../src/settings/externalExportOptionsDefaults";
import { toBookPdfExportOptions, toDocumentPdfExportOptions } from "../src/ui/utils/pdfExportSelection";
import type { ExportPreviewSource } from "./exportPreviewDocuments";
import { parseBookPdfExportOptions } from "./pdfExportOptions";
import { parseDocumentPublicationExportPayload } from "./publicationExportOperation";
import { readExactRecord } from "./singleDocumentExportRequestValidation";

type SelectionKey = keyof ExternalExportOptionsSelection;

/** 設定の欄の値の key（過不足なく。正規化の既定と同じ並び）。 */
export const EXPORT_PREVIEW_SELECTION_KEYS = Object.keys(DEFAULT_EXTERNAL_EXPORT_OPTIONS_SELECTION) as SelectionKey[];

function sameValue(key: SelectionKey, a: ExternalExportOptionsSelection, b: ExternalExportOptionsSelection): boolean {
  if (key === "pdfComposition") {
    const left = a.pdfComposition;
    const right = b.pdfComposition;
    if (left === "default" || right === "default") return left === right;
    return left.columns === right.columns && left.charsPerLine === right.charsPerLine && left.linesPerColumn === right.linesPerColumn;
  }
  return Object.is(a[key], b[key]);
}

/** 2 つの選択の、値の違う key。 */
export function changedSelectionKeys(a: ExternalExportOptionsSelection, b: ExternalExportOptionsSelection): SelectionKey[] {
  return EXPORT_PREVIEW_SELECTION_KEYS.filter((key) => !sameValue(key, a, b));
}

/** 設定の欄の値を検査する。形が違う・正規化で値が変わるなら `null`。通った値は新しく作った object。 */
export function parseExportPreviewSelection(raw: unknown): ExternalExportOptionsSelection | null {
  const record = readExactRecord(raw, EXPORT_PREVIEW_SELECTION_KEYS);
  if (!record.ok) return null;
  const normalized = normalizeExternalExportOptionsSelection({ ...record.values });
  // 正規化で変わる値（範囲の外・知らない値・getter の組）は受けない。
  return changedSelectionKeys(normalized, record.values as ExternalExportOptionsSelection).length === 0 ? normalized : null;
}

/**
 * 前段の数を使い回してよい項目（扉・目次のページ数に影響しないと示せるもの）。
 *
 * - 柱・ノンブルの 5 つと体裁の 3 つ（大きさ・本文との間・柱の左右の位置。PV-2。同じく余白の箱の中だけ）: 版面のモデル（`resolvePagedLayout`）で、柱・ノンブルは収まるかの判定にだけ使い、版面・余白の
 *   大きさを変えない（扉・目次の行の並びは同じ）。柱・ノンブルはページの余白の箱で、本文の流れに入らない。
 * - PDF に使わない項目（Web Book の出力の形・EPUB の白紙のページ・LeME とでんでんの自動縦中横）: PDF の準備は読まない。
 * - 原稿の形の柱・ノンブルの 3 つ（PV-2b-1。ノンブルの位置・柱の位置・柱の中身）: 本の形では読まない。原稿の形では扉・目次の
 *   後に白紙を足さないので、前段を数えない（余白 狭めで文字の大きさが柱・ノンブルで変わっても、数えた値を使う所が無い）。
 *   印刷の形・行間・余白は、版面か白紙を変えるので数え直す側。
 * - 章の始まりのページの柱の 2 つ（PV-2b-5。本の形・原稿の形）: 余白の箱の中身（柱の文字列）だけが変わり、版面・余白の大きさ
 *   と本文の流れを変えない（扉・目次のページでは箱を消す）ので、扉・目次のページ数は変わらない。
 *
 * 数え直す側（迷うものを含む）: 判型・向き・組・文字とルビの大きさ・ぶら下げ・禁則・ルビの掛け方（行の切れ目）、
 * 文書情報・作品情報・章の情報・目次と目次の深さ・役割のラベル・簡易表紙と後ろの改ページ（扉・目次の中身）、
 * 改ページの 3 つと章の境界の改ページ（扉・目次だけの文書は本文を含まないが、包みの作り方を確かめていない）、
 * 奇数ページ起こし（章の前の白紙の扱いが扉・目次だけの文書に入るかを確かめていない）。
 */
export const FRONT_COUNT_REUSABLE_KEYS: ReadonlySet<SelectionKey> = new Set<SelectionKey>([
  "pdfPageNumbers",
  "pdfPageNumberPosition",
  "pdfRunningHeadPosition",
  "pdfRunningHeadEven",
  "pdfRunningHeadOdd",
  "pdfRunningHeadOnChapterStart",
  "pdfFurnitureSize",
  "pdfFurnitureGap",
  "pdfRunningHeadAlign",
  "pdfManuscriptPageNumberPosition",
  "pdfManuscriptRunningHeadPosition",
  "pdfManuscriptRunningHeadContent",
  "pdfManuscriptRunningHeadOnChapterStart",
  "webBookOutputProfile",
  "epubBlankPageMode",
  "epubBodyFont",
  "epubHeadingFont",
  "autoTcy",
  "tcyMinDigits",
  "tcyMaxDigits",
  "tcyNumbersOnly",
]);

/** 前回の前段の数を使ってよいか（変わった項目がすべて `FRONT_COUNT_REUSABLE_KEYS` のときだけ）。 */
export function canReuseFrontPageCount(previous: ExternalExportOptionsSelection, next: ExternalExportOptionsSelection): boolean {
  return changedSelectionKeys(previous, next).every((key) => FRONT_COUNT_REUSABLE_KEYS.has(key));
}

/**
 * 選択を、プレビューの元へ当てる（書き出しと同じ関数で PDF の設定を作り、書き出しと同じ関数で検査する）。
 * 合わなければ `null`。元の文書の写し・章・表示設定の写し・自動縦中横・書字方向は変えない。
 */
export function applySelectionToSource(
  source: ExportPreviewSource,
  selection: ExternalExportOptionsSelection,
): ExportPreviewSource | null {
  if (source.kind === "document") {
    const parsed = parseDocumentPublicationExportPayload({ ...source.payload, options: toDocumentPdfExportOptions(selection) });
    if (!parsed.ok || parsed.payload.format !== "pdf") return null;
    return { ...source, payload: parsed.payload, selection };
  }
  const { typography, writingMode } = source.options.pdf;
  const pdf = parseBookPdfExportOptions(toBookPdfExportOptions(selection, { typography, writingMode }));
  if (!pdf) return null;
  return {
    ...source,
    selection,
    options: { ...source.options, pdf, insertPageBreakBetweenChapters: selection.insertPageBreakBetweenChapters },
  };
}
