/**
 * PUBLICATION-EXPORT-PV-4b2: EPUB のタブのページの表示（純粋。Electron に触れない）。
 *
 * 方式（b）: 中身の view は中央の全体のまま、表示だけの CSS で `<body>` をページの箱にする。
 * - 中央の背景（`<html>`）は PDF のタブと同じ色（`deriveExportPreviewAroundColor`）。`<body>` は縦長 3:4 の 1 枚（中央に置き、周りに
 *   24px 以上空ける）で、PDF のページと同じ影。余白は短い辺の 6%（16px 以上）。白・黒の背景は `<body>` の中だけに効かせる。
 * - ページに分ける: `<body>` を 1 段の段組み（`column-count: 1`・`column-fill: auto`）にし、溢れた分を次の段（＝次のページ）へ送る。
 *   段の送りは文字の進む向き（縦書きは下、横書きは右）。段の間は余白の 2 倍で、段の送り幅は `<body>` の内側の大きさ（padding を
 *   含む `clientHeight`・`clientWidth`）とちょうど同じになる。ページを送るのは `<body>` の scroll（縦書き `scrollTop`・横書き
 *   `scrollLeft`）を送り幅の倍数にするだけ。`<body>` は `overflow: hidden`（ホイールでは動かない。作者の判断）。
 * - 改ページ: 段組みの中では `break-before: page` が効かないので、表示だけ `column` に読み替える（EPUB の XHTML・CSS は変えない。
 *   ファイルの先頭の改ページは spine の順で分かれている（`epubPackage.ts`）ので、EPUB の CSS と同じく `auto`）。
 * - 画像は 1 ページに収まるまで縮める（`object-fit: contain`）。
 *
 * 中身へ入れるものは、固定の文字列と検査した数だけ（CSS は `insertCSS`、式は `executeJavaScript`。中身に listener を残さない）。
 * 式は動かす式 1 つで、`<body>` と root の scroll だけを書き、今のページと数を答える（読むだけの用は、この答えと main の持つページで
 * 足りる）。`document.fonts.ready` を待ち、rAF に頼らない（隠した view は rAF が来ない）。
 * PV-4b2 追記（レビュー）: 境目の移動で裏の view を表へ入れ替える直前にだけ、描き終えるのを待つ式（`EPUB_FRAME_PAINTED_SCRIPT`。
 * 引数なし・何も書かない）を使う。この rAF は表示のためだけで、ページの位置・完了の根拠にはしない。
 */
import type { ExportPreviewContentBounds, ExportPreviewEpubDisplay, ExportPreviewEpubPagePosition } from "../src/ui/export-preview/exportPreviewProtocol";

/** ページの周りの空き（CSS px。上下左右とも少なくともこれだけ）。 */
export const EPUB_PAGE_AROUND_PX = 24;
/** ページの余白（短い辺 ＝ 幅に対する割合と、最小の px）。 */
export const EPUB_PAGE_MARGIN_RATIO = 0.06;
export const EPUB_PAGE_MARGIN_MIN_PX = 16;
/** ページの幅の下限（とても狭い中央でも組めるように）。 */
export const EPUB_PAGE_MIN_WIDTH_PX = 120;
/** PDF のタブのページの影（`exportPreviewPageClick.ts` の `buildPreviewDisplayCss` と同じ値）。 */
export const EPUB_PAGE_SHADOW = "0 1px 4px rgba(0, 0, 0, 0.35)";

/** ページの箱（view の中の CSS px。すべて整数）。 */
export type EpubPageBox = { left: number; top: number; width: number; height: number; margin: number };

const toInteger = (value: number, fallback: number): number => (Number.isFinite(value) ? Math.floor(value) : fallback);

/**
 * 中央の大きさ → ページの箱（3:4 の縦長。周りに 24px 以上空けて収まる最大）。狭すぎる中央では下限の幅で、はみ出す分は左・上を
 * 0 にする（view の外へ出ても中身は壊れない）。
 */
