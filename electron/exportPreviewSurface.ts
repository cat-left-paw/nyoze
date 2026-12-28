/**
 * PUBLICATION-EXPORT-PV-1a: 組んだページの表示（view の作り直し・差し替え・移動・目次・進み具合・見開き・拡大）。
 * 設計 §7（ページビューアにも使える部品）・§13 の 5〜7。窓の UI と設定に依存しない（受け取るのは、組む文書のファイルと
 * 「組み方」だけ）。
 *
 * - 文書を見せるたびに、新しい view で組み、最初のページ（または目的の位置）が見えたら差し替えて、古い view を壊す
 *   （同じ view の読み直しは renderer のメモリが増え続ける。PV0 の M8）。新しい view は窓に付けて、今の表示の後ろで
 *   組む（窓に付けない view の組版は Mac で 9 倍遅く、Windows では終わらない。PV0 の M6）。差し替えまでは、今の表示を
 *   前に置いたままにする。
 * - 扉・目次だけの文書を数える前段（数ページ）は、PV0 と同じく窓に付けない view で組む（PV0 の M1 で Mac・Windows とも
 *   0.3〜0.8 秒で済んだ。前段は表示しない）。
 * - 見せる前に、次の文書が来たら、組んでいる途中の view を壊す（世代の番号）。
 * - Windows では、覆われた窓・最小化した窓の組版が止まる。窓が見えた時点で組み終わっていない場合を前提にし、待ちを
 *   短い上限で打ち切らない（上限は書き出しの全体の上限と同じ 30 分。`SHOW_TIMEOUT_MS`）。
 *
 * PV-1b:
 * - 予備の view（Windows の章の切り替えが 3 秒近くかかった件。見せるたびの renderer の起動とホストの読み込みが重い見込み）:
 *   差し替えた後に、次の予備を 1 つ作る（同じ session・同じ守り。窓に付けて今の表示の後ろに置き、待機の形のホストを
 *   読んで待たせる）。次に見せるときは、その view で文書を組み始める（同じ view で別の文書を読み直さない）。窓を閉じた・
 *   組めなかった（`clear`）ときは予備も壊す。予備は試験・計測のために止められる（`setPrewarm`）。
 * - 作り直しの途中で次の変更が来たら、組んでいる途中の view を壊す（`abortPending`。今の表示は前に置いたまま）。
 * - 見ていた位置（`captureAnchor`）: 表示中のページの番号・先頭の字・そのページ以前の最後の目次の id。作り直した後は、
 *   id へ移り（§13 の 6 の移動の規則のまま）、ページの差があれば先頭の字を含むページへ進む（`seek`）。
 * - 中身の view を隠す（`setHidden`。窓の UI の対話を出している間。中身の view は窓の UI の上に重なる）。
 * - キー（`onKey`）: 中身の webContents の `before-input-event` を受け、呼び出し側が操作に変えたら `preventDefault`。
 *   PV-1d 追記 8: 見えない view（予備・組んでいる途中・数える view）とチップの view（`strayKey`）に届いたキーも同じ関数で操作に
 *   変え、そこでは処理させずに、元の所（今の表示か窓の UI）へ focus を戻す。
 *
 * PV-1c:
 * - ページを押す（`onPageClick`）: 中身の webContents の `before-mouse-event` を受け（今の表示の view だけ）、押したとみなした
 *   とき（`exportPreviewPageClick.ts`。主ボタン・修飾キーなし・4px 以内）だけ、読むだけの式で押した位置にあるものを読み、
 *   見せている文書の柱・ノンブルの計画（`marginBoxRoles`）で開く分類に変えて呼び出し側へ渡す。事象は止めない（ドラッグ・
 *   選択を奪わない）。
 * - 見た目（`setAppearance`）: ページの外の色（テーマから作った `#rrggbb`）を view の背景と表示だけの CSS に、目立たせる枠の
 *   色をアクセントから作る。
 * - 目立たせる（`setHighlight`）: 開いている分類のページの場所を、今の表示の view に表示だけの CSS で目立たせる。付け替える
 *   ときは前の CSS を `removeInsertedCSS` で外す。DOM は書き換えない。
 * - PV-1c 追記 1: ページの外を押したら（`onPageOutside`）、呼び出し側へ知らせるだけ（中身には何もしない）。
 *
 * PV-1d（Book は章ごとの文書を 1 つの Core に並べる。設計 §15）:
 * - 見せる文書に `documents`（`doc/` からの path と開始ページ）があれば、並べて組む（ホストの引数の `src`・`startPage`）。
 * - 目的の位置（`target`）は、文書の URL・文書の番号・id の組。ページの操作は、並べた文書の数を式へ渡し、最初・最後を文書の番号
 *   で判定させる（`documents`）。見ていた位置（`captureSpineAnchor`）・目次の項目のページ（`readOutline`）は文書の番号と組で読む。
 * - 状態（`snapshot`）に、表示中のページの文書の番号・文書の中のページの番号と、文書ごとの組み終えたか・ページの数を足した。
 * - 単体の文書（`documents` なし）の動きは変えない。
 * - 段階 B: 数える view（`countDocuments`）。今の表示の後ろに付けた別の view で、並べた文書を全部組み（`renderAllPages: true`）、
 *   文書ごとのページ数と目次の項目のページを読んで、view を壊す。1 度に 1 つだけ。キャンセル・片付けで必ず壊す。予備の view は
 *   使わない。表示の view・番号には触れない。
 *
 * Electron の実物は `host`（窓に view を付ける口）と `environment`（view を作る口）から受ける（node の unit で偽物を渡せる）。
 */
import type { WebContentsView } from "electron";
import type {
  ExportPreviewPageAction,
  ExportPreviewViewMode,
  ExportPreviewZoomAction,
} from "../src/ui/export-preview/exportPreviewProtocol";
import type { PagedMarginBoxRoleEntry } from "../src/editor-core/export/pagedFurnitureCss";
import type { ExportPreviewPageTarget } from "../src/ui/export-preview/exportPreviewProtocol";
import type { ExportPreviewEnvironment, ExportPreviewViewHandle } from "./exportPreviewEnvironment";
import {
  buildPreviewDisplayCss,
  buildPreviewHighlightCss,
  createModifierKeyState,
  createPageClickTracker,
  resolvePageClickTarget,
  withHeldModifier,
  type ExportPreviewModifierKeyInput,
  type ExportPreviewMouseInput,
} from "./exportPreviewPageClick";
import {
  buildPreviewAnchorScript,
  buildPreviewOutlineScript,
  buildPreviewSpineAnchorScript,
  buildPreviewHitScript,
  readPreviewHit,
  buildPreviewNavSupersedeScript,
  buildPreviewNavigateScript,
  buildPreviewViewOptionsScript,
  buildPreviewWaitVisibleScript,
  buildPreviewFitZoomScript,
  PREVIEW_STATUS_SCRIPT,
  readPreviewAnchor,
  readPreviewOutline,
  readPreviewScriptReply,
  readPreviewSpineAnchor,
  readPreviewStatus,
  type PreviewAnchor,
  type PreviewNavigation,
  type PreviewOutlineReply,
  type PreviewPageRef,
  type PreviewScriptReply,
  type PreviewSpineAnchor,
  type PreviewSpineInfo,
  type PreviewStatus,
  type PreviewViewOptions,
} from "./exportPreviewPageScripts";
import type { PdfPrintFiles, PdfPrintHostDocument } from "./pdfPrintWindow";

/**
 * 最初のページ・目的の位置が見えるまでの上限（書き出しの job の全体の上限と同じ 30 分）。覆われた窓・最小化した窓では
 * Windows の組版が止まるので、短い上限で失敗にしない。ホストのエラーは事象を待たずにすぐ失敗にする。
 */
