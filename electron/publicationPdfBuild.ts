/**
 * PUBLICATION-EXPORT-S5a: main で 1 つの PDF を組み立てる関数（準備と組版の 2 段）。dialog・保存・IPC は持たない
 * （S5b がつなぐ。保存の dialog は「軽い準備の後・重い組版の前」に出す。設計 §5.4）。
 *
 * 1. 準備 `preparePublicationPdf`（速い。main）: 出力パッケージを作る → 画像を解決する（今の Web Book・EPUB と
 *    同じ検査・同じ境界。解決できない画像があれば失敗）→ XML 1.0 で使えない文字を検査する（EPUB と同じ判定）→
 *    `book.xhtml` と `css/nyoze.css` を作る。
 * 2. 組版 `renderPublicationPdf`: 印刷用の窓でページを組み、`printToPDF` で PDF にして、書体を検査する。PDF にした後・
 *    窓を壊す前に、窓の中で、書体が PC にあるか・PDF の中の書体が登録した書体と同じかを決め（S5b 追記 2・3。
 *    `pdfFontProbe.ts`）、ToUnicode の値と原稿の字の字形を比べる（TOUNICODE1。`pdfToUnicodeFix.ts`）。窓を壊した後に、
 *    ToUnicode を原稿の字へ書き換え、PDF の後ろへ追記する（`pdfToUnicodeApply.ts`。失敗したら元の PDF と警告）。
 *    続けて、しおり・文書の情報・ページ番号の表示・右綴じ・行き先の名前を、もう 1 つの区画として追記する（S6b。
 *    `pdfNavigationApply.ts`。ページの情報は、同じ段で窓の DOM を読んで得る。失敗したら、その区画を足す前の PDF と警告）。
 *
 * S6a-2b: 扉・目次があるときは、本文の 1 ページ目を奇数ページ（recto）から始める（`pdfFrontPadding.ts`）。組版の前に、
 * 扉・目次だけの文書を組んでページ数を数え（PDF にしない）、奇数なら扉・目次の後ろに空の要素を足した文書で組む。組んだ
 * 後に窓の中で確かめ、合わなければ 1 回だけ組み直す。
 *
 * S5b の入口（`publicationPdfExportOperation.ts`）が、準備 → 保存の dialog → 組版 → backup → atomic な書き込みの順で呼ぶ。
 *
 * - 入力は「Markdown の文字列＋Book・章の情報＋設定」（`ExportSource`）だけで、編集中のエディタの状態を読まない。
 * - 失敗は型のある結果。例外は投げない（起きるはずのない不整合は `internal-error`）。原稿の文字を黙って消す・
 *   置き換えることはしない。
 * - 同期の計算の間で event loop へ譲る（設計 §5.11。main を長く塞がない）。
 */
