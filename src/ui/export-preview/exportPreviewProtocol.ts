/**
 * PUBLICATION-EXPORT-PV-1a・PV-1b: PDF のプレビューの窓（UI）と main の間で使う型と定数（純粋。Electron・DOM に依存しない）。
 *
 * - 窓の UI は `index.html?nyozeWindow=export-preview` で開く（ページビューアと同じ出し分け）。
 * - 窓の UI の preload（`electron/exportPreviewPreload.ts`）は、下の channel だけを持つ。fs・設定の書き込み・メニューの
 *   IPC は持たない。PV-1b で、設定の変更・読み直し・既定として保存（`command`）、書き出す（`exportPdf`）、書き出しの
 *   キャンセル（`cancelExport`）、進み具合の受け取り（`export:progress`）を足した。書き出しは main が今の書き出しの経路で
 *   行い、既定として保存は main が開いた編集の窓へ頼む（設定の書き手は編集の窓だけ）。
 * - 窓の UI は、状態を受けて表示し、操作の要求を送るだけ。中身（組んだページ）は main が持つ `WebContentsView` で、
 *   窓の UI の webContents から直接は触れない。
 * - 要求の検査（知らない key を拒否する厳密な検査）は main の `electron/exportPreviewIpc.ts`。
 * - PV-1c: 開く要求に編集の窓のテーマの写し（`uiTheme`）を足した。ページの場所（紙面・本文・柱・ノンブル）を押したら、
 *   main が状態の `pageClick`（開く分類と版）で知らせ、窓の UI はその分類を開く。窓の UI は開いている分類のページの場所を
 *   `page-target` の要求で main へ知らせ、main がページの上でその場所を目立たせる（表示だけの CSS）。
 * - PV-1d: Book は章ごとの文書を 1 つの Core に並べる（設計 §15）。「本全体」と章を選ぶ形（`selection`・`select`）を無くし、
 *   状態に今見せている文書と見出し（`location`）と、本全体のアウトライン（`outline`。章ごとの題・読めるか・見出しの並び・番号と
 *   目安かどうか）を持つ。移動の要求は、章の番号と見出しの id の組（`outline`）。単体の文書は今のまま（`toc`）。
 * - PV-2b-2: 自分のプリセット（`pdfPresets`）。開く要求に編集の窓が今の一覧を入れ、状態に持つ。保存・消す（`save-preset`・
 *   `delete-preset`）は、main が開いた編集の窓へ頼み（設定の書き手は編集の窓だけ）、答えの一覧を状態へ写す。状態に 400 字詰めの
 *   換算（`manuscriptSheets`。開いたとき・読み直したときに main が 1 回数える）。
 */
import type { ExportedFileAction, ExportedFileActionResult } from '../utils/exportedFileKinds'
import type { PublicationExportProgress } from '../../../electron/publicationExportJobs'
import type { PdfExportIpcResult } from '../../../electron/publicationPdfExportOperation'
import type { PublicationTypography } from '../../editor-core/export/publicationTypography'
import type { SingleDocumentExportRequest } from '../../editor-core/export/singleDocumentExportRequest'
import type {
  ExternalExportOptionsScope,
  ExternalExportOptionsSelection,
} from '../../settings/externalExportOptionsDefaults'
import type { PdfPreset, PdfPresetAddRefusal } from '../../settings/pdfPresets'
import type { WebBookDocumentExportIpcResult } from '../../../electron/webBookExportOperation'
import type { BookExportIpcResult } from '../../../electron/bookExportOperation'
import type { BookEpubExportIpcResult, DocumentPublicationExportIpcResult } from '../../../electron/publicationExportOperation'
import type { PublicationEpubCoverFailureReason } from '../../../electron/publicationEpubBuild'
import type { WebBookAutoTcySnapshot } from '../../editor-core/export/webBookAutoTcySnapshot'
import type { WebBookPaletteSnapshot } from '../../editor-core/export/webBookPaletteSnapshot'
import type { WebBookTypographySnapshot } from '../../editor-core/export/webBookTypographySnapshot'
import type { ExportPreviewUiTheme } from './exportPreviewUiTheme'

/** PV-4a: 出力の形のタブ。PV-4b: EPUB のタブ（`epub`）を足した。 */
export type ExportPreviewFormat = 'pdf' | 'webBook' | 'epub'

/**
 * PV-4a: Web Book を作るための値（開いたとき・読み直したときに、編集の窓が S7a の書き出しと同じ関数で作る。main は S7a と同じ
 * 検査（`parseSingleDocumentWebBookOptions`）を通す）。
 */
export type ExportPreviewWebBookFields = {
  htmlTitle: string
  documentInfoTitle: string
  authorPaletteSnapshot: WebBookPaletteSnapshot
  typographySnapshot: WebBookTypographySnapshot
  autoTcySnapshot: WebBookAutoTcySnapshot
  suggestedPath: string | null
}

/**
 * PV-4a2: Book の Web Book を作るための値（開いたときに、編集の窓が Book の Web Book の書き出し（`useBookExport.ts`）と同じ関数・
 * 同じ元の値で作る。main は Book の書き出しの検査（`parseBookWebBookSnapshots`）を通す）。題は main が本の名前にする（書き出しと同じ）。
 */
export type ExportPreviewBookWebBookFields = {
  authorPaletteSnapshot: WebBookPaletteSnapshot
  typographySnapshot: WebBookTypographySnapshot
  autoTcySnapshot: WebBookAutoTcySnapshot
  /** 書き出しと同じく、開いているタブの書字方向（本の `writingMode` ではない）。 */
  writingMode: 'vertical-rl' | 'horizontal-tb'
}

