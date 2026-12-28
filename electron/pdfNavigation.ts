/**
 * PUBLICATION-EXPORT-S6b: PDF の後処理（しおり・文書の情報・ページ番号の表示・右綴じ・行き先の名前）の、純粋な部分。
 *
 * - 組んだ後のページの情報を、印刷用の窓の中で DOM を読むだけの固定の式で得る（`buildPdfPageInfoScript`）。
 * - 読んだ PDF の構造（`pdfPostprocess.ts` の `readPdfNavigationStructure`）から、後ろへ追記する object の文字列を作る
 *   （`planPdfNavigation`）。Catalog・Info・`/Dests`・リンクの注釈は同じ番号で定義し直し、**元の項目をすべて引き継ぐ**
 *   （足す・変える項目だけを変える）。しおりの項目は新しい番号で足す。
 * - `pdf-lib` を使わない（object の文字列は、読んだ値の PDF の書き方（`toString()`）をそのまま並べ、足す値だけをここで書く）。
 *
 * 付けるもの（設定なし。どの PDF にも）:
 * - Info: `/Title`（題名）、`/Author`（著者を「、」でつなぐ。無ければ付けない）、`/Creator`（`Nyoze <版>`）、
 *   `/CreationDate`・`/ModDate`（書き出した時刻）。`/Producer` などは元のまま。日本語は UTF-16BE（BOM つき）。
 * - Catalog: `/Lang`、`/Outlines`（目次の項目と同じ。空なら付けない）、`/PageLabels`（扉・目次は小文字のローマ数字、
 *   本文は算用数字。どちらも 1 から）、本の形（見開き）は書字方向に依らず `/PageLayout /TwoPageRight`（奇数ページを右に置く
 *   見開き。本の形の 1 ページ目は右のページ）、縦書きだけ `/ViewerPreferences` の `/Direction /R2L`（右綴じ）。
 *   SPREAD-LTR1（作者の判断、2026-12-11）: 前は `/TwoPageRight` も縦書きだけで、横書きの本の形の PDF はビューアが 1・2 ページを
 *   見開きの組にし、小口側の柱・ノンブルがノド寄りに見えた。
 *   PV-2b-1: 原稿の形（片面）は、書字方向に依らず `/PageLayout /SinglePage` だけ（`/Direction /R2L`・`/TwoPageRight` を書かない）。
 * - 行き先の名前: 印刷用の窓の URL と job の id を含む名前（`viv-id-<URL＋#＋id を escape したもの>`）を、`#` の後ろの id
 *   （Vivliostyle の escape のまま。ASCII だけ）へ付け直し、それを使うリンクも書き直す。
 */
import type { PdfUpdateObject } from "./pdfIncrementalUpdate";

// ─── ページの情報（窓の中で読む）──────────────────────────────────────────────────────────

/**
 * 窓で評価する固定の関数（引数は JSON の 1 つ）。DOM を読むだけ。Vivliostyle は要素の id を `viv-id-<escape(URL#id)>` に
 * 付け直す（`:` ＋ 16 進 4 桁が 1 つの UTF-16 の単位）ので、`#`（`:0023`）の後ろを元の形に戻して照合する。id がそのまま
 * の要素も照合する。ページの箱の番号は 0 から。見つからなければ -1。
 */
const PAGE_INFO_FUNCTION = `((input) => {
  const pages = Array.from(document.querySelectorAll('[data-vivliostyle-page-container]'));
  const index = new Map(pages.map((page, position) => [page, position]));
  const pageOf = (element) => {
    if (!element) return -1;
    const page = element.closest('[data-vivliostyle-page-container]');
    const position = page ? index.get(page) : undefined;
    return position === undefined ? -1 : position;
  };
  const decode = (value) => value.replace(/:([0-9a-fA-F]{4})/g, (_match, hex) => String.fromCharCode(parseInt(hex, 16)));
  const byId = new Map();
  for (const element of document.querySelectorAll('[id]')) {
    let id = element.id;
    if (id.startsWith('viv-id-')) {
      const hash = id.indexOf(':0023');
      if (hash === -1) continue;
      id = decode(id.slice(hash + 5));
    }
    if (!byId.has(id)) byId.set(id, element);
  }
  return {
    pageCount: pages.length,
    bodyStart: pageOf(document.getElementsByClassName(input.bodyClass)[0]),
    ids: input.ids.map((id) => pageOf(byId.get(id))),
  };
})`;