import type { Schema } from "@tiptap/pm/model";
import { resolveEpubLabels } from "../src/editor-core/export/epubLabels";
import type { ExportSource } from "../src/editor-core/export/exportSource";
import type { HtmlExportWarning } from "../src/editor-core/export/htmlExportSemantic";
import type { PagedFurniture } from "../src/editor-core/export/pagedFurniture";
import { buildPagedRunningHeadStrings, type PagedFurnitureCssSamples } from "../src/editor-core/export/pagedFurnitureCss";
import { buildPrintStylesheet, type PdfRubyOverhang } from "../src/editor-core/export/pagedMediaCss";
import { effectivePagedHeadingBreak, type PagedTwoColumnOptions } from "../src/editor-core/export/pagedTwoColumn";
import {
  pagedLayoutFurnitureInput,
  pagedLayoutPagination,
  pagedRequestPrintForm,
  type PagedManuscriptFurniture,
} from "../src/editor-core/export/pagedManuscript";
import {
  pagedLayoutPrintForm,
  resolvePagedLayout,
  type PagedFurnitureStyle,
  type PagedLayout,
  type PagedLayoutFailure,
  type PagedLayoutRequest,
} from "../src/editor-core/export/pagedLayout";
import {
  buildPrintDocument,
  checkPrintDocumentCharacters,
  PRINT_BODY_CLASS,
  PRINT_DOCUMENT_PATH,
  PRINT_STYLESHEET_PATH,
  printImagePath,
  type PrintDocumentWarning,
  type PrintImage,
  type PrintInvalidCharacter,
} from "../src/editor-core/export/printDocument";
import { resolvePrintFontFamilies } from "../src/editor-core/export/printFonts";
import {
  buildPublicationPackage,
  publicationHasVerticalTitlePage,
  type PublicationPackageOptions,
} from "../src/editor-core/export/publicationPackage";
import type { PublicationTypesetting } from "../src/editor-core/export/publicationTypesetting";
import { DEFAULT_PUBLICATION_TYPOGRAPHY, type PublicationTypography } from "../src/editor-core/export/publicationTypography";
import type { ExportWritingMode } from "../src/editor-core/export/singleDocumentExportRequest";
import type { WebBookAssetFailure } from "../src/editor-core/export/webBookAssetPlan";
import { parseToUnicodeCMap } from "./pdfCMap";
import {
  frontPaddingNeeded,
  isFrontPaddingCorrect,
  PDF_FRONT_PAGES_SCRIPT,
  readPdfFrontPagesReply,
  type PdfFrontPages,
} from "./pdfFrontPadding";
import { buildPdfPageInfoScript, readPdfPageInfoReply, type PdfPageInfo } from "./pdfNavigation";
import { applyPdfNavigation, type PdfNavigationApplyDeps } from "./pdfNavigationApply";
import { applyPdfFontProbe, probePdfFonts, type PdfFontProbeJudgment } from "./pdfFontProbe";
import {
  inspectPdfFontsWithStreams,
  summarizeSuspiciousMappings,
  type PdfFontExpectation,
  type PdfFontInspection,
  type PdfFontReport,
} from "./pdfPostprocess";
import { buildPdfTextCharacterSet } from "./pdfTextCharacterSet";
import { applyToUnicodeFix, type PdfToUnicodeApplyDeps } from "./pdfToUnicodeApply";
import {
  buildPdfGlyphProbeScript,
  planToUnicodeFix,
  readPdfGlyphProbeReply,
  selectGlyphProbeFonts,
  selectGlyphTargets,
  summarizeCopyText,
  type PdfGlyphMatches,
} from "./pdfToUnicodeFix";
import type {
  PdfPrintJobResult,
  PdfPrintJobRunner,
  PdfPrintProgress,
  PdfPrintReadiness,
} from "./pdfPrintJob";
import { PDF_PRINT_DOCUMENT_PREFIX, type PdfPrintFile, type PdfPrintFiles, type PdfPrintJobStats } from "./pdfPrintWindow";
import { EPUB_DEFAULT_LANGUAGE, getPublicationEpubSchema, normalizeEpubLanguage } from "./publicationEpubBuild";
import {
  resolveWebBookAssets,
  type ResolveWebBookAssetOriginContext,
  type WebBookResolvedLargeImageWarning,
} from "./webBookAssetResolution";

export type PublicationPdfWarning =
  /** 文書を作るときの警告（行き先を持たないリンクを外した）。 */
  | { source: "document"; warning: PrintDocumentWarning }
  /** 定義の無いスタイルを、装飾なしで出した。 */
  | { source: "style"; code: "undefined-style"; styleIds: readonly string[] }
  | { source: "html"; warning: HtmlExportWarning }
  | { source: "image"; warning: WebBookResolvedLargeImageWarning }
  /** 言語の指定が BCP 47 の形でなかったので、既定の言語で出した。 */
  | { source: "metadata"; code: "invalid-language"; fallback: string }
  /** 組み終わった後、画像・書体が揃ったかを、待ちの上限までに確かめられなかった。 */
  | { source: "render"; code: "readiness-timeout" }
  /** 組んだページの中に、読み取り（`decode()`）に失敗した画像がある。 */
  | { source: "render"; code: "image-decode-failed"; count: number }
  /** TOUNICODE1: コピー・検索の文字を直せなかった（ToUnicode を書き換えない元の PDF を書いた）。 */
  | { source: "postprocess"; code: "tounicode-fix-failed" }
  /** S6b: しおり・文書の情報などを付けられなかった（付けずに書いた）。 */
  | { source: "postprocess"; code: "navigation-failed" };

export type PublicationPdfPreparePhase = "package" | "assets" | "characters" | "document";