/** PV-4a: Web Book を見せられなかった理由（窓の UI が文言を選ぶ）。PV-4a2: Book の読めない章（`missing-chapters`）を足した。 */
export type ExportPreviewWebBookErrorKind =
  | 'html-too-large'
  | 'asset-error'
  | 'source-document-unavailable'
  | 'missing-chapters'
  | 'script-not-unique'
  | 'render-failed'

/**
 * PV-4a: Web Book のタブの状態（値を作れなかったときは状態の `webBook` が `null`）。PV-4a2: Book の窓でも持つ（`scope` で分ける）。
 */
export type ExportPreviewWebBookState = {
  /** 開いたときの設定の欄の値（`settings.json` の `document.webBook`・`book.webBook` の枠）。 */
  initialSettings: ExternalExportOptionsSelection
  phase: 'idle' | 'building' | 'ready' | 'error'
  error: ExportPreviewWebBookErrorKind | null
  /** 写しの書字方向（右の欄の要約）。 */
  writingMode: 'vertical-rl' | 'horizontal-tb'
  /** 表示設定の縦中横（右の欄の「本文」に読むだけで出す）。 */
  autoTcy: WebBookAutoTcySnapshot
}

/**
 * PV-4b: EPUB を見せられなかった理由（窓の UI が文言を選ぶ）。今の EPUB の書き出しの失敗の種類と同じ分け方（章が足りない・画像・
 * 無題の文書の画像の基準・表紙・自己検査（XML で使えない文字）・内部の誤り）と、表示の失敗（`render-failed`）。
 */
export type ExportPreviewEpubErrorKind =
  | 'missing-chapters'
  | 'asset-error'
  | 'source-document-unavailable'
  | 'cover-invalid'
  | 'cover-unavailable'
  | 'invalid-characters'
  | 'internal-error'
  | 'render-failed'

/** PV-4b: 左の欄の章の一覧の項目（表紙・扉・目次・各章。表示の単位は spine の 1 ファイルずつで、項目は 1 つ以上のファイルを持つ）。 */
export type ExportPreviewEpubItem = {
  kind: 'cover' | 'title' | 'toc' | 'chapter'
  /** Book の章の番号（単体の文書・章でない項目は `null`）。 */
  chapterNumber: number | null
  /** 章の題（無題なら空。窓の UI が「第 n 章」などの文言にする）。 */
  title: string
  /** この項目の最初のファイルの番号（spine の中の順。0 から）。 */
  firstFile: number
  /** この項目のファイルの数（改ページで分けた章は 2 つ以上）。 */
  fileCount: number
}

/**
 * PV-4b2 追記: 左の欄の見出し（書き出す EPUB の nav の目次と同じ項目のうち、章の始まりの印（章そのもの）を除いたもの。nav と
 * 同じ並び）。`item` はその見出しのある項目の番号、`level` は欄の字下げの段（章の下の 1 段目が 1）。
 */
export type ExportPreviewEpubHeading = { item: number; text: string; level: number }

/** PV-4b2 追記: main → 窓の UI の見出しの数の上限（超えた分は欄に出さない）。 */
export const EXPORT_PREVIEW_EPUB_MAX_HEADINGS = 2000
/** PV-4b2 追記: main → 窓の UI の見出し・名前の字の長さの上限（code point の数。超えたら切って「…」）。 */
export const EXPORT_PREVIEW_EPUB_MAX_TEXT_LENGTH = 200

/** PV-4b2 追記: 字を上限で切る（code point で数え、切ったら最後を「…」）。 */
export function capExportPreviewEpubText(text: string): string {
  const points = Array.from(text)
  return points.length <= EXPORT_PREVIEW_EPUB_MAX_TEXT_LENGTH
    ? text
    : points.slice(0, EXPORT_PREVIEW_EPUB_MAX_TEXT_LENGTH - 1).join('') + '…'
}

/**
 * PV-4b2 追記: 今見せているファイルの位置。`page` はページの表示の今のページ（ファイルの中。スクロールの表示・数える前は `null`）。
 * `heading` は左の欄で今の印を付ける見出しの番号（今いる見出し。同じ項目の中に無ければ `null` で、印は項目に付ける）。
 * 作者の確認の後の直し 2（12/14）: 上の帯に見出しの名前を出さない（`name` を無くした）。`bookPage` は本全体の今のページ（0 から。
 * 表紙・扉・目次のページも数える）と全部の数（今の表示の大きさ・文字の大きさで組んだときの数）。ページの表示で数え終えたときだけ
 * （スクロールの表示・数え終える前は `null`）。
 */
export type ExportPreviewEpubLocation = {
  file: number
  fileCount: number
  item: number
  page: ExportPreviewEpubPagePosition | null
  heading: number | null
  bookPage: ExportPreviewEpubPagePosition | null
}

/** PV-4b: 上の帯の文字の大きさ（5 段。標準 100%）。表示を試すだけで保存しない。 */
export const EXPORT_PREVIEW_EPUB_FONT_SCALES = [80, 90, 100, 115, 130] as const
export type ExportPreviewEpubFontScale = (typeof EXPORT_PREVIEW_EPUB_FONT_SCALES)[number]

/**
 * PV-4b2: 表示の種類。`page` はページの表示（灰色の上に縦長のページを 1 枚置き、1 ページずつ送る）、`scroll` は PV-4b の章ごとの
 * スクロールの表示。窓を開くたびに `page` から始める（保存しない）。
 */