/** 窓で評価する式を作る（目次の項目の id と、本文の包みの class を JSON で埋め込むだけ）。 */
export function buildPdfPageInfoScript(ids: readonly string[], bodyClass: string): string {
  const json = JSON.stringify({ ids, bodyClass }).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return PAGE_INFO_FUNCTION + "(" + json + ")";
}

/** 組んだ後のページの情報。 */
export type PdfPageInfo = {
  /** ページの箱の数。 */
  pageCount: number;
  /** 本文の最初のページの番号（0 から）。 */
  bodyStart: number;
  /** 目次の項目ごとの、見出しを含むページの番号（0 から）。 */
  idPages: readonly number[];
};

const isIndex = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= -1;

/** 窓の返事を検査する。形が違えば `null`。 */
export function readPdfPageInfoReply(raw: unknown, idCount: number): PdfPageInfo | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (!isIndex(record.pageCount) || !isIndex(record.bodyStart) || !Array.isArray(record.ids) || record.ids.length !== idCount) return null;
  if (!record.ids.every(isIndex)) return null;
  return { pageCount: record.pageCount, bodyStart: record.bodyStart, idPages: record.ids as number[] };
}

/** ページの情報が、PDF のページと 1 対 1 で使えるか（箱の数 ＝ PDF のページの数、すべての番号がページの中）。 */
export function isPdfPageInfoUsable(info: PdfPageInfo, pdfPageCount: number): boolean {
  if (info.pageCount !== pdfPageCount || pdfPageCount <= 0) return false;
  if (info.bodyStart < 0 || info.bodyStart >= pdfPageCount) return false;
  return info.idPages.every((page) => page >= 0 && page < pdfPageCount);
}

// ─── PDF の値の書き方 ───────────────────────────────────────────────────────────────────

const NAME_DELIMITERS = new Set(["(", ")", "<", ">", "[", "]", "{", "}", "/", "%", "#"]);

/** PDF の名前を書く（`/` ＋ byte の並び。正規の文字の外と区切りの文字は `#XX`）。`bytes` は latin1 の文字列。 */
export function encodePdfName(bytes: string): string {
  let result = "/";
  for (let index = 0; index < bytes.length; index += 1) {
    const code = bytes.charCodeAt(index);
    const char = bytes[index];
    result += code >= 0x21 && code <= 0x7e && !NAME_DELIMITERS.has(char)
      ? char
      : "#" + code.toString(16).toUpperCase().padStart(2, "0");
  }
  return result;
}

/** PDF の文字列（byte の並び）を、literal の形で書く（`(`・`)`・`\` と、表に出せない byte は escape）。 */
export function encodePdfByteString(bytes: string): string {
  let result = "(";
  for (let index = 0; index < bytes.length; index += 1) {
    const code = bytes.charCodeAt(index);
    const char = bytes[index];
    if (char === "(" || char === ")" || char === "\\") result += "\\" + char;
    else if (code >= 0x20 && code <= 0x7e) result += char;
    else result += "\\" + code.toString(8).padStart(3, "0");
  }
  return result + ")";
}

/**
 * PDF の文字列（text string）を書く。表に出せる ASCII だけなら literal、それ以外（日本語など）は UTF-16BE（BOM つき）の
 * 16 進の文字列。
 */
export function encodePdfTextString(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return encodePdfByteString(value);
  let hex = "<FEFF";
  for (let index = 0; index < value.length; index += 1) hex += value.charCodeAt(index).toString(16).toUpperCase().padStart(4, "0");
  return hex + ">";
}

/**
 * PDF の日付（`D:YYYYMMDDHHmmSS+HH'mm'`）。`timezoneOffsetMinutes` は `Date#getTimezoneOffset()` と同じ向き（日本は -540）。
 */
export function formatPdfDate(date: Date, timezoneOffsetMinutes: number): string {
  const local = new Date(date.getTime() - timezoneOffsetMinutes * 60_000);
  const pad = (value: number, width = 2): string => String(value).padStart(width, "0");
  const offset = Math.abs(timezoneOffsetMinutes);
  return "D:" + pad(local.getUTCFullYear(), 4) + pad(local.getUTCMonth() + 1) + pad(local.getUTCDate()) +
    pad(local.getUTCHours()) + pad(local.getUTCMinutes()) + pad(local.getUTCSeconds()) +
    (timezoneOffsetMinutes <= 0 ? "+" : "-") + pad(Math.floor(offset / 60)) + "'" + pad(offset % 60) + "'";
}