export type PublicationPdfPrepareInput = {
  source: ExportSource;
  /** 出力の設定（S3 の `PublicationPackageOptions`。扉・目次・改ページなど）。 */
  options: PublicationPackageOptions;
  /**
   * 版面の要求（S6a-1。判型・用紙の向き・組・文字の大きさ・ルビの大きさ）。書字方向は出力パッケージの本の書字方向
   * で決まるので、版面はその後に計算する。製品は設定の値（S6a-2a。置き方・行間の決め方は既定）。
   */
  layout: PagedLayoutRequest;
  /** ノンブルを出すか。 */
  pageNumbers: boolean;
  /** S6a-2b: ノンブルの位置・柱・奇数ページ起こし。省くと既定（地の中央・柱なし・しない）。 */
  furniture?: PagedFurniture;
  /** S6a-2b: 見本のためだけ（試験の入口・見本の道具からだけ。章の始まりのページの柱、縦書きの天の柱の字の向き）。 */
  furnitureSamples?: PagedFurnitureCssSamples;
  /**
   * S6a-2b 追記 1: 柱・ノンブルの体裁（大きさの比・版面との間・並べたときの間・柱の左右の位置・ノンブルの置き方）。省くと
   * 既定。製品は渡さない（見本の道具・試験の入口だけ。PV で設定の値を渡す）。
   */
  furnitureStyle?: PagedFurnitureStyle;
  /**
   * PV-2b-1: 原稿の形の柱・ノンブル（版面の要求の印刷の形が原稿の形のときだけ使う。省くと既定: 地の中央・柱なし）。
   * 原稿の形では、扉・目次の後の白紙と奇数ページ起こしを出さない（`effectivePagedPagination`）。
   */
  manuscriptFurniture?: PagedManuscriptFurniture;
  /** 表示設定の写し（書体、見出しの見た目）。省くと既定（試験・診断用）。 */
  typography?: PublicationTypography;
  /** 書き出しの組版の設定（ぶら下げ・禁則の強さ）。省くと既定。 */
  typesetting?: PublicationTypesetting;
  /** ルビの掛け方（PDF だけ。S5b）。省くと既定（`'auto'`。紙面の CSS に何も足さない）。 */
  rubyOverhang?: PdfRubyOverhang;
  /**
   * LAYOUT1: 2 段組のときだけ効く設定（章の題の置き方・見出しの前の区切り）。省くと既定（段抜き・改ページ。今の動き）。
   * 1 段組の版面では、どの値でも紙面の CSS・XHTML を変えない。
   */
  twoColumn?: PagedTwoColumnOptions;
  /** 画像の解決の文脈（今の Web Book・EPUB の書き出しと同じ境界）。 */
  resolveAssetOrigin: ResolveWebBookAssetOriginContext;
  /** 省くと、main の出力の schema（EPUB と同じもの）。 */
  schema?: Schema;
  /** 診断用（設計 §5.11）。各段の同期の時間（ms）。 */
  onPhase?: (phase: PublicationPdfPreparePhase, elapsedMs: number) => void;
};

/** 準備の結果（組版へ渡すもの）。 */
export type PreparedPublicationPdf = {
  /** job がメモリに持つ文書のファイル（`doc/book.xhtml`・`doc/css/nyoze.css`・`doc/images/…`）。 */
  files: PdfPrintFiles;
  warnings: readonly PublicationPdfWarning[];
  /** 書き出した後の書体の検査に渡す、利用者が選んだ書体の情報。 */
  fontExpectation: PdfFontExpectation;
  writingMode: ExportWritingMode;
  /** S6a-1: 計算した版面（紙面の CSS は、これだけから作った）。 */
  layout: PagedLayout;
  /**
   * 並びの先頭に置いた、登録した書体の名前（本文・見出し。S5b の結果の表示で、PDF の中の書体の一覧に無い名前を
   * 「使われていません」と見せるため）。
   */
  customFontNames: readonly string[];
  /** S6b: PDF の文書の情報（題名・著者・言語。言語は検査を通った値）。 */
  metadata: { title: string; authors: readonly string[]; language: string };
  /** S6b: しおりの元（出力パッケージの `toc`。EPUB の nav と同じ）。 */
  toc: readonly { level: number; text: string; id: string }[];
  /**
   * S6a-2b: 扉・目次があるときの、ほかの 2 つの文書（`files` の `book.xhtml` だけを差し替えたもの）。`padded` は扉・目次の
   * 後ろに空の要素を足した文書、`frontOnly` は扉・目次だけの文書（ページ数を数える）。扉・目次が無ければ `null`。
   * PV-2b-1: 原稿の形では `padded` を使わない（扉・目次の後の白紙を足さない。`pagedLayoutPagination`）。`frontOnly` は
   * プレビューの扉・目次の文書として使う。
   */
  frontVariants?: { padded: PdfPrintFiles; frontOnly: PdfPrintFiles } | null;
};