export const EXPORT_PREVIEW_EPUB_DISPLAY_KINDS = ['page', 'scroll'] as const
export type ExportPreviewEpubDisplayKind = (typeof EXPORT_PREVIEW_EPUB_DISPLAY_KINDS)[number]

/** PV-4b: 上の帯の表示（文字の大きさと背景）。章の切り替え・作り直しの後も保つ。PV-4b2: 表示の種類を足した。 */
export type ExportPreviewEpubDisplay = { kind: ExportPreviewEpubDisplayKind; fontScale: ExportPreviewEpubFontScale; background: 'white' | 'black' }

export const DEFAULT_EXPORT_PREVIEW_EPUB_DISPLAY: ExportPreviewEpubDisplay = { kind: 'page', fontScale: 100, background: 'white' }

/** PV-4b2: ページの表示の今のページ（今のファイルの中の番号 0 から・ファイルのページの数）。 */
export type ExportPreviewEpubPagePosition = { index: number; count: number }

/** PV-4b: 表紙を選べなかった理由（今の EPUB の対話と同じ分け方）。 */
export type ExportPreviewEpubCoverChoiceFailure = PublicationEpubCoverFailureReason | 'unreadable'

/** PV-4b: EPUB のタブの状態（値を作れなかったときは状態の `epub` が `null`）。 */
export type ExportPreviewEpubState = {
  /** 開いたときの設定の欄の値（`settings.json` の `document.epub`・`book.epub` の枠）。 */
  initialSettings: ExternalExportOptionsSelection
  phase: 'idle' | 'building' | 'ready' | 'error'
  error: ExportPreviewEpubErrorKind | null
  /** `cover-invalid` のときの理由（そのほかは `null`）。 */
  coverInvalidReason: PublicationEpubCoverFailureReason | null
  /** 写しの書字方向（Book は本の書字方向が先）。右の欄の要約。 */
  writingMode: 'vertical-rl' | 'horizontal-tb'
  /** 表示設定の縦中横（右の欄の「本文」に読むだけで出す）。 */
  autoTcy: WebBookAutoTcySnapshot
  /** 左の欄の章の一覧（組めたときだけ。組めなければ空）。 */
  items: readonly ExportPreviewEpubItem[]
  /** PV-4b2 追記: 左の欄の見出し（組めたときだけ。上限 `EXPORT_PREVIEW_EPUB_MAX_HEADINGS`）。 */
  headings: readonly ExportPreviewEpubHeading[]
  /** 今見せているファイル（spine の中の番号と数と、項目の番号。組めていなければ `null`）。 */
  location: ExportPreviewEpubLocation | null
  display: ExportPreviewEpubDisplay
  /** 選んだ表紙（名前と大きさだけ。bytes・token は main だけが持つ）。開くたびに「なし」から始める。 */
  cover: { fileName: string; width: number; height: number } | null
  /** 表紙を選べなかった理由（次に選ぶ・外すまで）。 */
  coverChoiceError: ExportPreviewEpubCoverChoiceFailure | null
}

/** PV-4a: Web Book の「出力」の引数（容量の確認の後に送り直す値。最初は `outputProfile: null`（設定の欄の値）・確認なし）。 */
export type ExportPreviewWebBookExportArgs = {
  outputProfile: 'singleHtml' | 'package' | null
  capacityWarningsAcknowledged: boolean
}

/** 窓の UI の URL の query の値。 */
export const EXPORT_PREVIEW_WINDOW_QUERY_VALUE = 'export-preview'
const WINDOW_QUERY_KEY = 'nyozeWindow'

export function buildExportPreviewWindowQueryString(): string {
  return new URLSearchParams({ [WINDOW_QUERY_KEY]: EXPORT_PREVIEW_WINDOW_QUERY_VALUE }).toString()
}

/** `location.search` がプレビューの窓のものか。 */
export function isExportPreviewWindowQuery(search: string): boolean {
  return new URLSearchParams(search).get(WINDOW_QUERY_KEY) === EXPORT_PREVIEW_WINDOW_QUERY_VALUE
}

/** IPC の channel（preload が持つのは、この 6 つと、書き出しの進み具合の `export:progress` だけ）。 */
export const EXPORT_PREVIEW_CHANNELS = {
  /** 窓の UI → main（invoke）: 今の状態を読む。 */
  getState: 'exportPreview:getState',
  /** 窓の UI → main（invoke）: 操作の要求（ページ・設定の変更・読み直し・既定として保存など）。 */
  command: 'exportPreview:command',
  /** 窓の UI → main（send）: 中身を置く矩形（CSS px。窓の UI の拡大は 1）。 */
  setContentBounds: 'exportPreview:setContentBounds',
  /** main → 窓の UI: 状態が変わった。 */
  state: 'exportPreview:state',
  /** 窓の UI → main（invoke）: PV-1b。今の設定の欄の値で書き出す（今の書き出しの経路。結果は `PdfExportIpcResult`）。 */
  exportPdf: 'exportPreview:export',
  /** 窓の UI → main（invoke）: PV-1b。書き出しのキャンセル（job の id。プレビューの窓の main frame からだけ受ける）。 */
  cancelExport: 'exportPreview:cancelExport',
  /**
   * 窓の UI → main（send）: PV-1c 追記 1。上の帯のボタンのチップを出す・消す（main が透明な view に描く。中身の view の上に
   * 出すため）。
   */
  tooltip: 'exportPreview:tooltip',
  /**
   * 窓の UI → main（invoke）: PV-4b。EPUB のタブの表紙を選ぶ（引数なし。main が自分の dialog で選ばせ、bytes はこの窓の枠に置く。
   * 答えは名前・大きさ・失敗の理由だけ）。
   */
  chooseEpubCover: 'exportPreview:chooseEpubCover',
  /** 窓の UI → main（invoke）: EXPORT-OPEN-FILE1。書き出したファイルを開く・フォルダで表示（main が覚えているパスだけ）。 */
  actOnExportedFile: 'exportPreview:actOnExportedFile',
} as const