// ─── ページ番号の表示 ──────────────────────────────────────────────────────────────────────

/** `/PageLabels` の `/Nums`（扉・目次は小文字のローマ数字、本文は算用数字。どちらも 1 から）。 */
export function buildPdfPageLabels(bodyStart: number): readonly (readonly [number, "r" | "D"])[] {
  return bodyStart > 0 ? [[0, "r"], [bodyStart, "D"]] : [[0, "D"]];
}

function pageLabelsText(bodyStart: number): string {
  return "<< /Nums [ " + buildPdfPageLabels(bodyStart).map(([page, style]) => page + " << /S /" + style + " >>").join(" ") + " ] >>";
}

// ─── しおりの木 ─────────────────────────────────────────────────────────────────────────

export type PdfOutlineSource = { level: number; text: string; pageIndex: number };

/** しおりの 1 項目（前から順）。番号は 0 から（木の中の位置）。 */
export type PdfOutlineNode = {
  title: string;
  pageIndex: number;
  /** 木の深さ（1 が最上段）。 */
  depth: number;
  parent: number | null;
  prev: number | null;
  next: number | null;
  first: number | null;
  last: number | null;
  /** `/Count`（子が無ければ `null`）。1 段目は開き（子の数）、2 段目より下は閉じる（子の数の負）。 */
  count: number | null;
};

/**
 * 目次の項目から、しおりの木を作る。親は、前にある項目のうち、自分より段が小さい最も近い項目（段の飛びも、その下へ
 * つなぐ）。返す値は、項目と、最上段の項目の番号、根の `/Count`（見えている項目の数）。
 */
export function buildPdfOutlineTree(entries: readonly PdfOutlineSource[]): { nodes: PdfOutlineNode[]; roots: number[]; rootCount: number } {
  const nodes: PdfOutlineNode[] = [];
  const roots: number[] = [];
  const stack: number[] = [];
  const lastChild = new Map<number | null, number>();
  const childCount = new Map<number, number>();
  entries.forEach((entry, index) => {
    while (stack.length > 0 && entries[stack[stack.length - 1]].level >= entry.level) stack.pop();
    const parent = stack.length > 0 ? stack[stack.length - 1] : null;
    const previous = lastChild.get(parent) ?? null;
    nodes.push({
      title: entry.text, pageIndex: entry.pageIndex, depth: parent === null ? 1 : nodes[parent].depth + 1,
      parent, prev: previous, next: null, first: null, last: null, count: null,
    });
    if (previous !== null) nodes[previous].next = index;
    lastChild.set(parent, index);
    if (parent === null) {
      roots.push(index);
    } else {
      if (nodes[parent].first === null) nodes[parent].first = index;
      nodes[parent].last = index;
      childCount.set(parent, (childCount.get(parent) ?? 0) + 1);
    }
    stack.push(index);
  });
  nodes.forEach((node, index) => {
    const children = childCount.get(index) ?? 0;
    if (children > 0) node.count = node.depth === 1 ? children : -children;
  });
  const rootCount = roots.length + roots.reduce((sum, root) => sum + Math.max(0, nodes[root].count ?? 0), 0);
  return { nodes, roots, rootCount };
}

// ─── 行き先の名前 ───────────────────────────────────────────────────────────────────────

/**
 * 行き先の名前を付け直す（`bytes` は名前の byte の並び）。Vivliostyle の形（`viv-id-` ＋ escape した URL ＋ `:0023` ＋
 * escape した id）なら、`#`（`:0023`）の後ろの id を、Vivliostyle の escape のまま（ASCII だけ）使う。ほかの形はそのまま。
 *
 * escape を元の形に戻さないのは、日本語の見出しの id を UTF-8 の名前にすると、`pdfjs-dist` がリンクの名前だけを
 * PDFDocEncoding で読み替えて、行き先が見つからなくなるため（S6b で確かめた）。ASCII の id（`wb-c1-chapter-root` など）は、
 * escape の前と同じ字になる。
 */
