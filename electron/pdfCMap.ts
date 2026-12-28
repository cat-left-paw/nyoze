/**
 * PUBLICATION-EXPORT-S5a・TOUNICODE1: PDF の ToUnicode の CMap を読む（純粋。`pdf-lib` を使わない）。
 *
 * 調べ方はスパイクの `analyze.mjs` の `parseToUnicodeCMap` と同じ。書体の検査（`pdfPostprocess.ts`）と、ToUnicode の
 * 書き換えの判定（`pdfToUnicodeFix.ts`）が使う。
 */
function hexToString(hex: string): string {
  const units: number[] = [];
  for (let index = 0; index + 4 <= hex.length; index += 4) units.push(parseInt(hex.slice(index, index + 4), 16));
  return String.fromCharCode(...units);
}

/** `bfrange` の 1 つの範囲で読む字の数の上限（壊れた CMap で長く回らない）。 */
const BFRANGE_LIMIT = 0xffff;

/** ToUnicode の CMap（`bfchar` と `bfrange`）を「文字コード → 文字列」の表にする。 */
export function parseToUnicodeCMap(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const [, body] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    const tokens = [...body.matchAll(/<([0-9A-Fa-f]*)>/g)].map((match) => match[1]);
    for (let index = 0; index + 1 < tokens.length; index += 2) {
      map.set(tokens[index].toUpperCase(), hexToString(tokens[index + 1]));
    }
  }
  for (const [, body] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const entries = body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g);
    for (const [, lowHex, highHex, base, array] of entries) {
      const low = parseInt(lowHex, 16);
      const high = Math.min(parseInt(highHex, 16), low + BFRANGE_LIMIT);
      const code = (value: number): string => value.toString(16).toUpperCase().padStart(lowHex.length, "0");
      const targets = array ? [...array.matchAll(/<([0-9A-Fa-f]*)>/g)].map((item) => item[1]) : null;
      for (let value = low; value <= high; value += 1) {
        if (targets) {
          if (targets[value - low] !== undefined) map.set(code(value), hexToString(targets[value - low]));
          continue;
        }
        const units = hexToString(base).split("").map((unit) => unit.charCodeAt(0));
        if (units.length === 0) continue;
        units[units.length - 1] += value - low;
        map.set(code(value), String.fromCharCode(...units));
      }
    }
  }
  return map;
}
