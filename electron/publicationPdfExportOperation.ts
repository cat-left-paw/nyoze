/**
 * PUBLICATION-EXPORT-S5b: PDF の書き出しの main の操作（単体の文書と Book）。設計 §5.4・§5.5・§9.3。
 *
 * 流れ（設計 §5.4）: 入力の検査（`publicationExportOperation.ts` の 1 つの関数・`parseBookExportIpcPayload`）→ job を
 * 始める（同時に 1 つ。`publicationExportJobs.ts`）→ 準備 `preparePublicationPdf`（速い）→ **保存の dialog**
 * （キャンセルなら組版しない）→ 組版 `renderPublicationPdf`（遅い）→ 上書きの前の backup → `atomicWriteFile`。
 *
 * - 失敗・キャンセルでは、出力のファイルを作らない・既存のファイルを変えない（書くのは最後の 1 回だけ）。
 * - 入力は「Markdown の文字列＋Book・章の情報＋設定」だけで、編集中のエディタの状態を読まない（単体の文書は S1 の
 *   要求、Book は disk の章）。`.nyoze/books.json`・frontmatter・`notes.json` は読むだけ。
 * - 進み具合は job が持ち主の窓へだけ送る。キャンセル・持ち主の窓が閉じたときは、job の `AbortSignal` で組版を止める。
 * - 書体の検査は情報（失敗にしない）。登録した書体のうち、この PC に無いと判定したもの（印刷用の窓の中で文字の幅を
 *   測る。S5b 追記 2）を添える。
 */
import path from "node:path";
import { buildBookExportSource, buildSingleDocumentExportSource, type ExportSource } from "../src/editor-core/export/exportSource";
import type { PdfRubyOverhang } from "../src/editor-core/export/pagedMediaCss";
import type { PagedFurniture } from "../src/editor-core/export/pagedFurniture";
import { pagedFurnitureStyleFromChoice } from "../src/editor-core/export/pagedFurnitureStyleChoice";
import { pagedPrintFormLayoutRequest, type PagedManuscriptFurniture } from "../src/editor-core/export/pagedManuscript";
import type { PagedFurnitureStyle, PagedLayoutFailure, PagedLayoutRequest } from "../src/editor-core/export/pagedLayout";
import type { PagedTwoColumnOptions } from "../src/editor-core/export/pagedTwoColumn";
import type { PrintInvalidCharacter } from "../src/editor-core/export/printDocument";
import type { PublicationPackageOptions } from "../src/editor-core/export/publicationPackage";
import type { PublicationTypesetting } from "../src/editor-core/export/publicationTypesetting";
import type { PublicationTypography } from "../src/editor-core/export/publicationTypography";
import type { WebBookAssetFailure } from "../src/editor-core/export/webBookAssetPlan";
import type { WebBookAutoTcySnapshot } from "../src/editor-core/export/webBookAutoTcySnapshot";
import type { LineBreakPolicy } from "../src/editor-core/types";
import { atomicWriteFile, classifySaveError, type SaveErrorKind } from "./atomicSave";
import {
  loadBookExportChaptersForProject,
  planLoadedBookExportChapters,
  type BookExportBookSelector,
  type BookExportChapterLoadFailure,
  type BookExportChapterLoadWarning,
} from "./bookExportChapterLoader";
import { createBookChapterAssetOriginResolver, resolveBoundedDocumentPath } from "./bookExportOperation";
import { resolveExportTypesetting } from "./epubExportOptions";
import type { BookPdfExportOptions, PdfExportOptions } from "./pdfExportOptions";
import { findAbsentCustomFontNames } from "./pdfFontProbe";
import type { PdfFontReport } from "./pdfPostprocess";
import type { PdfPrintJobRunner } from "./pdfPrintJob";
import type { ProjectIpcBoundary } from "./projectIpc";
import { resolveProjectRootWithFs } from "./projectStore";
import type { PublicationExportJob } from "./publicationExportJobs";
import type { DocumentPdfExportPayload, EpubInvalidCharacterReport } from "./publicationExportOperation";
import {
  resolveDocumentAssetContext,
  suggestPublicationFileName,
  toPublicationPackageOptions,
} from "./publicationExportShared";
import {
  preparePublicationPdf,
  renderPublicationPdf,
  type PublicationPdfWarning,
} from "./publicationPdfBuild";
import type { ResolveWebBookAssetOriginContext } from "./webBookAssetResolution";
import { currentUiMessage } from "../src/ui/i18n/currentUiText";

