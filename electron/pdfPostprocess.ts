/**
 * PUBLICATION-EXPORT-S5a: 書き出した後の PDF の書体の検査（設計 §15 の第 5 版・第 21 版）。
 *
 * PDF を読み、次を**情報として**返す（警告にしない。表示は S5b の結果の詳細）。
 * - Type3 のフォントの数。
 * - ToUnicode で、康熙部首（U+2F00〜U+2FDF）・CJK 部首補助（U+2E80〜U+2EFF）・CJK 互換漢字へ対応づけた字の一覧
 *   （コピー・検索で別の文字になる字。調べ方はスパイクの `analyze.mjs` の `parseToUnicodeCMap`・`scanToUnicode` と同じ）。
 * - PDF の中のフォントの名前と種類の一覧。利用者が選んだ書体の並びに無い名前のフォントは「指定の書体に無い字が、
 *   別の書体で出た」可能性として印を付ける。名前を読めないフォントは「判別できない」。
 * - 使わなかった書体の名前（制御文字を含む、などで並びに入れなかった名前）。
 *
 * 検査に失敗しても、PDF は失敗にしない（`{ kind: 'unavailable' }` を返す）。PDF の bytes は変えない。
 *
 * **`pdf-lib` を import するのは、このファイルだけ**（S6 の後処理も、このファイルに足す。不具合に当たったら
 * `@cantoo/pdf-lib` へ差し替えられるように。`tests/publication-export-s5a-postprocess.test.ts` が固定する）。
 */
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFString,
  decodePDFRawStream,
  type PDFObject,
} from "pdf-lib";
import { parseToUnicodeCMap } from "./pdfCMap";
import type {
  PdfDestReference,
  PdfNavigationExpectation,
  PdfNavigationStructure,
  PdfObjectRef,
  PdfRawEntries,
} from "./pdfNavigation";
import type { PdfCopyTextSummary, PdfToUnicodeStream } from "./pdfToUnicodeFix";

/** ToUnicode の CMap を読む（`pdfCMap.ts`。`pdf-lib` を使わない。今までの import 先のため、ここからも出す）。 */
export { parseToUnicodeCMap };

/** コピー・検索で、常用の漢字の代わりに出ると困る文字の範囲。 */
const SUSPICIOUS_RANGES = [
  ["kangxi-radical", 0x2f00, 0x2fdf],
  ["cjk-radical-supplement", 0x2e80, 0x2eff],
  ["cjk-compatibility", 0xf900, 0xfaff],
  ["cjk-compatibility-supplement", 0x2f800, 0x2fa1f],
] as const;

export type PdfSuspiciousCharacterKind = (typeof SUSPICIOUS_RANGES)[number][0];

function classifyCodePoint(codePoint: number): PdfSuspiciousCharacterKind | null {
  for (const [kind, low, high] of SUSPICIOUS_RANGES) if (codePoint >= low && codePoint <= high) return kind;
  return null;
}

export type PdfSuspiciousMapping = {
  /** ToUnicode に出ている字（部首・互換漢字）。 */
  char: string;
  /** `U+2F08` の形。 */
  label: string;
  kind: PdfSuspiciousCharacterKind;
  /** NFKC で正規化した字（多くは、本文で使われたと見られる統合漢字）。 */
  normalized: string;
  /** その字を対応づけているフォントの数。 */
  fontCount: number;
};

export type PdfFontSubtype = "Type3" | "CIDFontType2" | "CIDFontType0" | "TrueType" | "Type1" | "other";

/**
 * 利用者が選んだ書体の並びにある名前か。
 * - `'expected'`: 並びの中の名前と一致した。
 * - `'different'`: 名前は読めたが、並びの中に無い（指定の書体に無い字が、別の書体で出た可能性）。
 * - `'unknown'`: 名前を読めない（判別できない）。
 */
export type PdfFontMatch = "expected" | "different" | "unknown";

export type PdfFontEntry = {
  /** PostScript の名前（subset の接頭辞 `ABCDEF+` を除いたもの）。読めなければ `null`。 */
  name: string | null;
  /** 書体の family の名前（FontDescriptor の `/FontFamily`）。無ければ `null`。 */
  family: string | null;
  subtype: PdfFontSubtype;
  /** 書体のファイルが埋め込まれているか（Type3 は字形の手続きを持つので `false`）。 */
  embedded: boolean;
  /** 同じ名前・種類のフォントの辞書の数（subset ごとに分かれる）。 */
  count: number;
  match: PdfFontMatch;
};