export function epubPageBox(bounds: Pick<ExportPreviewContentBounds, "width" | "height">): EpubPageBox {
  const width = Math.max(0, toInteger(bounds.width, 0));
  const height = Math.max(0, toInteger(bounds.height, 0));
  // 高さは幅の 4/3 の切り捨て。高さが収まる最大の幅は、⌊w × 4/3⌋ ≤ 内側の高さ ⇔ w < (内側の高さ + 1) × 3/4。
  const byHeight = Math.ceil(((height - 2 * EPUB_PAGE_AROUND_PX + 1) * 3) / 4) - 1;
  const fit = Math.min(width - 2 * EPUB_PAGE_AROUND_PX, byHeight);
  const pageWidth = Math.max(EPUB_PAGE_MIN_WIDTH_PX, fit);
  const pageHeight = Math.floor((pageWidth * 4) / 3);
  const margin = Math.max(EPUB_PAGE_MARGIN_MIN_PX, Math.round(EPUB_PAGE_MARGIN_RATIO * pageWidth));
  return {
    left: Math.max(0, Math.floor((width - pageWidth) / 2)),
    top: Math.max(0, Math.floor((height - pageHeight) / 2)),
    width: pageWidth,
    height: pageHeight,
    margin,
  };
}

/** `#rrggbb` だけを通す（中央の背景の色。テーマから作った値）。違えば PDF のタブの既定の灰色。 */
export function checkEpubAroundColor(value: string): string {
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "#cfcdc8";
}

const px = (value: number): string => String(Math.max(0, toInteger(value, 0))) + "px";

/**
 * ページの表示の CSS（固定の文字列と、検査した数・色だけ）。文字の大きさは `<html>` に（スクロールの表示と同じ規則）、白・黒は
 * `<body>`（ページ）の中だけ。
 */
export function epubPageDisplayCss(display: ExportPreviewEpubDisplay, box: EpubPageBox, around: string): string {
  const scale = toInteger(display.fontScale, 100);
  const black = display.background === "black";
  const innerWidth = Math.max(1, box.width - 2 * box.margin);
  const innerHeight = Math.max(1, box.height - 2 * box.margin);
  const lines = [
    "html { font-size: " + String(scale) + "% !important; }",
    "html { overflow: hidden !important; margin: 0 !important; padding: 0 !important; background-color: " + checkEpubAroundColor(around) + " !important; }",
    "body { position: absolute !important; left: " + px(box.left) + " !important; top: " + px(box.top) + " !important; width: " + px(box.width) +
      " !important; height: " + px(box.height) + " !important; margin: 0 !important; padding: " + px(box.margin) +
      " !important; box-sizing: border-box !important; overflow: hidden !important; column-count: 1 !important; column-width: auto !important; column-gap: " +
      px(2 * box.margin) + " !important; column-fill: auto !important; background-color: " + (black ? "#000000" : "#ffffff") +
      " !important; color: " + (black ? "#f2f2f2" : "#000000") + " !important; box-shadow: " + EPUB_PAGE_SHADOW + " !important; }",
  ];
  if (black) lines.push("a:link, a:visited { color: #9fc0ff !important; }");
  lines.push(
    "img { max-width: " + px(innerWidth) + " !important; max-height: " + px(innerHeight) + " !important; object-fit: contain !important; }",
    ".nyoze-content .nyoze-break-before-page, .nyoze-content .nyoze-blank-page { break-before: column !important; }",
    ".nyoze-content body > .nyoze-break-before-page { break-before: auto !important; }",
    ".nyoze-content .nyoze-break-after-page { break-after: column !important; }",
  );
  return lines.join("\n");
}

/** 動かす式・数える式の頭（`<body>` の向き・送り幅・ページの数）。固定の文字列。 */
const PAGE_GEOMETRY = `const b = document.body;
  if (!b) return null;
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
  const vertical = String(getComputedStyle(b).writingMode || '').indexOf('vertical') === 0;
  const client = vertical ? b.clientHeight : b.clientWidth;
  if (!(client > 0)) return null;
  const extent = vertical ? b.scrollHeight : b.scrollWidth;
  const count = Math.max(1, Math.ceil((extent - 1) / client));`;