// ─── 結果 ────────────────────────────────────────────────────────────────────────

/** 書体の検査の結果に、登録した書体のうち PDF に使われなかった名前を添えたもの（情報。警告にしない）。 */
export type PdfFontSummary = {
  report: PdfFontReport;
  /**
   * 登録した書体（本文・見出し）のうち、この PC に無いと判定したもの（判定なしの名前は入れない）。PDF を検査できな
   * かったときは `null`。
   */
  absentCustomFontNames: readonly string[] | null;
};

/** 版面が紙に収まらないときの結果（版面のモデルの失敗から、組の値を除いたもの）。 */
export type PdfLayoutDoesNotFitResult = Omit<Extract<PagedLayoutFailure, { kind: "layout-does-not-fit" }>, "composition">;

/** 版面のモデルの失敗 → IPC の結果（型のある失敗。`internal-error` にしない）。 */
export function toPdfLayoutDoesNotFitResult(failure: Extract<PagedLayoutFailure, { kind: "layout-does-not-fit" }>): PdfLayoutDoesNotFitResult {
  return {
    kind: "layout-does-not-fit",
    reason: failure.reason,
    marginsMm: { ...failure.marginsMm },
    minimumMarginMm: failure.minimumMarginMm,
    furnitureMarginMm: failure.furnitureMarginMm ? { ...failure.furnitureMarginMm } : null,
    fontSizePt: failure.fontSizePt,
    // PV-2b-1: 原稿の形のときだけ（本の形の結果は今と同じ形）。
    ...(failure.printForm ? { printForm: failure.printForm } : {}),
  };
}

/** PDF の書き出しの結果（単体の文書と Book で共通の形）。 */
export type PdfExportIpcResult =
  | {
      kind: "saved";
      filePath: string;
      backupWarning?: string;
      /** 組んだページの数。 */
      pages: number;
      warnings: readonly PublicationPdfWarning[];
      fonts: PdfFontSummary;
      /** Book のとき、読めなかった章など（単体の文書は空）。 */
      chapterLoadWarnings: readonly BookExportChapterLoadWarning[];
    }
  /** `stage: 'dialog'` は保存の dialog の取り消し（組版していない）。`'job'` は書き出しの途中のキャンセル。 */
  | { kind: "canceled"; stage: "dialog" | "job" }
  /** ほかの PDF の書き出しが走っている（始めていない）。 */
  | { kind: "busy" }
  | { kind: "validation-failed"; errorMessage: string; validationReason?: string }
  | { kind: "write-failed"; errorKind: SaveErrorKind; errorMessage: string; backupWarning?: string }
  /** 画像を含む無題の文書・境界の外の文書（画像の基準が無い）。 */
  | { kind: "source-document-unavailable" }
  | { kind: "asset-error"; failures: readonly WebBookAssetFailure[]; chapterLoadWarnings: readonly BookExportChapterLoadWarning[] }
  | {
      kind: "missing-chapters";
      chapterLoadWarnings: readonly BookExportChapterLoadWarning[];
      /** Book の章の数（部分の書き出しをしないことを見せるため）。 */
      totalChapterCount: number;
    }
  /** XML 1.0 で使えない文字（EPUB と同じ形の報告）。 */
  | { kind: "invalid-characters"; characters: readonly EpubInvalidCharacterReport[] }
  /** ページを組めなかった（Vivliostyle の組版の失敗、ホストを読めない）。 */
  | { kind: "pagination-failed"; message: string; pages: number }
  /** ページを組む途中で進まなくなった。組めたページの数と、読み込めていない画像の数（読めなければ `null`）。 */
  | { kind: "pagination-stalled"; pages: number; pendingImages: number | null }
  /** 時間がかかりすぎた（全体の上限）。 */
  | { kind: "timeout"; pages: number }
  /** PDF にできなかった（`printToPDF` の失敗）。 */
  | { kind: "print-failed"; message: string; pages: number }
  /**
   * 版面が紙に収まらない（S6a-2a。余白のどれかが 8mm 未満、またはノンブルを置く地の余白が足りない）。設定の画面で
   * 止めているので普通は来ない（main の守り）。保存の dialog を出さず、ファイルを書かない。
   */
  | PdfLayoutDoesNotFitResult
  | { kind: "loader-failed"; failure: BookExportChapterLoadFailure }
  | { kind: "not-in-project" }
  | { kind: "internal-error" };