export type PdfFontExpectation = {
  /** 利用者が選んだ書体の並びの中の、family の名前（総称 `serif` などを除く）。 */
  expectedFamilies: readonly string[];
  /** 使わなかった書体の名前（表示できる形）。 */
  unusedFontNames: readonly string[];
};

export type PdfFontReport =
  | {
      kind: "inspected";
      /** Type3 のフォントの辞書の数。 */
      type3FontCount: number;
      fonts: readonly PdfFontEntry[];
      /** ToUnicode が部首・互換漢字へ対応づけた字（書き出した PDF の ToUnicode。後処理の後）。 */
      suspiciousMappings: readonly PdfSuspiciousMapping[];
      unusedFontNames: readonly string[];
      /**
       * TOUNICODE1: コピー・検索の文字を直した字の数と、直した後に残った字（PDF に字として出得る文字の集合に無い値）。
       * 書き出しの段（`renderPublicationPdf`）が足す。書体の検査だけ（`inspectPdfFonts`）では無い。
       */
      copyText?: PdfCopyTextSummary;
    }
  /** 検査できなかった（PDF を読めない、など）。PDF は失敗にしない。 */
  | { kind: "unavailable"; unusedFontNames: readonly string[] };

const name = (value: string): PDFName => PDFName.of(value);

function nameText(value: PDFObject | undefined): string | null {
  return value instanceof PDFName ? value.decodeText() : null;
}

function stringText(value: PDFObject | undefined): string | null {
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : null;
}

/** subset の接頭辞（`ABCDEF+`）を除く。 */
function stripSubsetTag(value: string): string {
  return value.replace(/^[A-Z]{6}\+/, "");
}

