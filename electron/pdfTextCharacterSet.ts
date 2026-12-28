/**
 * PUBLICATION-EXPORT-TOUNICODE1: PDF に字として出得る文字の集合 T（純粋）。
 *
 * 印刷用の窓へ渡すファイル（`prepared.files` の XHTML・CSS）から作る。ToUnicode の後処理（`pdfToUnicodeFix.ts`）は、
 * T にある値を書き換えず、書き換え先を T の中からだけ選ぶ。T を広く取るほど書き換えは減る（安全側）。
 *
 * - XHTML: `<body>` の中の文字（要素の中の text。属性の値・タグの名前・`<head>` は入れない）。文字参照と、XML の 5 つの
 *   実体参照を戻す。
 * - CSS: 文字列（`"…"`・`'…'`）の中の文字（`content` など）。CSS の escape を戻す。
 * - 組版が足す文字: ASCII の数字（ノンブル・目次のページ番号）、番号つきのリストの「.」、リストの記号（`•`・`◦`・`▪`）
 *   と、記号の後の空白。
 */
import type { PdfPrintFiles } from "./pdfPrintWindow";

/** 組版が足す文字（ノンブル・目次のページ番号・リストの記号）。 */
export const PDF_GENERATED_CHARACTERS = "0123456789.•◦▪ ";

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };

function addCodePoints(text: string, into: Set<string>): void {
  for (const char of text) into.add(char);
}

function decodeXmlText(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body[0] === "#") {
      const codePoint = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    }
    return NAMED_ENTITIES[body] ?? match;
  });
}

/** XHTML の `<body>` の中の text を集める（タグの中の引用符の中の `>` を飛ばす）。 */
export function collectXhtmlTextCharacters(xhtml: string, into: Set<string>): void {
  const source = xhtml.replace(/<!--[\s\S]*?-->/g, "");
  const bodyStart = source.search(/<body[\s>]/);
  const bodyEnd = source.lastIndexOf("</body>");
  const body = bodyStart === -1 ? source : source.slice(source.indexOf(">", bodyStart) + 1, bodyEnd === -1 ? undefined : bodyEnd);
  let index = 0;
  let text = "";
  let skipUntil: string | null = null;
  while (index < body.length) {
    const open = body.indexOf("<", index);
    const segmentEnd = open === -1 ? body.length : open;
    if (skipUntil === null) text += body.slice(index, segmentEnd);
    if (open === -1) break;
    // タグの終わり（属性の値の中の `>` は飛ばす）。
    let cursor = open + 1;
    let quote: string | null = null;
    while (cursor < body.length) {
      const char = body[cursor];
      if (quote !== null) {
        if (char === quote) quote = null;
      } else if (char === "\"" || char === "'") {
        quote = char;
      } else if (char === ">") {
        break;
      }
      cursor += 1;
    }
    const tag = body.slice(open + 1, cursor);
    const name = /^\/?([A-Za-z][\w:-]*)/.exec(tag)?.[1]?.toLowerCase() ?? "";
    if (skipUntil !== null) {
      if (tag.startsWith("/") && name === skipUntil) skipUntil = null;
    } else if (!tag.startsWith("/") && !tag.endsWith("/") && (name === "script" || name === "style")) {
      skipUntil = name;
    }
    index = cursor + 1;
  }
  addCodePoints(decodeXmlText(text), into);
}

/** CSS の文字列の中の文字を集める（注釈は飛ばす。escape を戻す）。 */
export function collectCssStringCharacters(css: string, into: Set<string>): void {
  let index = 0;
  while (index < css.length) {
    const char = css[index];
    if (char === "/" && css[index + 1] === "*") {
      const end = css.indexOf("*/", index + 2);
      index = end === -1 ? css.length : end + 2;
      continue;
    }
    if (char !== "\"" && char !== "'") {
      index += 1;
      continue;
    }
    const quote = char;
    let value = "";
    index += 1;
    while (index < css.length && css[index] !== quote && css[index] !== "\n") {
      if (css[index] !== "\\") {
        value += css[index];
        index += 1;
        continue;
      }
      const hex = /^[0-9a-fA-F]{1,6}/.exec(css.slice(index + 1, index + 7));
      if (hex) {
        const codePoint = parseInt(hex[0], 16);
        if (codePoint > 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)) value += String.fromCodePoint(codePoint);
        index += 1 + hex[0].length;
        if (css[index] === " " || css[index] === "\t" || css[index] === "\n") index += 1;
      } else if (css[index + 1] === "\n") {
        index += 2;
      } else if (index + 1 < css.length) {
        value += css[index + 1];
        index += 2;
      } else {
        index += 1;
      }
    }
    index += 1;
    addCodePoints(value, into);
  }
}

/** 印刷用の窓へ渡すファイルから、PDF に字として出得る文字の集合 T を作る。 */
export function buildPdfTextCharacterSet(files: PdfPrintFiles): Set<string> {
  const characters = new Set<string>();
  const decoder = new TextDecoder("utf-8");
  for (const [filePath, file] of files) {
    if (/\.x?html$/i.test(filePath)) collectXhtmlTextCharacters(decoder.decode(file.bytes), characters);
    else if (/\.css$/i.test(filePath)) collectCssStringCharacters(decoder.decode(file.bytes), characters);
  }
  addCodePoints(PDF_GENERATED_CHARACTERS, characters);
  return characters;
}