export type PdfExportDeps = {
  createBackupBeforeOverwrite: (filePath: string) => Promise<void>;
  showSaveDialog: (opts: Electron.SaveDialogOptions) => Promise<{ canceled: boolean; filePath?: string }>;
  /** 組版の job を走らせる口（アプリに 1 つ。`pdfPrintJob.ts`）。 */
  runner: PdfPrintJobRunner;
  /** 書き出しの job を始める（送ってきた窓を持ち主にする）。ほかの job があれば `null`。 */
  beginJob: () => PublicationExportJob | null;
  /** 既定は `atomicWriteFile`。 */
  writeFile?: (filePath: string, bytes: Uint8Array) => Promise<void>;
  /** S6b: PDF の `/Creator` に書くアプリの版（`app.getVersion()`）。 */
  appVersion?: string;
};

// ─── 部品 ────────────────────────────────────────────────────────────────────────

/** 題名から、保存の dialog の既定の名前を作る（EPUB の `suggestEpubFileName` と同じ規則で `.pdf`）。 */
export function suggestPdfFileName(title: string): string {
  return suggestPublicationFileName(title, "pdf");
}

function pdfSaveDialogOptions(defaultPath: string): Electron.SaveDialogOptions {
  return {
    defaultPath,
    filters: [
      { name: "PDF", extensions: ["pdf"] },
      { name: "All Files", extensions: ["*"] },
    ],
  };
}

/** 準備の失敗の文字を、EPUB と同じ形の報告にする。 */
export function toInvalidCharacterReports(characters: readonly PrintInvalidCharacter[]): EpubInvalidCharacterReport[] {
  return characters.map((character) => ({
    place: character.place,
    ...(character.chapterNumber !== undefined ? { chapterNumber: character.chapterNumber } : {}),
    sectionTitle: character.sectionTitle,
    label: character.label,
    context: character.context,
  }));
}

/** 登録した書体のうち、この PC に無いと判定した名前（`pdfFontProbe.ts`。今までの import 先のため、ここからも出す）。 */
export { findAbsentCustomFontNames };

type PdfExportInput = {
  source: ExportSource;
  options: PublicationPackageOptions;
  /** 版面の要求（S6a-2a。設定の値。置き方・行間の決め方は既定）。 */
  layout: PagedLayoutRequest;
  pageNumbers: boolean;
  /** S6a-2b: ノンブルの位置・柱・奇数ページ起こし（設定の値）。 */
  furniture: PagedFurniture;
  /** PV-2: 柱・ノンブルの体裁（設定の 3 つの選択肢から作った値）。 */
  furnitureStyle: PagedFurnitureStyle;
  /** PV-2b-1: 原稿の形の柱・ノンブル（版面の要求が原稿の形のときだけ効く）。 */
  manuscriptFurniture: PagedManuscriptFurniture;
  typography: PublicationTypography;
  typesetting: PublicationTypesetting;
  rubyOverhang: PdfRubyOverhang;
  /** LAYOUT1: 2 段組のときだけ効く設定（章の題の置き方・見出しの前の区切り）。 */
  twoColumn: PagedTwoColumnOptions;
  resolveAssetOrigin: ResolveWebBookAssetOriginContext;
  /** 保存の dialog の既定（フォルダつき、または名前だけ）。 */
  defaultPath: string;
};

/** 準備・組版の失敗（保存しなかった）。Book の章の警告・章の数は、呼び出し側が足す。 */
type PdfBuildFailure =
  | { kind: "missing-chapters" }
  | { kind: "asset-error"; failures: readonly WebBookAssetFailure[] }
  | Exclude<PdfExportIpcResult, { kind: "saved" } | { kind: "asset-error" } | { kind: "missing-chapters" }>;

type PdfBuildOutcome =
  | { kind: "saved"; filePath: string; backupWarning?: string; pages: number; warnings: readonly PublicationPdfWarning[]; fonts: PdfFontSummary }
  | PdfBuildFailure;

/**
 * job を始める → 準備（失敗なら dialog を出さない）→ 保存の dialog（取り消しなら組版しない）→ 組版 → backup →
 * atomic な書き込み。どの終わり方でも job を終える。
 */
