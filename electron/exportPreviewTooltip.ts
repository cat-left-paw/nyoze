/**
 * PUBLICATION-EXPORT-PV-1c 追記 1: PDF のプレビューの上の帯のチップ（編集の窓と同じ見た目）を描く透明な view。
 *
 * 組んだページ（中身の view）は窓の UI の上に重なる別の view なので、上の帯から下へ出すチップを窓の UI の CSS で描くと、
 * ページの上へはみ出した所が隠れる。そこで、main がチップのためだけの透明な view を 1 つ持ち、いちばん上に置いてそこへ描く
 * （作者が承認した案 A）。
 *
 * - 窓を作るときに 1 つ作り、窓が閉じるまで同じものを使う。チップが無い間は見せない（`setVisible(false)`）。view の大きさは
 *   吹き出し（と矢印・影の分）だけで、窓の UI・ページの操作を覆わない。
 * - いつもいちばん上: 呼び出し側が、ページの view を付けるたびに `raise()` する（出ているチップは消す）。
 * - `contextIsolation`・`sandbox`、`nodeIntegration` なし。専用の session（`nyoze-preview-tooltip`）で、読み込むのは固定の
 *   HTML（data URL。script を持たず、CSP は `default-src 'none'; style-src 'unsafe-inline'`）だけ。ほかの要求・移動・新しい窓・
 *   権限・download はすべて断る。
 * - 文字の渡し方: 専用の preload（`exportPreviewTooltipPreload.ts`。`contextBridge` で何も公開しない）が、受けた文字を
 *   `textContent` で入れる。原稿・ファイル名から来る文字を、評価する式の文字列に埋め込まない（中身の view と同じ考え）。
 * - 色は、開いたときのテーマの写し（検査済み）の `--bg-dialog`・`--border-main`・`--text-primary` の値。無ければ mist の値。
 *
 * PV-1d 追記 9: 下の帯（保存・出力のボタン）のチップは、ボタンの上に出す（`side: "above"`。右の欄を閉じている間はボタンの
 * 上が中身の view なので、上の帯と同じくこの view に描く）。上に出すときは、吹き出しの下に矢印（下向き）を置き、view の
 * 余白も上下を入れ替える（上は影の分、下は矢印の分）。
 *
 * 位置の計算（`computeExportPreviewTooltipPlacement`）は純粋。Electron の実物は呼び出し側から受ける（node の unit で偽物を渡せる）。
 */
import type { Session, WebContents, WebContentsView, WebPreferences } from "electron";
import { EXPORT_PREVIEW_TOOLTIP_RENDER_CHANNEL, type ExportPreviewTooltipRequest } from "../src/ui/export-preview/exportPreviewProtocol";
import { EXPORT_PREVIEW_UI_THEME_FALLBACK, type ExportPreviewUiTheme } from "../src/ui/export-preview/exportPreviewUiTheme";

export const EXPORT_PREVIEW_TOOLTIP_PARTITION = "nyoze-preview-tooltip";

/** 吹き出しの見た目（編集の窓の `.has-tooltip[data-tooltip]::after`・`::before` と同じ値）。 */
const TOOLTIP_STYLE = [
  "html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }",
  ".tip { position: absolute; left: 4px; right: 4px; top: 5px; bottom: 4px; box-sizing: border-box; padding: 5px 7px;",
  "  border: 1px solid var(--tip-border); border-radius: 4px; background-color: var(--tip-bg); color: var(--tip-text);",
  "  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08); font-family: 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', system-ui, sans-serif;",
  "  font-size: 11px; line-height: 1; white-space: nowrap; overflow: visible; text-align: center;",
  "  opacity: 0; transform: translateY(-4px); transition: opacity 0.12s ease, transform 0.12s ease; }",
  ".tip.shown { opacity: 1; transform: none; }",
  "#text { display: block; overflow: hidden; text-overflow: ellipsis; }",
  "#arrow { position: absolute; top: -4px; width: 6px; height: 6px; margin-left: -4px; box-sizing: border-box;",
  "  border-left: 1px solid var(--tip-border); border-top: 1px solid var(--tip-border); background-color: var(--tip-bg);",
  "  transform: rotate(45deg); }",
  // PV-1d 追記 9: ボタンの上に出す吹き出し（矢印は下、fade は下から）。
  ".tip[data-side=\"above\"] { top: 4px; bottom: 5px; transform: translateY(4px); }",
  ".tip[data-side=\"above\"].shown { transform: none; }",
  ".tip[data-side=\"above\"] #arrow { top: auto; bottom: -4px; border-left: none; border-top: none;",
  "  border-right: 1px solid var(--tip-border); border-bottom: 1px solid var(--tip-border); }",
].join("\n");