/** main → チップの view（その view の preload だけが受ける）。 */
export const EXPORT_PREVIEW_TOOLTIP_RENDER_CHANNEL = 'exportPreviewTooltip:render'

/** PV-1c 追記 1: 上の帯のチップの要求（窓の UI の座標。CSS px = DIP）。PV-1d 追記 9: 下の帯のボタンのチップは上に出す（`side`）。 */
export type ExportPreviewTooltipRequest =
  | {
      kind: 'show'
      /** ボタンの名前（文字だけ。main が長さを検査し、チップの view は `textContent` で入れる）。 */
      text: string
      /** ボタンの矩形（窓の UI の座標）。 */
      anchor: { x: number; y: number; width: number; height: number }
      /** チップの吹き出しの大きさ（窓の UI が同じ書体・余白で測った値）。 */
      size: { width: number; height: number }
      /** 下の中央に出すか、右の端のまとまりのように右に寄せるか。 */
      align: 'center' | 'end'
      /** ボタンの下に出すか（上の帯）、上に出すか（下の帯）。 */
      side: 'below' | 'above'
    }
  | { kind: 'hide' }

/** main → 窓の UI: 書き出しの進み具合（job の持ち主の窓へだけ送る。`publicationExportJobs.ts` と同じ channel）。 */
export const EXPORT_PREVIEW_PROGRESS_CHANNEL = 'export:progress'

/**
 * PV-1b: main と、プレビューを開いた編集の窓の間の channel（編集の窓の preload が持つ）。
 * - `request`（main → 編集の窓）: 読み直しの写しを作る・既定として保存する、の頼み。id で対にする。
 * - `respond`（編集の窓 → main）: 頼みへの答え。main は、頼んだ窓の main frame から来た、知っている id の最初の答えだけを受ける。
 * - `sourceClosed`（編集の窓 → main）: 開いたときのタブが閉じられた・別の文書に置き換わった（表示のための知らせ）。
 */
export const EXPORT_PREVIEW_EDITOR_CHANNELS = {
  request: 'exportPreview:editorRequest',
  respond: 'exportPreview:editorResponse',
  sourceClosed: 'exportPreview:sourceClosed',
} as const

/** 編集の窓 → main（invoke）の channel（編集の窓の preload が持つ）。 */
export const EXPORT_PREVIEW_OPEN_CHANNELS = {
  document: 'exportPreview:openDocument',
  book: 'exportPreview:openBook',
} as const

/** PV-1d: Book の並べた文書の 1 つ（扉・目次か、章。章の番号は `books.json` v3 の順で 0 から）。 */
export type ExportPreviewPart = { kind: 'front' } | { kind: 'chapter'; index: number }

/** PV-1d: Book のアウトラインの移動先（扉・目次の最初のページ、章の最初のページ、章の中の見出し）。 */
export type ExportPreviewOutlineTarget = { kind: 'front' } | { kind: 'chapter'; index: number; headingId: string | null }

/** PV-1d: 章の見出し（アウトラインの 2 段目から。`level` は章の中の段で 1 から）。 */
export type ExportPreviewOutlineHeading = {
  level: number
  text: string
  id: string
  /** その章を組んで分かったページの番号（ノンブルと同じ）。分からなければ `null`。 */
  page: number | null
}

/** PV-1d: 章（アウトラインの 1 段目）。 */
export type ExportPreviewOutlineChapter = {
  title: string
  available: boolean
  /** 章の最初のページの番号（今見せている view に渡した開始ページ）。読めない章は `null`。 */
  startPage: number | null
  /** 番号が正確か（その view を作った時点で、前のすべての章のページ数が分かっていた）。 */
  exact: boolean
  headings: readonly ExportPreviewOutlineHeading[]
}

/** PV-1d: 本全体のアウトライン（Book だけ）。 */
export type ExportPreviewOutline = {
  /** 先頭に「扉・目次」を並べる（扉・目次を出す設定で、全体の準備ができたとき）。 */
  front: boolean
  /** すべての章の番号が正確か。 */
  numbersExact: boolean
  chapters: readonly ExportPreviewOutlineChapter[]
}

/**
 * PV-1d 段階 B: 「正確にする」を押せない理由（`null` は押せる）。`unreadable`: 読めない章がある。`unsupported`: 今の表示の view で
 * page counter の補いが入れられなかった（`unavailable`）。`pending`: まだ確かめている（補いの状態が `pending`・組んでいる途中）。
 */
export type ExportPreviewCountBlocked = 'unreadable' | 'unsupported' | 'pending' | null

/** PV-1d: Book の今見ている所。 */
export type ExportPreviewLocation = {
  /** 見ている文書（見開きで 2 つの文書にまたがるときは、後ろのページの文書）。 */
  part: ExportPreviewPart
  /** 見ている見出し（そのページ以前の最後の見出し。無ければ `null`）。 */
  headingId: string | null
  /** 表示中の章のページの番号（ノンブルと同じ。扉・目次のページは含めない）。 */
  numbers: readonly number[]
  /** 表示中の章のページの番号がすべて正確か。 */
  exact: boolean
}