/** 名前を比べる形にする（小文字にして、英数字以外を除く）。 */
function normalizeFontName(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * フォントの名前が、利用者が選んだ書体の並びにあるか。
 * family の名前（Type3 などで読める）は、並びの名前と同じか。PostScript の名前（`YuMincho-Regular` など）は、
 * 太さなどの接尾辞（最初の `-` の後ろ）を除いて、並びの名前（空白を除く）と同じか。
 */
export function matchPdfFontName(
  font: Pick<PdfFontEntry, "name" | "family">,
  expectedFamilies: readonly string[],
): PdfFontMatch {
  const expected = new Set(expectedFamilies.map(normalizeFontName).filter((value) => value.length > 0));
  if (font.family !== null) return expected.has(normalizeFontName(font.family)) ? "expected" : "different";
  if (font.name === null) return "unknown";
  const base = font.name.split("-")[0];
  return expected.has(normalizeFontName(base)) || expected.has(normalizeFontName(font.name)) ? "expected" : "different";
}

function toSubtype(value: string | null): PdfFontSubtype {
  return value === "Type3" || value === "CIDFontType2" || value === "CIDFontType0" || value === "TrueType" || value === "Type1"
    ? value
    : "other";
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** 何個のフォントごとに event loop へ譲るか（main を長く塞がない。設計 §5.11）。 */
const FONTS_PER_TICK = 8;

/** ToUnicode の値から、部首・互換漢字へ対応づけた字を数える（字ごとに、その字を持つ対応の数）。 */
export function summarizeSuspiciousMappings(maps: readonly ReadonlyMap<string, string>[]): PdfSuspiciousMapping[] {
  const suspicious = new Map<string, number>();
  for (const map of maps) {
    const found = new Set<string>();
    for (const value of map.values()) {
      for (const char of value) {
        if (classifyCodePoint(char.codePointAt(0) as number) !== null) found.add(char);
      }
    }
    for (const char of found) suspicious.set(char, (suspicious.get(char) ?? 0) + 1);
  }
  return [...suspicious.keys()].sort().map((char): PdfSuspiciousMapping => {
    const codePoint = char.codePointAt(0) as number;
    return {
      char,
      label: "U+" + codePoint.toString(16).toUpperCase().padStart(4, "0"),
      kind: classifyCodePoint(codePoint) as PdfSuspiciousCharacterKind,
      normalized: char.normalize("NFKC"),
      fontCount: suspicious.get(char) as number,
    };
  });
}

/** 書体の検査の結果と、ToUnicode の stream（TOUNICODE1 の後処理が使う。間接 object の stream だけ）。 */
export type PdfFontInspection = { report: PdfFontReport; streams: readonly PdfToUnicodeStream[] };

async function inspect(bytes: Uint8Array, expectation: PdfFontExpectation): Promise<PdfFontInspection> {
  // 読むだけ。`updateMetadata: false` で、PDF の情報を書き換えない（保存もしない）。
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const context = document.context;
  const lookupDict = (value: PDFObject | undefined): PDFDict | null => {
    const resolved = value ? context.lookup(value) : undefined;
    return resolved instanceof PDFDict ? resolved : null;
  };

  const entries = new Map<string, PdfFontEntry>();
  const maps: Map<string, string>[] = [];
  const streams: PdfToUnicodeStream[] = [];
  const seenStreams = new Set<string>();
  let type3FontCount = 0;
  let scanned = 0;
  for (const [, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict) || nameText(object.get(name("Type"))) !== "Font") continue;
    const rawSubtype = nameText(object.get(name("Subtype")));
    // Type0 の子（CIDFont）は、親の Type0 から読む（二重に数えない）。
    if (rawSubtype === "CIDFontType0" || rawSubtype === "CIDFontType2") continue;

    let fontDict = object;
    let subtype = toSubtype(rawSubtype);
    if (rawSubtype === "Type0") {
      const descendants = object.get(name("DescendantFonts"));
      const array = descendants ? context.lookup(descendants) : undefined;
      const descendant = array instanceof PDFArray && array.size() > 0 ? lookupDict(array.get(0)) : null;
      if (descendant) {
        fontDict = descendant;
        subtype = toSubtype(nameText(descendant.get(name("Subtype"))));
      }
    }
    if (subtype === "Type3") type3FontCount += 1;

    const descriptor = lookupDict(fontDict.get(name("FontDescriptor")));
    const rawName = nameText(fontDict.get(name("BaseFont"))) ?? nameText(object.get(name("BaseFont"))) ??
      (descriptor ? nameText(descriptor.get(name("FontName"))) : null);
    const fontName = rawName === null ? null : stripSubsetTag(rawName);
    const family = descriptor ? stringText(descriptor.get(name("FontFamily"))) : null;
    const embedded = descriptor !== null &&
      ["FontFile", "FontFile2", "FontFile3"].some((key) => descriptor.has(name(key)));
    const key = [subtype, fontName ?? "", family ?? ""].join("\u0000");
    const existing = entries.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      const entry: PdfFontEntry = { name: fontName, family, subtype, embedded, count: 1, match: "unknown" };
      entry.match = matchPdfFontName(entry, expectation.expectedFamilies);
      entries.set(key, entry);
    }

    // ToUnicode は、親（Type0・Type3・TrueType）の辞書にある。
    const toUnicode = object.get(name("ToUnicode"));
    const stream = toUnicode ? context.lookup(toUnicode) : undefined;
    if (stream instanceof PDFRawStream) {
      const text = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
      maps.push(parseToUnicodeCMap(text));
      // 書き換えられるのは、間接 object の stream だけ（同じ番号で定義し直す）。同じ stream は 1 回。
      if (toUnicode instanceof PDFRef) {
        const id = toUnicode.objectNumber + " " + toUnicode.generationNumber;
        if (!seenStreams.has(id)) {
          seenStreams.add(id);
          streams.push({ objectNumber: toUnicode.objectNumber, generation: toUnicode.generationNumber, name: fontName, family, text });
        }
      }
    }

    scanned += 1;
    if (scanned % FONTS_PER_TICK === 0) await yieldToEventLoop();
  }

  const suspiciousMappings = summarizeSuspiciousMappings(maps);
  const fonts = [...entries.values()].sort((left, right) =>
    (left.name ?? "").localeCompare(right.name ?? "") || left.subtype.localeCompare(right.subtype));
  return {
    report: {
      kind: "inspected",
      type3FontCount,
      fonts,
      suspiciousMappings,
      unusedFontNames: [...expectation.unusedFontNames],
    },
    streams,
  };
}

/** PDF の書体を検査する。例外は投げない（検査できなければ `unavailable`）。 */
export async function inspectPdfFonts(bytes: Uint8Array, expectation: PdfFontExpectation): Promise<PdfFontReport> {
  return (await inspectPdfFontsWithStreams(bytes, expectation)).report;
}