export async function buildAndSavePdf(deps: PdfExportDeps, input: PdfExportInput): Promise<PdfBuildOutcome> {
  const job = deps.beginJob();
  if (!job) return { kind: "busy" };
  try {
    job.report("reading");
    const prepared = await preparePublicationPdf({
      source: input.source,
      options: input.options,
      layout: input.layout,
      pageNumbers: input.pageNumbers,
      furniture: input.furniture,
      furnitureStyle: input.furnitureStyle,
      manuscriptFurniture: input.manuscriptFurniture,
      typography: input.typography,
      typesetting: input.typesetting,
      rubyOverhang: input.rubyOverhang,
      twoColumn: input.twoColumn,
      resolveAssetOrigin: input.resolveAssetOrigin,
    });
    if (job.signal.aborted) return { kind: "canceled", stage: "job" };
    switch (prepared.kind) {
      case "ok":
        break;
      case "missing-chapters":
        return { kind: "missing-chapters" };
      case "asset-validation-failed":
        return { kind: "asset-error", failures: prepared.failures };
      case "invalid-characters":
        return { kind: "invalid-characters", characters: toInvalidCharacterReports(prepared.characters) };
      case "layout-does-not-fit":
        // 設定の画面で止めているが、main でも守る（保存の dialog を出さず、書かない。`internal-error` にしない）。
        return toPdfLayoutDoesNotFitResult(prepared);
      case "internal-error":
        return { kind: "internal-error" };
    }

    // 保存の dialog は、軽い準備の後・重い組版の前（設計 §5.4）。取り消したら組版しない。
    const dialogResult = await deps.showSaveDialog(pdfSaveDialogOptions(input.defaultPath));
    if (dialogResult.canceled || !dialogResult.filePath) return { kind: "canceled", stage: "dialog" };
    if (job.signal.aborted) return { kind: "canceled", stage: "job" };

    job.report("paginating", 0);
    const rendered = await renderPublicationPdf(prepared.prepared, {
      appVersion: deps.appVersion,
      runner: deps.runner,
      signal: job.signal,
      onProgress: (progress) => {
        if (progress.stage === "paginating") job.report("paginating", progress.pages);
        else job.report("printing");
      },
    });
    switch (rendered.kind) {
      case "ok":
        break;
      case "busy":
        return { kind: "busy" };
      case "canceled":
        return { kind: "canceled", stage: "job" };
      case "pagination-failed":
        return { kind: "pagination-failed", message: rendered.message, pages: rendered.pages };
      case "pagination-stalled":
        return { kind: "pagination-stalled", pages: rendered.pages, pendingImages: rendered.pendingImages };
      case "timeout":
        return { kind: "timeout", pages: rendered.pages };
      case "print-failed":
        return { kind: "print-failed", message: rendered.message, pages: rendered.pages };
      case "internal-error":
        return { kind: "internal-error" };
    }
    // 組み終えた後にキャンセルされたら、書かない（書き込みは最後の 1 回だけ）。
    if (job.signal.aborted) return { kind: "canceled", stage: "job" };

    let backupWarning: string | undefined;
    try {
      await deps.createBackupBeforeOverwrite(dialogResult.filePath);
    } catch (error) {
      backupWarning = `pre-save backup failed: ${error instanceof Error ? error.message : String(error)}`;
      console.warn("[Nyoze]", backupWarning);
    }
    try {
      await (deps.writeFile ?? atomicWriteFile)(dialogResult.filePath, rendered.bytes);
    } catch (error) {
      const { errorKind, errorMessage } = classifySaveError(error);
      return { kind: "write-failed", errorKind, errorMessage, backupWarning };
    }
    return {
      kind: "saved",
      filePath: dialogResult.filePath,
      backupWarning,
      pages: rendered.pages,
      warnings: rendered.warnings,
      fonts: {
        report: rendered.fontReport,
        absentCustomFontNames: findAbsentCustomFontNames(rendered.fontReport, prepared.prepared.customFontNames, rendered.fontProbe),
      },
    };
  } catch (error) {
    console.warn("[Nyoze] PDF export failed unexpectedly:", error instanceof Error ? error.message : String(error));
    return { kind: "internal-error" };
  } finally {
    job.end();
  }
}