/** チップの view が読む、ただ 1 つのページ（固定の文字列。原稿・ファイル名から来る文字を含まない）。 */
export const EXPORT_PREVIEW_TOOLTIP_HTML =
  "<!doctype html><html><head><meta charset=\"utf-8\">" +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'\">" +
  "<style>" + TOOLTIP_STYLE + "</style></head>" +
  "<body><div id=\"tip\" class=\"tip\"><span id=\"arrow\"></span><span id=\"text\"></span></div></body></html>";

export const EXPORT_PREVIEW_TOOLTIP_URL = "data:text/html;charset=utf-8," + encodeURIComponent(EXPORT_PREVIEW_TOOLTIP_HTML);

/** 吹き出しのまわりの、view に含める余白（左右と下は影、上は矢印。上に出すときは上下を入れ替える）。 */
export const TOOLTIP_SIDE_MARGIN = 4;
export const TOOLTIP_TOP_MARGIN = 5;
export const TOOLTIP_BOTTOM_MARGIN = 4;
/** 吹き出しの上端とボタンの下端の間（編集の窓の `top: calc(100% + 9px)`）。 */
export const TOOLTIP_GAP = 9;
/** 窓の左右の端から離す。 */
export const TOOLTIP_EDGE = 4;
/** 右に寄せたときの矢印の中心（ボタンの右端から。編集の窓の `right: 12px` の 6px の矢印）。 */
export const TOOLTIP_END_ARROW_INSET = 15;

export type ExportPreviewTooltipShow = Extract<ExportPreviewTooltipRequest, { kind: "show" }>;

/**
 * 位置（view の矩形と、view の中の矢印の中心の x）。座標は DIP（窓の内容の座標）。下に出すときは吹き出しの上端がボタンの
 * 下端 + 9px、上に出すときは吹き出しの下端がボタンの上端 − 9px（どちらも窓の上下の中へ寄せる）。
 */
export function computeExportPreviewTooltipPlacement(
  request: ExportPreviewTooltipShow,
  windowSize: { width: number; height: number },
): { bounds: { x: number; y: number; width: number; height: number }; arrowX: number } {
  const width = Math.ceil(request.size.width);
  const height = Math.ceil(request.size.height);
  const anchorCenter = request.anchor.x + request.anchor.width / 2;
  const anchorRight = request.anchor.x + request.anchor.width;
  const wanted = request.align === "end" ? anchorRight - width : anchorCenter - width / 2;
  const left = Math.max(TOOLTIP_EDGE, Math.min(windowSize.width - TOOLTIP_EDGE - width, wanted));
  const arrowWanted = request.align === "end" ? anchorRight - TOOLTIP_END_ARROW_INSET : anchorCenter;
  const arrow = Math.max(left + 8, Math.min(left + width - 8, arrowWanted));
  const viewHeight = height + TOOLTIP_TOP_MARGIN + TOOLTIP_BOTTOM_MARGIN;
  const wantedY = request.side === "above"
    // 上に出す: view の上の余白は影の分（TOOLTIP_BOTTOM_MARGIN）、下の余白が矢印の分。
    ? request.anchor.y - TOOLTIP_GAP - height - TOOLTIP_BOTTOM_MARGIN
    : request.anchor.y + request.anchor.height + TOOLTIP_GAP - TOOLTIP_TOP_MARGIN;
  const bounds = {
    x: Math.round(left - TOOLTIP_SIDE_MARGIN),
    y: Math.round(Math.max(0, Math.min(windowSize.height - viewHeight, wantedY))),
    width: width + 2 * TOOLTIP_SIDE_MARGIN,
    height: viewHeight,
  };
  // 矢印は吹き出しの要素の中の位置（吹き出しは view の左から TOOLTIP_SIDE_MARGIN）。
  return { bounds, arrowX: Math.round(arrow - (bounds.x + TOOLTIP_SIDE_MARGIN)) };
}