/** PDF の書体を検査し、ToUnicode の stream も返す。例外は投げない（検査できなければ `unavailable` と空の stream）。 */
export async function inspectPdfFontsWithStreams(bytes: Uint8Array, expectation: PdfFontExpectation): Promise<PdfFontInspection> {
  try {
    return await inspect(bytes, expectation);
  } catch (error) {
    console.warn("[Nyoze] PDF font inspection failed:", error instanceof Error ? error.message : String(error));
    return { report: { kind: "unavailable", unusedFontNames: [...expectation.unusedFontNames] }, streams: [] };
  }
}

/**
 * TOUNICODE1: 後ろへ追記した PDF を読み直し、書き換えた ToUnicode の stream の対応が期待どおりかを確かめる（読めない・
 * 違う、は `false`）。全体の保存はしない（読むだけ）。
 */
export async function verifyPdfToUnicodeStreams(
  bytes: Uint8Array,
  expected: readonly { objectNumber: number; generation: number; map: ReadonlyMap<string, string> }[],
): Promise<boolean> {
  try {
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    for (const stream of expected) {
      const object = document.context.lookup(PDFRef.of(stream.objectNumber, stream.generation));
      if (!(object instanceof PDFRawStream)) return false;
      const map = parseToUnicodeCMap(Buffer.from(decodePDFRawStream(object).decode()).toString("latin1"));
      if (map.size !== stream.map.size) return false;
      for (const [code, value] of stream.map) if (map.get(code) !== value) return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ─── S6b: しおり・文書の情報・ページ番号の表示・右綴じ・行き先の名前（読むだけ）────────────────────

/** 辞書の項目（名前の byte の並び → 値の PDF の書き方）。値の書き方は `pdf-lib` の `toString()`（読んだ値をそのまま書く）。 */
function rawEntries(dict: PDFDict): PdfRawEntries {
  return dict.entries().map(([key, value]) => [key.decodeText(), value.toString()] as const);
}

function refOf(value: PDFObject | undefined): PdfObjectRef | null {
  return value instanceof PDFRef ? { objectNumber: value.objectNumber, generation: value.generationNumber } : null;
}

function destReference(value: PDFObject | undefined): PdfDestReference | null {
  if (value instanceof PDFName) return { kind: "name", value: value.decodeText() };
  if (value instanceof PDFString || value instanceof PDFHexString) return { kind: "string", value: stringBytes(value) };
  return null;
}

/** 文字列の byte の並び（latin1 の文字列）。 */
function stringBytes(value: PDFString | PDFHexString): string {
  return String.fromCharCode(...value.asBytes());
}

/**
 * S6b: 追記の元になる PDF の構造を読む（Catalog・Info・`/ViewerPreferences`・`/Dests`・名前の木の `/Dests`・リンクの注釈・
 * ページ）。読むだけで、保存しない。
 */
export async function readPdfNavigationStructure(bytes: Uint8Array): Promise<PdfNavigationStructure> {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const context = document.context;
  const lookupDict = (value: PDFObject | undefined): PDFDict | null => {
    const resolved = value ? context.lookup(value) : undefined;
    return resolved instanceof PDFDict ? resolved : null;
  };
  const rootRef = context.trailerInfo.Root;
  const catalog = lookupDict(rootRef);
  if (!(rootRef instanceof PDFRef) || !catalog) throw new Error("the PDF has no catalog object");
  const infoRef = context.trailerInfo.Info;
  const info = infoRef instanceof PDFRef ? lookupDict(infoRef) : null;

  const viewerPreferencesValue = catalog.get(name("ViewerPreferences"));
  const viewerPreferences = lookupDict(viewerPreferencesValue);

  const destsValue = catalog.get(name("Dests"));
  const destsDict = lookupDict(destsValue);
  const dests = destsDict
    ? { ref: refOf(destsValue), entries: destsDict.entries().map(([key, value]) => ({ name: key.decodeText(), raw: value.toString() })) }
    : null;

  let nameTree: PdfNavigationStructure["nameTree"] = null;
  const namesValue = catalog.get(name("Names"));
  const namesDict = lookupDict(namesValue);
  const treeValue = namesDict?.get(name("Dests"));
  if (namesDict && treeValue) {
    const entries: { name: string; raw: string }[] = [];
    const visit = (node: PDFDict | null, depth: number): void => {
      if (!node || depth > 32) throw new Error("the destination name tree is broken");
      const pairs = node.get(name("Names"));
      const array = pairs ? context.lookup(pairs) : undefined;
      if (array instanceof PDFArray) {
        for (let index = 0; index + 1 < array.size(); index += 2) {
          const key = array.get(index);
          if (!(key instanceof PDFString || key instanceof PDFHexString)) throw new Error("the destination name tree has a non-string key");
          entries.push({ name: stringBytes(key), raw: array.get(index + 1).toString() });
        }
      }
      const kids = node.get(name("Kids"));
      const kidsArray = kids ? context.lookup(kids) : undefined;
      if (kidsArray instanceof PDFArray) for (let index = 0; index < kidsArray.size(); index += 1) visit(lookupDict(kidsArray.get(index)), depth + 1);
    };
    visit(lookupDict(treeValue), 0);
    nameTree = { names: { ref: refOf(namesValue), entries: rawEntries(namesDict) }, root: refOf(treeValue), entries };
  }

  const pages = document.getPages().map((page) => {
    const box = page.getMediaBox();
    return { objectNumber: page.ref.objectNumber, generation: page.ref.generationNumber, top: box.y + box.height };
  });

  const links: PdfNavigationStructure["links"][number][] = [];
  for (const page of document.getPages()) {
    const annots = page.node.get(name("Annots"));
    const array = annots ? context.lookup(annots) : undefined;
    if (!(array instanceof PDFArray)) continue;
    for (let index = 0; index < array.size(); index += 1) {
      const value = array.get(index);
      const annotation = lookupDict(value);
      if (!annotation || nameText(annotation.get(name("Subtype"))) !== "Link") continue;
      const actionValue = annotation.get(name("A"));
      const action = lookupDict(actionValue);
      const actionDest = action && nameText(action.get(name("S"))) === "GoTo" ? destReference(action.get(name("D"))) : null;
      links.push({
        ref: refOf(value),
        entries: rawEntries(annotation),
        dest: destReference(annotation.get(name("Dest"))),
        action: action && actionDest ? { ref: refOf(actionValue), entries: rawEntries(action), dest: actionDest } : null,
      });
    }
  }

  return {
    pages,
    catalog: { objectNumber: rootRef.objectNumber, generation: rootRef.generationNumber, entries: rawEntries(catalog) },
    info: info && infoRef instanceof PDFRef
      ? { objectNumber: infoRef.objectNumber, generation: infoRef.generationNumber, entries: rawEntries(info) }
      : null,
    viewerPreferences: viewerPreferences ? { ref: refOf(viewerPreferencesValue), entries: rawEntries(viewerPreferences) } : null,
    dests,
    nameTree,
    links,
  };
}

function textOf(value: PDFObject | undefined): string | null {
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : null;
}

/**
 * S6b: 追記した PDF を読み直し、付けた項目が期待どおりかを確かめる（しおり・ページ番号の表示・Info・言語・右綴じ・
 * 行き先の名前とリンク。ページの数と `/Pages` が変わっていないこと）。読めない・違う、は `false`。
 */
export async function verifyPdfNavigation(bytes: Uint8Array, expected: PdfNavigationExpectation): Promise<boolean> {
  try {
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    const context = document.context;
    const lookupDict = (value: PDFObject | undefined): PDFDict | null => {
      const resolved = value ? context.lookup(value) : undefined;
      return resolved instanceof PDFDict ? resolved : null;
    };
    const catalog = lookupDict(context.trailerInfo.Root);
    if (!catalog || document.getPageCount() !== expected.pageCount) return false;
    if (catalog.get(name("Pages"))?.toString() !== expected.pagesRef) return false;
    const pageIndex = new Map(document.getPages().map((page, index) => [page.ref.toString(), index]));

    // しおり（前から順に、題・ページ・深さ）。
    const outline: { title: string; pageIndex: number; depth: number }[] = [];
    const root = lookupDict(catalog.get(name("Outlines")));
    const walk = (first: PDFObject | undefined, depth: number): boolean => {
      let current = first;
      let guard = 0;
      while (current) {
        const item = lookupDict(current);
        if (!item || guard++ > 100_000) return false;
        const dest = item.get(name("Dest"));
        const array = dest ? context.lookup(dest) : undefined;
        const target = array instanceof PDFArray ? pageIndex.get(array.get(0).toString()) : undefined;
        const title = textOf(item.get(name("Title")));
        if (target === undefined || title === null) return false;
        outline.push({ title, pageIndex: target, depth });
        if (item.get(name("First")) && !walk(item.get(name("First")), depth + 1)) return false;
        current = item.get(name("Next"));
      }
      return true;
    };
    if (root && !walk(root.get(name("First")), 1)) return false;
    if (JSON.stringify(outline) !== JSON.stringify(expected.outline)) return false;

    // ページ番号の表示。
    const labels = lookupDict(catalog.get(name("PageLabels")));
    const numsValue = labels?.get(name("Nums"));
    const nums = numsValue ? context.lookup(numsValue) : undefined;
    if (!(nums instanceof PDFArray)) return false;
    const pairs: [number, string][] = [];
    for (let index = 0; index + 1 < nums.size(); index += 2) {
      const style = lookupDict(nums.get(index + 1));
      pairs.push([Number(nums.get(index).toString()), style ? nameText(style.get(name("S"))) ?? "" : ""]);
    }
    if (JSON.stringify(pairs) !== JSON.stringify(expected.pageLabels)) return false;

    // Info・言語・右綴じ。
    const info = lookupDict(context.trailerInfo.Info);
    if (!info || textOf(info.get(name("Title"))) !== expected.info.title || textOf(info.get(name("Creator"))) !== expected.info.creator) return false;
    if (textOf(info.get(name("Author"))) !== expected.info.author) return false;
    if (textOf(catalog.get(name("Lang"))) !== expected.language) return false;
    const preferences = lookupDict(catalog.get(name("ViewerPreferences")));
    const direction = preferences ? nameText(preferences.get(name("Direction"))) : null;
    const layout = nameText(catalog.get(name("PageLayout")));
    if (expected.singlePage) {
      // PV-2b-1: 原稿の形は 1 ページずつの表示で、右綴じを書かない。
      if (layout !== "SinglePage" || direction === "R2L") return false;
    } else if (layout !== "TwoPageRight" || (expected.rightToLeft ? direction !== "R2L" : direction === "R2L")) {
      // SPREAD-LTR1: 本の形は書字方向に依らず見開き（奇数ページを右）。右綴じは縦書きだけ。
      return false;
    }

    // 行き先の名前とリンク: 印刷用の窓の URL が無く、リンクの名前はどれも行き先の名前にある。
    const names = new Set<string>();
    const dests = lookupDict(catalog.get(name("Dests")));
    if (dests) for (const [key] of dests.entries()) names.add(key.decodeText());
    const treeRoot = lookupDict(lookupDict(catalog.get(name("Names")))?.get(name("Dests")));
    if (treeRoot) {
      const visit = (node: PDFDict | null, depth: number): void => {
        if (!node || depth > 32) return;
        const pairsValue = node.get(name("Names"));
        const array = pairsValue ? context.lookup(pairsValue) : undefined;
        if (array instanceof PDFArray) {
          for (let index = 0; index + 1 < array.size(); index += 2) {
            const key = array.get(index);
            if (key instanceof PDFString || key instanceof PDFHexString) names.add(stringBytes(key));
          }
        }
        const kids = node.get(name("Kids"));
        const kidsArray = kids ? context.lookup(kids) : undefined;
        if (kidsArray instanceof PDFArray) for (let index = 0; index < kidsArray.size(); index += 1) visit(lookupDict(kidsArray.get(index)), depth + 1);
      };
      visit(treeRoot, 0);
    }
    if ([...names].sort().join("\u0000") !== [...expected.destinationNames].sort().join("\u0000")) return false;
    if ([...names].some((value) => /nyoze-print/i.test(value))) return false;
    for (const page of document.getPages()) {
      const annots = page.node.get(name("Annots"));
      const array = annots ? context.lookup(annots) : undefined;
      if (!(array instanceof PDFArray)) continue;
      for (let index = 0; index < array.size(); index += 1) {
        const annotation = lookupDict(array.get(index));
        if (!annotation || nameText(annotation.get(name("Subtype"))) !== "Link") continue;
        const action = lookupDict(annotation.get(name("A")));
        for (const dest of [destReference(annotation.get(name("Dest"))), action ? destReference(action.get(name("D"))) : null]) {
          if (dest && (!names.has(dest.value) || /nyoze-print/i.test(dest.value))) return false;
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}