export const SHOW_TIMEOUT_MS = 30 * 60_000;
/** 移動の上限（同じ理由で 30 分。1 つの XHTML の遠い位置は、30 万字で数十秒かかる。PV0 の M3）。 */
export const NAVIGATE_TIMEOUT_MS = 30 * 60_000;
/** 表示の設定（見開き・拡大）を当てる上限（`setOptions` と描画 1 回。組版を待たない）。 */
export const VIEW_OPTIONS_TIMEOUT_MS = 5_000;
/** 前段（扉・目次だけの文書）を組む上限（書き出しの行き詰まりの判定と同じ 60 秒。数ページなので普通は 1 秒未満）。 */
export const FRONT_COUNT_TIMEOUT_MS = 60_000;
/**
 * 組んでいる間・移動の間に、組んだページの数を読む間隔（進み具合の表示のため）。Core の `paginationprogress` は
 * 中身の view の中の事象で、view は IPC を持たないので、main から読む。組んでいない間は読まない。
 */
export const PROGRESS_POLL_MS = 300;

/** 拡大の段（1 回の拡大・縮小の倍率）と範囲。 */
export const ZOOM_STEP = 1.25;
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;

export type ExportPreviewSurfaceHost = {
  /** view を窓に付ける。`below` があれば、その view のすぐ後ろ（今の表示の後ろ）に置く。無ければ前に置く。 */
  attach: (view: WebContentsView, below: WebContentsView | null) => void;
  detach: (view: WebContentsView) => void;
  /** view の矩形（窓の中の、中身を置く場所）。 */
  bounds: () => { x: number; y: number; width: number; height: number };
  /** PV-1d 追記 5: 窓が focus を持っているか（ほかのアプリが前にあるときは focus を動かさない）。無ければ動かさない。 */
  windowFocused?: () => boolean;
  /** PV-1d 追記 5: 窓の UI（React の webContents）へ keyboard focus を戻す。 */
  focusUi?: () => void;
  /**
   * PV-1d 追記 12: いま keyboard focus を持つ webContents の id（`webContents.getFocusedWebContents()`。無ければ `null`）。
   * Windows・Linux では aura の focus と同じ（Electron の `IsFocused()` は view の `HasFocus()`）。無ければ、focus の行き場を
   * 確かめない（見えない view の出入り・読み込みの節目では何もしない。`focus` の事象の後の戻しは、確かめずに戻す）。
   */
  focusedWebContentsId?: () => number | null;
  /** PV-1d 追記 12: 窓の UI の webContents の id（壊れていれば `null`）。 */
  uiWebContentsId?: () => number | null;
  /**
   * PV-4a: 選んでいるタブが PDF でないとき（Web Book）の、見せている中身（focus の行き場）。`null` なら PDF のタブ（今の表示の
   * view が中身）。PDF のタブでないときは、PDF の view（隠している）が focus を取ったら、見えない所として元へ戻す。
   */
  alternateContent?: () => { webContentsId: number | null; focus: () => void } | null;
};

/** 単体の文書の URL（ホストのページからの相対）。 */
export const SINGLE_DOCUMENT_URL = "../doc/book.xhtml";

/**
 * 目的の位置（PV-1d）: 文書の URL（ホストのページからの相対）・文書の番号（並べる形。単体の文書は `null`）・目次の項目の id。
 */
export type ExportPreviewSurfaceTarget = { documentUrl: string; spineIndex: number | null; id: string };

/** 見せる文書。 */
export type ExportPreviewSurfaceDocument = {
  files: PdfPrintFiles;
  /** `false`: 近くだけを組む（単体の文書・Book）。`true`: 全部を組む。 */
  renderAllPages: boolean;
  /**
   * PV-1d: 並べて組む文書（`doc/` からの path と開始ページ。Book）。無ければ `doc/book.xhtml` を 1 つ組む（単体の文書）。
   */
  documents?: readonly PdfPrintHostDocument[];
  /** 最初に見せる位置。無ければ最初のページ（PV-1d: `startAt` があればそのページ）。 */
  target: ExportPreviewSurfaceTarget | null;
  /** PV-1d: 目的の id が無いときに見せる位置（文書の番号とその中のページの番号。扉・目次の文書）。 */
  startAt?: { spineIndex: number; pageIndex: number } | null;
  /**
   * PV-1b: その後、この字を含むページへ進む（作り直した後に、見ていたページへ戻る。見つからなければ `target` へ戻す）。
   * 無ければ進まない。PV-1d: `spineIndex` があれば、その文書の中だけで探す。
   */
  seek?: { text: string; maxSteps: number; spineIndex?: number | null } | null;
  /** PV-1c: この文書の柱・ノンブルの箱（押した箱が柱かノンブルかを見分ける。目立たせる箱を選ぶ）。 */
  marginBoxRoles?: readonly PagedMarginBoxRoleEntry[];
  /**
   * PV-2b-1: 見開きの表示で 1 ページだけの所に、表示だけの白紙のページを足すか（PV-1d 追記 5）。省くと足す。原稿の形（片面）
   * では `false`（書き出す PDF に白紙のページが無いので、見開きでも足さない）。
   */
  spreadBlanks?: boolean;
};

export type ExportPreviewSurfaceSnapshot = {
  /** 見せている文書があるか。 */
  shown: boolean;
  /** 組んでいる（最初の表示の前、または全部を組む文書の組み終わりの前）・移動の途中。 */
  busy: boolean;
  navigating: boolean;
  progress: { pages: number; fraction: number } | null;
  /** 表示中のページ（1 から。並べる形では、文書の中のページの番号）。 */
  shownPages: number[];
  /** PV-1d: 表示中のページ（文書の番号と、文書の中のページの番号。0 から）。 */
  shownRefs: PreviewPageRef[];
  /** PV-1d: 文書ごとの、組み終えたか・組んだページの数（読めなければ `null`）。 */
  spines: PreviewSpineInfo[] | null;
  /** PV-1d 追記 1: 今の表示の view の、ホストの page counter の補いの状態（`PreviewStatus.continuity`）。 */
  continuity: PreviewStatus["continuity"];
  /** 全部を組み終えたページの数（全部を組む文書だけ）。 */
  totalPages: number | null;
  viewMode: ExportPreviewViewMode;
  zoom: { mode: "fit" } | { mode: "manual"; factor: number };
};

export type ExportPreviewShowResult =
  | { kind: "shown"; status: PreviewStatus | null }
  | { kind: "superseded" }
  | { kind: "failed"; reason: string };