export type PublicationPdfPrepareResult =
  | { kind: "ok"; prepared: PreparedPublicationPdf }
  | { kind: "missing-chapters"; missingChapterIds: readonly string[] }
  | { kind: "asset-validation-failed"; failures: readonly WebBookAssetFailure[] }
  /** XML 1.0 で使えない文字がある（EPUB と同じ形の報告）。 */
  | { kind: "invalid-characters"; characters: readonly PrintInvalidCharacter[] }
  /** S6a-1: 版面が紙に収まらない（余白が 8mm 未満、またはノンブル・柱を置く余白が足りない）。黙って縮めない。 */
  | Extract<PagedLayoutFailure, { kind: "layout-does-not-fit" }>
  | { kind: "internal-error" };

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** 準備する。例外は投げない。 */
export async function preparePublicationPdf(input: PublicationPdfPrepareInput): Promise<PublicationPdfPrepareResult> {
  try {
    return await prepareUnguarded(input);
  } catch (error) {
    console.warn("[Nyoze] PDF preparation failed unexpectedly:", error instanceof Error ? error.message : String(error));
    return { kind: "internal-error" };
  }
}

async function prepareUnguarded(input: PublicationPdfPrepareInput): Promise<PublicationPdfPrepareResult> {
  const timed = <T>(phase: PublicationPdfPreparePhase, run: () => T): T => {
    const start = performance.now();
    try {
      return run();
    } finally {
      input.onPhase?.(phase, performance.now() - start);
    }
  };
  const warnings: PublicationPdfWarning[] = [];
  const typography = input.typography ?? DEFAULT_PUBLICATION_TYPOGRAPHY;

  // 文書の中に Nyoze が書く文言（目次の見出し、題名の無い章の項目）は、EPUB と同じく本の言語で決める。
  const normalizedLanguage = normalizeEpubLanguage(input.source.metadata.language);
  if (normalizedLanguage === null) {
    warnings.push({ source: "metadata", code: "invalid-language", fallback: EPUB_DEFAULT_LANGUAGE });
  }
  const language = normalizedLanguage ?? EPUB_DEFAULT_LANGUAGE;
  const labels = resolveEpubLabels(language);

  // 版面（S6a-1）。書字方向は出力パッケージの本の書字方向（`buildPublicationPackage` は元の metadata をそのまま使う）。
  // LAYOUT1: 2 段組の「見出しの前の区切り」は出力パッケージの XHTML の印で決まるので、版面の段の数を先に求める。
  // 失敗の順序は今のまま（出力パッケージの失敗 → 版面の失敗）にするため、版面の失敗は出力パッケージの後に返す。
  const writingMode = input.source.metadata.writingMode;
  // PV-2b-1: 印刷の形は版面の要求で決まる。原稿の形の柱・ノンブルは、置く余白が同じ本の形の値へ写して要る余白を判定する。
  const printForm = pagedRequestPrintForm(input.layout);
  const layoutResult = resolvePagedLayout({
    request: input.layout,
    writingMode,
    pageNumbers: input.pageNumbers,
    furniture: pagedLayoutFurnitureInput({
      printForm,
      pageNumbers: input.pageNumbers,
      furniture: input.furniture,
      manuscriptFurniture: input.manuscriptFurniture,
    }),
    furnitureStyle: input.furnitureStyle,
  });
  const headingBreak = layoutResult.kind === "ok"
    ? effectivePagedHeadingBreak(layoutResult.layout.composition.columns, input.twoColumn)
    : "page";

  const packaged = timed("package", () =>
    buildPublicationPackage(input.schema ?? getPublicationEpubSchema(), input.source, {
      ...input.options,
      labels: { tableOfContentsTitle: labels.contents, untitledChapterTitle: labels.untitledChapter },
      // 既定（改ページ）のときは渡さない（出力パッケージの入力を今と同じにする）。
      ...(headingBreak === "column" ? { headingBreak } : {}),
    }));
  if (packaged.kind !== "ok") return packaged;
  const publication = packaged.package;
  await yieldToEventLoop();

  // 収まらなければ、画像を読む前に失敗にする（黙って縮めない）。
  if (layoutResult.kind === "layout-does-not-fit") return layoutResult;
  if (layoutResult.kind !== "ok") return { kind: "internal-error" };
  if (publication.metadata.writingMode !== writingMode) return { kind: "internal-error" };
  const layout = layoutResult.layout;

  // 解決できない画像があれば、組版の前に失敗にする（EPUB・Web Book と同じ。設計 §15 の第 21 版）。
  const resolved = timed("assets", () => resolveWebBookAssets(publication.assetRequests, input.resolveAssetOrigin));
  if (!resolved.ok) return { kind: "asset-validation-failed", failures: resolved.failures };
  await yieldToEventLoop();

  const files = new Map<string, PdfPrintFile>();
  const imagesByRefId = new Map<string, PrintImage>();
  for (const [refId, asset] of resolved.registry.assetByRefId) {
    const image: PrintImage = { sha256: asset.sha256, extension: asset.extension };
    imagesByRefId.set(refId, image);
    const filePath = PDF_PRINT_DOCUMENT_PREFIX + printImagePath(image);
    if (!files.has(filePath)) files.set(filePath, { bytes: asset.bytes, contentType: asset.mediaType });
  }
  const documentInput = { package: publication, imagesByRefId, language };

  const characters = timed("characters", () => checkPrintDocumentCharacters(documentInput));
  if (characters.length > 0) return { kind: "invalid-characters", characters };
  await yieldToEventLoop();

  const { document, stylesheet } = timed("document", () => ({
    document: buildPrintDocument(documentInput),
    stylesheet: buildPrintStylesheet({
      layout,
      writingMode,
      pageNumbers: input.pageNumbers,
      furniture: input.furniture,
      bookTitle: publication.metadata.title,
      // 柱の章の題名（S6a-2b 追記 1）: Book は books.json の章の題、単体の文書は大見出しの読みを除いた字。
      runningHeadStrings: buildPagedRunningHeadStrings(publication, input.source.kind),
      furnitureSamples: input.furnitureSamples,
      ...(input.manuscriptFurniture ? { manuscriptFurniture: input.manuscriptFurniture } : {}),
      typography,
      typesetting: input.typesetting,
      rubyOverhang: input.rubyOverhang,
      twoColumn: input.twoColumn,
      verticalTitlePage: publicationHasVerticalTitlePage(input.options),
    }),
  }));
  const xhtmlFile = (xhtml: string): PdfPrintFile => ({
    bytes: Buffer.from(xhtml, "utf8"),
    contentType: "application/xhtml+xml; charset=utf-8",
  });
  files.set(PDF_PRINT_DOCUMENT_PREFIX + PRINT_STYLESHEET_PATH, {
    bytes: Buffer.from(stylesheet, "utf8"),
    contentType: "text/css; charset=utf-8",
  });
  // S6a-2b: 扉・目次があるときは、ほかの 2 つの文書も作る（`book.xhtml` だけを差し替える。画像・CSS は同じもの）。
  const withDocument = (xhtml: string): PdfPrintFiles => {
    const variant = new Map(files);
    variant.set(PDF_PRINT_DOCUMENT_PREFIX + PRINT_DOCUMENT_PATH, xhtmlFile(xhtml));
    return variant;
  };
  const frontVariants = document.frontVariants
    ? { padded: withDocument(document.frontVariants.padded), frontOnly: withDocument(document.frontVariants.frontOnly) }
    : null;
  files.set(PDF_PRINT_DOCUMENT_PREFIX + PRINT_DOCUMENT_PATH, xhtmlFile(document.xhtml));

  for (const warning of document.warnings) warnings.push({ source: "document", warning });
  if (publication.undefinedStyleIds.length > 0) {
    warnings.push({ source: "style", code: "undefined-style", styleIds: [...publication.undefinedStyleIds] });
  }
  for (const warning of publication.warnings) warnings.push({ source: "html", warning });
  for (const warning of resolved.largeImageWarnings) warnings.push({ source: "image", warning });

  const fonts = resolvePrintFontFamilies(typography);
  return {
    kind: "ok",
    prepared: {
      files,
      warnings,
      fontExpectation: { expectedFamilies: fonts.expectedFamilies, unusedFontNames: fonts.rejectedNames },
      writingMode,
      layout,
      customFontNames: fonts.customNames,
      metadata: { title: publication.metadata.title, authors: [...publication.metadata.authors], language },
      toc: publication.toc.map(({ level, text, id }) => ({ level, text, id })),
      frontVariants,
    },
  };
}