export function cleanPdfDestinationName(bytes: string): string {
  if (!bytes.startsWith("viv-id-")) return bytes;
  const hash = bytes.indexOf(":0023");
  return hash === -1 ? bytes : bytes.slice(hash + 5);
}

/** 印刷用の窓の URL・job の id を含むか（付け直した後に残っていれば失敗）。 */
export function containsPrintWindowUrl(bytes: string): boolean {
  return /nyoze-print/i.test(bytes);
}

// ─── 読んだ PDF の構造 ───────────────────────────────────────────────────────────────────

export type PdfObjectRef = { objectNumber: number; generation: number };
/** 辞書の項目（名前の byte の並び → 値の PDF の書き方）。順は元のまま。 */
export type PdfRawEntries = readonly (readonly [string, string])[];
export type PdfDestReference = { kind: "name" | "string"; value: string };

export type PdfNavigationStructure = {
  pages: readonly (PdfObjectRef & { top: number })[];
  catalog: PdfObjectRef & { entries: PdfRawEntries };
  info: (PdfObjectRef & { entries: PdfRawEntries }) | null;
  /** Catalog の `/ViewerPreferences`（`ref` が `null` なら Catalog の中の辞書）。 */
  viewerPreferences: { ref: PdfObjectRef | null; entries: PdfRawEntries } | null;
  /** Catalog の `/Dests`（名前 → 行き先）。`ref` が `null` なら Catalog の中の辞書。 */
  dests: { ref: PdfObjectRef | null; entries: readonly { name: string; raw: string }[] } | null;
  /** Catalog の `/Names` の `/Dests`（名前の木。葉の組を平らにしたもの）。 */
  nameTree: {
    names: { ref: PdfObjectRef | null; entries: PdfRawEntries };
    root: PdfObjectRef | null;
    entries: readonly { name: string; raw: string }[];
  } | null;
  /** リンクの注釈。 */
  links: readonly {
    ref: PdfObjectRef | null;
    entries: PdfRawEntries;
    dest: PdfDestReference | null;
    action: { ref: PdfObjectRef | null; entries: PdfRawEntries; dest: PdfDestReference } | null;
  }[];
};

export class PdfNavigationError extends Error {
  constructor(readonly reason: string) {
    super("pdfNavigation: " + reason);
  }
}

// ─── 追記する object を作る ───────────────────────────────────────────────────────────────

export type PdfNavigationInput = {
  title: string;
  authors: readonly string[];
  language: string;
  writingMode: "vertical-rl" | "horizontal-tb";
  /** PV-2b-1: 印刷の形（省くと本の形）。原稿の形は 1 ページずつの表示（`/SinglePage`）で、右綴じを書かない。 */
  printForm?: "book" | "manuscript";
  toc: readonly { level: number; text: string }[];
  pageInfo: PdfPageInfo;
  /** `Nyoze <版>`。 */
  creator: string;
  date: Date;
  timezoneOffsetMinutes: number;
  /** 新しい object に使う最初の番号（trailer の `/Size`）。 */
  nextObjectNumber: number;
};

/** 追記した後に、読み直して確かめる値。 */
export type PdfNavigationExpectation = {
  pageCount: number;
  pagesRef: string;
  outline: readonly { title: string; pageIndex: number; depth: number }[];
  pageLabels: readonly (readonly [number, "r" | "D"])[];
  info: { title: string; author: string | null; creator: string };
  language: string;
  rightToLeft: boolean;
  /** PV-2b-1: 原稿の形（`/PageLayout /SinglePage`、右綴じなし）。本の形では持たない。 */
  singlePage?: true;
  /** 付け直した後の行き先の名前（byte の並び）。 */
  destinationNames: readonly string[];
};

export type PdfNavigationPlan = {
  objects: PdfUpdateObject[];
  /** Info を新しく作ったときの trailer の `/Info`。 */
  infoRef: string | null;
  expectation: PdfNavigationExpectation;
};

const encoder = new TextEncoder();
const refText = (ref: PdfObjectRef): string => ref.objectNumber + " " + ref.generation + " R";

function dictionaryText(entries: PdfRawEntries): string {
  return "<<" + entries.map(([key, value]) => " " + encodePdfName(key) + " " + value).join("") + " >>";
}

