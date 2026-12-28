/**
 * PUBLICATION-EXPORT-PV-1a・PV-1b: PDF のプレビューの進行（窓は 1 つ。開いている間にもう一度開くと、同じ窓の中身を新しい
 * 対象へ差し替える）。
 *
 * 流れ（設計 §13）:
 * - 単体の文書: 準備（書き出しと同じ `preparePublicationPdf`）→ 扉・目次があれば、扉・目次だけの文書を数える（書き出しと
 *   同じ判断）→ 1 つの XHTML を近くだけ組む（P-b）。
 * - Book（PV-1d。設計 §15）: 章ごとの文書（と、扉・目次を出す設定なら扉・目次だけの文書）を 1 つの Core に並べ、近くだけを
 *   組む（P-e）。章ごとに Core の `startPage` を渡す（`exportPreviewBookLayout.ts`）。章の切り替えで view を作り直さない。
 *   view を作り直すのは、開いたとき・設定の変更・読み直しだけ。
 * - 準備は main で行う（書き出しと同じ。段の間で event loop へ譲る）。
 *
 * PV-1b:
 * - 設定の欄の値（`settings`）は 300 ms まとめてから作り直す（`SETTINGS_DEBOUNCE_MS`）。作り直しの途中で次の変更が来たら、
 *   組んでいる途中の view を壊し、まとめた後に新しく始める。作り直すときは、準備の cache と章のページの数を捨てる。
 *   前段の数（扉・目次だけの文書のページ数）は、`canReuseFrontPageCount` が真のときだけ使い回す。
 * - 見ていた位置（id・ページの番号・先頭の字）を読み、作り直した後にそこへ戻る（`exportPreviewSurface.ts`）。
 * - 「原稿を読み直す」: 単体の文書は、開いた編集の窓に写しを頼む（`reloadDocument`。答えの理由ごとの知らせ）。Book は
 *   disk から読み直す（`reloadBook`）。章が無くなったら最初の章。開いた編集の窓に未保存の変更があれば知らせる。
 * - 開いたときのタブが閉じられた・置き換わったら（`sourceClosed`）、読み直しを止める（書き出しは写しで行える）。
 * - 「既定として保存」・「書き出す…」の前の保存は、開いた編集の窓に頼む（`saveDefault`。設定の書き手は編集の窓だけ）。
 * - 「書き出す…」の入力は `exportRequest`（今の設定の欄の値を書き出しと同じ関数で当てた要求）。書き出しは main が
 *   今の書き出しの経路で行う（プレビューの組みは使わない）。
 * - キー: 中身の view で押したキーを、窓の UI と同じ対応（`resolveExportPreviewKeyAction`）でページの操作に変える。
 *
 * PV-1c:
 * - 開く要求のテーマの写しを状態（`uiTheme`）に入れ、中身の view の見た目（ページの外の色・目立たせる枠の色）を、テーマから
 *   作った色にする（`exportPreviewUiTheme.ts` の純粋な関数）。
 * - 準備した文書ごとに、柱・ノンブルの箱の計画（`pagedMarginBoxRoles`。書き出しと同じ計画）を作り、見せる文書に付ける。
 *   ページの場所を押したら（surface の `onPageClick`）、状態の `pageClick` の版を増やして窓の UI へ知らせる。
 * - `page-target`: 窓の UI で開いている分類のページの場所を、ページの上で目立たせる（surface の `setHighlight`）。開き直すと外す。
 *
 * PV-1d:
 * - 番号の一貫: 目次・位置の表示・紙のノンブルは、いつも今見せている view に渡した開始ページ（`BookPreviewViewPlan`）から出す。
 *   見ている間に章のページ数が分かっても、番号は view を作り直すまで変えない。章 k の番号が正確なのは、その view を作った時点で
 *   章 k より前のすべての章のページ数が分かっていたとき。
 * - 章のページ数・見出しのページは、Core がその章を組み終えたとき（Core の状態の `spines`）・移動の後（`readOutline`）に読む。
 * - 見ていた位置は、文書（扉・目次か章）・その文書の中の最後の目次の id・ページの差・先頭の字（`captureSpineAnchor`）。
 *
 * PV-2b-2:
 * - 開く要求の自分のプリセットの一覧を状態（`pdfPresets`）に入れる。保存・消す（`save-preset`・`delete-preset`）は、開いた
 *   編集の窓に頼み（`savePreset`・`deletePreset`。設定の書き手は編集の窓だけ）、答えの一覧（main が開く要求と同じ検査を
 *   通した値）を状態へ写して知らせる。答えが無い・形が違う・書けなかったときは、一覧を変えずに「できませんでした」を知らせる。
 * - 400 字詰めの換算（`manuscriptSheets`）は、開いたとき・読み直したときの元で 1 回だけ数える（設定の変更では数え直さない）。
 *
 * PV-4a:
 * - 出力の形のタブ（`format`。開いたときは PDF）。Web Book のタブ（単体の文書で、開く要求に Web Book を作る値があったときだけ）は、
 *   `exportPreviewWebBook.ts` の中身の view を、最初に開いたときに作る。見せるのは選んでいるタブの view だけで、窓の UI の対話の
 *   間（`content-hidden`）はどちらも隠す（`resolveExportPreviewViewVisibility`）。PDF の view・組み・数えるのはそのまま残す
 *   （PDF のタブへ戻ったとき、同じページ・同じ組みのまま）。中身の矩形は、選んでいるタブの側へだけ渡す。
 * - 「既定として保存」・「出力」の前の保存は、選んでいるタブの枠（`document.pdf`・`document.webBook`）へ頼む。
 *
 * PV-4a2:
 * - PV-4b: EPUB のタブ（`exportPreviewEpubTab.ts`・`exportPreviewEpub.ts`）。最初に EPUB のタブを開いたときに view を作る。見せる
 *   view は `resolveExportPreviewViewVisibility` の 1 か所で決める。EPUB を作る値は PDF のタブの元と共用し、選択は開いたときの
 *   `document.epub`・`book.epub` の枠。既定として保存は EPUB の枠へ頼む。表紙の bytes・token は main だけが持つ。
 * - Book の窓でも、開く要求に Web Book を作る値があれば（`source.webBook`）Web Book のタブを押せる。同じ view・同じ作り直し
 *   （`createExportPreviewWebBookPane`）で、入力は開いた・読み直した時点の章の写しと今の設定の欄の値（Book の書き出しの検査
 *   `parseBookExportIpcPayload` を通した要求）、HTML は Book の書き出しと同じ関数（`buildBookWebBook`）で作る。読み直しは章だけ
 *   （Web Book の値は開いたときのまま）。既定として保存は `book.webBook` の枠へ頼む。
 *
 * 窓の UI へは状態だけを送る（`sendState`）。窓の UI からの操作は、main が検査した後にここへ来る。
 * 設定は書かない（`settings.json`・`.nyoze/` に書かない）。
 */
import type { WebContentsView } from "electron";
import { pagedMarginBoxRoles } from "../src/editor-core/export/pagedMediaCss";
import { pagedLayoutPrintForm } from "../src/editor-core/export/pagedLayout";
import { pagedLayoutPagination } from "../src/editor-core/export/pagedManuscript";
import type { PagedMarginBoxRoleEntry } from "../src/editor-core/export/pagedFurnitureCss";
import {
  deriveExportPreviewAroundColor,
  exportPreviewHighlightColor,
  type ExportPreviewUiTheme,
} from "../src/ui/export-preview/exportPreviewUiTheme";
import type { ExternalExportOptionsSelection } from "../src/settings/externalExportOptionsDefaults";
import type { PdfPreset, PdfPresetAddRefusal } from "../src/settings/pdfPresets";
import { isExportPreviewDismissKey, resolveExportPreviewKeyAction } from "../src/ui/export-preview/exportPreviewKeys";
import {
  createInitialExportPreviewState,
  type ExportPreviewCommand,
  type ExportPreviewCommandResult,
  type ExportPreviewContentBounds,
  type ExportPreviewCountBlocked,
  type ExportPreviewEpubCoverChoice,
  type ExportPreviewErrorKind,
  type ExportPreviewFormat,
  type ExportPreviewNoticeKind,
  type ExportPreviewOutlineTarget,
  type ExportPreviewPageAction,
  type ExportPreviewPresetAnswer,
  type ExportPreviewReloadAnswer,
  type ExportPreviewSourceTab,
  type ExportPreviewState,
  type ExportPreviewWebBookExportArgs,
  type ExportPreviewWebBookFields,
} from "../src/ui/export-preview/exportPreviewProtocol";
import { toBookWebBookExportOptions, toSingleDocumentWebBookOptions } from "../src/ui/utils/webBookExportSelection";
import {
  createExportPreviewWebBookPane,
  resolveExportPreviewViewVisibility,
  type ExportPreviewBookWebBookBuildInput,
  type ExportPreviewWebBookBuild,
  type ExportPreviewWebBookBuildInput,
  type ExportPreviewWebBookPane,
  type ExportPreviewWebBookPaneDeps,
} from "./exportPreviewWebBook";
import { parseBookExportIpcPayload, type ParsedBookExportIpcPayload } from "./bookExportOperation";
import type { ExportPreviewBookWebBookOpen } from "./exportPreviewIpc";
import {
  createExportPreviewEpubTab,
  type ExportPreviewEpubCoverPort,
  type ExportPreviewEpubExportRequest,
  type ExportPreviewEpubOpen,
  type ExportPreviewEpubTab,
} from "./exportPreviewEpubTab";
import type { ExportPreviewEpubBuild, ExportPreviewEpubBuildInput } from "./exportPreviewEpub";
import { parseSingleDocumentWebBookOptions, parseWebBookDocumentExportPayload, type WebBookDocumentExportPayload } from "./singleDocumentWebBookExportPayload";
import type { BookExportBookSummary } from "./bookExportChapterLoader";
import type { BookExportChapterInput } from "../src/editor-core/export/bookExportAssembly";
import {
  BOOK_PREVIEW_CHAPTER_ROOT_ID,
  bookPreviewDocumentPath,
  bookPreviewDocumentUrl,
  bookPreviewPartFolder,
  buildBookPreviewOutline,
  buildFrontTocNumberCss,
  collectFrontTocLinks,
  combinePreviewFiles,
  planBookPreviewParts,
  planBookStartPages,
  relocatePreviewFiles,
  resolveBookPreviewLocation,
  sameBookPreviewPart,
  withAppendedFolderStylesheet,
  type BookPreviewPart,
  type BookPreviewTocEntry,
  type BookPreviewViewPlan,
} from "./exportPreviewBookLayout";
import {
  computeBookCountKey,
  computeBookTotalPages,
  countTransition,
  createBookCountCache,
  planCountBatches,
  type BookCountRecord,
  type CountEvent,
  type CountState,
} from "./exportPreviewBookCount";
import {
  bookPreviewIncludesFront,
  buildBookPreviewPrepareInput,
  buildDocumentPreviewPrepareInput,
  type ExportPreviewBookSource,
  type ExportPreviewDocumentSource,
  type ExportPreviewSource,
} from "./exportPreviewDocuments";
import type { ExportPreviewEnvironment } from "./exportPreviewEnvironment";
import type { ExportPreviewBookPayload } from "./exportPreviewIpc";
import { measureChapterWeight } from "./exportPreviewNombre";
import type { PreviewAnchor } from "./exportPreviewPageScripts";
import { applySelectionToSource, canReuseFrontPageCount } from "./exportPreviewSettings";
import {
  createExportPreviewSurface,
  SINGLE_DOCUMENT_URL,
  type ExportPreviewContentInput,
  type ExportPreviewCountRequest,
  type ExportPreviewSurface,
  type ExportPreviewSurfaceDocument,
} from "./exportPreviewSurface";
import { frontPaddingNeeded } from "./pdfFrontPadding";
import { PRINT_DOCUMENT_PATH, PRINT_STYLESHEET_PATH } from "../src/editor-core/export/printDocument";
import { PDF_PRINT_DOCUMENT_PREFIX, type PdfPrintFiles } from "./pdfPrintWindow";
import type { DocumentPdfExportPayload } from "./publicationExportOperation";
import type {
  PreparedPublicationPdf,
  PublicationPdfPrepareInput,
  PublicationPdfPreparePhase,
  PublicationPdfPrepareResult,
} from "./publicationPdfBuild";