export type ExportPreviewPageAction = 'first' | 'previous' | 'next' | 'last'
export type ExportPreviewViewMode = 'single' | 'spread'
export type ExportPreviewZoomAction = 'fit' | 'in' | 'out'

/** PV-1c: ページの場所（押すと右の欄のその分類が開き、開いている間はページの上で目立たせる）。 */
export type ExportPreviewPageTarget = 'paper' | 'body' | 'running-head' | 'page-number'

export const EXPORT_PREVIEW_PAGE_TARGETS: readonly ExportPreviewPageTarget[] = ['paper', 'body', 'running-head', 'page-number']

export type ExportPreviewCommand =
  | { kind: 'page'; action: ExportPreviewPageAction }
  /** 単体の文書の目次の項目へ移る。 */
  | { kind: 'toc'; id: string }
  /** PV-1d: Book のアウトラインの項目へ移る（章をまたいで。章を組み直さない）。 */
  | { kind: 'outline'; target: ExportPreviewOutlineTarget }
  /** PV-1d 段階 B: 「正確にする」（章を数え始める）と、そのキャンセル。 */
  | { kind: 'count'; action: 'start' | 'cancel' }
  | { kind: 'view-mode'; mode: ExportPreviewViewMode }
  | { kind: 'zoom'; action: ExportPreviewZoomAction }
  | { kind: 'close' }
  /** PV-1b: 設定の欄の値（300 ms まとめてから作り直す）。 */
  | { kind: 'settings'; selection: ExternalExportOptionsSelection }
  /** PV-1b: 原稿を読み直す（単体の文書は編集の窓に写しを頼む。Book は disk）。 */
  | { kind: 'reload' }
  /** PV-1b: 今の設定の欄の値を、アプリ全体の既定として保存する（編集の窓に頼む）。 */
  | { kind: 'save-default' }
  /** PV-1b: 中身の view を隠す（窓の UI の対話を出している間。中身の view は窓の UI の上に重なるため）。 */
  | { kind: 'content-hidden'; hidden: boolean }
  /** PV-1c: 右の欄で開いている分類のページの場所（`null` は、ページの場所の分類を開いていない）。ページの上で目立たせる。 */
  | { kind: 'page-target'; target: ExportPreviewPageTarget | null }
  /** PV-2b-2: 今の設定の欄の値を、名前を付けて自分のプリセットに保存する（編集の窓に頼む）。 */
  | { kind: 'save-preset'; name: string; selection: ExternalExportOptionsSelection }
  /** PV-2b-2: 自分のプリセットを消す（id で。編集の窓に頼む）。 */
  | { kind: 'delete-preset'; id: string }
  /** PV-4a: 出力の形のタブを切り替える（Book・Web Book を作れないときの `webBook` は断る）。 */
  | { kind: 'format'; format: ExportPreviewFormat }
  /** PV-4a: Web Book の設定の欄の値（300 ms まとめてから作り直す）。 */
  | { kind: 'webbook-settings'; selection: ExternalExportOptionsSelection }
  /** PV-4b: EPUB の設定の欄の値（300 ms まとめてから作り直す）。 */
  | { kind: 'epub-settings'; selection: ExternalExportOptionsSelection }
  /** PV-4b: 左の欄の章の一覧の項目へ移る（その項目の最初のファイル）。 */
  | { kind: 'epub-item'; index: number }
  /** PV-4b2 追記: 左の欄の見出しへ移る（`headings` の番号。その見出しのファイルの、その見出しの位置）。 */
  | { kind: 'epub-heading'; index: number }
  /** PV-4b: 上の帯の前・次（spine の 1 ファイルずつ）。PV-4b2: ページの表示でも 1 ファイルずつ（移った先の最初のページ）。 */
  | { kind: 'epub-step'; direction: 'previous' | 'next' }
  /**
   * PV-4b2: ページの表示のページの送り（上の帯の前・次とキー）。`next`・`previous` は 1 ページ（章の境目は次・前のファイルへ。
   * 前のファイルはその最後のページ）、`first`・`last` は本の最初・最後のページ。スクロールの表示では断る。
   */
  | { kind: 'epub-page'; action: ExportPreviewPageAction }
  /** PV-4b: 上の帯の文字の大きさ・背景（表示を試すだけで保存しない）。 */
  | { kind: 'epub-display'; display: ExportPreviewEpubDisplay }
  /** PV-4b: 表紙を「なし」に戻す。 */
  | { kind: 'epub-cover-clear' }

export type ExportPreviewCommandResult = { ok: true } | { ok: false; reason: 'invalid' | 'unavailable' }

export type ExportPreviewContentBounds = { x: number; y: number; width: number; height: number }

/** 組めなかったときの理由（窓の UI が文言を選ぶ）。 */
export type ExportPreviewErrorKind =
  | 'internal-error'
  | 'not-in-project'
  | 'loader-failed'
  | 'chapter-unavailable'
  | 'missing-chapters'
  | 'asset-error'
  | 'source-document-unavailable'
  | 'invalid-characters'
  | 'layout-does-not-fit'
  | 'render-failed'