/**
 * PV-4b2 追記（作者の確認の後の直し 2）: fragment（`%XX` のまま）→ その id の要素を含むページの番号（無ければ -1）。動かす式と
 * 数える式が共有する（`PAGE_GEOMETRY` の後に置く。ページの番号の決め方を 2 つ持たない）。
 */
const FRAGMENT_PAGE = `const pageOfFragment = (raw) => {
    let id = '';
    try { id = decodeURIComponent(String(raw || '')); } catch (e) { id = ''; }
    const target = id ? document.getElementById(id) : null;
    if (!target) return -1;
    const rects = target.getClientRects();
    const rect = rects.length > 0 ? rects[0] : target.getBoundingClientRect();
    const box = b.getBoundingClientRect();
    const offset = vertical ? rect.top - box.top + b.scrollTop : rect.left - box.left + b.scrollLeft;
    return Math.min(count - 1, Math.max(0, Math.floor((offset + 1) / client)));
  };`;

/** fragment に使える形（RFC 3986 の fragment の文字と、正しい `%XX`）。長さは 1〜1024。EPUB のタブの fragment の検査はこの 1 つ。 */
export const EPUB_PREVIEW_FRAGMENT_PATTERN = /^(?:[A-Za-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9A-Fa-f]{2}){1,1024}$/;

/** 検査した fragment（形が違えば `null`）。 */
export function checkEpubPreviewFragment(value: unknown): string | null {
  return typeof value === "string" && EPUB_PREVIEW_FRAGMENT_PATTERN.test(value) ? value : null;
}

/**
 * PV-4b2 追記（レビュー）: 裏の view が新しい形（表示の CSS と着く所の scroll）を描き終えるのを待つ式（固定の式。引数を取らず、何も
 * 書かない）。rAF を 2 回待って答える（1 回目の rAF の後にその frame を描き、2 回目の rAF はその frame を出した後に来る）。入れ替える
 * 直前に、見せたまま置いた裏の view でだけ使う（表示のためだけの待ち。位置・完了の根拠にしない）。隠した view では rAF が来ないので
 * 答えず、見せたら答える。
 */
export const EPUB_FRAME_PAINTED_SCRIPT = "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))";

/** 着く所（ページの番号・最後・比率・URL の fragment の要素を含むページ）。 */
export type EpubPageTarget =
  | { kind: "index"; index: number }
  | { kind: "last" }
  | { kind: "ratio"; ratio: number }
  | { kind: "fragment" };

/** 比率を 100 万分の 1 の整数にする（式へは整数だけを入れる）。 */
export function epubRatioMillionths(ratio: number): number {
  return Number.isFinite(ratio) ? Math.round(Math.min(1, Math.max(0, ratio)) * 1_000_000) : 0;
}

/**
 * ページを動かす式（固定の式。値は検査した整数と、固定の種類の文字だけ）。`<body>` の scroll を送り幅の倍数にし、view の root の
 * scroll を 0 に戻す。fragment は今の文書の `location.hash` の id の要素（最初の断片）を含むページ（無ければ最初）。
 */
export function epubMovePageScript(target: EpubPageTarget): string {
  let mode = "index";
  let value = 0;
  if (target.kind === "index") value = Math.max(0, toInteger(target.index, 0));
  else if (target.kind === "last") mode = "last";
  else if (target.kind === "ratio") {
    mode = "ratio";
    value = epubRatioMillionths(target.ratio);
  } else mode = "fragment";
  return `(async () => {
  ${PAGE_GEOMETRY}
  ${FRAGMENT_PAGE}
  const mode = ${JSON.stringify(mode)};
  const value = ${JSON.stringify(value)};
  let index = 0;
  if (mode === 'index') index = value;
  else if (mode === 'last') index = count - 1;
  else if (mode === 'ratio') index = Math.round((value / 1000000) * (count - 1));
  else index = Math.max(0, pageOfFragment(String(location.hash || '').slice(1)));
  index = Math.min(count - 1, Math.max(0, index));
  if (vertical) b.scrollTop = index * client; else b.scrollLeft = index * client;
  const root = document.scrollingElement;
  if (root) { root.scrollTop = 0; root.scrollLeft = 0; }
  return { index: index, count: count };
})()`;
}

