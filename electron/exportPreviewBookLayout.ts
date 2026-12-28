/**
 * PUBLICATION-EXPORT-PV-1d: Book のプレビューで、章ごとの文書を 1 つの Core に並べる形（P-e）の部品（純粋。Electron・DOM に
 * 依存しない）。設計 `docs/export-preview-design-2026-11.md` §15。
 *
 * - 文書の並び（`planBookPreviewParts`）: 扉・目次を出す設定で、全体の準備ができたときは先頭に扉・目次だけの文書（全体の
 *   `preparePublicationPdf` の `frontVariants.frontOnly`）、その後に読めた章の文書（章ごとの準備）。読めない章は並べない。
 * - job のファイルの置き場所（`relocatePreviewFiles`）: 文書ごとにフォルダを分ける（`doc/front/…`・`doc/c3/…`）。章の紙面の
 *   CSS は章ごとに違う（柱の文字列）ので、同じ名前にしない。文書の中の相対の参照（`css/nyoze.css`・`images/…`）は、フォルダを
 *   分けてもそのまま届く。
 * - 章の開始ページ（`planBookStartPages`）: `estimateChapterStartPage`（組み終えた章のページ数があれば使う）。章 k の番号が
 *   正確なのは、章 k より前のすべての章のページ数が分かっているとき（章 1 はいつも正確）。読めない章より後ろは正確にならない
 *   （書き出しは読めない章があると止まる）。
 * - 印刷した目次の番号（`buildFrontTocNumberCss`）: 章だけの並びでは `target-counter` が解決しない（`??`）。扉・目次の文書の
 *   紙面の CSS の後ろに、項目ごとの規則で、分かっている番号に差し替える。番号の分からない項目は「–」。
 */
import { scanXmlStartTags } from "../src/editor-core/export/epubXml";
import { PRINT_CONTENT_SCOPE_CLASS, PRINT_DOCUMENT_PATH } from "../src/editor-core/export/printDocument";
import { estimateChapterStartPage } from "./exportPreviewNombre";
import { PDF_PRINT_DOCUMENT_PREFIX, PDF_PRINT_MAX_START_PAGE, type PdfPrintFiles } from "./pdfPrintWindow";

/** 並べた文書の 1 つ（扉・目次か、章）。章の番号は `books.json` v3 の順（0 から）。 */
export type BookPreviewPart = { kind: "front" } | { kind: "chapter"; index: number };

/** 扉・目次の文書のフォルダ（`doc/front/…`）。 */
export const BOOK_PREVIEW_FRONT_FOLDER = "front";

/** 章の文書のフォルダ（`doc/c1/…`。章の番号 + 1）。 */
export function bookPreviewChapterFolder(index: number): string {
  if (!Number.isInteger(index) || index < 0) throw new Error("exportPreviewBookLayout: invalid chapter index");
  return "c" + String(index + 1);
}

export function bookPreviewPartFolder(part: BookPreviewPart): string {
  return part.kind === "front" ? BOOK_PREVIEW_FRONT_FOLDER : bookPreviewChapterFolder(part.index);
}

/** 文書の `doc/` からの path（`front/book.xhtml`・`c3/book.xhtml`）。 */
export function bookPreviewDocumentPath(part: BookPreviewPart): string {
  return bookPreviewPartFolder(part) + "/" + PRINT_DOCUMENT_PATH;
}

/** 中身の view で使う、文書の URL（ホストのページからの相対。Core の移動の絶対 URL の元）。 */
export function bookPreviewDocumentUrl(part: BookPreviewPart): string {
  return "../" + PDF_PRINT_DOCUMENT_PREFIX + bookPreviewDocumentPath(part);
}

export function sameBookPreviewPart(a: BookPreviewPart, b: BookPreviewPart): boolean {
  return a.kind === "front" ? b.kind === "front" : b.kind === "chapter" && b.index === a.index;
}