/** 項目を、順を保って置き換える（無ければ後ろに足す。`null` は外す）。 */
function withEntries(entries: PdfRawEntries, changes: Readonly<Record<string, string | null>>): PdfRawEntries {
  const result: (readonly [string, string])[] = [];
  const done = new Set<string>();
  for (const [key, value] of entries) {
    if (key in changes) {
      done.add(key);
      const replacement = changes[key];
      if (replacement !== null) result.push([key, replacement]);
    } else {
      result.push([key, value]);
    }
  }
  for (const [key, value] of Object.entries(changes)) if (!done.has(key) && value !== null) result.push([key, value]);
  return result;
}

function destReferenceText(dest: PdfDestReference, renamed: string): string {
  return dest.kind === "name" ? encodePdfName(renamed) : encodePdfByteString(renamed);
}

/** 付け直す名前の表を作る（付け直した後に、印刷用の窓の URL が残る・名前が重なる、は失敗）。 */
function renameDestinations(names: readonly string[]): Map<string, string> {
  const renamed = new Map<string, string>();
  const used = new Set<string>();
  for (const name of names) {
    const cleaned = cleanPdfDestinationName(name);
    if (containsPrintWindowUrl(cleaned)) throw new PdfNavigationError("destination-name-not-cleaned");
    if (used.has(cleaned)) throw new PdfNavigationError("destination-name-collision");
    used.add(cleaned);
    renamed.set(name, cleaned);
  }
  return renamed;
}