/** 式の答え → ページ（形が違えば `null`）。 */
export function epubPageResult(value: unknown): ExportPreviewEpubPagePosition | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as { index?: unknown; count?: unknown };
  const { index, count } = record;
  if (typeof index !== "number" || typeof count !== "number" || !Number.isInteger(index) || !Number.isInteger(count)) return null;
  if (count < 1 || count > 100_000 || index < 0 || index >= count) return null;
  return { index, count };
}

// ─── PV-4b2 追記（作者の確認の後の直し 2）: 本全体のページの番号と、今いる見出し ─────────────────────────

/** 式へ入れる見出しの fragment の数の上限（1 つのファイルの左の欄の見出し。欄の上限と同じ大きさ）。 */
export const EPUB_COUNT_MAX_FRAGMENTS = 2000;

/** fragment の並び → 式へ入れる値（検査した値だけ。形が違えば `null`）。上限を超えたら例外。 */
function fragmentsForScript(fragments: readonly (string | null)[]): (string | null)[] {
  if (fragments.length > EPUB_COUNT_MAX_FRAGMENTS) throw new Error("exportPreviewEpubPages: too many fragments");
  return fragments.map((fragment) => checkEpubPreviewFragment(fragment));
}

/**
 * 数える式（固定の式。値は検査した fragment の並びだけ）: このファイルのページの数と、渡した見出しの fragment ごとのページの番号
 * （無ければ -1。fragment が `null` の見出しはファイルの最初のページ）。何も書かない（数える専用の隠した view で使う）。ページの
 * 番号の決め方は動かす式の fragment と同じ（`PAGE_GEOMETRY`・`FRAGMENT_PAGE` を共有する）。
 */
export function epubCountPagesScript(fragments: readonly (string | null)[]): string {
  return `(async () => {
  ${PAGE_GEOMETRY}
  ${FRAGMENT_PAGE}
  const fragments = ${JSON.stringify(fragmentsForScript(fragments))};
  return { count: count, headings: fragments.map((raw) => (raw === null ? 0 : pageOfFragment(raw))) };
})()`;
}

export type EpubCountResult = { count: number; headings: number[] };

/** 数える式の答え → 数と見出しのページ（形・数・範囲が違えば `null`）。 */
export function epubCountResult(value: unknown, headingCount: number): EpubCountResult | null {
  if (typeof value !== "object" || value === null) return null;
  const { count, headings } = value as { count?: unknown; headings?: unknown };
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 100_000) return null;
  if (!Array.isArray(headings) || headings.length !== headingCount) return null;
  const pages: number[] = [];
  for (const page of headings) {
    if (typeof page !== "number" || !Number.isInteger(page) || page < -1 || page >= count) return null;
    pages.push(page);
  }
  return { count, headings: pages };
}

/** スクロールの表示で、スクロールの位置が続けて変わらないことを確かめる rAF の数と、待つ上限（表示のためだけ）。 */
export const EPUB_SCROLL_STABLE_FRAMES = 2;
export const EPUB_SCROLL_STABLE_MAX_FRAMES = 60;