/** 準備した文書のファイル（`doc/…`）を、フォルダの下（`doc/<folder>/…`）へ移す。`doc/` の外のファイルがあれば例外。 */
export function relocatePreviewFiles(files: PdfPrintFiles, folder: string): PdfPrintFiles {
  if (!/^[a-z0-9]+$/.test(folder)) throw new Error("exportPreviewBookLayout: invalid folder");
  const next = new Map<string, { bytes: Uint8Array; contentType: string }>();
  for (const [filePath, file] of files) {
    if (!filePath.startsWith(PDF_PRINT_DOCUMENT_PREFIX)) throw new Error("exportPreviewBookLayout: a file outside doc/");
    next.set(PDF_PRINT_DOCUMENT_PREFIX + folder + "/" + filePath.slice(PDF_PRINT_DOCUMENT_PREFIX.length), file);
  }
  return next;
}

/** 文書ごとのファイルを 1 つの job にまとめる（同じ path が 2 度あれば例外）。 */
export function combinePreviewFiles(parts: readonly PdfPrintFiles[]): PdfPrintFiles {
  const combined = new Map<string, { bytes: Uint8Array; contentType: string }>();
  for (const files of parts) {
    for (const [filePath, file] of files) {
      if (combined.has(filePath)) throw new Error("exportPreviewBookLayout: duplicate file path");
      combined.set(filePath, file);
    }
  }
  return combined;
}

/** 紙面の CSS（`doc/<folder>/css/nyoze.css`）の後ろに規則を足したファイルの集まり（ほかのファイルは同じもの）。 */
export function withAppendedFolderStylesheet(files: PdfPrintFiles, folder: string, stylesheetPath: string, css: string): PdfPrintFiles {
  const key = PDF_PRINT_DOCUMENT_PREFIX + folder + "/" + stylesheetPath;
  const original = files.get(key);
  if (!original) throw new Error("exportPreviewBookLayout: the stylesheet is missing");
  const next = new Map(files);
  next.set(key, {
    bytes: Buffer.concat([Buffer.from(original.bytes), Buffer.from("\n" + css + "\n", "utf8")]),
    contentType: original.contentType,
  });
  return next;
}

/** 並べる文書の順（扉・目次があれば先頭。読めない章は並べない）。 */
export function planBookPreviewParts(input: { front: boolean; available: readonly boolean[] }): BookPreviewPart[] {
  const parts: BookPreviewPart[] = input.front ? [{ kind: "front" }] : [];
  input.available.forEach((available, index) => {
    if (available) parts.push({ kind: "chapter", index });
  });
  return parts;
}

export type BookStartPageInput = {
  /** 章ごとの重み（`measureChapterWeight`。読めない章は 0）。 */
  weights: readonly number[];
  /** 章を読めたか。 */
  available: readonly boolean[];
  /** 組み終えた章のページ数（章の番号 → ページ数）。 */
  measuredPages: ReadonlyMap<number, number>;
  /** 版面の字数（1 行の字数 × 1 段の行数 × 段数）。 */
  pageCapacity: number;
  oddPageStart: boolean;
};

export type BookStartPagePlan = {
  /** 章ごとの開始ページ（ノンブルと同じ番号。1 以上）。 */
  starts: number[];
  /** 章ごとに、番号が正確か（章 k より前のすべての章を読めていて、ページ数が分かっている）。 */
  exact: boolean[];
};

/** 章の開始ページと、番号が正確か。 */
export function planBookStartPages(input: BookStartPageInput): BookStartPagePlan {
  const starts: number[] = [];
  const exact: boolean[] = [];
  let allKnown = true;
  input.weights.forEach((_weight, index) => {
    const start = estimateChapterStartPage({
      chapterIndex: index,
      weights: input.weights,
      measuredPages: input.measuredPages,
      pageCapacity: input.pageCapacity,
      oddPageStart: input.oddPageStart,
    });
    starts.push(Math.min(PDF_PRINT_MAX_START_PAGE, Math.max(1, start)));
    exact.push(allKnown);
    const pages = input.measuredPages.get(index);
    if (!input.available[index] || pages === undefined || pages < 1) allKnown = false;
  });
  return { starts, exact };
}

/** 扉・目次の文書の中の、目次の項目のリンク（文書に書かれている `href` と、行き先の章・その章の文書の中の id）。 */
export type FrontTocLink = { href: string; chapterIndex: number; localId: string };

/**
 * 全体の文書の id（`wb-c3-heading-…`）を、章だけの文書の id（`wb-c1-heading-…`）へ移す。章だけの文書は、どれも章 1 として
 * 準備するので、接頭辞の番号だけが違う（見出しの id の残りは、全体と章だけで同じ規則で作る。`assignWebBookHeadingIds`）。
 */