export type ExportPreviewSurface = {
  show: (document: ExportPreviewSurfaceDocument) => Promise<ExportPreviewShowResult>;
  /** 扉・目次だけの文書を全部組んで、ページの数を返す（窓に付けない view。数えられなければ `null`）。 */
  countPages: (files: PdfPrintFiles) => Promise<number | null>;
  page: (action: ExportPreviewPageAction) => Promise<boolean>;
  goToId: (id: string) => Promise<boolean>;
  /** PV-1d: 文書の番号と id の組で移る。 */
  goToTarget: (target: ExportPreviewSurfaceTarget) => Promise<boolean>;
  /** PV-1d: 文書の番号と、その中のページの番号で移る（扉・目次の最初のページ）。 */
  goToPosition: (position: { spineIndex: number; pageIndex: number }) => Promise<boolean>;
  /** PV-1d: 並べる形の見ていた位置を読む（見せていなければ `null`）。 */
  captureSpineAnchor: (idsBySpine: readonly (readonly string[])[]) => Promise<PreviewSpineAnchor | null>;
  /** PV-1d: 目次の項目のページと、文書ごとの状態を読む（見せていなければ・読めなければ `null`）。 */
  readOutline: (requests: readonly { spine: number; ids: readonly string[] }[]) => Promise<PreviewOutlineReply | null>;
  setViewMode: (mode: ExportPreviewViewMode) => Promise<void>;
  zoom: (action: ExportPreviewZoomAction) => Promise<void>;
  setBounds: (bounds: { x: number; y: number; width: number; height: number }) => void;
  snapshot: () => ExportPreviewSurfaceSnapshot;
  /** 見せている view と組んでいる途中の view を壊す（組めなかったとき。窓の UI の知らせを見せる）。続けて `show` できる。 */
  clear: () => void;
  /** 今の view と組んでいる途中の view を壊す。 */
  dispose: () => void;
  /** 今の view の webContents（試験・診断）。 */
  currentHandle: () => ExportPreviewViewHandle | null;
  /** PV-1b: 組んでいる途中の view を壊す（作り直しの途中で次の変更が来た）。今の表示は残す。 */
  abortPending: () => void;
  /** PV-1b: 見ていた位置を読む（見せていなければ `null`）。 */
  captureAnchor: (tocIds: readonly string[]) => Promise<PreviewAnchor | null>;
  /** PV-1b: 中身の view を隠す・戻す。 */
  setHidden: (hidden: boolean) => void;
  /** PV-1b: 予備の view を作るか（既定は作る。止めると今の予備を壊す）。 */
  setPrewarm: (enabled: boolean) => void;
  /** PV-1b: 予備の view（試験・診断）。 */
  spareHandle: () => ExportPreviewViewHandle | null;
  /** PV-1b: 今見せている文書（試験・診断。予備で組んだ view の URL には組み方が出ないため）。 */
  currentDocument: () => ExportPreviewSurfaceDocument | null;
  /** PV-1c: ページの外の色と目立たせる枠の色（どちらも `#rrggbb`）。今の view と、これから作る view に当てる。 */
  setAppearance: (appearance: ExportPreviewSurfaceAppearance) => void;
  /** PV-1c: 開いている分類のページの場所（`null` で外す）。今の表示の view に表示だけの CSS で当てる。 */
  setHighlight: (target: ExportPreviewPageTarget | null) => void;
  /**
   * PV-1c: 中身の webContents の `before-mouse-event` が呼ぶ処理（今の表示の view のマウスの事象）。押したとみなしたら、
   * 押した位置を読んで `onPageClick` を呼ぶ（読み終えたら resolve）。試験の入口も同じ処理を呼ぶ。
   */
  receiveMouse: (input: ExportPreviewMouseInput) => Promise<ExportPreviewPageTarget | null>;
  /** PV-1c: 今の表示の view に当てている目立たせる CSS（試験・診断）。 */
  highlightCss: () => string | null;
  /** PV-1c: 窓の UI のキーの事象（修飾キーの印を見るだけ。押している修飾キーの間は、ページを押したとみなさない）。 */
  noteWindowKey: (input: ExportPreviewModifierKeyInput) => void;
  /** PV-1d 追記 5: 窓の UI が keyboard focus を得た（見えない view が focus を取ったときの戻し先を覚える）。 */
  noteUiFocus: () => void;
  /** PV-4a: PDF でないタブの中身（Web Book の view）が keyboard focus を得た（戻し先を中身にする）。 */
  noteContentFocus: () => void;
  /** PV-1c: 窓が focus を失った（押している修飾キーと押している途中を捨てる）。 */
  windowBlurred: () => void;
  /**
   * PV-1d 追記 8: 窓の中の、中身の view でも窓の UI でもない所（チップの view）が focus を取った。見えない view と同じく、
   * 窓が focus を持っていれば元の所（今の表示か窓の UI）へ戻す。
   */
  strayFocused: () => void;
  /**
   * PV-1d 追記 8: 窓の中の、中身の view でも窓の UI でもない所（チップの view）に届いたキー。見えない view と同じく、今の表示と
   * 同じ関数で操作に変え、keyDown なら元の所へ focus を戻す。そこではキーを処理させないので、いつも `true`（`preventDefault`）。
   */
  strayKey: (input: ExportPreviewContentInput) => boolean;
  /**
   * 段階 B: 数える view で文書を全部組んで数える（1 度に 1 つだけ。前の数える view があれば壊す）。`cancel` で壊す。
   */
  countDocuments: (request: ExportPreviewCountRequest) => { promise: Promise<ExportPreviewCountResult>; cancel: () => void };
  /** 段階 B: 数える view（試験・診断。無ければ `null`）。 */
  countHandle: () => ExportPreviewViewHandle | null;
};

/** PV-1c: ページの外の色と目立たせる枠の色（どちらも `#rrggbb`）。 */
export type ExportPreviewSurfaceAppearance = { around: string; highlight: string };

/** 段階 B: 数える view の結果。 */
export type ExportPreviewCountResult =
  | { kind: "counted"; spines: PreviewSpineInfo[]; headings: Map<string, number>[] }
  | { kind: "failed"; reason: string }
  | { kind: "cancelled" };

/** 段階 B: 数える view に組ませる文書（並べる文書と、文書ごとの目次の項目の id）。 */
export type ExportPreviewCountRequest = {
  files: PdfPrintFiles;
  documents: readonly PdfPrintHostDocument[];
  ids: readonly (readonly string[])[];
};

/** 中身の webContents の `before-input-event` の値（Electron の `Input` の使う部分）。 */
export type ExportPreviewContentInput = { type: string; key: string; shift: boolean; control: boolean; alt: boolean; meta: boolean };

export type ExportPreviewSurfaceDeps = {
  environment: Pick<ExportPreviewEnvironment, "openView" | "openStandbyView">;
  /** PV-1b: 中身の view で押したキー。操作に変えたら `true`（`preventDefault` する）。 */
  onKey?: (input: ExportPreviewContentInput) => boolean;
  /** PV-1b: 予備の view を作るか（既定 `true`）。 */
  prewarm?: boolean;
  host: ExportPreviewSurfaceHost;
  /** 状態が変わった（窓の UI へ送る）。 */
  onChange: () => void;
  /** 全部を組む文書を組み終えた（ページの数と、`show` に渡した文書）。 */
  onComplete?: (pages: number, document: ExportPreviewSurfaceDocument) => void;
  /** PV-1c: ページの場所を押した（開く分類）。 */
  onPageClick?: (target: ExportPreviewPageTarget) => void;
  /** PV-1c 追記 1: ページの外を押した（押したとみなす条件を満たし、押した位置がページの外だったときだけ）。 */
  onPageOutside?: () => void;
  /** PV-1c: ページの外の色と目立たせる枠の色の既定（`setAppearance` で変える）。 */
  appearance?: ExportPreviewSurfaceAppearance;
  /** 試験で待ちを短くする。 */
  timings?: Partial<{ showTimeoutMs: number; navigateTimeoutMs: number; progressPollMs: number; frontCountTimeoutMs: number }>;
  setInterval?: (callback: () => void, ms: number) => unknown;
  clearInterval?: (handle: unknown) => void;
  /**
   * PV-1d 追記 12: `focus` の事象の後に 1 回だけ走らせる（既定 `setImmediate`。待つための timer ではない。`focus` の事象の
   * 呼び出しの外へ出るためだけ）。試験は自分で走らせる。
   */
  defer?: (task: () => void) => void;
};

/**
 * PV-1c: 見た目の既定（テーマの写しが無いときの mist から作った色。`exportPreviewUiTheme.ts` の
 * `deriveExportPreviewAroundColor(null)`・`exportPreviewHighlightColor(null)` と同じ値）。
 */
export const PREVIEW_DEFAULT_APPEARANCE: ExportPreviewSurfaceAppearance = { around: "#cfcdc8", highlight: "#7f8d88" };

type Current = {
  handle: ExportPreviewViewHandle;
  document: ExportPreviewSurfaceDocument;
  renderAllPages: boolean;
  complete: boolean;
  status: PreviewStatus | null;
};