/**
 * スクロールの表示の今いる見出しを読む式（固定の式。値は検査した fragment の並びだけ。何も書かない。中身に listener を残さない）。
 * スクロールの位置が rAF 2 回続けて変わらなくなるまで待ち（上限 60 回。見えている view だけで使う。表示のためだけ）、画面の
 * 読み始めの側（縦書きは右、横書きは上）から 4 分の 1 の所までに始まった見出しのうち、並びの最後のものの番号を答える（無ければ
 * -1）。fragment が `null` の見出しはファイルの頭（いつも始まっている）。レビューの直し: スクロールの終わり（それ以上進めない。
 * 1px の誤差まで）では、画面の中に始まりが見える見出しも始まっているとする（文書の終わりの近くの見出しは 4 分の 1 の所まで
 * 動けず、印が前の見出しに残るため）。
 */
export function epubScrollHeadingScript(fragments: readonly (string | null)[]): string {
  return `(async () => {
  const root = document.scrollingElement || document.documentElement;
  let previous = '';
  let still = 0;
  for (let frame = 0; frame < ${EPUB_SCROLL_STABLE_MAX_FRAMES} && still < ${EPUB_SCROLL_STABLE_FRAMES}; frame += 1) {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(true)));
    const at = String(root.scrollLeft) + ',' + String(root.scrollTop);
    if (at === previous) still += 1; else { still = 0; previous = at; }
  }
  const vertical = String(getComputedStyle(document.documentElement).writingMode || '').indexOf('vertical') === 0;
  const width = root.clientWidth;
  const height = root.clientHeight;
  const atEnd = vertical
    ? Math.abs(root.scrollLeft) >= root.scrollWidth - width - 1
    : root.scrollTop >= root.scrollHeight - height - 1;
  const fragments = ${JSON.stringify(fragmentsForScript(fragments))};
  let found = -1;
  fragments.forEach((raw, index) => {
    if (raw === null) { found = index; return; }
    let id = '';
    try { id = decodeURIComponent(String(raw)); } catch (e) { id = ''; }
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    const rects = target.getClientRects();
    const rect = rects.length > 0 ? rects[0] : target.getBoundingClientRect();
    if (vertical ? rect.right >= (atEnd ? 0 : width - width / 4) : rect.top <= (atEnd ? height : height / 4)) found = index;
  });
  return found;
})()`;
}

/** スクロールの表示の式の答え → 見出しの並びの番号（無ければ -1）。形・範囲が違えば `null`。 */
export function epubScrollHeadingResult(value: unknown, headingCount: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= -1 && value < headingCount ? value : null;
}

/**
 * 本全体の今のページ（0 から）と全部の数（純粋）。`counts` は spine のファイルごとのページの数。どれかが分からなければ `null`。
 */
export function epubBookPagePosition(counts: readonly (number | null)[], file: number, index: number): ExportPreviewEpubPagePosition | null {
  if (!Number.isInteger(file) || file < 0 || file >= counts.length) return null;
  let before = 0;
  let total = 0;
  for (let at = 0; at < counts.length; at += 1) {
    const count = counts[at];
    if (count === null || !Number.isInteger(count) || count < 1) return null;
    if (at < file) before += count;
    total += count;
  }
  const own = counts[file] as number;
  if (!Number.isInteger(index) || index < 0 || index >= own) return null;
  return { index: before + index, count: total };
}

/**
 * 今いる見出し（純粋）: 今のファイルの項目の中で、始まっている見出しのうち並び（nav の順）の最後のもの。前のファイルの見出しは
 * 始まっている。今のファイルの見出しは `startedInFile(番号)` が答える（ページの表示は「ページの番号が今のページ以下」、スクロールの
 * 表示は「画面の読み始めの側から 4 分の 1 の所までに始まった」）。同じ項目の中に無ければ `null`（印は項目に付ける）。
 */
export function resolveEpubCurrentHeading(
  headings: readonly { item: number; file: number }[],
  itemOfFile: readonly number[],
  file: number,
  startedInFile: (heading: number) => boolean,
): number | null {
  const item = itemOfFile[file];
  if (item === undefined) return null;
  let current: number | null = null;
  for (let index = 0; index < headings.length; index += 1) {
    const heading = headings[index];
    if (heading.item !== item) continue;
    if (heading.file < file || (heading.file === file && startedInFile(index))) current = index;
  }
  return current;
}
