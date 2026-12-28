/**
 * PUBLICATION-EXPORT-PV-1c: 組んだページを押したときの扱いと、ページの上の表示だけの CSS（純粋。Electron・DOM に依存しない）。
 *
 * - 押したとみなす（`createPageClickTracker`）: main が中身の webContents の `before-mouse-event` で受けた事象のうち、主ボタン
 *   （`left`）で、修飾キー（Shift・Ctrl・Alt・Cmd）なしで押し、押した位置から `PAGE_CLICK_SLOP_PX` 以内で離したときだけ。
 *   ドラッグ・選択・右クリックは奪わない（事象を `preventDefault` しない）。
 * - 修飾キー: Electron 45 の `before-mouse-event`（と `input-event`）のマウスの事象は修飾キーを持たない（PV-1c で確かめた）。
 *   そこで、押している修飾キーは、キーの事象（中身の view と窓の UI の `before-input-event`。見るだけで止めない）の修飾キーの
 *   印から持つ（`createModifierKeyState`）。窓が focus を失ったら捨てる（離したキーの事象を受けられないため）。
 * - 押した場所（`exportPreviewPageScripts.ts` の読むだけの式の返事）→ 開く分類（`resolvePageClickTarget`）: 版面の中 → 本文、
 *   柱の箱 → 柱、ノンブルの箱 → ノンブル、ページの入れ物の中で版面・柱・ノンブルの外 → 紙面、ページの外 → 何もしない。
 *   箱が柱かノンブルかは、書き出しの柱・ノンブルの計画（`pagedMarginBoxRoles`）から決める（第二の判定を書かない）。
 *   柱とノンブルを同じ箱に並べる形（小口寄りのノンブルと同じ余白の柱）は、柱にする（その箱の体裁は柱の分類で決まるため）。
 * - 表示だけの CSS（`insertCSS`）: ページの外の色・ページの箱の背景と影・細い scrollbar を出さない・カーソルを置いたときの
 *   点線の枠（`:hover` の規則だけ）・開いている分類の場所のアクセントの枠。版面の要素（`data-vivliostyle-page-area`）は余白を
 *   透明な枠で持ってページと同じ大きさなので、版面の枠はその子（組んだ字の入れ物）に付ける。余白の箱の枠は箱（余白の帯）に付け、
 *   押したときの見分けも同じ矩形で行う（目立つ場所と押せる場所を同じにする）。値は main が作った固定の文字列と、検査済みの
 *   テーマから作った `#rrggbb` だけで、原稿から来た文字を入れない。DOM は書き換えない。
 */
import type { PagedMarginBoxRole, PagedMarginBoxRoleEntry } from "../src/editor-core/export/pagedFurnitureCss";
import type { ExportPreviewPageTarget } from "../src/ui/export-preview/exportPreviewProtocol";
import type { PreviewHit } from "./exportPreviewPageScripts";

/** 押したとみなす、押した位置と離した位置の差の上限（CSS px。縦横それぞれ）。 */
export const PAGE_CLICK_SLOP_PX = 4;

/** `before-mouse-event` の値（Electron の `MouseInputEvent` の使う部分）。 */
export type ExportPreviewMouseInput = {
  type: string;
  button?: string;
  x: number;
  y: number;
  modifiers?: readonly string[];
};

/** 修飾キー（`leftbuttondown` などのボタンの印・`capslock` などは数えない）。 */
const MODIFIER_KEYS = new Set(["shift", "control", "ctrl", "alt", "meta", "command", "cmd"]);

export function hasModifierKey(modifiers: readonly string[] | undefined): boolean {
  return (modifiers ?? []).some((modifier) => MODIFIER_KEYS.has(modifier));
}

export type PageClickTracker = {
  /** 事象を 1 つ受ける。押したとみなしたら、離した位置を返す（それ以外は `null`）。 */
  onMouse: (input: ExportPreviewMouseInput) => { x: number; y: number } | null;
  /** 押している途中を捨てる（view を差し替えた・隠したとき）。 */
  reset: () => void;
};