export function mapWholeBookId(id: string): { chapterIndex: number; localId: string } | null {
  const match = /^wb-c([1-9][0-9]{0,5})-(.+)$/.exec(id);
  if (!match) return null;
  return { chapterIndex: Number(match[1]) - 1, localId: "wb-c1-" + match[2] };
}

/** 扉・目次だけの文書（XHTML）から、目次の項目のリンクを集める（`#` で始まる文書の中のリンクだけ）。 */
export function collectFrontTocLinks(frontXhtml: string): FrontTocLink[] {
  const links: FrontTocLink[] = [];
  const seen = new Set<string>();
  for (const tag of scanXmlStartTags(frontXhtml).tags) {
    if (tag.name !== "a") continue;
    const href = tag.attributes.get("href");
    if (href === undefined || !href.startsWith("#") || href.length === 1 || seen.has(href)) continue;
    let id: string;
    try {
      id = decodeURIComponent(href.slice(1));
    } catch {
      continue;
    }
    const mapped = mapWholeBookId(id);
    if (!mapped) continue;
    seen.add(href);
    links.push({ href, ...mapped });
  }
  return links;
}

/** CSS の文字列（`"…"`）。`"`・`\`・制御文字・行の区切りを escape する。 */
export function cssString(value: string): string {
  let out = '"';
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (character === '"' || character === "\\") out += "\\" + character;
    else if (code < 0x20 || code === 0x7f || code === 0x2028 || code === 0x2029) out += "\\" + code.toString(16) + " ";
    else out += character;
  }
  return out + '"';
}

/** 番号の分からない項目に出す字。 */
export const FRONT_TOC_UNKNOWN_NUMBER = "–";

/**
 * 印刷した目次の番号の規則（扉・目次の文書の紙面の CSS の後ろに足す）。項目ごとに、書き出しの目次の番号の規則
 * （`.nyoze-content .nyoze-toc a::after`）より詳細度の高い規則で `content` だけを差し替える（縦書きの縦中横・余白は書き出しのまま）。
 */
export function buildFrontTocNumberCss(
  links: readonly FrontTocLink[],
  numberOf: (link: FrontTocLink) => number | null,
): string {
  const scope = "." + PRINT_CONTENT_SCOPE_CLASS;
  return links.map((link) => {
    const number = numberOf(link);
    const content = number !== null && Number.isSafeInteger(number) && number >= 1 ? String(number) : FRONT_TOC_UNKNOWN_NUMBER;
    return scope + " .nyoze-toc a[href=" + cssString(link.href) + "]::after { content: " + cssString(content) + "; }";
  }).join("\n");
}

// ─── アウトラインと今見ている所（純粋） ─────────────────────────────────────────────────────

/** 準備の目次の項目（`PreparedPublicationPdf.toc`）。 */
export type BookPreviewTocEntry = { level: number; text: string; id: string };

/** 章だけの文書の、章の始まりの印の id（章を 1 つの文書として準備するので、どの章も同じ）。 */
export const BOOK_PREVIEW_CHAPTER_ROOT_ID = "wb-c1-chapter-root";

/** 章だけの文書の目次から、章の見出し（章の始まりの項目を除く）を取る。段は章の中の段（1 から）にする。 */
export function chapterHeadingEntries(toc: readonly BookPreviewTocEntry[]): BookPreviewTocEntry[] {
  return toc
    .filter((entry) => entry.id !== BOOK_PREVIEW_CHAPTER_ROOT_ID)
    .map((entry) => ({ level: Math.max(1, entry.level - 1), text: entry.text, id: entry.id }));
}

/** 1 つの view の計画（view を作るときに決め、作り直すまで変えない）。 */
export type BookPreviewViewPlan = {
  parts: readonly BookPreviewPart[];
  /** 章ごとの開始ページと、番号が正確か（章の番号で引く）。 */
  starts: readonly number[];
  exact: readonly boolean[];
};

export type BookPreviewOutlineInput = {
  chapters: readonly { title: string; available: boolean }[];
  plan: BookPreviewViewPlan;
  /** 章ごとの目次（章だけの準備の `toc`）。 */
  chapterTocs: ReadonlyMap<number, readonly BookPreviewTocEntry[]>;
  /** 章ごとの、組んで分かった見出しのページ（id → 章の文書の中のページの番号。0 から）。 */
  headingPages: ReadonlyMap<number, ReadonlyMap<string, number>>;
};