/** 追記する object を作る。対応できない形（行き先の名前を付け直せない、など）は `PdfNavigationError`。 */
export function planPdfNavigation(structure: PdfNavigationStructure, input: PdfNavigationInput): PdfNavigationPlan {
  const { pageInfo } = input;
  if (!isPdfPageInfoUsable(pageInfo, structure.pages.length)) throw new PdfNavigationError("page-info-mismatch");
  if (input.toc.length !== pageInfo.idPages.length) throw new PdfNavigationError("toc-mismatch");
  const objects: { objectNumber: number; generation: number; text: string }[] = [];
  let nextNumber = input.nextObjectNumber;
  const allocate = (): number => nextNumber++;

  // 行き先の名前（`/Dests` と名前の木）。
  const destNames = [...(structure.dests?.entries ?? []), ...(structure.nameTree?.entries ?? [])].map((entry) => entry.name);
  const renamed = renameDestinations(destNames);
  const rename = (dest: PdfDestReference): string => {
    const cleaned = renamed.get(dest.value) ?? cleanPdfDestinationName(dest.value);
    if (containsPrintWindowUrl(cleaned)) throw new PdfNavigationError("link-destination-not-cleaned");
    return cleaned;
  };
  const catalogChanges: Record<string, string | null> = {};
  if (structure.dests) {
    const text = dictionaryText(structure.dests.entries.map((entry) => [renamed.get(entry.name) as string, entry.raw] as const));
    if (structure.dests.ref) objects.push({ ...structure.dests.ref, text });
    else catalogChanges.Dests = text;
  }
  if (structure.nameTree) {
    const leaf = "<< /Names [ " + [...structure.nameTree.entries]
      .map((entry) => [renamed.get(entry.name) as string, entry.raw] as const)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([name, raw]) => encodePdfByteString(name) + " " + raw).join(" ") + " ] >>";
    if (!structure.nameTree.root) throw new PdfNavigationError("inline-name-tree");
    objects.push({ ...structure.nameTree.root, text: leaf });
  }
  for (const link of structure.links) {
    const changes: Record<string, string | null> = {};
    if (link.dest) changes.Dest = destReferenceText(link.dest, rename(link.dest));
    if (link.action) {
      const actionText = dictionaryText(withEntries(link.action.entries, { D: destReferenceText(link.action.dest, rename(link.action.dest)) }));
      if (link.action.ref) objects.push({ ...link.action.ref, text: actionText });
      else changes.A = actionText;
    }
    if (Object.keys(changes).length === 0) continue;
    if (!link.ref) throw new PdfNavigationError("inline-link-annotation");
    objects.push({ ...link.ref, text: dictionaryText(withEntries(link.entries, changes)) });
  }

  // しおり。
  const outline = buildPdfOutlineTree(input.toc.map((entry, index) => ({ level: entry.level, text: entry.text, pageIndex: pageInfo.idPages[index] })));
  if (outline.nodes.length > 0) {
    const rootNumber = allocate();
    const numbers = outline.nodes.map(() => allocate());
    const ref = (index: number | null): string => (index === null ? "" : numbers[index] + " 0 R");
    outline.nodes.forEach((node, index) => {
      const page = structure.pages[node.pageIndex];
      const parts = [
        "/Title " + encodePdfTextString(node.title),
        "/Parent " + (node.parent === null ? rootNumber + " 0 R" : ref(node.parent)),
        ...(node.prev !== null ? ["/Prev " + ref(node.prev)] : []),
        ...(node.next !== null ? ["/Next " + ref(node.next)] : []),
        ...(node.first !== null ? ["/First " + ref(node.first), "/Last " + ref(node.last)] : []),
        ...(node.count !== null ? ["/Count " + node.count] : []),
        "/Dest [ " + refText(page) + " /XYZ null " + page.top + " null ]",
      ];
      objects.push({ objectNumber: numbers[index], generation: 0, text: "<< " + parts.join(" ") + " >>" });
    });
    const roots = outline.roots;
    objects.push({
      objectNumber: rootNumber,
      generation: 0,
      text: "<< /Type /Outlines /First " + ref(roots[0]) + " /Last " + ref(roots[roots.length - 1]) + " /Count " + outline.rootCount + " >>",
    });
    catalogChanges.Outlines = rootNumber + " 0 R";
  }

  // Catalog: 言語・ページ番号の表示・見開き・縦書きの右綴じ。元の項目はすべて引き継ぐ。
  catalogChanges.Lang = encodePdfTextString(input.language);
  catalogChanges.PageLabels = pageLabelsText(pageInfo.bodyStart);
  const singlePage = input.printForm === "manuscript";
  const rightToLeft = !singlePage && input.writingMode === "vertical-rl";
  catalogChanges.PageLayout = singlePage ? "/SinglePage" : "/TwoPageRight";
  if (rightToLeft) {
    const preferences = withEntries(structure.viewerPreferences?.entries ?? [], { Direction: "/R2L" });
    if (structure.viewerPreferences?.ref) objects.push({ ...structure.viewerPreferences.ref, text: dictionaryText(preferences) });
    else catalogChanges.ViewerPreferences = dictionaryText(preferences);
  }
  objects.push({ ...structure.catalog, text: dictionaryText(withEntries(structure.catalog.entries, catalogChanges)) });

  // Info: 題名・著者・作ったアプリ・日付。`/Producer` などは元のまま。
  const author = input.authors.filter((name) => name.trim().length > 0).join("、");
  const date = encodePdfByteString(formatPdfDate(input.date, input.timezoneOffsetMinutes));
  const infoChanges = {
    Title: encodePdfTextString(input.title),
    Author: author.length > 0 ? encodePdfTextString(author) : null,
    Creator: encodePdfTextString(input.creator),
    CreationDate: date,
    ModDate: date,
  };
  let infoRef: string | null = null;
  if (structure.info) {
    objects.push({ ...structure.info, text: dictionaryText(withEntries(structure.info.entries, infoChanges)) });
  } else {
    const number = allocate();
    objects.push({ objectNumber: number, generation: 0, text: dictionaryText(withEntries([], infoChanges)) });
    infoRef = number + " 0 R";
  }

  const seen = new Set<number>();
  for (const object of objects) {
    if (seen.has(object.objectNumber)) throw new PdfNavigationError("duplicate-object");
    seen.add(object.objectNumber);
  }
  const pagesEntry = structure.catalog.entries.find(([key]) => key === "Pages");
  if (!pagesEntry) throw new PdfNavigationError("no-pages");
  return {
    objects: objects.map((object) => ({ objectNumber: object.objectNumber, generation: object.generation, content: encoder.encode(object.text) })),
    infoRef,
    expectation: {
      pageCount: structure.pages.length,
      pagesRef: pagesEntry[1],
      outline: outline.nodes.map((node) => ({ title: node.title, pageIndex: node.pageIndex, depth: node.depth })),
      pageLabels: buildPdfPageLabels(pageInfo.bodyStart),
      info: { title: input.title, author: author.length > 0 ? author : null, creator: input.creator },
      language: input.language,
      rightToLeft,
      ...(singlePage ? { singlePage: true as const } : {}),
      destinationNames: destNames.map((name) => renamed.get(name) as string),
    },
  };
}