/** 色（検査済みのテーマの写し。無ければ mist）。 */
export function exportPreviewTooltipColors(theme: ExportPreviewUiTheme | null): { background: string; border: string; text: string } {
  const source = theme ?? EXPORT_PREVIEW_UI_THEME_FALLBACK;
  return { background: source.dialog, border: source.borderMain, text: source.textPrimary };
}

/** チップの view の設定（専用の preload。中身の view・窓の UI の preload とは別）。 */
export function buildExportPreviewTooltipViewPreferences(preloadPath: string): WebPreferences {
  return {
    partition: EXPORT_PREVIEW_TOOLTIP_PARTITION,
    preload: preloadPath,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    spellcheck: false,
  };
}

const guardedSessions = new WeakSet<Session>();

/** チップの session の守り（固定のページのほかの要求・権限・download を断る）。session ごとに 1 回。 */
export function guardExportPreviewTooltipSession(session: Session): void {
  if (guardedSessions.has(session)) return;
  guardedSessions.add(session);
  session.webRequest.onBeforeRequest((details, callback) => callback({ cancel: details.url !== EXPORT_PREVIEW_TOOLTIP_URL }));
  session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  session.on("will-download", (event) => event.preventDefault());
}

/** チップの webContents の守り（移動・転送・新しい窓を断る）。 */
export function guardExportPreviewTooltipWebContents(web: WebContents): void {
  web.setWindowOpenHandler(() => ({ action: "deny" }));
  web.on("will-navigate", (event) => event.preventDefault());
  web.on("will-frame-navigate", (event) => event.preventDefault());
  web.on("will-redirect", (event) => event.preventDefault());
}

export type ExportPreviewTooltipView = {
  view: WebContentsView;
  /** チップを出す（検査済みの要求）。 */
  show: (request: ExportPreviewTooltipShow, colors: { background: string; border: string; text: string }, windowSize: { width: number; height: number }) => void;
  hide: () => void;
  /** 出しているか（試験・診断）。 */
  shown: () => boolean;
  /** 最後に出した文字（試験・診断）。 */
  lastText: () => string | null;
  dispose: () => void;
};

export function createExportPreviewTooltipView(deps: {
  createView: (options: { webPreferences: WebPreferences }) => WebContentsView;
  fromPartition: (partition: string) => Session;
  preloadPath: string;
}): ExportPreviewTooltipView {
  guardExportPreviewTooltipSession(deps.fromPartition(EXPORT_PREVIEW_TOOLTIP_PARTITION));
  const view = deps.createView({ webPreferences: buildExportPreviewTooltipViewPreferences(deps.preloadPath) });
  const web = view.webContents;
  guardExportPreviewTooltipWebContents(web);
  view.setBackgroundColor("#00000000");
  view.setVisible(false);
  view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
  let loaded = false;
  let disposed = false;
  let visible = false;
  let lastText: string | null = null;
  let pendingShow: { message: unknown; bounds: { x: number; y: number; width: number; height: number } } | null = null;
  const send = (message: unknown): void => {
    if (!disposed && !web.isDestroyed()) web.send(EXPORT_PREVIEW_TOOLTIP_RENDER_CHANNEL, message);
  };
  void web.loadURL(EXPORT_PREVIEW_TOOLTIP_URL).then(() => {
    loaded = true;
    if (pendingShow) {
      const next = pendingShow;
      pendingShow = null;
      send(next.message);
      view.setBounds(next.bounds);
      view.setVisible(true);
      visible = true;
    }
  }).catch(() => undefined);
  return {
    view,
    show(request, colors, windowSize) {
      if (disposed) return;
      const placement = computeExportPreviewTooltipPlacement(request, windowSize);
      const message = { kind: "show", text: request.text, arrowX: placement.arrowX, side: request.side, colors };
      lastText = request.text;
      if (!loaded) {
        pendingShow = { message, bounds: placement.bounds };
        return;
      }
      send(message);
      view.setBounds(placement.bounds);
      view.setVisible(true);
      visible = true;
    },
    hide() {
      pendingShow = null;
      if (disposed || !visible) return;
      visible = false;
      view.setVisible(false);
      send({ kind: "hide" });
    },
    shown: () => visible,
    lastText: () => lastText,
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        if (!web.isDestroyed()) web.close();
      } catch {
        // 片付けの失敗で、ほかの片付けを止めない。
      }
    },
  };
}