/** PDF の設定を、準備の入力（版面・柱とノンブル・組版・出力の層の設定）へ分ける。PV-1a のプレビューも同じ関数を使う。 */
export function pdfSettings(options: PdfExportOptions) {
  const {
    paperSize, orientation, composition, fontSize, rubySize, pageNumbers, rubyOverhang, hangingPunctuation, lineBreak,
    pageNumberPosition, runningHeadPosition, runningHeadEven, runningHeadOdd, oddPageStart, runningHeadOnChapterStart,
    twoColumnChapterTitle, twoColumnHeadingBreak, furnitureSize, furnitureGap, runningHeadAlign,
    printForm, manuscriptLineSpacing, manuscriptMargins,
    manuscriptPageNumberPosition, manuscriptRunningHeadPosition, manuscriptRunningHeadContent, manuscriptRunningHeadOnChapterStart, ...html
  } = options;
  // 版面の要求。置き方・行間の決め方は渡さない（既定の B・`standard`。設計 §15 の第 28 版）。PV-2b-1: 印刷の形が原稿の形なら、
  // 印刷の形・行間・余白を足す（設定 → 要求の写しは `pagedPrintFormLayoutRequest` の 1 つ。本の形は今の要求と同じ）。
  const layout: PagedLayoutRequest = pagedPrintFormLayoutRequest(
    { paperSize, orientation, composition, fontSize, rubySize },
    printForm,
    { lineSpacing: manuscriptLineSpacing, margins: manuscriptMargins },
  );
  // PV-2b-1: 原稿の形の柱・ノンブル（版面が原稿の形のときだけ効く。本の形の 5 項目とは別の値）。
  const manuscriptFurniture: PagedManuscriptFurniture = {
    pageNumberPosition: manuscriptPageNumberPosition,
    runningHeadPosition: manuscriptRunningHeadPosition,
    runningHeadContent: manuscriptRunningHeadContent,
    runningHeadOnChapterStart: manuscriptRunningHeadOnChapterStart,
  };
  // 柱・ノンブルの位置・奇数ページ起こし・章の始まりのページの柱（S6a-2b・PV-2b-5。検査は `parsePdfExportOptions` が済ませた）。
  const furniture: PagedFurniture = { pageNumberPosition, runningHeadPosition, runningHeadEven, runningHeadOdd, oddPageStart, runningHeadOnChapterStart };
  // LAYOUT1: 2 段組のときだけ効く 2 つの設定（1 段組の間は紙面を変えない。判断は紙面の CSS・XHTML を作る側）。
  const twoColumn: PagedTwoColumnOptions = { chapterTitle: twoColumnChapterTitle, headingBreak: twoColumnHeadingBreak };
  // PV-2: 柱・ノンブルの体裁（大きさ・本文との間・柱の左右の位置）。選択肢 → 体裁の写しは 1 つの関数。書き出しとプレビューが
  // 同じ値を `preparePublicationPdf` へ渡す。
  const furnitureStyle = pagedFurnitureStyleFromChoice({ size: furnitureSize, gap: furnitureGap, align: runningHeadAlign });
  return {
    layout, pageNumbers, furniture, manuscriptFurniture, furnitureStyle, rubyOverhang, twoColumn,
    typesetting: resolveExportTypesetting({ hangingPunctuation, lineBreak }), html,
  };
}

// ─── 単体の文書 ────────────────────────────────────────────────────────────────

/** 単体の文書を PDF で書き出す（検査済みの要求）。 */
export async function runDocumentPdfExportOperation(
  deps: PdfExportDeps,
  boundary: ProjectIpcBoundary,
  payload: DocumentPdfExportPayload,
): Promise<PdfExportIpcResult> {
  // 画像の解決の境界は、EPUB・今の Web Book の単体の書き出しと同じ。
  const assets = resolveDocumentAssetContext(boundary, payload.documentPath);
  const fileName = suggestPdfFileName(payload.request.title);
  const settings = pdfSettings(payload.options);
  const outcome = await buildAndSavePdf(deps, {
    source: buildSingleDocumentExportSource(payload.request),
    options: toPublicationPackageOptions(settings.html, payload.autoTcySnapshot),
    layout: settings.layout,
    pageNumbers: settings.pageNumbers,
    furniture: settings.furniture,
    furnitureStyle: settings.furnitureStyle,
    manuscriptFurniture: settings.manuscriptFurniture,
    typography: payload.typography,
    typesetting: settings.typesetting,
    rubyOverhang: settings.rubyOverhang,
    twoColumn: settings.twoColumn,
    resolveAssetOrigin: assets.resolveAssetOrigin,
    defaultPath: assets.realPath ? path.join(path.dirname(assets.realPath), fileName) : fileName,
  });
  switch (outcome.kind) {
    case "saved":
      return { ...outcome, chapterLoadWarnings: [] };
    case "asset-error":
      // 無題の文書・境界の外の文書では、画像の基準が無い（EPUB・今の Web Book と同じ種類の失敗）。
      return assets.sourceDocumentUnavailable()
        ? { kind: "source-document-unavailable" }
        : { kind: "asset-error", failures: outcome.failures, chapterLoadWarnings: [] };
    case "missing-chapters":
      // 単体の文書は章が 1 つで、欠けることは無い（起きるはずのない不整合）。
      return { kind: "internal-error" };
    default:
      return outcome;
  }
}

