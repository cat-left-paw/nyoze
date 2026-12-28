/**
 * PUBLICATION-EXPORT-S5a: PDF の組み立てを試験から呼ぶ入口（**試験専用**）。
 *
 * S5a は、PDF をどの入口にもつながない（メニュー・IPC・設定の画面は S5b）。E2E と、見本の PDF を作る手動の道具は、
 * `MAIN_E2E_ENABLED`（`NYOZE_E2E` かつ非 packaged）のときだけ main の `globalThis` に置くこの入口を、Playwright の
 * `electronApp.evaluate` から呼ぶ。製品の IPC・preload・`window.__NYOZE_E2E__` には載せない。
 *
 * 試験が作った `ExportSource` と設定を受け、準備（`preparePublicationPdf`）と組版（`renderPublicationPdf`）を行い、
 * 試験が渡した一時の場所へ PDF を書いて、結果を返す。
 */
import fs from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";
import type { ExportSource } from "../src/editor-core/export/exportSource";
import { parsePagedFurniture, type PagedFurniture } from "../src/editor-core/export/pagedFurniture";
import { parsePagedManuscriptFurniture, type PagedManuscriptFurniture } from "../src/editor-core/export/pagedManuscript";
import type { PagedFurnitureCssSamples } from "../src/editor-core/export/pagedFurnitureCss";
import type { PdfRubyOverhang } from "../src/editor-core/export/pagedMediaCss";
import {
  defaultPagedLayoutRequest,
  parsePagedFurnitureStyle,
  parsePagedLayoutRequest,
  resolveDefaultPagedLayout,
  type PagedFurnitureStyle,
  type PagedLayout,
  type PagedLayoutRequest,
  type PagedPaperSize,
} from "../src/editor-core/export/pagedLayout";
import {
  isPagedTwoColumnChapterTitle,
  isPagedTwoColumnHeadingBreak,
  type PagedTwoColumnOptions,
} from "../src/editor-core/export/pagedTwoColumn";
import type { PublicationPackageOptions } from "../src/editor-core/export/publicationPackage";
import type { PublicationTypesetting } from "../src/editor-core/export/publicationTypesetting";
import type { PublicationTypography } from "../src/editor-core/export/publicationTypography";
import { BUILTIN_BLOCK_STYLE_DEFINITIONS } from "../src/editor-core/style/blockStyleDefinitions";
import { summarizePdfFontProbe, type PdfFontProbeSummary } from "./pdfFontProbe";
import { inspectPdfFonts, type PdfFontReport } from "./pdfPostprocess";
import type { PdfPrintJobRunner } from "./pdfPrintJob";
import { PDF_PRINT_DOCUMENT_PREFIX, type PdfPrintEnvironment } from "./pdfPrintWindow";
import {
  preparePublicationPdf,
  renderPublicationPdf,
  type PublicationPdfFontStepTiming,
  type PublicationPdfPrepareResult,
  type PublicationPdfRenderResult,
  type PublicationPdfWarning,
} from "./publicationPdfBuild";
import type { ResolveWebBookAssetOriginContext } from "./webBookAssetResolution";

/** `globalThis` に置く名前。 */
export const PDF_PRINT_E2E_ENTRY_NAME = "__nyozePdfPrintE2e";

/** 画像の解決の文脈（関数は `evaluate` で渡せないので、値で受けて組み立てる）。 */
export type PdfPrintE2eAssets =
  | { kind: "none" }
  | { kind: "document"; baseDir: string; allowedRoot: string; originLabel: string }
  | { kind: "book"; allowedRoot: string; chapters: readonly { baseDir: string; originLabel: string }[] };