export type PublicationPdfRenderOptions = {
  /** 組版の job を走らせる口（アプリに 1 つ。`pdfPrintJob.ts`）。 */
  runner: PdfPrintJobRunner;
  signal?: AbortSignal;
  onProgress?: (progress: PdfPrintProgress) => void;
  /** 診断用（設計 §5.11）。書体の検査の時間（ms）。 */
  onInspect?: (elapsedMs: number) => void;
  /** 診断用（設計 §5.11）。PDF にした後の段と、ToUnicode の書き換えの時間・量。 */
  onFontStep?: (timing: PublicationPdfFontStepTiming) => void;
  /** 試験用: ToUnicode の書き換えの確かめを差し替える（失敗を注入する）。 */
  toUnicodeApply?: PdfToUnicodeApplyDeps;
  /** S6b: PDF の `/Creator` に書くアプリの版（`app.getVersion()`）。省くと「Nyoze」だけ。 */
  appVersion?: string;
  /** S6b: 書き出した時刻（試験で差し替える。省くと今）。 */
  now?: () => Date;
  /** 試験用: S6b の確かめを差し替える（失敗を注入する）。 */
  navigationApply?: PdfNavigationApplyDeps;
};

/** PDF にした後の段と、ToUnicode の書き換えの時間（ms）と量（診断）。 */
export type PublicationPdfFontStepTiming = {
  /** 段（検査・書体の判定・字形の比べ）の全体。段が判定なしで終わったら、その時点まで。 */
  stepMs: number;
  probeMs: number;
  glyphMs: number;
  /** 字形を比べた書体の数と、文字の集合 T の字の数、比べた対象の値の数。 */
  glyphFonts: number;
  characters: number;
  glyphTargets: number;
  /** ToUnicode の書き換え（CMap の書き直し・圧縮・追記・読み直し）。 */
  applyMs: number;
  /** S6b: 窓の DOM からページの情報を読んだ時間。 */
  pageInfoMs: number;
  /** S6b: しおりなどの追記（構造を読む・object を作る・追記・読み直し）。 */
  navigationMs: number;
};

