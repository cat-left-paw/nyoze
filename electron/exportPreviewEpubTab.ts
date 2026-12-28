/**
 * PUBLICATION-EXPORT-PV-4b: プレビューの窓の EPUB のタブの状態（controller の中の 1 つの部品）。
 *
 * - 値: 開いたときの EPUB の選択（`document.epub`・`book.epub` の枠）と、今の設定の欄の値。EPUB を作る値（写し・文書のパス・縦中横・
 *   書体・改行の方式・書字方向）は PDF のタブの元（`ExportPreviewSource`）と共用する。読み直しは章（単体の文書は写し）だけで、EPUB の
 *   選択は開いたときのまま。
 * - 選択 → EPUB の設定は、編集の窓の書き出しと同じ関数（`src/ui/utils/epubExportSelection.ts`）。作った要求は、書き出しと同じ検査
 *   （単体の文書は `parseDocumentPublicationExportPayload`、Book は `parseBookExportIpcPayload`）を通してから使う（第二の検査を書かない）。
 * - 表紙: 窓の UI からは引数なしで頼まれ、main（`exportPreviewMain.ts`）が自分の dialog で選ばせ、bytes はプレビューの窓の UI の
 *   webContents の id の枠に置く（`epubCover.ts`）。token はここ（main）だけが持ち、窓の UI へは名前・大きさ・失敗の理由だけを渡す。
 *   開くたびに「なし」から始め、窓を閉じたら枠を消す（`exportPreviewMain.ts`）。選ぶ・外すと作り直し、表紙のページを見せる。
 * - 見せる view は `exportPreviewEpub.ts` の pane。最初に EPUB のタブを開くまで、view も組み立ても作らない。
 * - PV-4b2: 表示の種類（ページ・スクロール）は開くたびにページから。中身の view を押した後のキーは、窓の UI と同じ関数
 *   （`resolveEpubPageKeyAction` → `resolveExportPreviewKeyAction(…, { fitToScreen: true })`）でページの送りに変える（書字方向は
 *   本の向き。ページの表示の間だけ）。
 */
import type { ExternalExportOptionsSelection } from "../src/settings/externalExportOptionsDefaults";
import {
  DEFAULT_EXPORT_PREVIEW_EPUB_DISPLAY,
  type ExportPreviewContentBounds,
  type ExportPreviewEpubCoverChoice,
  type ExportPreviewEpubCoverChoiceFailure,
  type ExportPreviewEpubDisplay,
  type ExportPreviewEpubState,
  type ExportPreviewPageAction,
} from "../src/ui/export-preview/exportPreviewProtocol";
import { resolveEpubPageKeyAction } from "../src/ui/export-preview/exportPreviewEpubPageModel";
import { toBookEpubOptions, toEpubOptions } from "../src/ui/utils/epubExportSelection";
import { parseBookExportIpcPayload } from "./bookExportOperation";
import type { EpubCoverChoiceResult } from "./epubCover";
import type { ExportPreviewSource } from "./exportPreviewDocuments";
import {
  createExportPreviewEpubPane,
  toBookEpubExportRequest,
  type ExportPreviewEpubBuild,
  type ExportPreviewEpubBuildInput,
  type ExportPreviewEpubKeyInput,
  type ExportPreviewEpubPane,
  type ExportPreviewEpubStatus,
} from "./exportPreviewEpub";
import type { ExportPreviewEnvironment } from "./exportPreviewEnvironment";
import type { ExportPreviewWindowPort } from "./exportPreviewController";
import {
  parseDocumentPublicationExportPayload,
  type BookEpubExportRequest,
  type DocumentPublicationExportPayload,
} from "./publicationExportOperation";

/** 開く要求の EPUB のタブ（設定の欄の初期値）。 */
export type ExportPreviewEpubOpen = { selection: ExternalExportOptionsSelection };

/** 表紙の枠（main が、プレビューの窓の UI の webContents の id で引く）。 */
export type ExportPreviewEpubCoverPort = {
  /** 選ばせる（窓が無ければ `null`）。 */
  choose: () => Promise<EpubCoverChoiceResult | null>;
  resolve: (token: string) => Uint8Array | null;
  /** 今の窓の枠を消す。 */
  clear: () => void;
};

/** 「出力」の入力（書き出しと同じ検査を通した値）。 */
export type ExportPreviewEpubExportRequest =
  | { kind: "document"; payload: DocumentPublicationExportPayload }
  | { kind: "book"; filePath: string; request: BookEpubExportRequest };