export type PdfPrintE2eRequest = {
  source: ExportSource;
  html?: PublicationPackageOptions["html"];
  boundary?: PublicationPackageOptions["boundary"];
  autoTcy?: PublicationPackageOptions["autoTcy"];
  /** 判型（`layout` を省いたとき、この判型の既定の版面）。 */
  paperSize: PagedPaperSize;
  /**
   * S6a-1: 版面の要求（用紙の向き・組・文字の大きさ・ルビの大きさ・置き方・行間）。省くと `paperSize` の既定。
   * 渡したら、`parsePagedLayoutRequest` の検査を通す（通らなければ準備の `internal-error`）。PV-2b-1 から、印刷の形
   * （`printForm`）と原稿の形の行間・余白（`manuscriptLineSpacing`・`manuscriptMargins`）も、同じ検査で受ける（組み合わせの
   * 規則も同じ）。原稿の形では、紙面の CSS・扉の後の白紙・後処理も原稿の形になる（製品と同じ）。
   */
  layout?: PagedLayoutRequest;
  pageNumbers: boolean;
  /**
   * S6a-2b: ノンブルの位置・柱・奇数ページ起こし。省くと既定。渡したら `parsePagedFurniture` の検査を通す（通らなければ
   * 準備の `internal-error`）。
   */
  furniture?: PagedFurniture;
  /** S6a-2b: 見本のためだけ（章の始まりのページの柱、縦書きの天の柱の字の向き）。 */
  furnitureSamples?: PagedFurnitureCssSamples;
  /**
   * S6a-2b 追記 1: 柱・ノンブルの体裁（見本の道具・試験だけ）。省くと既定。渡したら `parsePagedFurnitureStyle` の検査を
   * 通す（通らなければ準備の `internal-error`）。
   */
  furnitureStyle?: PagedFurnitureStyle;
  /**
   * PV-2b-1: 原稿の形の柱・ノンブル。省くと既定（地の中央・柱なし）。渡したら `parsePagedManuscriptFurniture` の検査を通す
   * （通らなければ準備の `internal-error`）。版面が原稿の形のときだけ効く。
   */
  manuscriptFurniture?: PagedManuscriptFurniture;
  typography?: PublicationTypography;
  /** 書き出しの組版の設定（ぶら下げ・禁則の強さ）。省くと既定。 */
  typesetting?: PublicationTypesetting;
  /** ルビの掛け方（PDF だけ）。省くと既定。 */
  rubyOverhang?: PdfRubyOverhang;
  /**
   * LAYOUT1: 2 段組のときだけ効く設定（章の題の置き方・見出しの前の区切り）。省くと既定。渡したら製品と同じ検査の関数を
   * 通す（通らなければ準備の `internal-error`）。
   */
  twoColumn?: PagedTwoColumnOptions;
  assets: PdfPrintE2eAssets;
  /** PDF を書く場所（試験の一時のフォルダ）。 */
  outputPath: string;
  /** 準備の文書（`book.xhtml`・CSS）も、この場所へ書く（確認用。省くと書かない）。 */
  documentOutputDir?: string;
  /** 組んだページの数がこの数に達したら、キャンセルする。`0` は、組版を始める前にキャンセルする。 */
  cancelAtPages?: number;
  /** main を塞ぐ時間を測る（準備・組版と PDF の受け取り・書体の検査を、間を空けて別々に測る）。 */
  measure?: boolean;
  /** S6b: PDF の `/Creator` に書くアプリの版（試験が `app.getVersion()` を渡す）。 */
  appVersion?: string;
};

/**
 * 安全の境界の試験のための、生の文書（準備を通さずに、そのまま印刷用の窓へ渡す）。製品の経路は、こういう文書を
 * 作らない（外の URL・ほかの job の URL・スクリプトは、出力パッケージに入らない）。境界が効くことを確かめるために使う。
 */
export type PdfPrintE2eRawRequest = {
  /** `doc/` の下のファイル（path → 文字列）。`book.xhtml` を含むこと。 */
  rawFiles: Record<string, { text: string; contentType: string }>;
  outputPath: string;
  /**
   * S5b 追記 3: 登録した書体の名前として扱う名前（書体の判定の段を、試験が作った文書の上で本物の印刷用の窓で走らせる）。
   * 生の文書では、PDF に出てよい書体の名前の並びを空にするので、PDF の中の書体はすべて判定の相手になる。
   */
  customFontNames?: readonly string[];
  /** S6b: PDF の `/Creator` に書くアプリの版。 */
  appVersion?: string;
};