export type PublicationPdfRenderResult =
  | {
      kind: "ok";
      bytes: Uint8Array;
      /** 組んだページの数。 */
      pages: number;
      warnings: readonly PublicationPdfWarning[];
      /** 書体の検査（登録した書体と同じと判定した書体は `expected` にしてある。コピー・検索の文字の要約を含む）。 */
      fontReport: PdfFontReport;
      /** 窓の中で測った書体の判定。判定なし（時間切れ・失敗）・測る相手が無いときは `null`。 */
      fontProbe: PdfFontProbeJudgment | null;
      readiness: PdfPrintReadiness;
      stats: PdfPrintJobStats;
      /** S6a-2b: 本文の 1 ページ目を recto にする段の記録（扉・目次が無ければ `null`）。 */
      frontPadding: PublicationPdfFrontPadding | null;
    }
  | Exclude<PdfPrintJobResult, { kind: "ok" }>;

/** S6a-2b: 本文の 1 ページ目を recto にする段の記録（診断・試験）。 */
export type PublicationPdfFrontPadding = {
  /** 扉・目次だけの文書を組んだ時間（ms）。 */
  prepassMs: number;
  /** そのページ数（組めなかったら `null`）。 */
  prepassPages: number | null;
  /** 最後に組んだ文書が、扉・目次の後ろに空の要素を足した文書か。 */
  padded: boolean;
  /** 組んだ後の確かめが合わず、組み直したか。 */
  rerendered: boolean;
  /** 最後に組んだ文書で、窓の中で読んだページ（読めなかったら `null`）。 */
  pages: PdfFrontPages | null;
};

/**
 * 組んで PDF にする。ファイルへは書かない（S5b が、保存の dialog → backup → atomic な書き込みを行う）。
 *
 * S6a-2b: 扉・目次があるときは、先に扉・目次だけの文書を組んで（PDF にしない）ページ数を数え、奇数なら扉・目次の後ろに
 * 空の要素を足した文書で組む。組んだ後の確かめが合わなければ、読んだページ数で選び直して 1 回だけ組み直す。
 */
export async function renderPublicationPdf(
  prepared: PreparedPublicationPdf,
  options: PublicationPdfRenderOptions,
): Promise<PublicationPdfRenderResult> {
  // PV-2b-1: 原稿の形は、扉・目次の後の白紙を足さないので、扉・目次だけの文書を数える前段も組まない。
  const front = pagedLayoutPagination(prepared.layout, false).frontPadding ? prepared.frontVariants ?? null : null;
  if (!front) return (await renderAttempt(prepared, prepared.files, options, null)).result;
  const prepassStart = performance.now();
  const prepass = await options.runner.run({ files: front.frontOnly, mode: "paginate", signal: options.signal });
  if (prepass.kind === "canceled") return prepass;
  if (options.signal?.aborted) return { kind: "canceled", stats: null };
  // 数えられなければ、空の要素を足さずに組み、組んだ後の確かめで決める。
  let padded = prepass.kind === "ok" ? frontPaddingNeeded(prepass.pages) : false;
  const record = {
    prepassMs: performance.now() - prepassStart,
    prepassPages: prepass.kind === "ok" ? prepass.pages : null,
    rerendered: false,
  };
  let attempt = await renderAttempt(prepared, padded ? front.padded : prepared.files, options, { padded, retryAllowed: true });
  if (attempt.retryWith !== null) {
    padded = attempt.retryWith;
    record.rerendered = true;
    attempt = await renderAttempt(prepared, padded ? front.padded : prepared.files, options, { padded, retryAllowed: false });
  }
  if (attempt.result.kind !== "ok") return attempt.result;
  return { ...attempt.result, frontPadding: { ...record, padded, pages: attempt.frontPages } };
}