export function createPageClickTracker(): PageClickTracker {
  let down: { x: number; y: number } | null = null;
  return {
    onMouse(input) {
      if (!Number.isFinite(input.x) || !Number.isFinite(input.y)) return null;
      if (input.type === "mouseDown") {
        down = input.button === "left" && !hasModifierKey(input.modifiers) ? { x: input.x, y: input.y } : null;
        return null;
      }
      if (input.type !== "mouseUp") return null;
      const start = down;
      down = null;
      if (!start || input.button !== "left" || hasModifierKey(input.modifiers)) return null;
      if (Math.abs(input.x - start.x) > PAGE_CLICK_SLOP_PX || Math.abs(input.y - start.y) > PAGE_CLICK_SLOP_PX) return null;
      return { x: input.x, y: input.y };
    },
    reset() {
      down = null;
    },
  };
}

/** キーの事象（Electron の `Input` の使う部分）。 */
export type ExportPreviewModifierKeyInput = { type: string; shift: boolean; control: boolean; alt: boolean; meta: boolean };

export type ModifierKeyState = {
  /** キーの事象を 1 つ受ける（押す・離すの後の修飾キーの印を持つ）。 */
  onKey: (input: ExportPreviewModifierKeyInput) => void
  /** 捨てる（窓が focus を失ったとき）。 */
  clear: () => void
  held: () => boolean
}

/** 押している修飾キー（キーの事象の修飾キーの印から。マウスの事象は修飾キーを持たないため）。 */
export function createModifierKeyState(): ModifierKeyState {
  let held = false
  return {
    onKey(input) {
      if (input.type !== "keyDown" && input.type !== "keyUp" && input.type !== "rawKeyDown") return
      held = input.shift || input.control || input.alt || input.meta
    },
    clear() {
      held = false
    },
    held: () => held,
  }
}

/** マウスの事象に、キーの事象から分かった修飾キーを足す（押している間は、押したとみなさない）。 */
export function withHeldModifier(input: ExportPreviewMouseInput, held: boolean): ExportPreviewMouseInput {
  return held ? { ...input, modifiers: [...(input.modifiers ?? []), "meta"] } : input
}

/** `@top-left` → `top-left`（Vivliostyle の `data-vivliostyle-page-margin-box` の値）。 */
function boxName(box: string): string {
  return box.startsWith("@") ? box.slice(1) : box;
}

/** 箱に置いたもの → 開く分類（柱とノンブルを並べた箱は柱）。 */
function targetOfRoles(roles: readonly PagedMarginBoxRole[]): ExportPreviewPageTarget {
  return roles.includes("running-head") ? "running-head" : "page-number";
}

/** 押した場所 → 開く分類（ページの外は `null`）。 */
export function resolvePageClickTarget(hit: PreviewHit | null, roles: readonly PagedMarginBoxRoleEntry[]): ExportPreviewPageTarget | null {
  if (!hit || hit.kind === "outside") return null;
  if (hit.area === "page-area") return "body";
  if (hit.area === "margin-box") {
    const entry = roles.find((candidate) => boxName(candidate.box) === hit.box && (hit.side === null || candidate.side === hit.side))
      ?? roles.find((candidate) => boxName(candidate.box) === hit.box);
    return entry ? targetOfRoles(entry.roles) : "paper";
  }
  return "paper";
}

// ─── 表示だけの CSS ──────────────────────────────────────────────────────────────────

const CSS_HEX_COLOR = /^#[0-9a-f]{6}$/;

function checkedColor(color: string): string {
  if (!CSS_HEX_COLOR.test(color)) throw new Error("exportPreviewPageClick: the color must be #rrggbb");
  return color;
}

/** カーソルを置いたときの枠の色（紙の上の控えめな灰。テーマに依らない）。版面の枠はさらに薄く（読む邪魔にしない）。 */
export const PREVIEW_HOVER_OUTLINE_COLOR = "rgba(110, 110, 110, 0.55)";
export const PREVIEW_HOVER_AREA_COLOR = "rgba(110, 110, 110, 0.3)";