/** プレビューの窓（main が作る。窓の UI の webContents と、中身の view を付ける口）。 */
export type ExportPreviewWindowPort = {
  webContentsId: number;
  isDestroyed: () => boolean;
  sendState: (state: ExportPreviewState) => void;
  attach: (view: WebContentsView, below: WebContentsView | null) => void;
  detach: (view: WebContentsView) => void;
  /** 窓の内容の大きさ（中身の矩形が届く前の既定に使う）。 */
  contentSize: () => { width: number; height: number };
  /** もう一度開いたときに前へ出す。 */
  reveal: () => void;
  close: () => void;
  /** PV-1d 追記 5: 窓が focus を持っているか。 */
  isFocused?: () => boolean;
  /** PV-1d 追記 5: 窓の UI の webContents へ keyboard focus を戻す。 */
  focusUi?: () => void;
  /** PV-1d 追記 12: いま keyboard focus を持つ webContents の id（`webContents.getFocusedWebContents()`。無ければ `null`）。 */
  focusedWebContentsId?: () => number | null;
  /** PV-1d 追記 12: 窓の UI の webContents の id（壊れていれば `null`）。 */
  uiWebContentsId?: () => number | null;
};

/** 準備の記録（診断・試験。main を塞いだ時間の確かめ）。 */
export type ExportPreviewPrepareRecord = {
  key: string;
  totalMs: number;
  phases: Partial<Record<PublicationPdfPreparePhase, number>>;
};

/** PV-1b: Book の読み直しの結果（書き出しと同じ loader で disk から読む）。 */
export type ExportPreviewBookReload =
  | { kind: "ok"; book: BookExportBookSummary; chapters: readonly BookExportChapterInput[] }
  | { kind: "failed" };

/** PV-1b: 単体の文書の画像の解決の文脈（書き出しと同じ境界。読み直した文書のパスで作り直す）。 */
export type ExportPreviewDocumentAssets = Pick<ExportPreviewDocumentSource, "resolveAssetOrigin" | "sourceDocumentUnavailable">;

/** PV-1b: 「書き出す…」の入力（今の書き出しの経路へ渡す）。 */
export type ExportPreviewExportRequest =
  | { kind: "document"; payload: DocumentPdfExportPayload }
  | { kind: "book"; filePath: string; bookId: string; options: ExportPreviewBookPayload["options"] };