type RenderAttempt = {
  result: PublicationPdfRenderResult;
  /** 窓の中で読んだ扉・目次と本文のページ（確かめないとき・読めなかったときは `null`）。 */
  frontPages: PdfFrontPages | null;
  /** 組み直すときの、空の要素を足すか（組み直さないなら `null`）。 */
  retryWith: boolean | null;
};

async function renderAttempt(
  prepared: PreparedPublicationPdf,
  files: PdfPrintFiles,
  options: PublicationPdfRenderOptions,
  frontCheck: { padded: boolean; retryAllowed: boolean } | null,
): Promise<RenderAttempt> {
  const characters = buildPdfTextCharacterSet(prepared.files);
  const inspect = async (pdf: Uint8Array): Promise<PdfFontInspection> => {
    const inspectStart = performance.now();
    const inspection = await inspectPdfFontsWithStreams(pdf, prepared.fontExpectation);
    options.onInspect?.(performance.now() - inspectStart);
    return inspection;
  };
  const timing: PublicationPdfFontStepTiming = {
    stepMs: 0, probeMs: 0, glyphMs: 0, glyphFonts: 0, characters: characters.size, glyphTargets: 0, applyMs: 0,
    pageInfoMs: 0, navigationMs: 0,
  };
  // PDF にした後・窓を壊す前の段。段が時間切れで抜けた後に残りが終わっても、使わない（`result.afterPrint` を見る）。
  const step: {
    inspection: PdfFontInspection | null;
    probe: PdfFontProbeJudgment | null;
    glyphs: PdfGlyphMatches | null;
    pageInfo: PdfPageInfo | null;
  } = { inspection: null, probe: null, glyphs: null, pageInfo: null };
  const front: { pages: PdfFrontPages | null; retryWith: boolean | null } = { pages: null, retryWith: null };
  const customFontNames = prepared.customFontNames;
  const result = await options.runner.run({
    files,
    mode: "pdf",
    signal: options.signal,
    onProgress: options.onProgress,
    afterPrint: async ({ pdf, evaluate }) => {
      const stepStart = performance.now();
      // S6a-2b: 本文の 1 ページ目が recto か（DOM を読むだけ）。合わなければ、ほかの段をせずに組み直す。
      if (frontCheck) {
        try {
          front.pages = readPdfFrontPagesReply(await evaluate(PDF_FRONT_PAGES_SCRIPT));
        } catch (error) {
          console.warn("[Nyoze] PDF front pages could not be read:", error instanceof Error ? error.message : String(error));
          front.pages = null;
        }
        if (front.pages && frontCheck.retryAllowed && !isFrontPaddingCorrect(frontCheck.padded, front.pages)) {
          front.retryWith = frontPaddingNeeded(front.pages.frontPages);
          return;
        }
      }
      // S6b: ページの情報（DOM を読むだけ）。読めなくても、ToUnicode の判定は続ける（しおりなどは付けない）。
      try {
        step.pageInfo = readPdfPageInfoReply(
          await evaluate(buildPdfPageInfoScript(prepared.toc.map((entry) => entry.id), PRINT_BODY_CLASS)),
          prepared.toc.length,
        );
      } catch (error) {
        console.warn("[Nyoze] PDF page information could not be read:", error instanceof Error ? error.message : String(error));
        step.pageInfo = null;
      }
      timing.pageInfoMs = performance.now() - stepStart;
      const inspection = await inspect(pdf);
      step.inspection = inspection;
      const glyphTargets = selectGlyphTargets(inspection.streams, characters);
      timing.glyphTargets = glyphTargets.reduce((sum, font) => sum + font.values.length, 0);
      const probeStart = performance.now();
      const probe = customFontNames.length > 0 || glyphTargets.length > 0
        ? await probePdfFonts(inspection.report, customFontNames, evaluate, glyphTargets)
        : null;
      timing.probeMs = performance.now() - probeStart;
      step.probe = probe;
      // 字形を比べる書体が無ければ、比べた結果は空（判定あり）。書体の判定の返事が壊れていれば、判定なし。
      let glyphs: PdfGlyphMatches | null = new Map();
      if (glyphTargets.length > 0) {
        if (probe === null) {
          glyphs = null;
        } else {
          const fonts = selectGlyphProbeFonts(glyphTargets, probe);
          timing.glyphFonts = fonts.length;
          if (fonts.length > 0) {
            const glyphStart = performance.now();
            glyphs = readPdfGlyphProbeReply(await evaluate(buildPdfGlyphProbeScript(fonts, characters)), fonts, characters);
            timing.glyphMs = performance.now() - glyphStart;
          }
        }
      }
      step.glyphs = glyphs;
      timing.stepMs = performance.now() - stepStart;
    },
  });
  if (result.kind !== "ok") return { result, frontPages: front.pages, retryWith: null };
  if (result.pdf === null) return { result: { kind: "internal-error", stats: result.stats }, frontPages: front.pages, retryWith: null };
  if (front.retryWith !== null && result.afterPrint === "done") {
    return { result: { kind: "internal-error", stats: result.stats }, frontPages: front.pages, retryWith: front.retryWith };
  }
  const done = result.afterPrint === "done" && step.inspection !== null;

  const warnings: PublicationPdfWarning[] = [...prepared.warnings];
  if (result.readiness.timedOut) warnings.push({ source: "render", code: "readiness-timeout" });
  if (result.readiness.decodeFailed > 0) {
    warnings.push({ source: "render", code: "image-decode-failed", count: result.readiness.decodeFailed });
  }
  // 書体の検査は情報。失敗しても PDF は失敗にしない。段で検査できていれば、その結果を使う。
  const inspection = done && step.inspection !== null ? step.inspection : await inspect(result.pdf);
  const fontProbe = done ? step.probe : null;
  // ToUnicode の書き換え。判定なし（段が終わらなかった）なら、何も書き換えない。
  const plan = planToUnicodeFix(inspection.streams, characters, done ? step.glyphs : null);
  const applyStart = performance.now();
  const applied = await applyToUnicodeFix(result.pdf, plan, options.toUnicodeApply);
  timing.applyMs = performance.now() - applyStart;
  if (applied.failed) warnings.push({ source: "postprocess", code: "tounicode-fix-failed" });
  // S6b: しおり・文書の情報・ページ番号の表示・右綴じ・行き先の名前（ToUnicode の区画の後ろに、もう 1 つの区画）。
  const navigationStart = performance.now();
  const date = options.now?.() ?? new Date();
  const navigation = await applyPdfNavigation(applied.bytes, {
    title: prepared.metadata.title,
    authors: prepared.metadata.authors,
    language: prepared.metadata.language,
    writingMode: prepared.writingMode,
    printForm: pagedLayoutPrintForm(prepared.layout),
    toc: prepared.toc,
    pageInfo: done ? step.pageInfo : null,
    creator: options.appVersion ? "Nyoze " + options.appVersion : "Nyoze",
    date,
    timezoneOffsetMinutes: date.getTimezoneOffset(),
  }, options.navigationApply);
  timing.navigationMs = performance.now() - navigationStart;
  if (navigation.failed) warnings.push({ source: "postprocess", code: "navigation-failed" });
  options.onFontStep?.(timing);

  let fontReport = applyPdfFontProbe(inspection.report, fontProbe);
  if (fontReport.kind === "inspected") {
    const rewritten = new Map(applied.applied ? plan.streams.map((stream) => [stream.objectNumber + " " + stream.generation, stream.map]) : []);
    const finalMaps = inspection.streams.map((stream) =>
      rewritten.get(stream.objectNumber + " " + stream.generation) ?? parseToUnicodeCMap(stream.text));
    fontReport = {
      ...fontReport,
      suspiciousMappings: summarizeSuspiciousMappings(finalMaps),
      copyText: summarizeCopyText(plan, applied.applied),
    };
  }
  return {
    result: {
      kind: "ok",
      bytes: navigation.bytes,
      pages: result.pages,
      warnings,
      fontReport,
      fontProbe,
      readiness: result.readiness,
      stats: result.stats,
      frontPadding: null,
    },
    frontPages: front.pages,
    retryWith: null,
  };
}