/**
 * 中身の view に足す表示だけの CSS（読み込みのたびに当てる）。組版には効かない（背景・影・枠・カーソル・scrollbar だけ）。
 * - ページの外: `around`（テーマから作った `#rrggbb`）。Core の表示の CSS は表示の領域（`data-vivliostyle-viewer-viewport`）を
 *   #aaa で塗るので、その領域にも同じ色を当てる。
 * - ページの箱: 白と影（影は、ページと同じ大きさの `overflow: hidden` の箱で切れて、画面には出ない。PV-1a から同じ）。
 *   細い scrollbar は出さない（`scrollbar-width: none`。中身の大きさは変えない）。
 * - カーソルを置いたとき: 柱・ノンブルの箱に細い点線の枠、版面にはより薄い点線の枠（読む邪魔にしない）。ページの上は
 *   押せる場所の印のカーソル。
 */
export function buildPreviewDisplayCss(around: string): string {
  const color = checkedColor(around);
  return [
    `html, body { background: ${color} !important; scrollbar-width: none !important; }`,
    // Core の表示の CSS が表示の領域を灰（#aaa）で塗るので、同じ色で上書きする。
    `[data-vivliostyle-viewer-viewport] { background: ${color} !important; scrollbar-width: none !important; }`,
    "[data-vivliostyle-page-container] { background: #ffffff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35); cursor: pointer; }",
    // PV-1d 追記 5 §2: 見開きの白紙のページ（表示だけ）。紙の色と影はほかのページと同じ。押してもページの外と同じ（何も開かない）。
    "[data-nyoze-blank-page] { background: #ffffff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35); }",
    `[data-vivliostyle-page-margin-box]:hover { outline: 1px dashed ${PREVIEW_HOVER_OUTLINE_COLOR}; outline-offset: -1px; }`,
    // 版面の要素は余白を透明な枠で持つ（ページと同じ大きさ）ので、枠はその子（組んだ字の入れ物）に付ける。
    `[data-vivliostyle-page-area] > *:hover { outline: 1px dashed ${PREVIEW_HOVER_AREA_COLOR}; outline-offset: 2px; }`,
  ].join(" ");
}

/** 開いている分類の場所の枠の太さ（px）。 */
export const PREVIEW_HIGHLIGHT_WIDTH_PX = 2;

/**
 * 開いている分類の場所を目立たせる CSS（無ければ `null`）。柱・ノンブルは、計画のその役割の箱だけ（左右のページで別の箱）。
 * `color` はテーマのアクセントから作った `#rrggbb`。
 *
 * 紙面と余白の箱の枠は、要素の内側に描く（`outline-offset` を枠の太さの分だけ負にする）。Vivliostyle の表示は、ページの入れ物を
 * ページと同じ大きさの `overflow: hidden` の箱（`data-vivliostyle-outer-zoom-box`）で包むので、ページの端より外の枠は切れて
 * 見えない（PV-1c のレビューで、紙面の枠が画面に出ていなかった）。余白の箱はページの端に接するので、同じく内側に描く。
 * 版面の要素の子はページの内側にあるので、外側（2px 離す）でよい。
 */
export function buildPreviewHighlightCss(
  target: ExportPreviewPageTarget | null,
  roles: readonly PagedMarginBoxRoleEntry[],
  color: string,
): string | null {
  if (target === null) return null;
  const outline = `outline: ${PREVIEW_HIGHLIGHT_WIDTH_PX}px solid ${checkedColor(color)} !important;`;
  const inside = `outline-offset: -${PREVIEW_HIGHLIGHT_WIDTH_PX}px;`;
  if (target === "paper") return `[data-vivliostyle-page-container] { ${outline} ${inside} }`;
  if (target === "body") return `[data-vivliostyle-page-area] > * { ${outline} outline-offset: 2px; }`;
  // 柱とノンブルを並べた箱は、どちらの分類でも目立たせる（その箱に両方がある）。
  const wanted: PagedMarginBoxRole = target === "running-head" ? "running-head" : "page-number";
  const selectors = roles
    .filter((entry) => entry.roles.includes(wanted))
    .map((entry) => `[data-vivliostyle-page-container][data-vivliostyle-page-side="${entry.side}"] [data-vivliostyle-page-margin-box="${boxName(entry.box)}"]`);
  const unique = [...new Set(selectors)];
  if (unique.length === 0) return null;
  return `${unique.join(", ")} { ${outline} ${inside} }`;
}