/** 本全体のアウトライン（窓の UI の左の欄）。番号は、今見せている view に渡した開始ページから出す。 */
export function buildBookPreviewOutline(input: BookPreviewOutlineInput): {
  front: boolean;
  numbersExact: boolean;
  chapters: {
    title: string;
    available: boolean;
    startPage: number | null;
    exact: boolean;
    headings: { level: number; text: string; id: string; page: number | null }[];
  }[];
} {
  const shown = new Set(input.plan.parts.flatMap((part) => (part.kind === "chapter" ? [part.index] : [])));
  const chapters = input.chapters.map((chapter, index) => {
    const inView = chapter.available && shown.has(index);
    const start = inView ? input.plan.starts[index] ?? null : null;
    const pages = input.headingPages.get(index);
    return {
      title: chapter.title,
      available: chapter.available,
      startPage: start,
      exact: inView && input.plan.exact[index] === true,
      headings: inView
        ? chapterHeadingEntries(input.chapterTocs.get(index) ?? []).map((entry) => {
          const pageIndex = pages?.get(entry.id);
          return { ...entry, page: start !== null && pageIndex !== undefined ? start + pageIndex : null };
        })
        : [],
    };
  });
  const front = input.plan.parts.some((part) => part.kind === "front");
  const numbersExact = chapters.length > 0 && chapters.every((chapter) => chapter.available && chapter.exact);
  return { front, numbersExact, chapters };
}

/** 表示中のページ（文書の番号と、文書の中のページの番号）。 */
export type BookPreviewShownRef = { spineIndex: number; pageIndex: number };

/** Book の今見ている所（窓の UI の上の帯の番号・目次の今の章と見出し）。表示中のページが無ければ `null`。 */
export function resolveBookPreviewLocation(input: {
  refs: readonly BookPreviewShownRef[];
  plan: BookPreviewViewPlan;
  chapterTocs: ReadonlyMap<number, readonly BookPreviewTocEntry[]>;
  headingPages: ReadonlyMap<number, ReadonlyMap<string, number>>;
  /** 目次で選んだ文書（表示中なら、見開きでもそれを今見ている所にする）。 */
  preferred?: BookPreviewPart | null;
}): { part: BookPreviewPart; headingId: string | null; numbers: number[]; exact: boolean } | null {
  const refs = input.refs
    .filter((ref) => ref.spineIndex >= 0 && ref.spineIndex < input.plan.parts.length && ref.pageIndex >= 0)
    .slice()
    .sort((a, b) => a.spineIndex - b.spineIndex || a.pageIndex - b.pageIndex);
  if (refs.length === 0) return null;
  // 見開きで 2 つの文書にまたがるときは、目次で選んだ文書が表示中ならそれ、そうでなければ後ろのページの文書（そこから始まる章）を
  // 今見ている所にする。
  const preferred = input.preferred ?? null;
  const preferredRefs = preferred ? refs.filter((ref) => sameBookPreviewPart(input.plan.parts[ref.spineIndex], preferred)) : [];
  const last = preferredRefs.length > 0 ? preferredRefs[preferredRefs.length - 1] : refs[refs.length - 1];
  const part = input.plan.parts[last.spineIndex];
  let headingId: string | null = null;
  if (part.kind === "chapter") {
    const pages = input.headingPages.get(part.index);
    for (const entry of chapterHeadingEntries(input.chapterTocs.get(part.index) ?? [])) {
      const pageIndex = pages?.get(entry.id);
      if (pageIndex !== undefined && pageIndex <= last.pageIndex) headingId = entry.id;
    }
  }
  const numbers: number[] = [];
  let exact = true;
  for (const ref of refs) {
    const shownPart = input.plan.parts[ref.spineIndex];
    if (shownPart.kind !== "chapter") continue;
    numbers.push((input.plan.starts[shownPart.index] ?? 1) + ref.pageIndex);
    if (input.plan.exact[shownPart.index] !== true) exact = false;
  }
  numbers.sort((a, b) => a - b);
  return { part: part.kind === "front" ? { kind: "front" } : { kind: "chapter", index: part.index }, headingId, numbers, exact };
}