/** 設定の要約（読むだけ。準備で計算した版面から）。 */
export type ExportPreviewSettingsSummary = {
  paperSize: 'A6' | 'shinsho' | 'B6' | 'shiroku' | 'A5' | 'B5' | 'A4'
  orientation: 'portrait' | 'landscape'
  writingMode: 'vertical-rl' | 'horizontal-tb'
  columns: number
  charsPerLine: number
  linesPerColumn: number
  fontSizePt: number
  fontSizeAuto: boolean
}

export type ExportPreviewPhase = 'idle' | 'preparing' | 'rendering' | 'ready' | 'error'

/** PV-1b: 窓の中に出す短い知らせ（読み直し・既定として保存の結果。窓の UI が文言を選ぶ）。 */
export type ExportPreviewNoticeKind =
  | 'reload-done'
  | 'reload-source-closed'
  | 'reload-not-active'
  | 'reload-blocked'
  | 'reload-failed'
  | 'reload-book-dirty'
  | 'save-default-done'
  | 'save-default-failed'
  /** PV-1d 段階 B: 数えている間に組めなかった（数えるのを止めた。表示はそのまま）。 */
  | 'count-failed'
  /** PV-2b-2: 自分のプリセットの保存・消すの結果（拒否は理由ごと）。 */
  | 'preset-saved'
  | 'preset-save-failed'
  | 'preset-deleted'
  | 'preset-delete-failed'
  | 'preset-name-empty'
  | 'preset-name-too-long'
  | 'preset-name-duplicate'
  | 'preset-limit'

export type ExportPreviewState = {
  /** 状態の版（古い状態を捨てるため）。 */
  revision: number
  uiLanguageMode: 'ja' | 'en' | 'mixed'
  scope: 'document' | 'book' | null
  /** 文書の題、または Book の題。 */
  title: string
  /** Book の章（`books.json` v3 の順）。単体の文書は空。 */
  chapters: readonly { title: string; available: boolean }[]
  /** PV-1d: Book の本全体のアウトライン（単体の文書は `null`）。 */
  outline: ExportPreviewOutline | null
  /** PV-1d: Book の今見ている所（単体の文書・見せていないときは `null`）。 */
  location: ExportPreviewLocation | null
  /** PV-1d 段階 B: 数えている間の進み具合（数え終えた章の数と、章の数）。数えていなければ `null`。 */
  counting: { done: number; total: number } | null
  /** PV-1d 段階 B: 「正確にする」を押せない理由。 */
  countBlocked: ExportPreviewCountBlocked
  /** PV-1d 段階 B: 番号が正確なときの全ページ（書き出した PDF のページ数。分からなければ `null`）。 */
  totalPages: number | null
  summary: ExportPreviewSettingsSummary | null
  phase: ExportPreviewPhase
  error: ExportPreviewErrorKind | null
  /** 組んでいる間の進み具合（組んだページの数と、Core の進み。分からなければ 0）。組んでいなければ `null`。 */
  progress: { pages: number; fraction: number } | null
  /**
   * 表示中のページ（文書の 1 ページ目を 1 とする番号。見開きなら 2 つ）と、総ページ数（全部を組み終えたときだけ。
   * 近くだけを組む形（単体の文書・Book）では出さない）。PV-1d: Book の番号は `location.numbers`（ノンブルと同じ）。
   */
  page: { shown: readonly number[]; total: number | null } | null
  viewMode: ExportPreviewViewMode
  zoom: { mode: 'fit' } | { mode: 'manual'; percent: number }
  /** 単体の文書の目次（準備で作った項目）。Book は空（`outline`）。 */
  toc: readonly { level: number; text: string; id: string }[]
  /** ページの移動・目次への移動の途中。 */
  navigating: boolean
  /** PV-1b: 開くたびに増える番号（窓の UI は、変わったら設定の欄を開いたときの値に戻す）。 */
  sessionId: number
  /** PV-1b: 開いたときの設定の欄の値（編集の窓が対話と同じ保存してある値を渡す）。 */
  initialSettings: ExternalExportOptionsSelection | null
  /** PV-1b: 版面の計算に使う書字方向（main が決めた値。単体の文書は要求、Book は本の書字方向 ?? 画面の表示）。 */
  layoutWritingMode: 'vertical-rl' | 'horizontal-tb' | null
  /** PV-1b: 単体の文書で、開いたときのタブが閉じられた・別の文書に置き換わった（読み直せない。書き出しは写しで行える）。 */
  sourceClosed: boolean
  /** PV-1b: 読み直しの途中（編集の窓・disk を読んでいる）。 */
  reloading: boolean
  /** PV-1b: 短い知らせ（無ければ `null`）と、知らせの版（同じ知らせを出し直したことを窓の UI が知るため）。 */
  notice: ExportPreviewNoticeKind | null
  noticeRevision: number
  /** PV-1c: 編集の窓のテーマの写し（開いたときの値。無ければ `null` で、窓の UI は mist の色で表示する）。 */
  uiTheme: ExportPreviewUiTheme | null
  /** PV-1c: ページの場所を押した（開く分類と、押すたびに増える版。窓の UI は版が変わったらその分類を開く）。 */
  pageClick: { target: ExportPreviewPageTarget; revision: number } | null
  /**
   * PV-1c 追記 1: ページの外を押した・中身の view で Esc を押した回数（目立たせる枠だけを消す。分類は開いたまま）。開き直しても
   * 続ける（窓の UI は、増えたら枠を消す）。
   */
  highlightDismissRevision: number
  /** PV-2b-2: 自分のプリセット（編集の窓の `settings.json` の一覧。開いたときと、保存・消すの答えで変わる）。 */
  pdfPresets: readonly PdfPreset[]
  /**
   * PV-2b-2: 400 字詰めの換算（開いたとき・読み直したときの原稿で、原稿用紙換算のコマンドと同じ数え方。数えられないときは `null`）。
   * `rubyAsText` は、ルビ表示がオフの単体の文書（ルビの読みと《》も字として数えた）。
   */
  manuscriptSheets: { sheets: number; rubyAsText: boolean } | null
  /** PV-4a: 選んでいる出力の形のタブ（開いたときは `pdf`）。 */
  format: ExportPreviewFormat
  /** PV-4a: Web Book のタブ（単体の文書で、値を作れたときだけ。Book は PV-4a2 まで `null`）。 */
  webBook: ExportPreviewWebBookState | null
  /** PV-4b: EPUB のタブ（値を作れたときだけ）。 */
  epub: ExportPreviewEpubState | null
}