export type ExportPreviewEpubTabDeps = {
  environment: Pick<ExportPreviewEnvironment, "openEpubView">;
  /** 見せるファイルを作る（書き出しと同じ関数。無ければ EPUB のタブは押せない）。 */
  build?: (input: ExportPreviewEpubBuildInput, cover: Uint8Array | null) => Promise<ExportPreviewEpubBuild>;
  cover?: ExportPreviewEpubCoverPort;
  /** 今の窓の元（開いた・読み直した時点の写し・章）。 */
  source: () => ExportPreviewSource | null;
  /** 状態が変わった（controller が窓の UI へ送る）。 */
  onChange: () => void;
  onFocus: () => void;
  onStrayFocus: () => void;
  /** EPUB の view の矩形（窓の UI から届く前の目安）。 */
  defaultBounds: () => ExportPreviewContentBounds;
  /** PV-4b2: ページの表示の中央の色（PDF のタブと同じ。`#rrggbb`）。 */
  around: () => string;
  /** PV-4b2: 中身の view を押した後のキーを受けるか（EPUB のタブを選んでいる間だけ）。 */
  acceptsKeys: () => boolean;
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  debounceMs: number;
};

export type ExportPreviewEpubTab = {
  open: (values: ExportPreviewEpubOpen | null) => void;
  available: () => boolean;
  state: () => ExportPreviewEpubState | null;
  /** 最初に EPUB のタブを開いたとき（view を作り、組み始める）。押せなければ `false`。 */
  activate: (window: ExportPreviewWindowPort) => boolean;
  start: () => void;
  setVisible: (visible: boolean) => void;
  setBounds: (bounds: ExportPreviewContentBounds) => void;
  settings: (selection: ExternalExportOptionsSelection) => boolean;
  /** 読み直した（写し・章が替わった）。開いたことがあれば作り直す。 */
  reload: () => void;
  item: (index: number) => boolean;
  /** PV-4b2 追記: 左の欄の見出しへ（`headings` の番号）。 */
  heading: (index: number) => boolean;
  step: (direction: "previous" | "next") => boolean;
  /** PV-4b2: ページの表示のページの送り（スクロールの表示・端では `false`）。 */
  page: (action: ExportPreviewPageAction) => boolean;
  display: (display: ExportPreviewEpubDisplay) => boolean;
  chooseCover: () => Promise<ExportPreviewEpubCoverChoice>;
  clearCover: () => boolean;
  /** 書き出しで表紙が使えなかった（「なし」に戻す）。 */
  coverFailed: () => void;
  /** 既定として保存する値（今の設定の欄の値）。 */
  selection: () => ExternalExportOptionsSelection | null;
  exportRequest: () => ExportPreviewEpubExportRequest | null;
  webContentsId: () => number | null;
  focus: () => void;
  pane: () => ExportPreviewEpubPane | null;
  dispose: () => void;
};

type CoverSlot = { token: string; fileName: string; width: number; height: number };

const EMPTY_STATUS: ExportPreviewEpubStatus = { phase: "idle", error: null, coverInvalidReason: null, items: [], headings: [], location: null };