export type ExportPreviewControllerDeps = {
  environment: ExportPreviewEnvironment;
  /** 窓を作る（無いときだけ呼ぶ）。窓が閉じたら `onClosed` を呼ぶ。 */
  createWindow: (handlers: { onClosed: () => void }) => ExportPreviewWindowPort;
  prepare: (input: PublicationPdfPrepareInput) => Promise<PublicationPdfPrepareResult>;
  uiLanguageMode: () => ExportPreviewState["uiLanguageMode"];
  onPrepared?: (record: ExportPreviewPrepareRecord) => void;
  /** PV-1b: 開いた編集の窓に、単体の文書の写しを頼む（答えが無い・上限を超えたら `null`）。 */
  reloadDocument?: (source: ExportPreviewDocumentSource) => Promise<ExportPreviewReloadAnswer | null>;
  /** PV-1b: 単体の文書の画像の解決の文脈を、読み直した文書のパスで作る（書き出しと同じ境界）。 */
  resolveDocumentAssets?: (documentPath: string | null) => ExportPreviewDocumentAssets;
  /** PV-1b: Book の章を disk から読み直す。 */
  reloadBook?: (source: ExportPreviewBookSource) => Promise<ExportPreviewBookReload>;
  /** PV-1b: 開いた編集の窓に未保存の変更があるか（main の `dirtyStateByWebContentsId` の値）。 */
  isEditorDirty?: (openerId: number) => boolean;
  /** PV-1b: 開いた編集の窓に、アプリ全体の既定として保存してもらう（保存できたら `true`）。PV-4a: `format` は書く枠。 */
  saveDefault?: (openerId: number, scope: "document" | "book", selection: ExternalExportOptionsSelection, format: ExportPreviewFormat) => Promise<boolean>;
  /** PV-2b-2: 開いた編集の窓に、自分のプリセットへ足してもらう・消してもらう（答えが無い・形が違えば `null`）。 */
  savePreset?: (openerId: number, name: string, selection: ExternalExportOptionsSelection) => Promise<ExportPreviewPresetAnswer | null>;
  deletePreset?: (openerId: number, id: string) => Promise<ExportPreviewPresetAnswer | null>;
  /** PV-2b-2: 400 字詰めの換算（開いたとき・読み直したときに 1 回。数えられなければ `null`）。 */
  manuscriptSheets?: (source: ExportPreviewSource) => ExportPreviewState["manuscriptSheets"];
  /** PV-1b: 設定をまとめる待ち（既定 `SETTINGS_DEBOUNCE_MS`）と timer（試験で差し替える）。 */
  settingsDebounceMs?: number;
  setTimeout?: (callback: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
  /** PV-1b: 予備の view を作るか（既定 `true`）。 */
  prewarm?: boolean;
  /** PV-4a: Web Book の見せる HTML を作る（S7a の書き出しと同じ関数。無ければ Web Book のタブは押せない）。 */
  buildWebBook?: (input: ExportPreviewWebBookBuildInput) => ExportPreviewWebBookBuild;
  /** PV-4a2: Book の Web Book の見せる HTML を作る（Book の書き出しと同じ関数。無ければ Book の窓の Web Book のタブは押せない）。 */
  buildBookWebBook?: (input: ExportPreviewBookWebBookBuildInput) => ExportPreviewWebBookBuild;
  /** PV-4b: EPUB の見せるファイルを作る（書き出しと同じ関数。無ければ EPUB のタブは押せない）。 */
  buildEpub?: (input: ExportPreviewEpubBuildInput, cover: Uint8Array | null) => Promise<ExportPreviewEpubBuild>;
  /** PV-4b: EPUB の表紙の枠（プレビューの窓の UI の webContents の id で引く。main が渡す）。 */
  epubCover?: ExportPreviewEpubCoverPort;
};

/** PV-4a: 開く要求の Web Book のタブ（設定の欄の初期値と、作る値）。 */
export type ExportPreviewWebBookOpen = { selection: ExternalExportOptionsSelection; fields: ExportPreviewWebBookFields };

/**
 * 窓の UI の部品の大きさの目安（中身の矩形が届く前だけ使う。窓の UI の CSS と同じ値。PV-1c: 左の欄 216px・上の帯 36px（追記 2 で 46px から）・
 * 右の欄 320px（開いたときはいつも出ている）・下の状態の行 32px（最小の高さ）。PV-1d 追記 9 で、状態の行は下の帯の中に入り、帯の上の
 * 線 1px を足して 33px）。最初の組みはこの矩形で「画面に合わせる」ので、
 * 実際の矩形に近いほど、届いた後に組み直す分が小さい。違っていても、組んでいる間に矩形が変われば、表示の直後に合わせ直す
 * （`exportPreviewSurface.ts` の `show`。PV-1c のレビューで、矩形が遅れて届くと、開いた直後のページが大きいままだった）。
 */
export const EXPORT_PREVIEW_DEFAULT_SIDEBAR_WIDTH = 232;
export const EXPORT_PREVIEW_DEFAULT_TOOLBAR_HEIGHT = 36;
export const EXPORT_PREVIEW_DEFAULT_INSPECTOR_WIDTH = 320;
export const EXPORT_PREVIEW_DEFAULT_STATUS_HEIGHT = 33;

/** 設定の変更をまとめる待ち（打ち込みの途中で作り直さない。設計 §4・§13 の 5）。 */
export const SETTINGS_DEBOUNCE_MS = 300;

type LoadedSession = {
  source: ExportPreviewSource;
  /** 準備の cache（単体の文書は `document`、Book は `front`（全体の準備）と `chapter:<番号>`）。 */
  prepared: Map<string, PreparedPublicationPdf>;
  /** 扉・目次だけの文書のページの数（数えられなければ `null`。単体の文書）。 */
  frontPages: Map<string, number | null>;
  /** PV-1d: Core が組み終えた章のページ数（章の番号 → ページ数）。 */
  measuredPages: Map<number, number>;
  weights: number[];
  /** PV-1d: 章ごとの、組んで分かった見出しのページ（id → 章の文書の中のページの番号）。 */
  headingPages: Map<number, Map<string, number>>;
  /** PV-1d: 見出しのページを全部読んだ章（組み終えた章）。 */
  headingsComplete: Set<number>;
  /** PV-1d: 章ごとの目次（章だけの準備の `toc`）。 */
  chapterTocs: Map<number, BookPreviewTocEntry[]>;
  /**
   * PV-1d 段階 B: 今の原稿と設定の組の、数えた結果の記録（`measuredPages`・`headingPages`・`headingsComplete` はこの記録の
   * 中身と同じもの）。準備の前は `null`。
   */
  countRecord: BookCountRecord | null;
  /** PV-1d 段階 B: 今の準備（数えるときに使う。章ごとの準備・扉・目次・読めたか）。 */
  bookPrepared: { chapters: Map<number, PreparedPublicationPdf>; front: PreparedPublicationPdf | null; available: boolean[] } | null;
};

/** PV-1d: 作り直した後に戻る位置（文書・その文書の中の最後の目次の id・ページの差・先頭の字）。 */
type BookAnchor = {
  part: BookPreviewPart;
  id: string | null;
  offset: number;
  headText: string;
  /** 作り直す前に今見ている所だった文書（見開きで 2 つの文書にまたがるとき、作り直した後も同じ文書を今見ている所にする）。 */
  current?: BookPreviewPart | null;
};

export type ExportPreviewController = {
  /** 開く（PV-1c: `uiTheme` は編集の窓のテーマの写し。無ければ mist の色。PV-2b-2: `pdfPresets` は編集の窓の今の一覧）。 */
  open: (
    source: ExportPreviewSource,
    title: string,
    uiTheme?: ExportPreviewUiTheme | null,
    pdfPresets?: readonly PdfPreset[],
    webBook?: ExportPreviewWebBookOpen | null,
    /** PV-4b: 単体の文書の EPUB のタブ（Book は `source.epub`）。 */
    epub?: ExportPreviewEpubOpen | null,
  ) => void;
  command: (command: ExportPreviewCommand) => Promise<ExportPreviewCommandResult>;
  setContentBounds: (bounds: ExportPreviewContentBounds) => void;
  getState: () => ExportPreviewState;
  /** プレビューの窓の webContents の id（送り元の検査）。窓が無ければ `null`。 */
  windowWebContentsId: () => number | null;
  /** 今の中身の view（試験・診断）。 */
  surface: () => ExportPreviewSurface | null;
  isOpen: () => boolean;
  /** 窓を閉じる（編集の窓が 1 つも残らなくなったとき。`main.ts` の `closeCompanionWindowsWhenNoEditorRemains`）。 */
  close: () => void;
  /** PV-1b: 開いたときのタブが閉じられた・置き換わった（送ってきた編集の窓の id と、タブ）。 */
  sourceClosed: (senderId: number, tab: ExportPreviewSourceTab) => void;
  /** PV-1b: 「書き出す…」の入力（今の設定の欄の値。開いていなければ `null`）。 */
  exportRequest: () => ExportPreviewExportRequest | null;
  /** PV-1b: 今の設定の欄の値を、開いた編集の窓に既定として保存してもらう。`announceSuccess` なら保存できた旨も知らせる。 */
  saveDefault: (options: { announceSuccess: boolean }) => Promise<boolean>;
  /**
   * PV-4a: Web Book のタブの「出力」の入力（窓の写し・今の設定の欄の値。S7a と同じ検査を通した値）。Web Book のタブでない・
   * 作れないときは `null`。
   */
  webBookExportPayload: (args: ExportPreviewWebBookExportArgs) => WebBookDocumentExportPayload | null;
  /**
   * PV-4a2: Book の窓の Web Book のタブの「出力」の入力（今の設定の欄の値。Book の書き出しの検査 `parseBookExportIpcPayload` を通した
   * 値）。Book の窓の Web Book のタブでない・作れないときは `null`。
   */
  bookWebBookExportPayload: (args: ExportPreviewWebBookExportArgs) => ParsedBookExportIpcPayload | null;
  /** PV-4a: Web Book のタブの中身（試験・診断）。 */
  webBookPane: () => ExportPreviewWebBookPane | null;
  /** PV-4b: EPUB のタブの「出力」の入力（書き出しと同じ検査を通した値。EPUB のタブでない・作れないときは `null`）。 */
  epubExportRequest: () => ExportPreviewEpubExportRequest | null;
  /** PV-4b: EPUB の表紙を選ぶ（窓の UI から引数なしで頼まれる）。 */
  chooseEpubCover: () => Promise<ExportPreviewEpubCoverChoice>;
  /** PV-4b: 書き出しで表紙が使えなかった（「なし」に戻す）。 */
  epubCoverFailed: () => void;
  /** PV-4b: EPUB のタブ（試験・診断）。 */
  epubTab: () => ExportPreviewEpubTab;
  /** PV-1b: 作り直しを始めた回数（試験・診断）。 */
  rebuildCount: () => number;
  /** PV-1b: 予備の view を作るか（試験・計測で、予備がある場合と無い場合を比べる）。 */
  setPrewarm: (enabled: boolean) => void;
  /** PV-1c: 窓の UI のキーの事象（修飾キーの印を見るだけ。ページを押したとみなすかに使う）。 */
  noteWindowKey: (input: { type: string; shift: boolean; control: boolean; alt: boolean; meta: boolean }) => void;
  /** PV-1c: 窓が focus を失った。 */
  windowBlurred: () => void;
  /** PV-1d 追記 5: 窓の UI が keyboard focus を得た。 */
  noteUiFocus: () => void;
  /** PV-1d 追記 8: チップの view が focus を取った（窓が focus を持っていれば元の所へ戻す）。 */
  strayFocused: () => void;
  /** PV-1d 追記 8: チップの view に届いたキー（今の表示と同じ関数で操作に変え、元の所へ focus を戻す）。`preventDefault` するか。 */
  strayKey: (input: ExportPreviewContentInput) => boolean;
  /**
   * PV-1d（試験だけ。`exportPreviewE2eEntry.ts`）: 章ごとのページ数を記録にして、正確な開始ページで view を作り直す（見ていた
   * 位置へ戻る）。読み直し・設定の変更は章のページ数の記録を捨てるので、試験で正確な番号の状態を作るために使う。
   */
  rebuildWithMeasuredPagesForTest: (pages: readonly number[]) => Promise<boolean>;
  /** PV-1d 段階 B（試験・診断）: 数える状態・数える view があるか・残りの回数・置き場の組の数・最後に失敗した理由。 */
  countDiagnostics: () => { status: CountState["status"]; viewOpen: boolean; steps: number; cacheSize: number; lastFailure: string | null; opened: number };
};

/** PV-2b-2: 保存の拒否の理由 → 知らせ（名前の規則・id は「保存できませんでした」）。 */
const PRESET_REFUSAL_NOTICES: Record<PdfPresetAddRefusal, ExportPreviewNoticeKind> = {
  "empty-name": "preset-name-empty",
  "name-too-long": "preset-name-too-long",
  "duplicate-name": "preset-name-duplicate",
  limit: "preset-limit",
  "invalid-name": "preset-save-failed",
  "invalid-id": "preset-save-failed",
};

function layoutWritingModeOf(source: ExportPreviewSource): "vertical-rl" | "horizontal-tb" {
  return source.kind === "document" ? source.payload.request.writingMode : source.book.writingMode ?? source.options.pdf.writingMode;
}

/** 作り直した後に先頭の字を探して進む上限（見ていたページの差の 4 倍と余裕。判型を小さくすると、ページは増える）。 */
function seekStepsFor(anchor: { offset: number }): number {
  return anchor.offset * 4 + 8;
}

export function createExportPreviewController(deps: ExportPreviewControllerDeps): ExportPreviewController {
  const setTimer = deps.setTimeout ?? ((callback: () => void, ms: number) => setTimeout(callback, ms));
  const clearTimer = deps.clearTimeout ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const debounceMs = deps.settingsDebounceMs ?? SETTINGS_DEBOUNCE_MS;
  const applySelection = applySelectionToSource;
  let window: ExportPreviewWindowPort | null = null;
  let surface: ExportPreviewSurface | null = null;
  let bounds: ExportPreviewContentBounds | null = null;
  let session: LoadedSession | null = null;
  let loadCounter = 0;
  // 言語は状態を組むときに読む（main の起動の途中に、言語の値より先に作られるため）。
  let state: ExportPreviewState = createInitialExportPreviewState("mixed");
  /** 準備・組版の段（surface の状態と合わせて、窓の UI の `phase` にする）。 */
  let phase: ExportPreviewState["phase"] = "idle";
  let error: ExportPreviewErrorKind | null = null;
  /** PV-1b: 受けた設定の欄の値（まだ当てていないものを含む最新）。 */
  let latestSelection: ExternalExportOptionsSelection | null = null;
  /** PV-1b: 設定の変更の版（まとめる待ち・見ていた位置を読む間に次の変更が来たら、古い作り直しをやめる）。 */
  let settingsVersion = 0;
  let settingsTimer: unknown = null;
  let rebuilds = 0;
  let sessionCounter = 0;
  let prewarmEnabled = deps.prewarm ?? true;
  // PV-4a: Web Book のタブ。
  let webBookPane: ExportPreviewWebBookPane | null = null;
  let webBookValues: ExportPreviewWebBookOpen | null = null;
  /** PV-4a2: Book の窓の Web Book のタブの値（開いたときのまま。作れない・作る関数が無ければ `null`）。 */
  let bookWebBookValues: ExportPreviewBookWebBookOpen | null = null;
  let latestWebBookSelection: ExternalExportOptionsSelection | null = null;
  let webBookBounds: ExportPreviewContentBounds | null = null;
  let contentHidden = false;
  // PV-4b: EPUB のタブ（最初に開くまで view・組み立てを作らない）。
  const epubTab: ExportPreviewEpubTab = createExportPreviewEpubTab({
    environment: deps.environment,
    build: deps.buildEpub,
    cover: deps.epubCover,
    source: () => session?.source ?? null,
    onChange: () => push(),
    onFocus: () => surface?.noteContentFocus(),
    onStrayFocus: () => surface?.strayFocused(),
    defaultBounds: () => currentBounds(),
    // PV-4b2: ページの表示の中央の色（PDF のタブと同じ）と、中身の view を押した後のキー（EPUB のタブを見せている間だけ）。
    around: () => deriveExportPreviewAroundColor(state.uiTheme),
    acceptsKeys: () => state.format === "epub",
    setTimeout: setTimer,
    clearTimeout: clearTimer,
    debounceMs,
  });
  /** PV-1c: 準備した文書ごとの、柱・ノンブルの箱の計画（書き出しと同じ計画）。 */
  const boxRolesOf = new WeakMap<PreparedPublicationPdf, PagedMarginBoxRoleEntry[]>();
  /**
   * PV-1d: 見せる文書 → その view の計画（番号の一貫。番号は、今表示している view を作ったときの計画から出す。差し替えの瞬間から
   * 新しい計画になる）。
   */
  const planOf = new WeakMap<ExportPreviewSurfaceDocument, { session: LoadedSession; plan: BookPreviewViewPlan; record: BookCountRecord }>();
  const currentEntry = (target: LoadedSession | null): { plan: BookPreviewViewPlan; record: BookCountRecord } | null => {
    const document = surface?.currentDocument() ?? null;
    const entry = document ? planOf.get(document) : undefined;
    return entry && target && entry.session === target ? entry : null;
  };
  /** 今表示している view の計画（そのまま。並び・開始ページ・同じ view かの判定に使う）。 */
  const currentPlan = (target: LoadedSession | null): BookPreviewViewPlan | null => currentEntry(target)?.plan ?? null;
  /**
   * PV-1d 段階 B: 今表示している view を作った組の記録（見出しのページを読む・書く先）。設定を変えて新しい組を準備している間も、
   * 古い view で読んだページ数・見出しのページは古い組の記録へ書く（新しい組の記録に、別の組版の数を混ぜない）。
   */
  const currentRecord = (target: LoadedSession | null): BookCountRecord | null => currentEntry(target)?.record ?? null;

  // ─── PV-1d 段階 B: 「正確にする」 ─────────────────────────────────────────────────
  /** 原稿と設定の組ごとの、数えた結果の記録（この窓が開いている間だけ。新しいものから 5 組）。 */
  const countCache = createBookCountCache();
  let countState: CountState = { status: "idle" };
  /** 数えている Book の session（止めたら `null`）。 */
  let countSession: LoadedSession | null = null;
  /** 今の数える view（1 度に 1 つだけ）。 */
  let countTask: { cancel: () => void } | null = null;
  /** 遷移の版（待っている間に止めた・次の 1 回分へ進んだら、古い結果を捨てる）。 */
  let countToken = 0;

  /** 「正確にする」を押せない理由（読めない章・補いが入っていない view・まだ確かめている view）。押せるなら `null`。 */
  const countBlockedOf = (target: LoadedSession | null): ExportPreviewCountBlocked => {
    if (!target || target.source.kind !== "book") return null;
    if (target.source.chapters.some((chapter) => chapter.markdown === null)) return "unreadable";
    const continuity = surface?.snapshot().continuity ?? "pending";
    if (continuity === "unavailable") return "unsupported";
    if (continuity !== "installed" || phase !== "ready" || !currentPlan(target) || !target.countRecord) return "pending";
    return null;
  };

  /** 数える 1 回分の並び（章を 3 つずつ。最後に扉・目次）。 */
  type CountStep = { kind: "chapters"; indexes: number[] } | { kind: "front" };
  const countSteps = (target: LoadedSession): CountStep[] => {
    const record = target.countRecord;
    const prepared = target.bookPrepared;
    if (!record || !prepared) return [];
    const steps: CountStep[] = planCountBatches({ available: prepared.available, record }).map((indexes) => ({ kind: "chapters", indexes }));
    if (prepared.front && record.frontPages === null) steps.push({ kind: "front" });
    return steps;
  };

  /** 数えた章（ページ数と見出しのページが分かっている、読めた章）と、読めた章の数（帯の「12 / 30 章」）。 */
  const countProgressOf = (target: LoadedSession): { done: number; total: number } => {
    const record = target.countRecord;
    const available = target.bookPrepared?.available ?? [];
    const total = available.filter(Boolean).length;
    const done = record ? available.filter((ok, index) => ok && record.chapterPages.has(index) && record.headingsComplete.has(index)).length : 0;
    return { done, total };
  };

  const dispatchCount = (event: CountEvent): void => {
    const result = countTransition(countState, event);
    if (result.state === countState && result.effects.length === 0) return;
    countState = result.state;
    countToken += 1;
    const token = countToken;
    for (const effect of result.effects) {
      if (effect === "close-view") {
        countTask?.cancel();
        countTask = null;
      } else if (effect === "open-view") {
        void runCountStep(token).catch(() => countException(token));
      } else if (effect === "rebuild") {
        void rebuildCounted(token).catch(() => countException(token));
      } else {
        state = { ...state, notice: "count-failed", noticeRevision: state.noticeRevision + 1 };
      }
    }
    if (countState.status === "idle") countSession = null;
    push();
  };

  /** 数える処理の例外（準備の文書が壊れているなど）: 止めて知らせる（表示はそのまま）。作り直しの途中なら、作り直しを終えたことにする。 */
  const countException = (token: number): void => {
    if (token !== countToken) return;
    lastCountFailure = "exception";
    dispatchCount(countState.status === "rebuilding" ? { kind: "rebuilt" } : { kind: "fail" });
  };
  /**
   * 番号を出すときの計画。PV-1d 追記 1: ホストの page counter の補いが入っていない view では、番号を正確と出さない（すべて目安）。
   */
  const numberingPlan = (plan: BookPreviewViewPlan | null): BookPreviewViewPlan | null => {
    if (!plan) return null;
    return surface?.snapshot().continuity === "installed" ? plan : { ...plan, exact: plan.exact.map(() => false) };
  };
  /** PV-1d: 目次で選んだ文書（見開きで 2 つの文書にまたがるとき、今見ている所にする。ページの操作・作り直しで外す）。 */
  let preferredPart: BookPreviewPart | null = null;
  /** PV-1c: ページの場所を押した回数（状態の `pageClick` の版。開き直しても続ける）。 */
  let pageClickCounter = 0;
  /** PV-1c 追記 1: 目立たせる枠を消した回数（状態の `highlightDismissRevision`。開き直しても続ける）。 */
  let dismissCounter = 0;

  const currentBounds = (): ExportPreviewContentBounds => {
    if (bounds) return bounds;
    const size = window?.contentSize() ?? { width: 0, height: 0 };
    return {
      x: EXPORT_PREVIEW_DEFAULT_SIDEBAR_WIDTH,
      y: EXPORT_PREVIEW_DEFAULT_TOOLBAR_HEIGHT,
      width: Math.max(0, size.width - EXPORT_PREVIEW_DEFAULT_SIDEBAR_WIDTH - EXPORT_PREVIEW_DEFAULT_INSPECTOR_WIDTH),
      height: Math.max(0, size.height - EXPORT_PREVIEW_DEFAULT_TOOLBAR_HEIGHT - EXPORT_PREVIEW_DEFAULT_STATUS_HEIGHT),
    };
  };

  /** PV-2b-1: Book の扉・目次の後に白紙を足すか（効く値。原稿の形では足さない）。 */
  const frontPaddingOfBook = (book: LoadedSession): boolean => {
    const first = book.bookPrepared?.chapters.values().next().value as PreparedPublicationPdf | undefined;
    return first ? pagedLayoutPagination(first.layout, false).frontPadding : true;
  };

  const compose = (): ExportPreviewState => {
    const snapshot = surface?.snapshot() ?? null;
    // PV-1d: Book の今見ている所は、表示中のページ（Core の状態）と今の view の計画から、状態を送るたびに作る。
    const plan = state.scope === "book" ? numberingPlan(currentPlan(session)) : null;
    const record = currentRecord(session);
    const location = plan && session && snapshot && record
      ? resolveBookPreviewLocation({ refs: snapshot.shownRefs, plan, chapterTocs: session.chapterTocs, headingPages: record.headingPages, preferred: preferredPart })
      : state.location;
    // PV-1d 段階 B: 数えている間の進み具合・押せない理由・全ページ（番号がすべて正確な view のときだけ）。
    const book = state.scope === "book" && session?.source.kind === "book" ? session : null;
    const counting = book && countState.status !== "idle" && countSession === book
      ? (countState.status === "rebuilding" ? { done: countProgressOf(book).total, total: countProgressOf(book).total } : countProgressOf(book))
      : null;
    const totalPages = book && plan && record && book.bookPrepared && plan.exact.every(Boolean)
      ? computeBookTotalPages({
        starts: plan.starts,
        chapterPages: record.chapterPages,
        available: book.bookPrepared.available,
        front: plan.parts.some((part) => part.kind === "front"),
        frontPages: record.frontPages,
        frontPadding: frontPaddingOfBook(book),
      })
      : null;
    const zoom: ExportPreviewState["zoom"] = snapshot && snapshot.zoom.mode === "manual"
      ? { mode: "manual", percent: Math.round(snapshot.zoom.factor * 100) }
      : { mode: "fit" };
    return {
      ...state,
      uiLanguageMode: deps.uiLanguageMode(),
      phase,
      error,
      progress: phase === "error" ? null : snapshot?.progress ?? (phase === "preparing" ? { pages: 0, fraction: 0 } : null),
      // PV-1d: Book の番号はノンブルと同じ（`location.numbers`。扉・目次だけのページでは空）。
      page: snapshot && snapshot.shownPages.length > 0
        ? (state.scope === "book" ? { shown: location?.numbers ?? [], total: null } : { shown: snapshot.shownPages, total: snapshot.totalPages })
        : null,
      location,
      viewMode: snapshot?.viewMode ?? "single",
      zoom,
      navigating: snapshot?.navigating ?? false,
      counting,
      countBlocked: book ? countBlockedOf(book) : null,
      totalPages,
      epub: epubTab.state(),
    };
  };

  const push = (): void => {
    state = { ...compose(), revision: state.revision + 1 };
    if (window && !window.isDestroyed()) window.sendState(state);
  };

  const notify = (notice: ExportPreviewNoticeKind): void => {
    state = { ...state, notice, noticeRevision: state.noticeRevision + 1 };
    push();
  };

  const fail = (kind: ExportPreviewErrorKind): void => {
    // 前の表示を残すと、窓の UI の知らせが中身の view に隠れる。組めなかったときは、見せている view も外す。
    surface?.clear();
    phase = "error";
    error = kind;
    push();
  };

  const stopSettingsTimer = (): void => {
    if (settingsTimer !== null) clearTimer(settingsTimer);
    settingsTimer = null;
  };

  /** PV-1c 追記 1: 目立たせる枠を消す（ページの外を押した・中身の view で Esc）。窓の UI へ版で知らせるだけ。 */
  const dismissHighlight = (): void => {
    dismissCounter += 1;
    state = { ...state, highlightDismissRevision: dismissCounter };
    push();
  };

  /** 中身の view で押したキーを、窓の UI と同じ対応でページの操作に変える。 */
  const onKey = (input: Parameters<typeof resolveExportPreviewKeyAction>[0]): boolean => {
    // PV-4a: PDF のタブでないときは、PDF のキーの対応を使わない。
    if (state.format !== "pdf") return false;
    // Esc は目立たせる枠を消すだけ（止めない）。
    if (isExportPreviewDismissKey(input)) {
      dismissHighlight();
      return false;
    }
    const writingMode = state.summary?.writingMode ?? state.layoutWritingMode;
    const current = surface;
    if (!writingMode || !current) return false;
    const snapshot = current.snapshot();
    if (!snapshot.shown) return false;
    // PV-1d: ↑ ↓ は「画面に合わせる」の間だけ（拡大している間は、中の scroll のまま）。
    const action = resolveExportPreviewKeyAction(input, writingMode, { fitToScreen: snapshot.zoom.mode === "fit" });
    if (!action) return false;
    void pageAction(current, action);
    return true;
  };

  /** PV-4a: 今の Web Book の入力（窓の写し・文書のパス・設定）。S7a と同じ検査を通した設定だけを使う。 */
  const webBookInput = (): ExportPreviewWebBookBuildInput | null => {
    const target = session;
    if (!target || target.source.kind !== "document" || !webBookValues) return null;
    const options = parseSingleDocumentWebBookOptions(
      toSingleDocumentWebBookOptions(latestWebBookSelection ?? webBookValues.selection, webBookValues.fields),
    );
    if (!options) return null;
    return { request: target.source.payload.request, documentPath: target.source.payload.documentPath, options };
  };

  /**
   * PV-4a2: Book の Web Book の書き出しの要求（今の設定の欄の値。Book の書き出しの IPC と同じ形を作り、同じ検査を通す）。
   * Book の窓でない・値が無い・検査を通らなければ `null`。
   */
  const bookWebBookPayload = (args: ExportPreviewWebBookExportArgs | null): ParsedBookExportIpcPayload | null => {
    const target = session;
    if (!target || target.source.kind !== "book" || !bookWebBookValues) return null;
    const selection = latestWebBookSelection ?? bookWebBookValues.selection;
    return parseBookExportIpcPayload({
      filePath: target.source.filePath,
      selector: { bookId: target.source.bookId },
      format: "webBook",
      options: toBookWebBookExportOptions(selection, bookWebBookValues.fields, {
        outputProfile: args?.outputProfile ?? selection.webBookOutputProfile,
        capacityWarningsAcknowledged: args?.capacityWarningsAcknowledged ?? false,
      }),
    });
  };

  /** PV-4a2: 今の Book の Web Book の入力（開いた・読み直した時点の章の写しと、今の設定の欄の値）。 */
  const bookWebBookInput = (): ExportPreviewBookWebBookBuildInput | null => {
    const target = session;
    if (!target || target.source.kind !== "book") return null;
    const payload = bookWebBookPayload(null);
    if (!payload) return null;
    return { projectRoot: target.source.projectRoot, book: target.source.book, chapters: target.source.chapters, request: payload.request };
  };

  /** PV-4a2: 今の窓の Web Book のタブの値（設定の欄の初期値。単体の文書・Book のどちらか。押せなければ `null`）。 */
  const webBookOpenSelection = (): ExternalExportOptionsSelection | null => (webBookValues ?? bookWebBookValues)?.selection ?? null;

  /** PV-4a: Web Book の view の矩形（届く前は、PDF の矩形を左の欄の分だけ広げた形）。 */
  const webBookViewBounds = (): ExportPreviewContentBounds => {
    if (webBookBounds) return webBookBounds;
    const base = currentBounds();
    return { x: 0, y: base.y, width: base.width + base.x, height: base.height };
  };

  /** PV-4a: 選んでいるタブの view だけを見せる（窓の UI の対話の間はどちらも隠す）。 */
  const applyVisibility = (): void => {
    const visibility = resolveExportPreviewViewVisibility({ format: state.format, contentHidden });
    surface?.setHidden(!visibility.pdf);
    webBookPane?.setVisible(visibility.webBook);
    epubTab.setVisible(visibility.epub);
  };

  const disposeWebBook = (): void => {
    webBookPane?.dispose();
    webBookPane = null;
    webBookBounds = null;
  };

  /** PV-4a2: 単体の文書と Book で共通の、Web Book の view の置き場所と知らせ。 */
  const webBookPaneShared = (window: ExportPreviewWindowPort): Omit<ExportPreviewWebBookPaneDeps, "input" | "build"> => ({
    environment: deps.environment,
    host: {
      attach: (view, below) => window.attach(view, below),
      detach: (view) => window.detach(view),
      bounds: webBookViewBounds,
    },
    onStatus: (status) => {
      if (!state.webBook) return;
      state = { ...state, webBook: { ...state.webBook, phase: status.phase, error: status.error } };
      push();
    },
    onFocus: () => surface?.noteContentFocus(),
    onStrayFocus: () => surface?.strayFocused(),
    setTimeout: setTimer,
    clearTimeout: clearTimer,
    debounceMs,
  });

  const ensureWebBookPane = (window: ExportPreviewWindowPort): ExportPreviewWebBookPane | null => {
    if (webBookPane) return webBookPane;
    // PV-4a2: 単体の文書と Book は、入力と HTML を作る関数だけが違う（同じ view・同じ作り直し）。窓を開き直すと壊すので、
    // 1 つの pane は 1 つの窓の中身（単体の文書か Book か）だけを持つ。
    const shared = webBookPaneShared(window);
    if (session?.source.kind === "book") {
      const buildBook = deps.buildBookWebBook;
      if (!buildBook) return null;
      webBookPane = createExportPreviewWebBookPane({ ...shared, input: bookWebBookInput, build: buildBook });
      return webBookPane;
    }
    const build = deps.buildWebBook;
    if (!build) return null;
    webBookPane = createExportPreviewWebBookPane({ ...shared, input: webBookInput, build });
    return webBookPane;
  };

  const ensureWindow = (): ExportPreviewWindowPort => {
    if (window && !window.isDestroyed()) {
      window.reveal();
      return window;
    }
    bounds = null;
    const created = deps.createWindow({
      onClosed: () => {
        if (window !== created) return;
        stopSettingsTimer();
        dispatchCount({ kind: "close" });
        countCache.clear();
        surface?.dispose();
        surface = null;
        disposeWebBook();
        epubTab.dispose();
        session = null;
        latestSelection = null;
        loadCounter += 1;
        window = null;
        bounds = null;
        phase = "idle";
        error = null;
        state = createInitialExportPreviewState(deps.uiLanguageMode());
        void deps.environment.clearStorage();
      },
    });
    window = created;
    surface = createExportPreviewSurface({
      environment: deps.environment,
      host: {
        attach: (view, below) => created.attach(view, below),
        detach: (view) => created.detach(view),
        bounds: currentBounds,
        windowFocused: () => !created.isDestroyed() && (created.isFocused?.() ?? false),
        focusUi: () => created.focusUi?.(),
        ...(created.focusedWebContentsId
          ? {
            focusedWebContentsId: () => created.focusedWebContentsId?.() ?? null,
            uiWebContentsId: () => (created.isDestroyed() ? null : created.uiWebContentsId?.() ?? null),
          }
          : {}),
        // PV-4a: Web Book のタブでは、Web Book の view が中身（focus の行き場）。
        alternateContent: () => (state.format === "webBook" && webBookPane
          ? { webContentsId: webBookPane.webContentsId(), focus: () => webBookPane?.focus() }
          // PV-4b: EPUB のタブでは、EPUB の view が中身。
          : state.format === "epub" && epubTab.pane()
            ? { webContentsId: epubTab.webContentsId(), focus: () => epubTab.focus() }
            : null),
      },
      onChange: push,
      onKey,
      prewarm: prewarmEnabled,
      appearance: { around: deriveExportPreviewAroundColor(state.uiTheme), highlight: exportPreviewHighlightColor(state.uiTheme) },
      // PV-1c: ページの場所を押した。窓の UI は版が変わったらその分類を開く。
      onPageClick: (target) => {
        pageClickCounter += 1;
        state = { ...state, pageClick: { target, revision: pageClickCounter } };
        push();
      },
      // PV-1c 追記 1: ページの外を押した。目立たせる枠だけを消す（窓の UI が、版が増えたら消す。分類は開いたまま）。
      onPageOutside: dismissHighlight,
    });
    return created;
  };

  const mapPrepareFailure = (
    source: ExportPreviewSource,
    result: Exclude<PublicationPdfPrepareResult, { kind: "ok" }>,
  ): ExportPreviewErrorKind => {
    switch (result.kind) {
      case "missing-chapters":
        return "missing-chapters";
      case "asset-validation-failed":
        return source.kind === "document" && source.sourceDocumentUnavailable() ? "source-document-unavailable" : "asset-error";
      case "invalid-characters":
        return "invalid-characters";
      case "layout-does-not-fit":
        return "layout-does-not-fit";
      default:
        return "internal-error";
    }
  };

  /** 準備の cache と章のページの数を捨てる（前段の数は `keepFrontPages` のときだけ残す）。 */
  const resetCaches = (target: LoadedSession, keepFrontPages: boolean): void => {
    // RELEASE-FIX1 D2: 中身を消さずに差し替える。準備の途中の古い結果は、外した cache へ入り、新しい組に混ざらない。
    target.prepared = new Map();
    // PV-1d 段階 B: 章のページ数・見出しのページは、原稿と設定の組の記録（窓が開いている間の置き場）のもの。消さずに外し、
    // 次の準備で、その組の鍵の記録をつなぎ直す（設定を元に戻したら、数え直さずに使える）。
    target.measuredPages = new Map();
    target.headingPages = new Map();
    target.headingsComplete = new Set();
    target.countRecord = null;
    target.bookPrepared = null;
    target.chapterTocs.clear();
    if (!keepFrontPages) target.frontPages.clear();
  };

  /** 準備する（cache があれば使う）。失敗は呼び出し側が扱う。 */
  const prepareCached = async (
    target: LoadedSession,
    key: string,
    input: PublicationPdfPrepareInput,
  ): Promise<PublicationPdfPrepareResult> => {
    const cache = target.prepared;
    const cached = cache.get(key);
    if (cached) return { kind: "ok", prepared: cached };
    const phases: Partial<Record<PublicationPdfPreparePhase, number>> = {};
    const started = performance.now();
    const result = await deps.prepare({
      ...input,
      onPhase: (name, elapsed) => {
        phases[name] = (phases[name] ?? 0) + elapsed;
      },
    });
    deps.onPrepared?.({ key, totalMs: performance.now() - started, phases });
    if (result.kind === "ok") {
      cache.set(key, result.prepared);
      // PV-1c: この文書の柱・ノンブルの箱（書き出しの紙面の CSS と同じ計画）。
      boxRolesOf.set(result.prepared, pagedMarginBoxRoles({
        layout: result.prepared.layout,
        writingMode: result.prepared.layout.writingMode,
        pageNumbers: input.pageNumbers,
        furniture: input.furniture,
        ...(input.manuscriptFurniture ? { manuscriptFurniture: input.manuscriptFurniture } : {}),
      }));
    }
    return result;
  };

  /** PV-2b-1: 見開きの表示だけの白紙（PV-1d 追記 5）を足すか。原稿の形（片面）では足さない。 */
  const spreadBlanksOf = (layout: PreparedPublicationPdf["layout"]): { spreadBlanks?: false } =>
    pagedLayoutPrintForm(layout) === "manuscript" ? { spreadBlanks: false } : {};

  const summaryOf = (prepared: PreparedPublicationPdf): ExportPreviewState["summary"] => {
    const layout = prepared.layout;
    return {
      paperSize: layout.paperSize,
      orientation: layout.orientation,
      writingMode: layout.writingMode,
      columns: layout.composition.columns,
      charsPerLine: layout.composition.charsPerLine,
      linesPerColumn: layout.composition.linesPerColumn,
      fontSizePt: layout.fontSizePt,
      fontSizeAuto: layout.fontSizeAuto,
    };
  };

  /** 単体の文書を組む（P-b。PV-1a〜1c のまま）。 */
  const loadDocument = async (target: LoadedSession, source: ExportPreviewDocumentSource, anchor: PreviewAnchor | null): Promise<void> => {
    loadCounter += 1;
    const mine = loadCounter;
    const stale = (): boolean => mine !== loadCounter || session !== target || surface === null;
    phase = "preparing";
    error = null;
    push();

    const key = "document";
    const input = buildDocumentPreviewPrepareInput(source);
    const result = await prepareCached(target, key, input);
    if (stale()) return;
    if (result.kind !== "ok") {
      fail(mapPrepareFailure(source, result));
      return;
    }
    const prepared = result.prepared;
    state = { ...state, summary: summaryOf(prepared), toc: prepared.toc.map(({ level, text, id }) => ({ level, text, id })) };

    let files: PdfPrintFiles;
    // PV-2b-1: 原稿の形は扉・目次の後に白紙を足さない（扉・目次だけの文書も数えない。書き出しと同じ効く値）。
    if (prepared.frontVariants && pagedLayoutPagination(prepared.layout, false).frontPadding) {
      // 扉・目次があるときは、書き出しと同じく扉・目次だけの文書を数えて、本文の 1 ページ目を奇数ページにする文書を選ぶ。
      let frontPages = target.frontPages.get(key);
      if (frontPages === undefined) {
        phase = "rendering";
        push();
        frontPages = await surface!.countPages(prepared.frontVariants.frontOnly);
        if (stale()) return;
        target.frontPages.set(key, frontPages);
      }
      // 数えられなければ、空の要素を足さない（書き出しの前段と同じ）。
      files = frontPages !== null && frontPaddingNeeded(frontPages) ? prepared.frontVariants.padded : prepared.files;
    } else {
      files = prepared.files;
    }

    // 見ていた位置: 目次の id へ移り、そのページより先を見ていたなら、先頭の字を含むページへ進む。
    const targetId = anchor?.id !== null && anchor?.id !== undefined && state.toc.some((entry) => entry.id === anchor.id) ? anchor.id : null;
    const seek = anchor && anchor.offset > 0 && anchor.headText.length > 0 ? { text: anchor.headText, maxSteps: seekStepsFor(anchor) } : null;
    phase = "rendering";
    push();
    const shown = await surface!.show({
      files,
      renderAllPages: false,
      target: targetId !== null ? { documentUrl: SINGLE_DOCUMENT_URL, spineIndex: null, id: targetId } : null,
      seek,
      marginBoxRoles: boxRolesOf.get(prepared) ?? [],
      ...spreadBlanksOf(prepared.layout),
    });
    if (stale()) return;
    if (shown.kind === "failed") {
      fail("render-failed");
      return;
    }
    if (shown.kind === "shown") {
      phase = "ready";
      push();
    }
  };

  /** PV-1d: Book の状態のアウトラインと今見ている所を、今の view の計画から作り直す。 */
  const updateBookState = (target: LoadedSession): void => {
    const plan = numberingPlan(currentPlan(target));
    const record = currentRecord(target);
    if (target.source.kind !== "book" || !plan || !record || session !== target) return;
    const chapters = target.source.chapters.map((chapter) => ({ title: chapter.title, available: chapter.markdown !== null }));
    const outline = buildBookPreviewOutline({
      chapters,
      plan,
      chapterTocs: target.chapterTocs,
      headingPages: record.headingPages,
    });
    const snapshot = surface?.snapshot() ?? null;
    const location = snapshot
      ? resolveBookPreviewLocation({ refs: snapshot.shownRefs, plan, chapterTocs: target.chapterTocs, headingPages: record.headingPages, preferred: preferredPart })
      : null;
    state = { ...state, outline, location };
  };

  /** PV-1d: 今の view の、文書の番号 → 目次の項目の id（章の始まりの印を含む。扉・目次は空）。 */
  const idsBySpine = (target: LoadedSession): string[][] =>
    (currentPlan(target)?.parts ?? []).map((part) => (part.kind === "chapter" ? (target.chapterTocs.get(part.index) ?? []).map((entry) => entry.id) : []));

  let outlineRefreshing = false;
  let outlineRefreshAgain = false;

  /**
   * PV-1d: 移動の後・表示の後に、Core が組み終えた章のページ数と、表示中の章・組み終えた章の見出しのページを読み、状態を作り直す。
   * 読むのは 1 つずつ（重なったら、終わった後にもう一度読む）。
   */
  const refreshBookLocation = async (): Promise<void> => {
    const target = session;
    const current = surface;
    if (!target || !current || target.source.kind !== "book" || !currentPlan(target)) return;
    if (outlineRefreshing) {
      outlineRefreshAgain = true;
      return;
    }
    outlineRefreshing = true;
    try {
      do {
        outlineRefreshAgain = false;
        const plan: BookPreviewViewPlan | null = currentPlan(target);
        const record = currentRecord(target);
        if (!plan || !record || session !== target) break;
        const snapshot = current.snapshot();
        const spines = snapshot.spines ?? [];
        const ids = idsBySpine(target);
        const wanted = new Set<number>(snapshot.shownRefs.map((ref) => ref.spineIndex));
        spines.forEach((spine, index) => {
          const part = plan.parts[index];
          if (spine.complete && part?.kind === "chapter" && !record.headingsComplete.has(part.index)) wanted.add(index);
        });
        const requests = [...wanted]
          .filter((index) => plan.parts[index]?.kind === "chapter" && (ids[index]?.length ?? 0) > 0)
          .map((index) => ({ spine: index, ids: ids[index] }));
        const reply = await current.readOutline(requests);
        if (session !== target || currentPlan(target) !== plan) break;
        const latest = reply?.spines ?? spines;
        latest.forEach((spine, index) => {
          const part = plan.parts[index];
          if (part?.kind !== "chapter" || !spine.complete || spine.pages < 1) return;
          record.chapterPages.set(part.index, spine.pages);
          // 目次の項目が無い章は、組み終えたら見出しも全部読んだことになる（数え直さない）。
          if ((ids[index]?.length ?? 0) === 0) record.headingsComplete.add(part.index);
        });
        // PV-1d 段階 B: 番号がすべて正確な view の扉・目次を組み終えたら、そのページ数を記録する（目次の番号は書き出しと同じ。
        // 数える view で扉・目次を数え直さない）。
        const frontIndex = plan.parts.findIndex((part) => part.kind === "front");
        const frontSpine = frontIndex >= 0 ? latest[frontIndex] : undefined;
        if (frontSpine?.complete && frontSpine.pages >= 1 && plan.exact.every(Boolean) && record.frontPages === null) record.frontPages = frontSpine.pages;
        for (const found of reply?.found ?? []) {
          const part = plan.parts[found.spine];
          if (part?.kind !== "chapter") continue;
          const known = record.headingPages.get(part.index) ?? new Map<string, number>();
          for (const [id, page] of found.pages) known.set(id, page);
          record.headingPages.set(part.index, known);
          if (latest[found.spine]?.complete) record.headingsComplete.add(part.index);
        }
        updateBookState(target);
        push();
      } while (outlineRefreshAgain);
    } finally {
      outlineRefreshing = false;
    }
  };

  /**
   * PV-1d: 扉・目次の文書のファイル（扉・目次のフォルダへ移し、目次の番号を開始ページと見出しのページから CSS で足す）。表示の
   * view と数える view で同じものを使う。
   */
  const buildFrontFiles = (
    frontPrepared: PreparedPublicationPdf,
    starts: readonly number[],
    available: readonly boolean[],
    headingPages: ReadonlyMap<number, ReadonlyMap<string, number>>,
  ): PdfPrintFiles => {
    const folder = bookPreviewPartFolder({ kind: "front" });
    const frontOnly = frontPrepared.frontVariants!.frontOnly;
    const xhtml = Buffer.from(frontOnly.get(PDF_PRINT_DOCUMENT_PREFIX + PRINT_DOCUMENT_PATH)?.bytes ?? new Uint8Array()).toString("utf8");
    const css = buildFrontTocNumberCss(collectFrontTocLinks(xhtml), (link) => {
      if (link.chapterIndex >= starts.length || !available[link.chapterIndex]) return null;
      const start = starts[link.chapterIndex];
      if (link.localId === BOOK_PREVIEW_CHAPTER_ROOT_ID) return start;
      const pageIndex = headingPages.get(link.chapterIndex)?.get(link.localId);
      return pageIndex === undefined ? null : start + pageIndex;
    });
    const relocated = relocatePreviewFiles(frontOnly, folder);
    return css.length > 0 ? withAppendedFolderStylesheet(relocated, folder, PRINT_STYLESHEET_PATH, css) : relocated;
  };

  /** PV-1d 段階 B: 記録のページ数からの開始ページ（前のすべての章が分かっていれば正確）。 */
  const startPlanOf = (target: LoadedSession, layout: PreparedPublicationPdf["layout"], available: readonly boolean[], record: BookCountRecord) =>
    planBookStartPages({
      weights: target.weights,
      available,
      measuredPages: record.chapterPages,
      pageCapacity: layout.composition.charsPerLine * layout.composition.linesPerColumn * layout.composition.columns,
      // PV-2b-1: 奇数ページ起こしは効く値（原稿の形ではしない）。
      oddPageStart: pagedLayoutPagination(layout, target.source.kind === "book" ? target.source.options.pdf.oddPageStart : false).oddPageStart,
    });

  /** PV-1d: Book を組む（章ごとの文書を並べる。P-e）。 */
  const loadBook = async (target: LoadedSession, source: ExportPreviewBookSource, anchor: BookAnchor | null): Promise<void> => {
    loadCounter += 1;
    // 作り直した view は、見ていた文書を今見ている所にする（見開きでも）。
    preferredPart = anchor?.current ?? anchor?.part ?? null;
    const mine = loadCounter;
    const stale = (): boolean => mine !== loadCounter || session !== target || surface === null;
    phase = "preparing";
    error = null;
    push();

    const available = source.chapters.map((chapter) => chapter.markdown !== null);
    if (!available.some(Boolean)) {
      fail("missing-chapters");
      return;
    }
    // 章ごとの準備（書き出しの章だけの準備と同じ。扉・目次は出さない）。
    const chapterPrepared = new Map<number, PreparedPublicationPdf>();
    for (let index = 0; index < source.chapters.length; index += 1) {
      if (!available[index]) continue;
      const result = await prepareCached(target, "chapter:" + String(index), buildBookPreviewPrepareInput(source, index));
      if (stale()) return;
      if (result.kind !== "ok") {
        fail(mapPrepareFailure(source, result));
        return;
      }
      chapterPrepared.set(index, result.prepared);
      target.chapterTocs.set(index, result.prepared.toc.map(({ level, text, id }) => ({ level, text, id })));
    }
    // 扉・目次（出す設定で、すべての章を読めたときだけ。全体の準備の `frontVariants.frontOnly`）。
    let front: PreparedPublicationPdf | null = null;
    if (available.every(Boolean) && bookPreviewIncludesFront(source)) {
      const result = await prepareCached(target, "front", buildBookPreviewPrepareInput(source, null));
      if (stale()) return;
      if (result.kind === "ok" && result.prepared.frontVariants) front = result.prepared;
    }

    // PV-1d 段階 B: 原稿と設定の組（並べる文書のファイル・奇数ページ起こし・出力の版）の記録をつなぐ。設定を元に戻したら、数えた
    // 結果をそのまま使う（数え直さない）。PV-2b-1: 奇数ページ起こしは効く値で、原稿の形は印刷の形も鍵に入れる。
    const firstLayout = (chapterPrepared.values().next().value as PreparedPublicationPdf).layout;
    const record = countCache.take(computeBookCountKey({
      chapters: [...chapterPrepared].map(([index, prepared]) => ({ index, files: prepared.files })),
      front: front?.frontVariants?.frontOnly ?? null,
      oddPageStart: pagedLayoutPagination(firstLayout, source.options.pdf.oddPageStart).oddPageStart,
      ...(pagedLayoutPrintForm(firstLayout) === "manuscript" ? { printForm: "manuscript" as const } : {}),
    }));
    target.countRecord = record;
    target.measuredPages = record.chapterPages;
    target.headingPages = record.headingPages;
    target.headingsComplete = record.headingsComplete;
    target.bookPrepared = { chapters: chapterPrepared, front, available };

    const first = chapterPrepared.values().next().value as PreparedPublicationPdf;
    const layout = first.layout;
    const parts = planBookPreviewParts({ front: front !== null, available });
    const startPlan = startPlanOf(target, layout, available, record);
    const plan: BookPreviewViewPlan = { parts, starts: startPlan.starts, exact: startPlan.exact };

    // 文書ごとにフォルダを分けて 1 つの job にまとめる。扉・目次の目次の番号は、この view の開始ページから出す。
    const filesOfPart = (part: BookPreviewPart): PdfPrintFiles =>
      part.kind === "chapter"
        ? relocatePreviewFiles(chapterPrepared.get(part.index)!.files, bookPreviewPartFolder(part))
        : buildFrontFiles(front!, plan.starts, available, record.headingPages);
    const files = combinePreviewFiles(parts.map(filesOfPart));
    const documents = parts.map((part) => ({
      documentPath: bookPreviewDocumentPath(part),
      startPage: part.kind === "front" ? 1 : plan.starts[part.index],
    }));

    // 見ていた位置: その文書の目次の id へ移り、そのページより先を見ていたなら、その文書の中で先頭の字を含むページへ進む。
    let spine = anchor ? parts.findIndex((part) => sameBookPreviewPart(part, anchor.part)) : -1;
    let anchorId = anchor?.id ?? null;
    if (spine < 0 || !anchor) {
      spine = -1;
      anchorId = null;
    }
    const anchorPart = spine >= 0 ? parts[spine] : null;
    const toc = anchorPart?.kind === "chapter" ? target.chapterTocs.get(anchorPart.index) ?? [] : [];
    if (anchorId !== null && !toc.some((entry) => entry.id === anchorId)) anchorId = anchorPart?.kind === "chapter" ? BOOK_PREVIEW_CHAPTER_ROOT_ID : null;
    const document: ExportPreviewSurfaceDocument = {
      files,
      renderAllPages: false,
      documents,
      target: anchorPart?.kind === "chapter" && anchorId !== null
        ? { documentUrl: bookPreviewDocumentUrl(anchorPart), spineIndex: spine, id: anchorId }
        : null,
      startAt: anchorPart?.kind === "front" ? { spineIndex: spine, pageIndex: 0 } : null,
      seek: anchor && spine >= 0 && anchor.offset > 0 && anchor.headText.length > 0
        ? { text: anchor.headText, maxSteps: seekStepsFor(anchor), spineIndex: spine }
        : null,
      marginBoxRoles: boxRolesOf.get(first) ?? [],
      ...spreadBlanksOf(first.layout),
    };

    state = {
      ...state,
      summary: summaryOf(first),
      toc: [],
    };
    // 新しい計画は、表示を差し替えた後に使う（差し替えまでは、今の表示の番号のまま）。
    planOf.set(document, { session: target, plan, record });
    phase = "rendering";
    push();
    const shown = await surface!.show(document);
    if (stale()) return;
    if (shown.kind === "failed") {
      fail("render-failed");
      return;
    }
    if (shown.kind === "shown") {
      phase = "ready";
      updateBookState(target);
      push();
      void refreshBookLocation();
    }
  };

  const load = (target: LoadedSession, anchor: PreviewAnchor | BookAnchor | null = null): Promise<void> =>
    target.source.kind === "document"
      ? loadDocument(target, target.source, anchor && !("part" in anchor) ? anchor : null)
      : loadBook(target, target.source, anchor && "part" in anchor ? anchor : null);

  /** 見ていた位置を読む（同じ文書を組み直すとき）。 */
  const captureAnchor = async (): Promise<PreviewAnchor | BookAnchor | null> => {
    const target = session;
    if (!surface || !target) return null;
    if (target.source.kind === "document") return surface.captureAnchor(state.toc.map((entry) => entry.id));
    const plan = currentPlan(target);
    if (!plan) return null;
    const anchor = await surface.captureSpineAnchor(idsBySpine(target));
    const part = anchor ? plan.parts[anchor.spine] : undefined;
    return anchor && part ? { part, id: anchor.id, offset: anchor.offset, headText: anchor.headText, current: compose().location?.part ?? null } : null;
  };

  /** PV-1d 段階 B: 最後に失敗した理由と、数える view を開いた回数（試験・診断）。 */
  let lastCountFailure: string | null = null;
  let countViewsOpened = 0;

  /**
   * PV-1d 段階 B: 数える 1 回分（章を 3 つずつ、最後に扉・目次）。数える view には、記録のページ数から出した開始ページを渡す（前の
   * 章を先に数えるので、正確な開始ページになる）。結果は今の組の記録へ書く（表示の番号は、作り直すまで今の view の計画のまま）。
   */
  const runCountStep = async (token: number): Promise<void> => {
    const target = countSession;
    const current = surface;
    const record = target?.countRecord ?? null;
    const prepared = target?.bookPrepared ?? null;
    if (!target || !current || !record || !prepared || target.source.kind !== "book") {
      lastCountFailure = "no-session";
      dispatchCount({ kind: "fail" });
      return;
    }
    const step = countSteps(target)[0];
    if (!step) {
      dispatchCount({ kind: "counted", remaining: false });
      return;
    }
    const first = prepared.chapters.values().next().value as PreparedPublicationPdf;
    const starts = startPlanOf(target, first.layout, prepared.available, record).starts;
    const parts: BookPreviewPart[] = step.kind === "chapters" ? step.indexes.map((index) => ({ kind: "chapter", index })) : [{ kind: "front" }];
    const request: ExportPreviewCountRequest = {
      files: combinePreviewFiles(parts.map((part) => (part.kind === "chapter"
        ? relocatePreviewFiles(prepared.chapters.get(part.index)!.files, bookPreviewPartFolder(part))
        : buildFrontFiles(prepared.front!, starts, prepared.available, record.headingPages)))),
      documents: parts.map((part) => ({ documentPath: bookPreviewDocumentPath(part), startPage: part.kind === "chapter" ? starts[part.index] : 1 })),
      ids: parts.map((part) => (part.kind === "chapter" ? (target.chapterTocs.get(part.index) ?? []).map((entry) => entry.id) : [])),
    };
    const task = current.countDocuments(request);
    countViewsOpened += 1;
    countTask = task;
    const result = await task.promise;
    if (token !== countToken || countSession !== target || target.countRecord !== record) return;
    countTask = null;
    // 止めるときは版を進めてから壊すので、同じ版のまま「キャンセルされた」が返るのは、表示が組めずに中身を片付けた（`clear`）
    // ときなど外から壊された場合。数える状態を残さずに止める。
    if (result.kind === "cancelled") {
      dispatchCount({ kind: "close" });
      return;
    }
    if (result.kind === "failed") {
      lastCountFailure = result.reason;
      dispatchCount({ kind: "fail" });
      return;
    }
    parts.forEach((part, spine) => {
      const pages = result.spines[spine].pages;
      if (part.kind === "front") {
        record.frontPages = pages;
        return;
      }
      record.chapterPages.set(part.index, pages);
      const known = record.headingPages.get(part.index) ?? new Map<string, number>();
      for (const [id, page] of result.headings[spine]) known.set(id, page);
      record.headingPages.set(part.index, known);
      record.headingsComplete.add(part.index);
    });
    updateBookState(target);
    dispatchCount({ kind: "counted", remaining: countSteps(target).length > 0 });
  };

  /** PV-1d 段階 B: 全部を数え終えたら、正確な開始ページで表示を作り直す（後ろで組み、見ていた位置へ戻る）。 */
  const rebuildCounted = async (token: number): Promise<void> => {
    const target = countSession;
    if (!target || session !== target) {
      dispatchCount({ kind: "rebuilt" });
      return;
    }
    const anchor = phase === "ready" ? await captureAnchor() : null;
    if (token !== countToken || session !== target) return;
    rebuilds += 1;
    await load(target, anchor);
    if (token !== countToken) return;
    dispatchCount({ kind: "rebuilt" });
  };

  /** まとめた設定で作り直す。 */
  const rebuild = async (version: number): Promise<void> => {
    const target = session;
    const selection = latestSelection;
    if (!target || !selection || version !== settingsVersion) return;
    const anchor = phase === "ready" ? await captureAnchor() : null;
    if (session !== target || version !== settingsVersion) return;
    // RELEASE-FIX1 D2: 待ちの後の `target.source` から作る。待ちの前に作ると、その間に読み直した原稿を古い写しで上書きする。
    const next = applySelection(target.source, selection);
    if (!next) {
      fail("internal-error");
      return;
    }
    const keepFrontPages = canReuseFrontPageCount(target.source.selection, selection);
    target.source = next;
    resetCaches(target, keepFrontPages);
    rebuilds += 1;
    await load(target, anchor);
  };

  /** 単体の文書を読み直す（開いた編集の窓に写しを頼む）。 */
  const reloadDocument = async (target: LoadedSession, source: ExportPreviewDocumentSource): Promise<void> => {
    if (state.sourceClosed) {
      notify("reload-source-closed");
      return;
    }
    state = { ...state, reloading: true };
    push();
    const answer = deps.reloadDocument ? await deps.reloadDocument(source) : null;
    if (session !== target) return;
    state = { ...state, reloading: false };
    if (!answer) {
      notify("reload-failed");
      return;
    }
    if (answer.kind !== "ok") {
      if (answer.kind === "source-closed") state = { ...state, sourceClosed: true };
      notify(answer.kind === "source-closed" ? "reload-source-closed"
        : answer.kind === "not-active" ? "reload-not-active"
          : answer.kind === "blocked" ? "reload-blocked"
            : "reload-failed");
      return;
    }
    const anchor = phase === "ready" ? await captureAnchor() : null;
    if (session !== target) return;
    // RELEASE-FIX1 D2: 待ちの後の `target.source` と、設定の欄の最新の値から作る（待ちの間に変えた設定を古い写しで上書きしない）。
    const current = target.source.kind === "document" ? target.source : source;
    // 書字方向は開いたときの値のまま（読み直しても変えない）。設定の欄の値は今の値で当て直す。
    const replaced: ExportPreviewDocumentSource = {
      ...current,
      payload: { ...current.payload, request: { ...answer.request, writingMode: current.payload.request.writingMode }, documentPath: answer.documentPath },
      ...(deps.resolveDocumentAssets ? deps.resolveDocumentAssets(answer.documentPath) : {}),
    };
    const next = applySelection(replaced, latestSelection ?? current.selection);
    if (!next || next.kind !== "document") {
      notify("reload-failed");
      return;
    }
    target.source = next;
    resetCaches(target, false);
    // PV-4a: Web Book を作る値も読み直した値にする（作れなかったときは前の値のまま）。
    if (webBookValues && answer.webBook) webBookValues = { ...webBookValues, fields: answer.webBook };
    state = { ...state, title: next.payload.request.title, manuscriptSheets: countSheets(next) };
    notify("reload-done");
    // PV-4a: Web Book のタブを開いたことがあれば、同じ写しで作り直す。PV-4b: EPUB のタブも（EPUB の選択は開いたときのまま）。
    webBookPane?.rebuild();
    epubTab.reload();
    await load(target, anchor);
  };

  /** Book を disk から読み直す。 */
  const reloadBook = async (target: LoadedSession, source: ExportPreviewBookSource): Promise<void> => {
    state = { ...state, reloading: true };
    push();
    const loaded = deps.reloadBook ? await deps.reloadBook(source) : { kind: "failed" as const };
    if (session !== target) return;
    state = { ...state, reloading: false };
    if (loaded.kind !== "ok") {
      notify("reload-failed");
      return;
    }
    let anchor = phase === "ready" ? await captureAnchor() : null;
    if (session !== target) return;
    // RELEASE-FIX1 D2: 単体の文書と同じく、待ちの後の `target.source` と、設定の欄の最新の値から作る。
    const current = target.source.kind === "book" ? target.source : source;
    const next = applySelection({ ...current, book: loaded.book, chapters: loaded.chapters }, latestSelection ?? current.selection);
    if (!next || next.kind !== "book") {
      notify("reload-failed");
      return;
    }
    // 章の数が変わって見ていた章が無くなったら、最初のページ。
    if (anchor && "part" in anchor && anchor.part.kind === "chapter" && anchor.part.index >= next.chapters.length) anchor = null;
    target.source = next;
    target.weights = next.chapters.map((chapter) => measureChapterWeight(chapter.markdown));
    resetCaches(target, false);
    state = {
      ...state,
      title: next.book.name,
      chapters: next.chapters.map((chapter) => ({ title: chapter.title, available: chapter.markdown !== null })),
      layoutWritingMode: layoutWritingModeOf(next),
      manuscriptSheets: countSheets(next),
    };
    notify(deps.isEditorDirty?.(next.openerId) ? "reload-book-dirty" : "reload-done");
    // PV-4a2: Web Book のタブを開いたことがあれば、読み直した章で作り直す（Web Book の値は開いたときのまま）。PV-4b: EPUB も。
    webBookPane?.rebuild();
    epubTab.reload();
    await load(target, anchor);
  };

  /** ページの操作（ボタン・キー）。Book は、移動の後に今見ている所を読み直す。 */
  const pageAction = async (current: ExportPreviewSurface, action: ExportPreviewPageAction): Promise<void> => {
    preferredPart = null;
    await current.page(action);
    if (session?.source.kind === "book") await refreshBookLocation();
  };

  /** PV-1d: アウトラインの項目へ移る（章をまたいで。view を作り直さない）。 */
  const goToOutline = async (target: LoadedSession, current: ExportPreviewSurface, destination: ExportPreviewOutlineTarget): Promise<boolean> => {
    const plan = currentPlan(target);
    if (!plan || target.source.kind !== "book") return false;
    const spine = plan.parts.findIndex((part) =>
      destination.kind === "front" ? part.kind === "front" : part.kind === "chapter" && part.index === destination.index);
    if (spine < 0) return false;
    const part = plan.parts[spine];
    preferredPart = part;
    if (part.kind === "front") {
      await current.goToPosition({ spineIndex: spine, pageIndex: 0 });
    } else {
      const id = destination.kind === "chapter" && destination.headingId !== null ? destination.headingId : BOOK_PREVIEW_CHAPTER_ROOT_ID;
      if (id !== BOOK_PREVIEW_CHAPTER_ROOT_ID && !(target.chapterTocs.get(part.index) ?? []).some((entry) => entry.id === id)) return false;
      await current.goToTarget({ documentUrl: bookPreviewDocumentUrl(part), spineIndex: spine, id });
    }
    await refreshBookLocation();
    return true;
  };

  /** PV-2b-2: 400 字詰めの換算（数えられなければ `null`）。 */
  const countSheets = (source: ExportPreviewSource): ExportPreviewState["manuscriptSheets"] => deps.manuscriptSheets?.(source) ?? null;

  /**
   * PV-2b-2: 自分のプリセットの保存・消す（開いた編集の窓に頼む）。答えの一覧を状態へ写して知らせる。開いた編集の窓が変わった
   * （別の窓から開き直した）ときは、答えを捨てる（今の一覧は、開き直したときの一覧）。
   */
  const requestPreset = async (
    action: "save" | "delete",
    run: (openerId: number) => Promise<ExportPreviewPresetAnswer | null>,
  ): Promise<void> => {
    const target = session;
    if (!target) return;
    const openerId = target.source.openerId;
    let answer: ExportPreviewPresetAnswer | null = null;
    try {
      answer = await run(openerId);
    } catch {
      answer = null;
    }
    if (!session || session.source.openerId !== openerId) return;
    if (answer?.kind === "presets") {
      state = { ...state, pdfPresets: answer.presets };
      notify(action === "save" ? "preset-saved" : "preset-deleted");
    } else if (answer?.kind === "rejected" && action === "save") {
      notify(PRESET_REFUSAL_NOTICES[answer.reason]);
    } else {
      notify(action === "save" ? "preset-save-failed" : "preset-delete-failed");
    }
  };

  const saveDefault = async ({ announceSuccess }: { announceSuccess: boolean }): Promise<boolean> => {
    const target = session;
    if (!target) return false;
    // PV-4a: 選んでいるタブの枠へ書く（Web Book のタブは `document.webBook`。PV-4a2: Book の窓は `book.webBook`）。
    // PV-4b: EPUB のタブは `document.epub`・`book.epub`（表紙は保存しない）。
    const webBook = state.format === "webBook" ? webBookOpenSelection() : null;
    const epub = state.format === "epub" ? epubTab.selection() : null;
    const selection = epub ?? (webBook ? latestWebBookSelection ?? webBook : latestSelection ?? target.source.selection);
    const saved = deps.saveDefault
      ? await deps.saveDefault(target.source.openerId, target.source.kind, selection, epub ? "epub" : webBook ? "webBook" : "pdf")
      : false;
    if (session !== target) return saved;
    if (!saved) notify("save-default-failed");
    else if (announceSuccess) notify("save-default-done");
    return saved;
  };

  return {
    open(source, title, uiTheme = null, pdfPresets = [], webBook = null, epub = null) {
      ensureWindow();
      // PV-4a: 開き直したら、Web Book の view を壊し、PDF のタブから始める。PV-4b: EPUB の view も壊し、表紙は「なし」から。
      disposeWebBook();
      epubTab.open(source.kind === "document" ? epub : source.epub ?? null);
      contentHidden = false;
      webBookValues = source.kind === "document" && deps.buildWebBook ? webBook : null;
      // PV-4a2: Book の窓の Web Book のタブ（開く要求の値。作る関数が無ければ押せない）。
      bookWebBookValues = source.kind === "book" && deps.buildBookWebBook ? source.webBook : null;
      latestWebBookSelection = webBookOpenSelection();
      // PV-1d 段階 B: 開き直したら、数えるのを止める（数える view を壊す）。
      dispatchCount({ kind: "close" });
      // 開き直したら、目立たせる場所を外す（窓の UI も分類をすべて畳む）。
      surface?.setHighlight(null);
      surface?.setAppearance({ around: deriveExportPreviewAroundColor(uiTheme), highlight: exportPreviewHighlightColor(uiTheme) });
      stopSettingsTimer();
      settingsVersion += 1;
      sessionCounter += 1;
      latestSelection = source.selection;
      const loaded: LoadedSession = {
        source,
        prepared: new Map(),
        frontPages: new Map(),
        measuredPages: new Map(),
        weights: source.kind === "book" ? source.chapters.map((chapter) => measureChapterWeight(chapter.markdown)) : [],
        headingPages: new Map(),
        headingsComplete: new Set(),
        chapterTocs: new Map(),
        countRecord: null,
        bookPrepared: null,
      };
      session = loaded;
      state = {
        ...createInitialExportPreviewState(deps.uiLanguageMode()),
        revision: state.revision,
        noticeRevision: state.noticeRevision,
        scope: source.kind,
        title,
        chapters: source.kind === "book"
          ? source.chapters.map((chapter) => ({ title: chapter.title, available: chapter.markdown !== null }))
          : [],
        sessionId: sessionCounter,
        initialSettings: source.selection,
        layoutWritingMode: layoutWritingModeOf(source),
        uiTheme,
        // 開いたときは押していない（版は `pageClickCounter` で開き直しても続ける）。
        pageClick: null,
        highlightDismissRevision: dismissCounter,
        pdfPresets,
        manuscriptSheets: countSheets(source),
        format: "pdf",
        webBook: webBookValues && source.kind === "document"
          ? {
            initialSettings: webBookValues.selection,
            phase: "idle",
            error: null,
            writingMode: source.payload.request.writingMode,
            autoTcy: webBookValues.fields.autoTcySnapshot,
          }
          : bookWebBookValues && source.kind === "book"
            ? {
              initialSettings: bookWebBookValues.selection,
              phase: "idle",
              error: null,
              // Book の Web Book の書字方向は、書き出しと同じく開いているタブの書字方向（本の `writingMode` ではない）。
              writingMode: bookWebBookValues.fields.writingMode,
              autoTcy: bookWebBookValues.fields.autoTcySnapshot,
            }
            : null,
      };
      applyVisibility();
      // PV-1d: Book は章ごとの文書を並べ、本の最初のページ（扉・目次があればその最初のページ）から見せる。
      void load(loaded);
    },

    async command(command) {
      const current = surface;
      if (!current || !session) return { ok: false, reason: "unavailable" };
      switch (command.kind) {
        case "page":
          await pageAction(current, command.action);
          return { ok: true };
        case "toc":
          if (session.source.kind !== "document" || !state.toc.some((entry) => entry.id === command.id)) return { ok: false, reason: "invalid" };
          await current.goToId(command.id);
          return { ok: true };
        case "outline": {
          // PV-1d: Book のアウトラインの項目（章をまたいで移る。章を組み直さない）。読めない章・範囲の外は断る。
          const source = session.source;
          if (source.kind !== "book") return { ok: false, reason: "invalid" };
          const destination = command.target;
          if (destination.kind === "chapter" && (destination.index >= source.chapters.length || source.chapters[destination.index].markdown === null)) {
            return { ok: false, reason: "invalid" };
          }
          return (await goToOutline(session, current, destination)) ? { ok: true } : { ok: false, reason: "unavailable" };
        }
        case "count": {
          // PV-1d 段階 B: 「正確にする」・キャンセル。
          if (session.source.kind !== "book") return { ok: false, reason: "invalid" };
          if (command.action === "cancel") {
            dispatchCount({ kind: "cancel" });
            return { ok: true };
          }
          if (countState.status !== "idle" || countBlockedOf(session) !== null) return { ok: false, reason: "unavailable" };
          countSession = session;
          dispatchCount({ kind: "press", blocked: false, remaining: countSteps(session).length > 0 });
          return { ok: true };
        }
        case "view-mode":
          await current.setViewMode(command.mode);
          return { ok: true };
        case "zoom":
          await current.zoom(command.action);
          return { ok: true };
        case "close":
          window?.close();
          return { ok: true };
        case "settings": {
          // PV-1d 段階 B: 設定を変えたら、数えるのを止める（帯も消える）。数えた章の記録は、元の組の鍵に残る。
          dispatchCount({ kind: "settings" });
          latestSelection = command.selection;
          settingsVersion += 1;
          const version = settingsVersion;
          // 作り直しの途中なら、組んでいる途中の view を壊す（まとめた後に新しく始める）。準備の途中の結果も使わない。
          if (phase === "preparing" || phase === "rendering") {
            loadCounter += 1;
            current.abortPending();
            phase = current.snapshot().shown ? "ready" : "preparing";
          }
          stopSettingsTimer();
          settingsTimer = setTimer(() => {
            settingsTimer = null;
            void rebuild(version);
          }, debounceMs);
          push();
          return { ok: true };
        }
        case "reload": {
          const target = session;
          if (state.reloading) return { ok: false, reason: "unavailable" };
          dispatchCount({ kind: "reload" });
          if (target.source.kind === "document") void reloadDocument(target, target.source);
          else void reloadBook(target, target.source);
          return { ok: true };
        }
        case "save-default":
          void saveDefault({ announceSuccess: true });
          return { ok: true };
        case "content-hidden":
          contentHidden = command.hidden;
          applyVisibility();
          return { ok: true };
        case "format": {
          if (command.format === state.format) return { ok: true };
          if (command.format === "webBook") {
            const port = window;
            if (!port || port.isDestroyed() || !webBookOpenSelection()) return { ok: false, reason: "unavailable" };
            const pane = ensureWebBookPane(port);
            if (!pane) return { ok: false, reason: "unavailable" };
            state = { ...state, format: "webBook" };
            pane.setBounds(webBookViewBounds());
            applyVisibility();
            pane.ensure();
          } else if (command.format === "epub") {
            // PV-4b: 最初に開いたときに EPUB の view を作り、組み始める。
            const port = window;
            if (!port || port.isDestroyed() || !epubTab.available() || !epubTab.activate(port)) return { ok: false, reason: "unavailable" };
            state = { ...state, format: "epub" };
            applyVisibility();
            epubTab.start();
          } else {
            state = { ...state, format: "pdf" };
            applyVisibility();
          }
          push();
          return { ok: true };
        }
        case "webbook-settings": {
          if (!webBookOpenSelection()) return { ok: false, reason: "unavailable" };
          latestWebBookSelection = command.selection;
          webBookPane?.schedule();
          return { ok: true };
        }
        // PV-4b: EPUB のタブ。
        case "epub-settings":
          return epubTab.settings(command.selection) ? { ok: true } : { ok: false, reason: "unavailable" };
        case "epub-item":
          return state.format === "epub" && epubTab.item(command.index) ? { ok: true } : { ok: false, reason: "unavailable" };
        case "epub-heading":
          return state.format === "epub" && epubTab.heading(command.index) ? { ok: true } : { ok: false, reason: "unavailable" };
        case "epub-step":
          return state.format === "epub" && epubTab.step(command.direction) ? { ok: true } : { ok: false, reason: "unavailable" };
        // PV-4b2: ページの表示のページの送り（上の帯・窓の UI のキー）。
        case "epub-page":
          return state.format === "epub" && epubTab.page(command.action) ? { ok: true } : { ok: false, reason: "unavailable" };
        case "epub-display":
          return epubTab.display(command.display) ? { ok: true } : { ok: false, reason: "unavailable" };
        case "epub-cover-clear":
          return epubTab.clearCover() ? { ok: true } : { ok: false, reason: "unavailable" };
        case "page-target":
          current.setHighlight(command.target);
          return { ok: true };
        case "save-preset": {
          const { name, selection } = command;
          void requestPreset("save", (openerId) => deps.savePreset?.(openerId, name, selection) ?? Promise.resolve(null));
          return { ok: true };
        }
        case "delete-preset": {
          const { id } = command;
          void requestPreset("delete", (openerId) => deps.deletePreset?.(openerId, id) ?? Promise.resolve(null));
          return { ok: true };
        }
      }
    },

    setContentBounds(next) {
      // PV-4a: 選んでいるタブの側へだけ渡す（Web Book のタブの間に PDF の矩形を変えない。戻ったときに組み直さない）。
      // 隠れていた間に窓・右の欄が変わったタブは、窓の UI がタブの切り替えのたびに知らせ直す矩形で揃う（PV-4b2 の確認で直した）。
      if (state.format === "webBook") {
        webBookBounds = next;
        webBookPane?.setBounds(next);
        return;
      }
      if (state.format === "epub") {
        epubTab.setBounds(next);
        return;
      }
      bounds = next;
      surface?.setBounds(next);
    },

    getState: () => compose(),
    windowWebContentsId: () => (window && !window.isDestroyed() ? window.webContentsId : null),
    surface: () => surface,
    isOpen: () => window !== null && !window.isDestroyed(),
    close: () => {
      window?.close();
    },

    sourceClosed(senderId, tab) {
      const target = session;
      if (!target || target.source.kind !== "document" || target.source.openerId !== senderId) return;
      if (target.source.sourceTab.tabId !== tab.tabId || target.source.sourceTab.documentInstanceId !== tab.documentInstanceId) return;
      if (state.sourceClosed) return;
      state = { ...state, sourceClosed: true };
      push();
    },

    exportRequest() {
      const target = session;
      if (!target) return null;
      const selection = latestSelection ?? target.source.selection;
      const source = selection === target.source.selection ? target.source : applySelection(target.source, selection);
      if (!source) return null;
      if (source.kind === "document") return { kind: "document", payload: source.payload };
      return { kind: "book", filePath: source.filePath, bookId: source.bookId, options: source.options };
    },

    saveDefault,

    webBookExportPayload(args) {
      const input = state.format === "webBook" ? webBookInput() : null;
      if (!input || !webBookValues) return null;
      const selection = latestWebBookSelection ?? webBookValues.selection;
      // S7a の書き出しと同じ検査を通す（第二の検査を書かない）。
      return parseWebBookDocumentExportPayload({
        request: input.request,
        options: input.options,
        documentPath: input.documentPath,
        suggestedPath: webBookValues.fields.suggestedPath,
        outputProfile: args.outputProfile ?? selection.webBookOutputProfile,
        capacityWarningsAcknowledged: args.capacityWarningsAcknowledged,
      });
    },
    bookWebBookExportPayload(args) {
      return state.format === "webBook" ? bookWebBookPayload(args) : null;
    },
    webBookPane: () => webBookPane,
    epubExportRequest: () => (state.format === "epub" ? epubTab.exportRequest() : null),
    chooseEpubCover: () => (state.format === "epub" ? epubTab.chooseCover() : Promise.resolve({ kind: "unavailable" as const })),
    epubCoverFailed: () => epubTab.coverFailed(),
    epubTab: () => epubTab,
    rebuildCount: () => rebuilds,
    setPrewarm(enabled) {
      prewarmEnabled = enabled;
      surface?.setPrewarm(enabled);
    },
    noteWindowKey: (input) => surface?.noteWindowKey(input),
    windowBlurred: () => surface?.windowBlurred(),
    noteUiFocus: () => surface?.noteUiFocus(),
    strayFocused: () => surface?.strayFocused(),
    // 表示がまだ無いときも、チップの view にはキーを処理させない。
    strayKey: (input) => surface?.strayKey(input) ?? true,

    async rebuildWithMeasuredPagesForTest(pages) {
      const target = session;
      if (!target || target.source.kind !== "book" || phase !== "ready") return false;
      if (pages.length !== target.source.chapters.length || !pages.every((value) => Number.isInteger(value) && value >= 1)) return false;
      const anchor = await captureAnchor();
      if (session !== target) return false;
      target.measuredPages.clear();
      pages.forEach((value, index) => target.measuredPages.set(index, value));
      rebuilds += 1;
      await load(target, anchor);
      return session === target && phase === "ready";
    },

    countDiagnostics: () => ({
      status: countState.status,
      viewOpen: surface?.countHandle() !== null && surface?.countHandle() !== undefined,
      steps: session ? countSteps(session).length : 0,
      cacheSize: countCache.size(),
      lastFailure: lastCountFailure,
      opened: countViewsOpened,
    }),
  };
}