export type PdfPrintE2eTiming = {
  prepareMs: number;
  /** 準備の各段の同期の時間（ms）。 */
  preparePhases: Record<string, number>;
  /** 組版と PDF 化の全体（窓を開く〜PDF の bytes を受け取る。書体の検査を除く）。 */
  renderMs: number;
  /** そのうち、窓を開いてからページを組み終える（画像の準備を含む）まで。組み終える前に終わったら 0。 */
  paginateMs: number;
  /** そのうち、PDF にして bytes を受け取るまで。 */
  printMs: number;
  inspectMs: number;
  /** `monitorEventLoopDelay` の最長（ms）。`measure` のときだけ。 */
  eventLoopMaxMs: { prepare: number; render: number; inspect: number } | null;
  /** TOUNICODE1: PDF にした後の段と、ToUnicode の書き換えの時間・量。 */
  fontStep: PublicationPdfFontStepTiming | null;
};

export type PdfPrintE2eRenderSummary = Omit<Extract<PublicationPdfRenderResult, { kind: "ok" }>, "bytes" | "fontProbe"> & {
  fontProbe: PdfFontProbeSummary | null;
};

export type PdfPrintE2eResult = {
  /** 準備の結果。成功のときは、警告と、計算した版面（S6a-1）。 */
  prepare: Exclude<PublicationPdfPrepareResult, { kind: "ok" }> | { kind: "ok"; warnings: readonly PublicationPdfWarning[]; layout: PagedLayout };
  /**
   * 組版の結果（PDF の bytes は返さない。`outputPath` に書く）。準備が失敗したら `null`。書体の判定（S5b 追記 3）は、
   * 解決の方法を含めて、Map を使わない形にして返す。
   */
  render: (PdfPrintE2eRenderSummary | Exclude<PublicationPdfRenderResult, { kind: "ok" }>) | null;
  /** `outputPath` に PDF を書いたか。 */
  written: boolean;
  byteLength: number;
  /** job の後に残っている印刷用の窓・job の数（どちらも 0 のはず）。 */
  printWindowsAfter: number;
  jobsAfter: number;
  timing: PdfPrintE2eTiming;
};

export type PdfPrintE2eEntry = {
  /** 始めて、終わるまで待つ。 */
  run: (request: PdfPrintE2eRequest) => Promise<PdfPrintE2eResult>;
  /** 生の文書を、準備を通さずに組む（安全の境界の試験）。 */
  runRaw: (request: PdfPrintE2eRawRequest) => Promise<PdfPrintE2eResult["render"]>;
  /** 始めるだけ（結果は `wait` で受ける）。 */
  start: (request: PdfPrintE2eRequest) => void;
  /** `start` した job をキャンセルする。 */
  cancel: () => void;
  wait: () => Promise<PdfPrintE2eResult | null>;
  state: () => { printWindows: number; jobs: number; busy: boolean };
};

function buildAssetResolver(assets: PdfPrintE2eAssets): ResolveWebBookAssetOriginContext {
  return (origin) => {
    if (assets.kind === "document") {
      return origin.kind === "active-document"
        ? { baseDir: assets.baseDir, allowedRoot: assets.allowedRoot, originLabel: assets.originLabel }
        : null;
    }
    if (assets.kind === "book") {
      if (origin.kind !== "book-chapter") return null;
      const chapter = assets.chapters[Number(origin.chapterId)];
      return chapter ? { baseDir: chapter.baseDir, allowedRoot: assets.allowedRoot, originLabel: chapter.originLabel } : null;
    }
    return null;
  };
}