export function createInitialExportPreviewState(uiLanguageMode: ExportPreviewState['uiLanguageMode']): ExportPreviewState {
  return {
    revision: 0,
    uiLanguageMode,
    scope: null,
    title: '',
    chapters: [],
    outline: null,
    location: null,
    counting: null,
    countBlocked: null,
    totalPages: null,
    summary: null,
    phase: 'idle',
    error: null,
    progress: null,
    page: null,
    viewMode: 'single',
    zoom: { mode: 'fit' },
    toc: [],
    navigating: false,
    sessionId: 0,
    initialSettings: null,
    layoutWritingMode: null,
    sourceClosed: false,
    reloading: false,
    notice: null,
    noticeRevision: 0,
    uiTheme: null,
    pageClick: null,
    highlightDismissRevision: 0,
    pdfPresets: [],
    manuscriptSheets: null,
    format: 'pdf',
    webBook: null,
    epub: null,
  }
}

/** PV-1b: 書き出しの進み具合（`publicationExportJobs.ts` の値。preload はこの名前で受ける）。 */
export type ExportPreviewExportProgress = PublicationExportProgress

/** PV-1b: 「書き出す…」の結果（今の書き出しの結果か、プレビューが無い・送り元が違う）。 */
export type ExportPreviewExportResult =
  | PdfExportIpcResult
  | { kind: 'unavailable' }
  /** PV-4a: Web Book のタブの「出力」（S7a の書き出しの結果）。 */
  | { kind: 'web-book'; result: WebBookDocumentExportIpcResult; isPackage: boolean }
  /** PV-4a2: Book の窓の Web Book のタブの「出力」（Book の Web Book の書き出しの結果）。 */
  | { kind: 'book-web-book'; result: BookExportIpcResult; isPackage: boolean }
  /** PV-4b: EPUB のタブの「出力」（単体の文書は今の EPUB の書き出しの結果、Book は Book の EPUB の書き出しの結果）。 */
  | { kind: 'epub-document'; result: DocumentPublicationExportIpcResult }
  | { kind: 'epub-book'; result: BookEpubExportIpcResult }

/** PV-4b: 表紙を選んだ答え（名前・大きさ・失敗の理由だけ。token は main だけが持つ）。 */
export type ExportPreviewEpubCoverChoice =
  | { kind: 'chosen'; fileName: string; width: number; height: number }
  | { kind: 'canceled' }
  | { kind: 'invalid'; reason: ExportPreviewEpubCoverChoiceFailure }
  | { kind: 'unavailable' }

/** preload が窓の UI へ渡す口（`window.nyozeExportPreview`）。 */
export type ExportPreviewBridge = {
  getState: () => Promise<ExportPreviewState | null>
  command: (command: ExportPreviewCommand) => Promise<ExportPreviewCommandResult>
  setContentBounds: (bounds: ExportPreviewContentBounds) => void
  onState: (listener: (state: ExportPreviewState) => void) => () => void
  /** PV-1b: 今の設定の欄の値で書き出す（保存の dialog の親はプレビューの窓）。 */
  exportPdf: () => Promise<ExportPreviewExportResult>
  /** PV-4a: Web Book のタブで書き出す（同じ channel。main が窓の今の形で分ける）。 */
  exportWebBook: (args: ExportPreviewWebBookExportArgs) => Promise<ExportPreviewExportResult>
  /** PV-4b: EPUB のタブで書き出す（同じ channel。引数なし。main が窓の今の形で分ける）。 */
  exportEpub: () => Promise<ExportPreviewExportResult>
  /** PV-4b: EPUB の表紙を選ぶ（引数なし）。 */
  chooseEpubCover: () => Promise<ExportPreviewEpubCoverChoice>
  /** EXPORT-OPEN-FILE1: 書き出したファイルを開く・フォルダで表示（main が覚えているパスだけ）。 */
  actOnExportedFile: (request: { action: ExportedFileAction; filePath: string }) => Promise<ExportedFileActionResult>
  /** PV-1b: 書き出しのキャンセル。 */
  cancelExport: (jobId: string) => Promise<boolean>
  /** PV-1b: 書き出しの進み具合（この窓が持ち主の job だけ届く）。 */
  onExportProgress: (listener: (progress: ExportPreviewExportProgress) => void) => () => void
  /** PV-1c 追記 1: 実行している OS（`process.platform`。窓の上の帯の左右の予約に使う）。 */
  platform: string
  /** PV-1c 追記 1: 上の帯のチップを出す・消す。 */
  tooltip: (request: ExportPreviewTooltipRequest) => void
}

// ─── PV-1b: main と、開いた編集の窓 ─────────────────────────────────────────────────