export function createExportPreviewSurface(deps: ExportPreviewSurfaceDeps): ExportPreviewSurface {
  const timings = {
    showTimeoutMs: deps.timings?.showTimeoutMs ?? SHOW_TIMEOUT_MS,
    navigateTimeoutMs: deps.timings?.navigateTimeoutMs ?? NAVIGATE_TIMEOUT_MS,
    progressPollMs: deps.timings?.progressPollMs ?? PROGRESS_POLL_MS,
    frontCountTimeoutMs: deps.timings?.frontCountTimeoutMs ?? FRONT_COUNT_TIMEOUT_MS,
  };
  const setIntervalFn = deps.setInterval ?? ((callback: () => void, ms: number) => setInterval(callback, ms));
  const clearIntervalFn = deps.clearInterval ?? ((handle: unknown) => clearInterval(handle as ReturnType<typeof setInterval>));
  const defer = deps.defer ?? ((task: () => void) => {
    setImmediate(task);
  });
  let current: Current | null = null;
  let pending: ExportPreviewViewHandle | null = null;
  let generation = 0;
  let navigationToken = 0;
  let navigating = false;
  let progress: { pages: number; fraction: number } | null = null;
  let viewMode: ExportPreviewViewMode = "single";
  let zoom: { mode: "fit" } | { mode: "manual"; factor: number } = { mode: "fit" };
  let pollHandle: unknown = null;
  /**
   * PV-1d 追記 10・11: 今の表示の view で、Core へ命令を出す式（表示の設定（1 ページ・見開き・拡大）とページ送り）の順番待ち
   * （1 つの順）。式は 1 つずつ、来た順に走らせる。
   * - 追記 10: 表示の設定の式どうしが並んで走ると、先に始めた式の中の当て直し（`ensureZoomRendered`）が、式に埋め込んだ古い設定
   *   （1 ページ・古い拡大率）で後の式の設定を上書きした（報告 §14.7・§17）。
   * - 追記 11: ページ送りの式が表示の設定の式と並んで走ると、Core が待っている設定の命令を持っている間に移動の命令を出し、Core が
   *   移動を捨てた（Core は待っている命令を 1 つしか持てない）。移動の式は上限まで待ち続けた（報告 §17.6・§18）。
   * 表示の設定の式は、走らせる時点の最新の設定から作る。まだ走り始めていない表示の設定の式があれば、新しい要求はその式に任せる
   * （走っている間に来た要求は、走り終えた後に最新の設定で 1 回）。
   */
  let lane: Promise<void> = Promise.resolve();
  let viewQueued: Promise<void> | null = null;
  /** 拡大・縮小の計算の順番待ち（画面に合わせている間の基準の拡大率を読む間に、次の操作を混ぜない）。 */
  let zoomQueue: Promise<void> = Promise.resolve();
  /**
   * 中身の矩形が変わった回数。組み始めた時点の値を覚え、表示の時点で違っていれば合わせ直す（組んでいる途中の view は、矩形が
   * 変わっても Core が「画面に合わせる」を計算し直さない。最初の文書は、窓の UI から矩形が届く前の目安の矩形で組み始める）。
   */
  let boundsRevision = 0;
  let lastBoundsKey: string | null = null;
  let disposed = false;
  let spare: ExportPreviewViewHandle | null = null;
  /** 段階 B: 数える view（1 度に 1 つだけ）と、その終わらせ方。 */
  let counter: { handle: ExportPreviewViewHandle; settle: (result: ExportPreviewCountResult) => void } | null = null;
  let prewarmEnabled = deps.prewarm ?? true;
  let hidden = false;
  let appearance: ExportPreviewSurfaceAppearance = deps.appearance ?? PREVIEW_DEFAULT_APPEARANCE;
  let highlightTarget: ExportPreviewPageTarget | null = null;
  const clickTracker = createPageClickTracker();
  /** 押している修飾キー（マウスの事象は修飾キーを持たないので、キーの事象から持つ）。 */
  const modifierKeys = createModifierKeyState();
  /** view ごとの、当てた表示だけの CSS の key（付け替えるときに外す）。CSS の付け外しは view ごとに 1 つずつ順に行う。 */
  type CssSlots = { display: string | null; highlight: string | null; highlightCss: string | null; chain: Promise<void> };
  const cssSlots = new WeakMap<ExportPreviewViewHandle, CssSlots>();
  const slotsOf = (handle: ExportPreviewViewHandle): CssSlots => {
    let slots = cssSlots.get(handle);
    if (!slots) {
      slots = { display: null, highlight: null, highlightCss: null, chain: Promise.resolve() };
      cssSlots.set(handle, slots);
    }
    return slots;
  };
  /** view の CSS の 1 つの枠を付け替える（前の key を外してから足す）。 */
  const replaceCss = (handle: ExportPreviewViewHandle, slot: "display" | "highlight", css: string | null): void => {
    const slots = slotsOf(handle);
    if (slot === "highlight") slots.highlightCss = css;
    slots.chain = slots.chain.then(async () => {
      try {
        if (handle.isDisposed() || handle.webContents.isDestroyed()) return;
        const previous = slots[slot];
        slots[slot] = null;
        if (previous) await handle.webContents.removeInsertedCSS(previous);
        if (css && !handle.isDisposed() && !handle.webContents.isDestroyed()) slots[slot] = await handle.webContents.insertCSS(css);
      } catch {
        // view が先に壊れた・読み込みの途中: 表示だけなので、次の読み込み（dom-ready）・付け替えで当て直す。
      }
    });
  };
  const highlightCssFor = (document: ExportPreviewSurfaceDocument | null): string | null =>
    buildPreviewHighlightCss(highlightTarget, document?.marginBoxRoles ?? [], appearance.highlight);

  const viewOptions = (): PreviewViewOptions => ({
    pageViewMode: viewMode === "spread" ? "spread" : "singlePage",
    fitToScreen: zoom.mode === "fit",
    zoom: zoom.mode === "manual" ? zoom.factor : 1,
  });

  /**
   * PV-1d 追記 5 §1: 見えない view（数える view・予備の view・組んでいる途中で今の表示の後ろにある view）に keyboard focus を
   * 残さない。読み込みなどで見えない view の webContents が focus を取ると、窓のキーがその view に届き（見えない view はキーを
   * 受けない）、矢印・PageUp / PageDown が効かなくなるため。見えない view が focus を取ったら、取る前に focus を持っていた所
   * （今の表示の view か、窓の UI）へ戻す。事象（`focus`）で行い、timer・polling は使わない（追記 12 から、戻すのは事象の
   * 呼び出しの外。下の `strayFocused`）。窓が focus を持っていないとき（ほかのアプリが前にあるとき）は何もしない（窓を前に
   * 出さない・ほかのアプリから focus を奪わない）。
   */
  let lastFocus: "content" | "ui" | null = null;
  /** 元の所（今の表示の view か、窓の UI）へ keyboard focus を戻す。 */
  const restoreFocus = (): void => {
    const alternate = deps.host.alternateContent?.() ?? null;
    if (alternate) {
      if (lastFocus === "content" && alternate.webContentsId !== null) alternate.focus();
      else deps.host.focusUi?.();
      return;
    }
    const visible = current && !current.handle.isDisposed() ? current.handle : null;
    if (lastFocus === "content" && visible) visible.webContents.focus();
    else deps.host.focusUi?.();
  };
  /** 今の表示の view の webContents の id（壊れていれば `null`）。 */
  const currentWebContentsId = (): number | null => {
    const handle = current?.handle;
    if (!handle || handle.isDisposed()) return null;
    try {
      return handle.webContents.isDestroyed() ? null : handle.webContents.id;
    } catch {
      return null;
    }
  };
  /**
   * PV-1d 追記 12: いま keyboard focus を持つ所。`content` は今の表示の view、`ui` は窓の UI、`stray` はそれ以外の
   * webContents（見えない view・チップの view）、`none` は webContents が focus を持たない（focus を持っていた view が外れた・
   * 壊れた）、`unknown` は確かめる口が無い。
   */
  const focusOwner = (): "content" | "ui" | "stray" | "none" | "unknown" => {
    if (!deps.host.focusedWebContentsId) return "unknown";
    const focused = deps.host.focusedWebContentsId();
    if (focused === null) return "none";
    const alternate = deps.host.alternateContent?.() ?? null;
    if (alternate ? focused === alternate.webContentsId : focused === currentWebContentsId()) return "content";
    if (focused === (deps.host.uiWebContentsId?.() ?? null)) return "ui";
    return "stray";
  };
  /**
   * PV-1d 追記 12: 見えない所が focus を取った（`focus` の事象）。窓が focus を持っていれば、事象の呼び出しの外で 1 回だけ
   * 元の所へ戻す。
   * Chromium の aura（Windows・Linux。Mac は使わない）の `FocusController::SetFocusedWindow` は、focus を移している最中
   * （`updating_focus_`）に来た focus の要求を黙って捨てる。Electron の `focus` の事象は、その最中の通知（`OnWindowFocused`）
   * から同期に出るので、事象の中で呼んだ `webContents.focus()`・`focusUi()` は Windows では効かず、見えない view が focus を
   * 持ったまま残った（追記 5 の戻し。Mac では効いていた）。そのため `defer`（既定 `setImmediate`）で 1 回だけ後に回す。
   * **待つための timer ではない**（focus を移している最中から抜けるためだけ。時間を置かず、くり返さない）。実行する時点で、
   * 閉じていないこと・窓が focus を持つこと・focus を持つ webContents が今の表示・窓の UI でないことを確かめ直す。
   */
  let strayPending = false;
  const strayFocused = (): void => {
    if (disposed || strayPending || !deps.host.windowFocused?.()) return;
    strayPending = true;
    defer(() => {
      strayPending = false;
      if (disposed || !deps.host.windowFocused?.()) return;
      const owner = focusOwner();
      if (owner === "content" || owner === "ui") return;
      restoreFocus();
    });
  };
  /**
   * PV-1d 追記 12: 見えない view の出入り（付けた・外した・壊した）と、見えない view の読み込みの節目の直後に、focus の行き場を
   * 確かめる。窓が focus を持ち、focus を持つ webContents が無い（focus を持っていた view が外れた・壊れた。aura は規則で決めた
   * 次の窓へ移し、キーがどの webContents にも届かなくなる）か、見えない所なら、元の所へ戻す（同期。事象の中ではない）。今の
   * 表示・窓の UI が持つとき、窓が focus を持たないとき（ほかのアプリから奪わない）、閉じた後、確かめる口が無いときは何もしない。
   */
  const settleFocus = (): void => {
    if (disposed || !deps.host.windowFocused?.()) return;
    const owner = focusOwner();
    if (owner === "stray" || owner === "none") restoreFocus();
  };
  const guardFocus = (handle: ExportPreviewViewHandle): void => {
    handle.webContents.on("focus", () => {
      if (handle.isDisposed()) return;
      if (current?.handle === handle && !deps.host.alternateContent?.()) {
        lastFocus = "content";
        return;
      }
      strayFocused();
    });
    // PV-1d 追記 12: 見えない view の読み込みの節目。中の描画の部品（RenderWidgetHostView）は、移動を確定する時点
    // （`CommitPending`。focus を持っていた古い部品から新しい部品へ移す）で差し替わり、`did-navigate` はその後
    // （`DidFinishNavigation`）に出る。Electron は確定の直前（`ReadyToCommitNavigation`）に、窓が前にあれば初めの focus を
    // 当てる（`SetInitialFocus`）。差し替わった後の最初の事象（`did-navigate`）と、念のため文書が読めた時点（`dom-ready`）で
    // 確かめる。
    const settleAfterLoad = (): void => {
      if (handle.isDisposed() || current?.handle === handle) return;
      settleFocus();
    };
    handle.webContents.on("did-navigate", settleAfterLoad);
    handle.webContents.on("dom-ready", settleAfterLoad);
  };
  /**
   * キーを操作に変える（今の表示・見えない view・チップの view で同じ関数。キーの対応表は呼び出し側の `deps.onKey` の 1 つ）。
   * 戻り値は `preventDefault` するか。
   * PV-1d 追記 8: Windows では、Electron の上で focus を戻しても、OS の focus（view ごとの窓の部品）が見えない view に残ることが
   * あり、実際のキーはそこへ届く（数える view には受け手が無く、キーが消えていた）。見えない所に届いたキーも同じ関数で操作に
   * 変え、keyDown なら元の所へ focus を戻す（キーが届いたことは窓が OS の focus を持っている証拠なので、窓の focus は見ない）。
   * 見えない所では、操作に変えなかったキー（Tab・文字など）も処理させない（そのキーは失われる）。timer・polling は使わない。
   */
  const routeKey = (input: ExportPreviewContentInput, hiddenTarget: boolean): boolean => {
    // 修飾キーの印を見る（止めない）。
    modifierKeys.onKey(input);
    const handled = deps.onKey
      ? deps.onKey({ type: input.type, key: input.key, shift: input.shift, control: input.control, alt: input.alt, meta: input.meta })
      : false;
    if (hiddenTarget && input.type === "keyDown") restoreFocus();
    return handled || hiddenTarget;
  };
  /** 中身の view（今の表示・予備・組んでいる途中・数える view）のキー。今の表示でなければ見えない所として扱う。 */
  const guardKeys = (handle: ExportPreviewViewHandle): void => {
    handle.webContents.on("before-input-event", (event, input) => {
      if (handle.isDisposed()) return;
      if (routeKey(input, current?.handle !== handle)) event.preventDefault();
    });
  };

  const prepareView = (handle: ExportPreviewViewHandle): void => {
    guardFocus(handle);
    handle.view.setBackgroundColor(appearance.around);
    handle.view.setBounds(deps.host.bounds());
    if (hidden) handle.view.setVisible(false);
    // 表示だけの CSS（ページの外の色・ページの箱の背景と影・scrollbar・カーソルを置いたときの枠）。読み込みのたびに当てる
    // （予備の view は待機の形の読み込みで当たる）。読み込みで前の CSS は消えるので、key を捨ててから当て直す。
    handle.webContents.on("dom-ready", () => {
      if (handle.isDisposed()) return;
      const slots = slotsOf(handle);
      slots.display = null;
      slots.highlight = null;
      replaceCss(handle, "display", buildPreviewDisplayCss(appearance.around));
      if (current?.handle === handle) replaceCss(handle, "highlight", highlightCssFor(current.document));
    });
    // PV-1c: ページを押したとき（今の表示の view だけ）。事象は止めない（ドラッグ・選択を奪わない）。
    handle.webContents.on("before-mouse-event", (_event, mouse) => {
      if (handle.isDisposed() || current?.handle !== handle) return;
      void receiveMouse({ type: mouse.type, button: mouse.button, x: mouse.x, y: mouse.y, modifiers: mouse.modifiers });
    });
    // PV-1b: ページの上をクリックした後のキー。中身の view は preload を持たないので、main が受けて操作に変える。
    guardKeys(handle);
  };

  const disposeSpare = (): void => {
    const handle = spare;
    spare = null;
    if (handle) disposeHandle(handle);
  };

  /** 段階 B: 数える view を壊す（終わっていなければ `cancelled` で終わらせる）。 */
  const disposeCounter = (): void => {
    const active = counter;
    counter = null;
    if (!active) return;
    active.settle({ kind: "cancelled" });
    disposeHandle(active.handle);
  };

  /** 予備の view を 1 つ作る（見せている view があり、予備が無いときだけ。今の表示の後ろに置く）。 */
  const prewarm = (): void => {
    if (disposed || !prewarmEnabled || spare || !current) return;
    let handle: ExportPreviewViewHandle;
    try {
      handle = deps.environment.openStandbyView();
    } catch {
      return;
    }
    spare = handle;
    prepareView(handle);
    deps.host.attach(handle.view, current.handle.view);
    settleFocus();
    handle.onGone(() => {
      if (spare === handle) disposeSpare();
    });
    void handle.load().catch(() => {
      // 読めなかった予備は使わない（次に見せるときは新しい view を作る）。
      if (spare === handle) disposeSpare();
    });
  };

  const disposeHandle = (handle: ExportPreviewViewHandle | null): void => {
    if (!handle) return;
    try {
      deps.host.detach(handle.view);
    } catch {
      // 窓が先に壊れたとき。
    }
    handle.dispose();
    // PV-1d 追記 12: 外して壊した view が focus を持っていたら、行き場を失った focus を元の所へ戻す（閉じた後は何もしない）。
    settleFocus();
  };

  const stopPolling = (): void => {
    if (pollHandle !== null) clearIntervalFn(pollHandle);
    pollHandle = null;
  };

  const needsPolling = (): boolean => current !== null && (navigating || (current.renderAllPages && !current.complete));

  const applyStatus = (target: Current, status: PreviewStatus | null): void => {
    if (!status) return;
    target.status = status;
    if (status.readyState !== "complete") progress = { pages: status.pages, fraction: status.fraction };
    if (target.renderAllPages && !target.complete && status.readyState === "complete") {
      target.complete = true;
      deps.onComplete?.(status.pages, target.document);
    }
    if (!navigating && (!target.renderAllPages || target.complete)) progress = null;
  };

  const poll = async (): Promise<void> => {
    const target = current;
    if (!target || target.handle.isDisposed()) return;
    try {
      applyStatus(target, readPreviewStatus(await target.handle.evaluate(PREVIEW_STATUS_SCRIPT)));
    } catch {
      return;
    }
    if (target !== current) return;
    if (!needsPolling()) stopPolling();
    deps.onChange();
  };

  const ensurePolling = (): void => {
    if (pollHandle !== null || !needsPolling()) return;
    pollHandle = setIntervalFn(() => {
      void poll();
    }, timings.progressPollMs);
  };

  const evaluateReply = async (handle: ExportPreviewViewHandle, script: string) => {
    try {
      return readPreviewScriptReply(await handle.evaluate(script));
    } catch (error) {
      return { ok: false as const, reason: error instanceof Error ? error.message.slice(0, 64) : "exception", status: null };
    }
  };

  /**
   * PV-1d 追記 11: 順番待ち（上の `lane`）に式を足す。前の式が終わってから走る（失敗しても順番待ちは止めない）。走り始めるのは
   * いつも後の microtask から（呼んだ側が返り値を覚えてから走る）。
   */
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const run = lane.then(job);
    lane = run.then(() => undefined, () => undefined);
    return run;
  };

  const navigateCurrent = async (navigation: PreviewNavigation): Promise<boolean> =>
    (await navigateCurrentReply(navigation))?.ok ?? false;

  const navigateCurrentReply = async (navigation: PreviewNavigation): Promise<PreviewScriptReply | null> => {
    const target = current;
    if (!target || disposed) return null;
    const replacing = navigating;
    navigationToken += 1;
    const token = navigationToken;
    navigating = true;
    progress = target.status ? { pages: target.status.pages, fraction: target.status.fraction } : { pages: 0, fraction: 0 };
    ensurePolling();
    deps.onChange();
    // PV-1d 追記 11: 前のページ送りが走っていれば、止める印を今すぐ置く（前の式が返り、順番待ちが進む。今までの、新しい式が走り
    // 始めたときに前の式が止まる動きと同じ）。印の式は Core へ命令を出さないので、順番待ちの外で走らせる。
    if (replacing) void target.handle.evaluate(buildPreviewNavSupersedeScript(token)).catch(() => undefined);
    // ページ送りの式も、表示の設定の式と同じ順番待ちで走らせる。走り始める前に新しい操作・表示の差し替えが来たら、走らせない。
    const reply = await enqueue(async () => {
      if (token !== navigationToken || target !== current || disposed) return null;
      return evaluateReply(target.handle, buildPreviewNavigateScript({ navigation, token, timeoutMs: timings.navigateTimeoutMs }));
    });
    if (!reply || token !== navigationToken || target !== current) return null;
    navigating = false;
    applyStatus(target, reply.status);
    if (!needsPolling()) stopPolling();
    deps.onChange();
    return reply;
  };

  /**
   * PV-1d 追記 10・11: 表示の設定を今の表示の view に当てる（順番待ち。上の `lane`）。まだ走り始めていない表示の設定の式があれば、
   * その式に任せて、その終わりを待つ（式は走らせる時点の最新の設定から作るので、走っている間に来た要求は、走り終えた後に最新の
   * 設定で 1 回）。式ごとに、当てた時点の Core の状態を状態の値へ写す（その view が今の表示のままのとき）。timer・polling は
   * 使わない。
   */
  const applyViewOptions = (): Promise<void> => {
    if (viewQueued) return viewQueued;
    const queued: Promise<void> = enqueue(async () => {
      // 走り始めた（ここから後の要求は、次の式にする）。
      if (viewQueued === queued) viewQueued = null;
      const target = current;
      if (!target || disposed) return;
      const reply = await evaluateReply(target.handle, buildPreviewViewOptionsScript(viewOptions()));
      if (target === current) applyStatus(target, reply.status);
    });
    viewQueued = queued;
    return queued;
  };

  /** PV-1c: 今の表示の view のマウスの事象。押したとみなしたら、押した位置にあるものを読んで分類に変える。 */
  const receiveMouse = async (input: ExportPreviewMouseInput): Promise<ExportPreviewPageTarget | null> => {
    const target = current;
    if (!target || hidden || disposed) return null;
    const point = clickTracker.onMouse(withHeldModifier(input, modifierKeys.held()));
    if (!point) return null;
    let hit;
    try {
      hit = readPreviewHit(await target.handle.evaluate(buildPreviewHitScript(point)));
    } catch {
      return null;
    }
    if (target !== current) return null;
    // PV-1c 追記 1: ページの外は、目立たせる枠を消す知らせだけ（中身には何もしない）。読めなかったときは知らせない。
    if (hit?.kind === "outside") {
      deps.onPageOutside?.();
      return null;
    }
    const page = resolvePageClickTarget(hit, target.document.marginBoxRoles ?? []);
    if (page) deps.onPageClick?.(page);
    return page;
  };

  return {
    async show(document) {
      if (disposed) return { kind: "superseded" };
      generation += 1;
      const mine = generation;
      // 前の「組んでいる途中」の view は壊す（見せる前に次の文書が来た）。
      disposeHandle(pending);
      pending = null;
      // 予備の view があれば、その view で文書を組み始める（今の表示の後ろに付いている）。無ければ新しい view を作る。
      const fromSpare = spare !== null && !spare.isDisposed();
      const layout = { renderAllPages: document.renderAllPages, ...(document.documents ? { documents: document.documents } : {}) };
      const handle = fromSpare ? spare! : deps.environment.openView(document.files, layout);
      spare = null;
      pending = handle;
      // この view が組み始める時点の矩形の回数（読み込み・待機の形の開始で Core が組み始める。以降に変わったら表示の直後に合わせ直す）。
      const boundsAtLayout = boundsRevision;
      if (!fromSpare) {
        prepareView(handle);
        deps.host.attach(handle.view, current?.handle.view ?? null);
        settleFocus();
      }
      if (!current) {
        progress = { pages: 0, fraction: 0 };
        deps.onChange();
      }
      const gone = new Promise<"gone">((resolve) => handle.onGone(() => resolve("gone")));
      try {
        if (fromSpare) await handle.begin(document.files, layout);
        else await handle.load();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (mine !== generation || handle.isDisposed()) return { kind: "superseded" };
        if (!/ERR_ABORTED|\(-3\)/.test(message)) {
          disposeHandle(handle);
          if (pending === handle) pending = null;
          return { kind: "failed", reason: "load-failed" };
        }
      }
      if (mine !== generation || handle.isDisposed()) return { kind: "superseded" };
      const waitComplete = document.renderAllPages;
      // PV-1d 追記 10: 組み始めに当てる表示の設定。表示の時点で設定が変わっていたら、順番待ちで当て直す。
      const shownWith = JSON.stringify(viewOptions());
      const visible = await Promise.race([
        evaluateReply(handle, buildPreviewWaitVisibleScript({
          viewOptions: JSON.parse(shownWith) as PreviewViewOptions,
          timeoutMs: timings.showTimeoutMs,
          // 全部を組む文書で目的の位置があるときは、組み終えてから移る（組みの途中の移動は届かないことがある）。
          waitComplete: waitComplete && document.target !== null,
          // PV-2b-1: 原稿の形は、見開きの表示だけの白紙を足さない（この view の間ずっと）。
          ...(document.spreadBlanks === false ? { spreadBlanks: false as const } : {}),
        })),
        gone,
      ]);
      if (mine !== generation || handle.isDisposed()) return { kind: "superseded" };
      if (visible === "gone" || !visible.ok) {
        disposeHandle(handle);
        if (pending === handle) pending = null;
        return { kind: "failed", reason: visible === "gone" ? "renderer-gone" : visible.reason };
      }
      // 差し替え: 新しい view を前へ、古い view を壊す。
      const previous = current;
      pending = null;
      navigationToken += 1;
      navigating = false;
      current = { handle, document, renderAllPages: document.renderAllPages, complete: false, status: null };
      clickTracker.reset();
      deps.host.attach(handle.view, null);
      disposeHandle(previous?.handle ?? null);
      // PV-1c: 開いている分類の場所を、新しい表示で目立たせる（この文書の柱・ノンブルの箱）。
      replaceCss(handle, "highlight", highlightCssFor(document));
      // 組んでいる間に中身の矩形が変わっていたら画面に合わせ直し、組んでいる間に表示の設定（見開き・拡大）が変わっていたら当て直す
      // （PV-1d 追記 10。どちらも順番待ちで、最新の設定で 1 回）。
      if ((zoom.mode === "fit" && boundsRevision !== boundsAtLayout) || JSON.stringify(viewOptions()) !== shownWith) {
        void applyViewOptions();
      }
      handle.onGone(() => {
        if (current?.handle === handle) {
          current = null;
          // PV-1d 追記 11: 走っていたページ送りは返らない（式の評価が失敗しても、表示が無くなったので状態へ写さない）。移動の途中の
          // 印を戻す（残すと、窓の UI が移動の途中の進み具合を出し続ける）。
          navigationToken += 1;
          navigating = false;
          progress = null;
          stopPolling();
          // 予備は今の表示の後ろに置く前提なので、表示が無くなったら壊す（窓の UI の知らせを隠さない）。
          disposeSpare();
          deps.onChange();
        }
      });
      applyStatus(current, visible.status);
      if (!current.renderAllPages || current.complete) progress = null;
      ensurePolling();
      deps.onChange();
      // 差し替えた後に、次の予備を作る。
      prewarm();
      const targetNavigation = (target: ExportPreviewSurfaceTarget): PreviewNavigation => ({
        kind: "target", documentPath: target.documentUrl, id: target.id, waitComplete,
        ...(target.spineIndex !== null ? { spineIndex: target.spineIndex } : {}),
      });
      if (document.target !== null) {
        await navigateCurrent(targetNavigation(document.target));
      } else if (document.startAt && (document.startAt.spineIndex > 0 || document.startAt.pageIndex > 0) && mine === generation) {
        await navigateCurrent({ kind: "position", spineIndex: document.startAt.spineIndex, pageIndex: document.startAt.pageIndex });
      }
      if (document.seek && document.seek.text.length > 0 && mine === generation) {
        const seekSpine = document.seek.spineIndex ?? null;
        const reply = await navigateCurrentReply({
          kind: "seek-text", text: document.seek.text, maxSteps: document.seek.maxSteps,
          ...(seekSpine !== null ? { spineIndex: seekSpine } : {}),
        });
        // 見つからなければ、見出しへ戻す（先へ進みすぎたままにしない）。
        if (reply?.ok && reply.landing === "not-found" && document.target !== null && mine === generation) {
          await navigateCurrent(targetNavigation(document.target));
        }
      }
      return { kind: "shown", status: current?.status ?? null };
    },

    async countPages(files) {
      if (disposed) return null;
      const handle = deps.environment.openView(files, { renderAllPages: true });
      try {
        handle.view.setBounds(deps.host.bounds());
        await handle.load();
        const reply = await evaluateReply(handle, buildPreviewWaitVisibleScript({
          viewOptions: { pageViewMode: "singlePage", fitToScreen: false, zoom: 1 },
          timeoutMs: timings.frontCountTimeoutMs,
          waitComplete: true,
        }));
        return reply.ok && reply.status && reply.status.readyState === "complete" ? reply.status.pages : null;
      } catch {
        return null;
      } finally {
        handle.dispose();
      }
    },

    page: (action) => {
      // PV-1d: 並べる形では、並べた文書の数を渡す（最初・最後を文書の番号で判定する）。
      const documents = current?.document.documents?.length ?? 0;
      return navigateCurrent(documents > 0 ? { kind: "page", action, documents } : { kind: "page", action });
    },

    goToId: (id) => {
      const target = current;
      if (!target) return Promise.resolve(false);
      return navigateCurrent({ kind: "target", documentPath: SINGLE_DOCUMENT_URL, id, waitComplete: target.renderAllPages });
    },

    goToTarget: (destination) => {
      const target = current;
      if (!target) return Promise.resolve(false);
      return navigateCurrent({
        kind: "target", documentPath: destination.documentUrl, id: destination.id, waitComplete: target.renderAllPages,
        ...(destination.spineIndex !== null ? { spineIndex: destination.spineIndex } : {}),
      });
    },

    goToPosition: (position) => navigateCurrent({ kind: "position", spineIndex: position.spineIndex, pageIndex: position.pageIndex }),

    async captureSpineAnchor(idsBySpine) {
      const target = current;
      if (!target || target.handle.isDisposed()) return null;
      try {
        return readPreviewSpineAnchor(await target.handle.evaluate(buildPreviewSpineAnchorScript(idsBySpine)));
      } catch {
        return null;
      }
    },

    async readOutline(requests) {
      const target = current;
      if (!target || target.handle.isDisposed()) return null;
      try {
        const reply = readPreviewOutline(await target.handle.evaluate(buildPreviewOutlineScript(requests)));
        if (target !== current) return null;
        // 読んだ文書ごとの状態は、状態の値にも入れる（次の状態の読みまで待たない）。
        if (reply?.spines && target.status) target.status = { ...target.status, spines: reply.spines };
        return reply;
      } catch {
        return null;
      }
    },

    async setViewMode(mode) {
      viewMode = mode;
      // PV-1d 追記 10: 順番待ちで当てる（走っている式があれば、その後に最新の設定で）。
      await applyViewOptions();
      deps.onChange();
    },

    async zoom(action) {
      // PV-1d 追記 10: 拡大率の計算は操作の順に 1 つずつ（画面に合わせている間の基準を読む間に、後の操作（画面に合わせるなど）が
      // 先に決まり、読み終えた前の操作がそれを上書きしないように）。当てるのは表示の設定の順番待ち。
      const step = zoomQueue.then(async () => {
        if (action === "fit") {
          zoom = { mode: "fit" };
          return;
        }
        const target = current;
        let base = zoom.mode === "manual" ? zoom.factor : 1;
        if (zoom.mode === "fit" && target) {
          try {
            const fit = await target.handle.evaluate(buildPreviewFitZoomScript(viewOptions().pageViewMode));
            if (typeof fit === "number" && Number.isFinite(fit) && fit > 0) base = fit;
          } catch {
            // 読めなければ 1 から。
          }
        }
        const next = action === "in" ? base * ZOOM_STEP : base / ZOOM_STEP;
        zoom = { mode: "manual", factor: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(next * 1000) / 1000)) };
      });
      zoomQueue = step.catch(() => undefined);
      await step;
      await applyViewOptions();
      deps.onChange();
    },

    setBounds(bounds) {
      const key = `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
      if (key !== lastBoundsKey) boundsRevision += 1;
      lastBoundsKey = key;
      current?.handle.view.setBounds(bounds);
      pending?.view.setBounds(bounds);
      spare?.view.setBounds(bounds);
      counter?.handle.view.setBounds(bounds);
      // 画面に合わせているときは、矩形が変わったら拡大率を計算し直す（表示の設定の順番待ち。PV-1d 追記 10）。
      if (current && zoom.mode === "fit") void applyViewOptions();
    },

    snapshot() {
      const status = current?.status ?? null;
      return {
        shown: current !== null,
        busy: pending !== null || (current !== null && current.renderAllPages && !current.complete),
        navigating,
        progress,
        shownPages: status ? status.shown.map((page) => page.pageIndex + 1) : [],
        shownRefs: status ? status.shown.map((page) => ({ ...page })) : [],
        spines: status?.spines ?? null,
        continuity: status?.continuity ?? null,
        totalPages: current && current.renderAllPages && current.complete && status ? status.pages : null,
        viewMode,
        zoom,
      };
    },

    clear() {
      generation += 1;
      navigationToken += 1;
      navigating = false;
      progress = null;
      stopPolling();
      disposeHandle(pending);
      pending = null;
      disposeSpare();
      disposeCounter();
      disposeHandle(current?.handle ?? null);
      current = null;
    },

    dispose() {
      disposed = true;
      generation += 1;
      navigationToken += 1;
      navigating = false;
      stopPolling();
      disposeHandle(pending);
      pending = null;
      disposeSpare();
      disposeCounter();
      disposeHandle(current?.handle ?? null);
      current = null;
    },

    currentHandle: () => current?.handle ?? null,

    abortPending() {
      if (!pending) return;
      generation += 1;
      disposeHandle(pending);
      pending = null;
      deps.onChange();
    },

    async captureAnchor(tocIds) {
      const target = current;
      if (!target || target.handle.isDisposed()) return null;
      try {
        return readPreviewAnchor(await target.handle.evaluate(buildPreviewAnchorScript(tocIds)));
      } catch {
        return null;
      }
    },

    setHidden(next) {
      hidden = next;
      clickTracker.reset();
      for (const handle of [current?.handle ?? null, pending, spare, counter?.handle ?? null]) {
        if (handle && !handle.isDisposed()) handle.view.setVisible(!next);
      }
    },

    setPrewarm(enabled) {
      prewarmEnabled = enabled;
      if (!enabled) disposeSpare();
      else prewarm();
    },

    spareHandle: () => spare,
    currentDocument: () => current?.document ?? null,

    setAppearance(next) {
      if (next.around === appearance.around && next.highlight === appearance.highlight) return;
      appearance = next;
      for (const handle of [current?.handle ?? null, pending, spare]) {
        if (!handle || handle.isDisposed()) continue;
        handle.view.setBackgroundColor(appearance.around);
        replaceCss(handle, "display", buildPreviewDisplayCss(appearance.around));
      }
      if (current) replaceCss(current.handle, "highlight", highlightCssFor(current.document));
    },

    setHighlight(target) {
      highlightTarget = target;
      if (current && !current.handle.isDisposed()) replaceCss(current.handle, "highlight", highlightCssFor(current.document));
    },

    receiveMouse,

    countDocuments(request) {
      // 1 度に 1 つだけ（前の数える view があれば壊す）。
      disposeCounter();
      if (disposed) return { promise: Promise.resolve({ kind: "cancelled" as const }), cancel: () => undefined };
      let settle: (result: ExportPreviewCountResult) => void = () => undefined;
      const promise = new Promise<ExportPreviewCountResult>((resolve) => {
        let settled = false;
        settle = (result) => {
          if (settled) return;
          settled = true;
          resolve(result);
        };
      });
      let handle: ExportPreviewViewHandle;
      try {
        handle = deps.environment.openView(request.files, { renderAllPages: true, documents: request.documents });
      } catch {
        return { promise: Promise.resolve({ kind: "failed" as const, reason: "open-failed" }), cancel: () => undefined };
      }
      const active = { handle, settle };
      counter = active;
      guardFocus(handle);
      // PV-1d 追記 8: 数える view に届いたキーも、今の表示と同じ関数で操作に変え、元の所へ focus を戻す。
      guardKeys(handle);
      handle.view.setBackgroundColor(appearance.around);
      handle.view.setBounds(deps.host.bounds());
      if (hidden) handle.view.setVisible(false);
      // 窓に付けて、今の表示の後ろに置く（窓に付けない view の組版は遅い。PV0 の M6）。
      deps.host.attach(handle.view, current?.handle.view ?? null);
      settleFocus();
      const finish = (result: ExportPreviewCountResult) => {
        if (counter !== active) return;
        counter = null;
        settle(result);
        disposeHandle(handle);
      };
      handle.onGone(() => finish({ kind: "failed", reason: "renderer-gone" }));
      void (async () => {
        try {
          await handle.load();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (!/ERR_ABORTED|\(-3\)/.test(message)) {
            finish({ kind: "failed", reason: "load-failed" });
            return;
          }
        }
        if (counter !== active) return;
        // 全部を組み終えるまで待つ（短い上限で打ち切らない。覆われた窓では Windows の組版が止まる。§13 の 7）。
        const reply = await evaluateReply(handle, buildPreviewWaitVisibleScript({
          viewOptions: { pageViewMode: "singlePage", fitToScreen: false, zoom: 1 },
          timeoutMs: timings.showTimeoutMs,
          waitComplete: true,
        }));
        if (counter !== active) return;
        if (!reply.ok || reply.status?.readyState !== "complete") {
          finish({ kind: "failed", reason: reply.ok ? "incomplete" : reply.reason });
          return;
        }
        let outline: PreviewOutlineReply | null = null;
        try {
          outline = readPreviewOutline(await handle.evaluate(buildPreviewOutlineScript(
            request.ids.map((ids, spine) => ({ spine, ids })),
          )));
        } catch {
          outline = null;
        }
        if (counter !== active) return;
        const spines = outline?.spines ?? reply.status?.spines ?? null;
        if (!outline || !spines || spines.length < request.documents.length || spines.slice(0, request.documents.length).some((spine) => !spine.complete || spine.pages < 1)) {
          finish({ kind: "failed", reason: "unreadable-state" });
          return;
        }
        const headings = request.documents.map((_document, spine) => outline!.found.find((item) => item.spine === spine)?.pages ?? new Map<string, number>());
        finish({ kind: "counted", spines: spines.slice(0, request.documents.length), headings });
      })();
      return {
        promise,
        cancel: () => {
          if (counter === active) disposeCounter();
        },
      };
    },

    countHandle: () => counter?.handle ?? null,

    highlightCss: () => (current ? slotsOf(current.handle).highlightCss : null),

    noteUiFocus() {
      lastFocus = "ui";
    },

    noteContentFocus() {
      lastFocus = "content";
    },

    noteWindowKey(input) {
      modifierKeys.onKey(input);
    },

    windowBlurred() {
      modifierKeys.clear();
      clickTracker.reset();
    },

    strayFocused,

    strayKey: (input) => routeKey(input, true),
  };
}