export function createExportPreviewEpubTab(deps: ExportPreviewEpubTabDeps): ExportPreviewEpubTab {
  let values: ExportPreviewEpubOpen | null = null;
  let latestSelection: ExternalExportOptionsSelection | null = null;
  let pane: ExportPreviewEpubPane | null = null;
  let bounds: ExportPreviewContentBounds | null = null;
  let cover: CoverSlot | null = null;
  let coverChoiceError: ExportPreviewEpubCoverChoiceFailure | null = null;
  let display: ExportPreviewEpubDisplay = DEFAULT_EXPORT_PREVIEW_EPUB_DISPLAY;
  let status: ExportPreviewEpubStatus = EMPTY_STATUS;
  let coverVersion = 0;

  const currentSelection = (): ExternalExportOptionsSelection | null => latestSelection ?? values?.selection ?? null;

  /** 単体の文書の EPUB の書き出しの要求（今の設定の欄の値。書き出しと同じ検査を通す）。 */
  const documentPayload = (coverToken: string | null): DocumentPublicationExportPayload | null => {
    const source = deps.source();
    const selection = currentSelection();
    if (!source || source.kind !== "document" || !selection) return null;
    const parsed = parseDocumentPublicationExportPayload({
      format: "epub",
      request: source.payload.request,
      documentPath: source.payload.documentPath,
      options: toEpubOptions(selection, selection.includeDocumentInfo),
      typography: source.payload.typography,
      autoTcySnapshot: source.payload.autoTcySnapshot,
      coverToken,
    });
    return parsed.ok && parsed.payload.format === "epub" ? parsed.payload : null;
  };

  /** Book の EPUB の書き出しの要求（今の設定の欄の値。Book の書き出しの IPC と同じ形を作り、同じ検査を通す）。 */
  const bookRequest = (coverToken: string | null): { filePath: string; request: BookEpubExportRequest } | null => {
    const source = deps.source();
    const selection = currentSelection();
    if (!source || source.kind !== "book" || !selection) return null;
    const parsed = parseBookExportIpcPayload({
      filePath: source.filePath,
      selector: { bookId: source.bookId },
      format: "epub",
      options: {
        boundary: { insertPageBreakBetweenChapters: selection.insertPageBreakBetweenChapters },
        lineBreakPolicy: source.options.lineBreakPolicy,
        // 書字方向は画面の表示の値（PDF の値と共用）。本に書字方向が決めてあれば、組み立てで本の値が先（書き出しと同じ）。
        epub: toBookEpubOptions(selection, {
          typography: source.options.pdf.typography,
          writingMode: source.options.pdf.writingMode,
          coverToken,
        }),
        autoTcySnapshot: source.options.autoTcySnapshot,
      },
    });
    const request = parsed ? toBookEpubExportRequest(parsed) : null;
    return parsed && request ? { filePath: parsed.filePath, request } : null;
  };

  /** 見せるファイルを作る入力（表紙は bytes。token の枠と合わなければ `cover-unavailable`）。 */
  const buildInput = (): { input: ExportPreviewEpubBuildInput; cover: Uint8Array | null } | { coverUnavailable: true } | null => {
    const source = deps.source();
    if (!source) return null;
    let bytes: Uint8Array | null = null;
    if (cover) {
      bytes = deps.cover?.resolve(cover.token) ?? null;
      if (!bytes) return { coverUnavailable: true };
    }
    if (source.kind === "document") {
      const payload = documentPayload(null);
      return payload ? { input: { kind: "document", payload }, cover: bytes } : null;
    }
    const book = bookRequest(null);
    return book
      ? { input: { kind: "book", projectRoot: source.projectRoot, book: source.book, chapters: source.chapters, request: book.request }, cover: bytes }
      : null;
  };

  const writingModeOf = (source: ExportPreviewSource): "vertical-rl" | "horizontal-tb" =>
    source.kind === "document" ? source.payload.request.writingMode : source.book.writingMode ?? source.options.pdf.writingMode;

  /** PV-4b2: キー → ページの送り（窓の UI と同じ関数。書字方向は本の向き。スクロールの表示では受けない）。 */
  const routeKey = (input: ExportPreviewEpubKeyInput): boolean => {
    const source = deps.source();
    if (!values || !pane || !source) return false;
    const action = resolveEpubPageKeyAction(input, writingModeOf(source), display.kind);
    if (!action) return false;
    pane.page(action);
    return true;
  };

  const ensurePane = (window: ExportPreviewWindowPort): ExportPreviewEpubPane | null => {
    if (pane) return pane;
    const build = deps.build;
    if (!build) return null;
    pane = createExportPreviewEpubPane({
      environment: deps.environment,
      host: {
        attach: (view, below) => window.attach(view, below),
        detach: (view) => window.detach(view),
        bounds: () => bounds ?? deps.defaultBounds(),
      },
      input: buildInput,
      build: async (prepared) => {
        if ("coverUnavailable" in prepared) {
          // 枠と合わない表紙は捨てる（「なし」に戻す。次に組むときは表紙なし）。
          cover = null;
          return { kind: "error", error: "cover-unavailable", coverReason: null };
        }
        return build(prepared.input, prepared.cover);
      },
      onStatus: (next) => {
        status = next;
        deps.onChange();
      },
      onFocus: () => deps.onFocus(),
      onStrayFocus: () => deps.onStrayFocus(),
      setTimeout: deps.setTimeout,
      clearTimeout: deps.clearTimeout,
      debounceMs: deps.debounceMs,
      display,
      around: deps.around,
      onKey: (input) => deps.acceptsKeys() && routeKey(input),
    });
    return pane;
  };

  const resetPane = (): void => {
    pane?.dispose();
    pane = null;
    bounds = null;
    status = EMPTY_STATUS;
  };

  return {
    open(next) {
      resetPane();
      values = deps.build ? next : null;
      latestSelection = values?.selection ?? null;
      // 開くたびに表紙は「なし」から（前に選んだ枠も消す）。表示（文字の大きさ・背景）も標準に戻す。
      cover = null;
      coverChoiceError = null;
      coverVersion += 1;
      deps.cover?.clear();
      display = DEFAULT_EXPORT_PREVIEW_EPUB_DISPLAY;
    },
    available: () => values !== null && deps.build !== undefined,
    state() {
      const source = deps.source();
      if (!values || !source) return null;
      return {
        initialSettings: values.selection,
        phase: status.phase,
        error: status.error,
        coverInvalidReason: status.coverInvalidReason,
        writingMode: writingModeOf(source),
        autoTcy: source.kind === "document" ? source.payload.autoTcySnapshot : source.options.autoTcySnapshot,
        items: status.items,
        headings: status.headings,
        location: status.location,
        display,
        cover: cover ? { fileName: cover.fileName, width: cover.width, height: cover.height } : null,
        coverChoiceError,
      };
    },
    activate(window) {
      if (!values) return false;
      return ensurePane(window) !== null;
    },
    start() {
      pane?.setBounds(bounds ?? deps.defaultBounds());
      pane?.ensure();
    },
    setVisible(visible) {
      pane?.setVisible(visible);
    },
    setBounds(next) {
      bounds = next;
      pane?.setBounds(next);
    },
    settings(selection) {
      if (!values) return false;
      latestSelection = selection;
      pane?.schedule();
      return true;
    },
    reload() {
      pane?.rebuild();
    },
    item: (index) => pane?.goToItem(index) ?? false,
    heading: (index) => pane?.goToHeading(index) ?? false,
    step: (direction) => pane?.step(direction) ?? false,
    page: (action) => pane?.page(action) ?? false,
    display(next) {
      if (!values) return false;
      display = next;
      pane?.setDisplay(next);
      deps.onChange();
      return true;
    },
    async chooseCover() {
      if (!values || !deps.cover) return { kind: "unavailable" };
      const version = coverVersion;
      const result = await deps.cover.choose();
      // 選んでいる間に開き直した・閉じたら、何もしない（枠は開き直しで消してある）。
      if (!result || version !== coverVersion || !values) return { kind: "unavailable" };
      if (result.kind === "canceled") return { kind: "canceled" };
      if (result.kind === "invalid") {
        // 選び直しに失敗しても、前に選んだ表紙はそのまま（main の枠も置き換わっていない。編集の窓と同じ）。
        coverChoiceError = result.reason;
        deps.onChange();
        return { kind: "invalid", reason: result.reason };
      }
      cover = { token: result.token, fileName: result.fileName, width: result.width, height: result.height };
      coverChoiceError = null;
      deps.onChange();
      // 作り直し、表紙のページを見せる。
      pane?.rebuild("first");
      return { kind: "chosen", fileName: result.fileName, width: result.width, height: result.height };
    },
    clearCover() {
      if (!values) return false;
      const had = cover !== null;
      cover = null;
      coverChoiceError = null;
      coverVersion += 1;
      deps.cover?.clear();
      deps.onChange();
      if (had) pane?.rebuild();
      return true;
    },
    coverFailed() {
      if (!cover) return;
      cover = null;
      coverVersion += 1;
      deps.cover?.clear();
      deps.onChange();
      pane?.rebuild();
    },
    selection: () => (values ? currentSelection() : null),
    exportRequest() {
      if (!values) return null;
      const source = deps.source();
      if (!source) return null;
      const token = cover?.token ?? null;
      if (source.kind === "document") {
        const payload = documentPayload(token);
        return payload ? { kind: "document", payload } : null;
      }
      const book = bookRequest(token);
      return book ? { kind: "book", filePath: book.filePath, request: book.request } : null;
    },
    webContentsId: () => pane?.webContentsId() ?? null,
    focus: () => pane?.focus(),
    pane: () => pane,
    dispose() {
      resetPane();
      values = null;
      latestSelection = null;
      cover = null;
      coverChoiceError = null;
      coverVersion += 1;
      display = DEFAULT_EXPORT_PREVIEW_EPUB_DISPLAY;
    },
  };
}