/** 開いたときのタブ（読み直しの対象。tab id と `documentInstanceId` で照合する）。 */
export type ExportPreviewSourceTab = { tabId: string; documentInstanceId: string }

/** main → 編集の窓の頼み。 */
export type ExportPreviewEditorRequest =
  | {
      requestId: string
      kind: 'reload-document'
      tabId: string
      documentInstanceId: string
      /** 開いたときの書字方向（読み直しても変えない）。 */
      writingMode: 'vertical-rl' | 'horizontal-tb'
    }
  /** PV-4a: `format` は書く枠（`document.pdf`・`book.pdf`・`document.webBook`。PV-4a2: `book.webBook`。PV-4b: `*.epub`）。 */
  | {
      requestId: string
      kind: 'save-default'
      scope: ExternalExportOptionsScope
      format: ExportPreviewFormat
      selection: ExternalExportOptionsSelection
    }
  /** PV-2b-2: 自分のプリセットに足す（名前は前後の空白を除いた形。編集の窓が一覧と照らして拒否できる）。 */
  | { requestId: string; kind: 'save-preset'; name: string; selection: ExternalExportOptionsSelection }
  /** PV-2b-2: 自分のプリセットを消す（無い id は何もしない）。 */
  | { requestId: string; kind: 'delete-preset'; id: string }

/** 読み直しの答え（写しを作れなかったときは理由だけ）。 */
export type ExportPreviewReloadAnswer =
  /** PV-4a: `webBook` は Web Book を作る値（作れなければ `null`。main は前の値のまま）。 */
  | { kind: 'ok'; request: SingleDocumentExportRequest; documentPath: string | null; webBook: ExportPreviewWebBookFields | null }
  | { kind: 'source-closed' | 'not-active' | 'blocked' | 'failed' }

/** 既定として保存の答え。 */
export type ExportPreviewSaveAnswer = { kind: 'saved' } | { kind: 'failed' }

/**
 * PV-2b-2: 自分のプリセットの保存・消すの答え（書いた後の一覧、保存の拒否の理由、書けなかった）。main は一覧を開く要求と
 * 同じ検査で受ける。
 */
export type ExportPreviewPresetAnswer =
  | { kind: 'presets'; presets: readonly PdfPreset[] }
  | { kind: 'rejected'; reason: PdfPresetAddRefusal }
  | { kind: 'failed' }

/** 編集の窓 → main の答え。 */
export type ExportPreviewEditorResponse = {
  requestId: string
  answer: ExportPreviewReloadAnswer | ExportPreviewSaveAnswer | ExportPreviewPresetAnswer
}

/** 単体の文書のプレビューを開く要求（PDF の書き出しの要求から `options` を除き、設定の欄の値と開いたときのタブを足した形）。 */
export type ExportPreviewDocumentOpenPayload = {
  format: 'pdf'
  request: SingleDocumentExportRequest
  documentPath: string | null
  autoTcySnapshot: { enabled: boolean; numbersOnly: boolean; minDigits: number; maxDigits: number }
  typography: PublicationTypography
  selection: ExternalExportOptionsSelection
  sourceTab: ExportPreviewSourceTab
  /** PV-1c: 編集の窓のテーマの写し（読めなければ `null`）。 */
  uiTheme: ExportPreviewUiTheme | null
  /** PV-2b-2: 自分のプリセット（編集の窓の今の一覧。正規化した形）。 */
  pdfPresets: readonly PdfPreset[]
  /** PV-4a: Web Book のタブの初期値（`document.webBook` の枠）と、Web Book を作る値（作れなければ `null`。タブは押せない）。 */
  webBook: { selection: ExternalExportOptionsSelection; fields: ExportPreviewWebBookFields } | null
  /**
   * PV-4b: EPUB のタブの初期値（`document.epub` の枠）。EPUB を作る値（写し・文書のパス・縦中横・書体）は PDF と共用する。
   * 作れなければ `null`（タブは押せない）。
   */
  epub: { selection: ExternalExportOptionsSelection } | null
}

/** Book のプレビューを開く要求（PDF の設定は main が設定の欄の値から書き出しと同じ関数で作る）。 */
export type ExportPreviewBookOpenPayload = {
  filePath: string
  bookId: string
  selection: ExternalExportOptionsSelection
  /** PV-1c: 編集の窓のテーマの写し（読めなければ `null`）。 */
  uiTheme: ExportPreviewUiTheme | null
  /** PV-2b-2: 自分のプリセット（編集の窓の今の一覧。正規化した形）。 */
  pdfPresets: readonly PdfPreset[]
  options: {
    autoTcySnapshot: { enabled: boolean; numbersOnly: boolean; minDigits: number; maxDigits: number }
    lineBreakPolicy: 'obsidian-paragraph' | 'commonmark-strict'
    typography: PublicationTypography
    writingMode: 'vertical-rl' | 'horizontal-tb'
  }
  /**
   * PV-4a2: Web Book のタブ（初期値は `settings.json` の `book.webBook` の枠と、Book の書き出しと同じ値）。作れなかったときは `null`
   * （Web Book のタブは押せない）。
   */
  webBook: { selection: ExternalExportOptionsSelection; fields: ExportPreviewBookWebBookFields } | null
  /**
   * PV-4b: EPUB のタブの初期値（`book.epub` の枠）。EPUB を作る値（`options` の縦中横・改行の方式・書体・書字方向）は PDF と共用する。
   * 作れなければ `null`（タブは押せない）。
   */
  epub: { selection: ExternalExportOptionsSelection } | null
}