// ─── Book ────────────────────────────────────────────────────────────────────────

export type BookPdfExportRequest = {
  selector: BookExportBookSelector;
  options: {
    pdf: BookPdfExportOptions;
    autoTcySnapshot: WebBookAutoTcySnapshot;
    boundary?: PublicationPackageOptions["boundary"];
    /** 章の frontmatter で改行の方式が決まらないときの方式（アプリの既定。必須。EPUB と同じ。D16）。 */
    lineBreakPolicy: LineBreakPolicy;
  };
};

/**
 * Book を PDF で書き出す。章は disk から読む（今の Book の書き出しと同じ loader。未保存の内容は扱わない）。
 * projectRoot は renderer から受け取らず、今の文書のパスから main が解決する。
 */
export async function runBookPdfExportOperation(
  deps: PdfExportDeps,
  boundary: ProjectIpcBoundary,
  rawFilePath: unknown,
  request: BookPdfExportRequest,
): Promise<PdfExportIpcResult> {
  const realPath = resolveBoundedDocumentPath(boundary, rawFilePath);
  if (!realPath) return { kind: "validation-failed", errorMessage: currentUiMessage("exportError.invalidSourcePath") };
  const project = resolveProjectRootWithFs(realPath, boundary.getWorkspaceRoot());
  if (!project) return { kind: "not-in-project" };

  // 章の frontmatter を、改行の方式と Markdown options を決めるためだけに読む（EPUB と同じ。設計 §2.7）。
  const loaded = await loadBookExportChaptersForProject(project.projectRoot, request.selector, { keepFrontmatter: true });
  if (loaded.kind !== "ok") return { kind: "loader-failed", failure: loaded };

  const { writingMode, typography, ...pdfOptions } = request.options.pdf;
  const settings = pdfSettings(pdfOptions);
  const source = buildBookExportSource({
    book: loaded.book,
    chapters: loaded.chapters,
    // 本（books.json v3）に書字方向が決めてあれば、そちらを使う（EPUB・Book のページビューアと同じ規則）。
    writingMode: loaded.book.writingMode ?? writingMode,
    fallbackLineBreakPolicy: request.options.lineBreakPolicy,
    enableRuby: true,
  });

  const outcome = await buildAndSavePdf(deps, {
    source,
    options: toPublicationPackageOptions(settings.html, request.options.autoTcySnapshot, request.options.boundary),
    layout: settings.layout,
    pageNumbers: settings.pageNumbers,
    furniture: settings.furniture,
    furnitureStyle: settings.furnitureStyle,
    manuscriptFurniture: settings.manuscriptFurniture,
    typography,
    typesetting: settings.typesetting,
    rubyOverhang: settings.rubyOverhang,
    twoColumn: settings.twoColumn,
    resolveAssetOrigin: createBookChapterAssetOriginResolver(project.projectRoot, loaded.chapters),
    defaultPath: path.join(path.dirname(realPath), suggestPdfFileName(loaded.book.name)),
  });
  switch (outcome.kind) {
    case "saved":
      return { ...outcome, chapterLoadWarnings: loaded.warnings };
    case "asset-error":
      return { kind: "asset-error", failures: outcome.failures, chapterLoadWarnings: loaded.warnings };
    case "missing-chapters":
      return {
        kind: "missing-chapters",
        chapterLoadWarnings: loaded.warnings,
        totalChapterCount: planLoadedBookExportChapters(loaded).length,
      };
    default:
      return outcome;
  }
}