/** LAYOUT1: 2 段組の設定の検査（製品と同じ関数。形が違えば `null`）。 */
function parseTwoColumn(raw: unknown): PagedTwoColumnOptions | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { chapterTitle, headingBreak, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return null;
  return isPagedTwoColumnChapterTitle(chapterTitle) && isPagedTwoColumnHeadingBreak(headingBreak) ? { chapterTitle, headingBreak } : null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 最初の tick は測れないので、有効にしてから少し待つ。 */
const HISTOGRAM_SETTLE_MS = 30;

type Measured<T> = { value: T; maxMs: number; startedAt: number; endedAt: number };

/** `run` の間の event loop の最長の遅れを測る。`startedAt`・`endedAt` は `run` そのものの前後（待ちを含まない）。 */
async function measureEventLoop<T>(enabled: boolean, run: () => Promise<T>): Promise<Measured<T>> {
  if (!enabled) {
    const startedAt = performance.now();
    const value = await run();
    return { value, maxMs: 0, startedAt, endedAt: performance.now() };
  }
  const histogram = monitorEventLoopDelay({ resolution: 5 });
  histogram.enable();
  await delay(HISTOGRAM_SETTLE_MS);
  try {
    const startedAt = performance.now();
    const value = await run();
    const endedAt = performance.now();
    await delay(HISTOGRAM_SETTLE_MS);
    return { value, maxMs: histogram.max / 1e6, startedAt, endedAt };
  } finally {
    histogram.disable();
  }
}

export type PdfPrintE2eEntryDeps = {
  environment: PdfPrintEnvironment;
  runner: PdfPrintJobRunner;
};

function createEntry(deps: PdfPrintE2eEntryDeps): PdfPrintE2eEntry {
  let current: { controller: AbortController; promise: Promise<PdfPrintE2eResult> } | null = null;

  const execute = async (request: PdfPrintE2eRequest, controller: AbortController): Promise<PdfPrintE2eResult> => {
    const measure = request.measure === true;
    const preparePhases: Record<string, number> = {};
    const layout = request.layout === undefined ? defaultPagedLayoutRequest(request.paperSize) : parsePagedLayoutRequest(request.layout);
    const furniture = request.furniture === undefined ? undefined : parsePagedFurniture(request.furniture);
    const furnitureStyle = request.furnitureStyle === undefined ? undefined : parsePagedFurnitureStyle(request.furnitureStyle);
    const twoColumn = request.twoColumn === undefined ? undefined : parseTwoColumn(request.twoColumn);
    const manuscriptFurniture = request.manuscriptFurniture === undefined ? undefined : parsePagedManuscriptFurniture(request.manuscriptFurniture);
    const prepared = await measureEventLoop(measure, async () => layout === null || furniture === null || furnitureStyle === null || twoColumn === null || manuscriptFurniture === null ? { kind: "internal-error" as const } : preparePublicationPdf({
      source: request.source,
      options: {
        blockStyles: BUILTIN_BLOCK_STYLE_DEFINITIONS,
        html: request.html,
        boundary: request.boundary,
        autoTcy: request.autoTcy,
      },
      layout,
      pageNumbers: request.pageNumbers,
      furniture,
      furnitureSamples: request.furnitureSamples,
      furnitureStyle,
      ...(manuscriptFurniture ? { manuscriptFurniture } : {}),
      typography: request.typography,
      typesetting: request.typesetting,
      rubyOverhang: request.rubyOverhang,
      ...(twoColumn ? { twoColumn } : {}),
      resolveAssetOrigin: buildAssetResolver(request.assets),
      onPhase: (phase, elapsedMs) => {
        preparePhases[phase] = (preparePhases[phase] ?? 0) + elapsedMs;
      },
    }));
    const prepareMs = prepared.endedAt - prepared.startedAt;
    const timing: PdfPrintE2eTiming = {
      prepareMs, preparePhases, renderMs: 0, paginateMs: 0, printMs: 0, inspectMs: 0,
      eventLoopMaxMs: measure ? { prepare: prepared.maxMs, render: 0, inspect: 0 } : null,
      fontStep: null,
    };
    const after = (): Pick<PdfPrintE2eResult, "printWindowsAfter" | "jobsAfter"> => ({
      printWindowsAfter: deps.environment.countPrintWindows(),
      jobsAfter: deps.environment.countJobs(),
    });
    if (prepared.value.kind !== "ok") {
      return { prepare: prepared.value, render: null, written: false, byteLength: 0, ...after(), timing };
    }
    const preparedPdf = prepared.value.prepared;
    if (request.documentOutputDir) {
      for (const [filePath, file] of preparedPdf.files) {
        const target = request.documentOutputDir + "/" + filePath;
        await fs.promises.mkdir(target.slice(0, target.lastIndexOf("/")), { recursive: true });
        await fs.promises.writeFile(target, file.bytes);
      }
    }
    if (request.cancelAtPages === 0) controller.abort();

    let inspectMs = 0;
    let printingAt: number | null = null;
    const rendered = await measureEventLoop(measure, () => renderPublicationPdf(preparedPdf, {
      runner: deps.runner,
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.stage === "printing" && printingAt === null) printingAt = performance.now();
        if (request.cancelAtPages !== undefined && progress.stage === "paginating" &&
            progress.pages >= request.cancelAtPages) {
          controller.abort();
        }
      },
      onInspect: (elapsedMs) => {
        inspectMs = elapsedMs;
      },
      onFontStep: (fontStep) => {
        timing.fontStep = fontStep;
      },
      appVersion: request.appVersion,
    }));
    timing.renderMs = rendered.endedAt - rendered.startedAt - inspectMs;
    timing.inspectMs = inspectMs;
    if (printingAt !== null) {
      timing.paginateMs = printingAt - rendered.startedAt;
      timing.printMs = rendered.endedAt - printingAt - inspectMs;
    }
    if (timing.eventLoopMaxMs) timing.eventLoopMaxMs.render = rendered.maxMs;

    const prepare = { kind: "ok" as const, warnings: preparedPdf.warnings, layout: preparedPdf.layout };
    const result = rendered.value;
    if (result.kind !== "ok") {
      return { prepare, render: result, written: false, byteLength: 0, ...after(), timing };
    }
    await fs.promises.writeFile(request.outputPath, result.bytes);
    if (measure && timing.eventLoopMaxMs) {
      // 書体の検査だけを、もう一度、間を空けて測る（組版の中の検査と同じ関数・同じ入力）。
      const inspected = await measureEventLoop<PdfFontReport>(true, () =>
        inspectPdfFonts(result.bytes, preparedPdf.fontExpectation));
      timing.eventLoopMaxMs.inspect = inspected.maxMs;
    }
    const { bytes, fontProbe, ...summary } = result;
    return {
      prepare,
      render: { ...summary, fontProbe: summarizePdfFontProbe(fontProbe) },
      written: true,
      byteLength: bytes.byteLength,
      ...after(),
      timing,
    };
  };

  const start = (request: PdfPrintE2eRequest): Promise<PdfPrintE2eResult> => {
    const controller = new AbortController();
    const promise = execute(request, controller);
    current = { controller, promise };
    return promise;
  };

  const runRaw = async (request: PdfPrintE2eRawRequest): Promise<PdfPrintE2eResult["render"]> => {
    const files = new Map(Object.entries(request.rawFiles).map(([filePath, file]) =>
      [PDF_PRINT_DOCUMENT_PREFIX + filePath, { bytes: Buffer.from(file.text, "utf8"), contentType: file.contentType }] as const));
    const result = await renderPublicationPdf({
      files,
      warnings: [],
      fontExpectation: { expectedFamilies: [], unusedFontNames: [] },
      writingMode: "horizontal-tb",
      layout: resolveDefaultPagedLayout("A5", "horizontal-tb"),
      customFontNames: request.customFontNames ?? [],
      metadata: { title: "raw", authors: [], language: "ja" },
      toc: [],
    }, { runner: deps.runner, appVersion: request.appVersion });
    if (result.kind !== "ok") return result;
    await fs.promises.writeFile(request.outputPath, result.bytes);
    const { bytes: _bytes, fontProbe, ...summary } = result;
    void _bytes;
    return { ...summary, fontProbe: summarizePdfFontProbe(fontProbe) };
  };

  return {
    // `run` は、`start` した job（`cancel`・`wait` の相手）を置き換えない。
    run: (request) => execute(request, new AbortController()),
    runRaw,
    start: (request) => {
      void start(request).catch(() => undefined);
    },
    cancel: () => current?.controller.abort(),
    wait: async () => (current ? current.promise : null),
    state: () => ({
      printWindows: deps.environment.countPrintWindows(),
      jobs: deps.environment.countJobs(),
      busy: deps.runner.isBusy(),
    }),
  };
}

/**
 * 試験用の入口を `globalThis` に置く。**呼ぶのは `MAIN_E2E_ENABLED` のときだけ**（`electron/main.ts` の 1 か所。
 * `tests/publication-export-s5a-wiring.test.ts` が固定する）。
 */
export function installPdfPrintE2eEntry(deps: PdfPrintE2eEntryDeps): void {
  (globalThis as Record<string, unknown>)[PDF_PRINT_E2E_ENTRY_NAME] = createEntry(deps);
}
