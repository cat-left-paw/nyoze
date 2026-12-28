/**
 * PUBLICATION-EXPORT-TOUNICODE1: PDF の ToUnicode を、原稿の文字に合わせて書き換える後処理の判定（純粋な部分）。
 *
 * PC の書体で書き出した PDF では、Chromium が ToUnicode を書体の cmap から逆に引いて作る。1 つの字形を複数の code point
 * が共有すると、いちばん小さい code point を書くので、コピー・検索・読み上げで原稿と違う字になる（部首: 見 → ⾒、縦書きの
 * 約物: 「 → ﹁、空白: U+0020 → U+0001 など）。部首の字を NFKC や表で戻すと誤る（⼾ → 戶。原稿は 戸）ので、表は使わない。
 *
 * 規則（設計 §15・TOUNICODE1 の依頼文 §2）:
 * - 文字の集合 T（`pdfTextCharacterSet.ts`）は、PDF に字として出得る文字。**T にある値は書き換えない。**
 * - 書き換えの対象: ToUnicode の値のうち、1 字（1 つの code point）で T に無いもの。2 字以上の値は対象にしない。
 * - 候補（T の中から探す）。**候補がちょうど 1 つのときだけ書き換える。**
 *   1. 字形が同じ字: 印刷用の窓の canvas で、その PDF の書体を使い、U と T の字の幅と外枠が同じものを選び、残ったものを
 *      画素まで比べる（`buildPdfGlyphProbeScript`）。書体を解決できない PDF の書体では使わない。
 *   2. 縦書き用の字（U+FE10〜U+FE1F、U+FE30〜U+FE4F）: NFKC が U の NFKC と同じになる T の字のうち、全角のもの（East Asian
 *      Width が W か F）。
 *   3. 制御文字（U+0001〜U+001F）: 空白の字形と見なし、T に U+0020 があれば U+0020。
 * - 判定なし（窓の段の時間切れ・失敗）のときは、何も書き換えない。
 */
import { escapeCssString } from "../src/editor-core/export/printFonts";
import type { PdfFontProbeJudgment } from "./pdfFontProbe";
import { parseToUnicodeCMap } from "./pdfCMap";

/** PDF の中の ToUnicode の stream（`pdfPostprocess.ts` が読む）。 */
export type PdfToUnicodeStream = {
  objectNumber: number;
  generation: number;
  /** その ToUnicode を持つ書体の PostScript の名前と family の名前（書体の検査と同じ読み方）。 */
  name: string | null;
  family: string | null;
  /** 展開した CMap の文字列（latin1）。 */
  text: string;
};

// ─── 文字の分類 ──────────────────────────────────────────────────────────────────────────

/** 縦書き用の字（U+FE10〜U+FE1F、U+FE30〜U+FE4F）。 */
export function isVerticalPresentationForm(codePoint: number): boolean {
  return (codePoint >= 0xfe10 && codePoint <= 0xfe1f) || (codePoint >= 0xfe30 && codePoint <= 0xfe4f);
}

/** 制御文字（U+0001〜U+001F）。 */
export function isPdfControlCharacter(codePoint: number): boolean {
  return codePoint >= 0x01 && codePoint <= 0x1f;
}

/** East Asian Width が W（広い）か F（全角）の範囲（縦書き用の字の候補を選ぶのに要る範囲）。 */
const WIDE_OR_FULLWIDTH_RANGES: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f], [0x2329, 0x232a], [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff],
  [0xa000, 0xa4cf], [0xa960, 0xa97f], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe10, 0xfe19], [0xfe30, 0xfe6f],
  [0xff01, 0xff60], [0xffe0, 0xffe6], [0x1f300, 0x1f64f], [0x1f900, 0x1f9ff], [0x20000, 0x2fffd], [0x30000, 0x3fffd],
];

export function isEastAsianWideOrFullwidth(codePoint: number): boolean {
  return WIDE_OR_FULLWIDTH_RANGES.some(([low, high]) => codePoint >= low && codePoint <= high);
}

/** 1 つの code point だけの文字列なら、その code point。 */
function singleCodePoint(value: string): number | null {
  const codePoint = value.codePointAt(0);
  if (codePoint === undefined) return null;
  return value.length === (codePoint > 0xffff ? 2 : 1) ? codePoint : null;
}

/** 書体の識別（PostScript の名前と family の名前）。 */
export function pdfFontKey(font: { name: string | null; family: string | null }): string {
  return JSON.stringify([font.name, font.family]);
}

// ─── 対象 ──────────────────────────────────────────────────────────────────────────────

/** 書き換えの対象か: 1 字で、T に無い。 */
export function isToUnicodeTarget(value: string, characters: ReadonlySet<string>): boolean {
  return singleCodePoint(value) !== null && !characters.has(value);
}

/** 字形を比べる対象か（縦書き用の字・制御文字は、canvas では比べない）。 */
function needsGlyphComparison(value: string): boolean {
  const codePoint = singleCodePoint(value);
  return codePoint !== null && !isVerticalPresentationForm(codePoint) && !isPdfControlCharacter(codePoint);
}

/** 書体ごとの、字形を比べる対象の値（重複なし。書体は最初に現れた順）。 */
export type PdfGlyphTargets = readonly { name: string | null; family: string | null; values: readonly string[] }[];

export function selectGlyphTargets(streams: readonly PdfToUnicodeStream[], characters: ReadonlySet<string>): PdfGlyphTargets {
  const byFont = new Map<string, { name: string | null; family: string | null; values: string[] }>();
  for (const stream of streams) {
    const key = pdfFontKey(stream);
    let entry = byFont.get(key);
    for (const value of parseToUnicodeCMap(stream.text).values()) {
      if (!isToUnicodeTarget(value, characters) || !needsGlyphComparison(value)) continue;
      if (!entry) {
        entry = { name: stream.name, family: stream.family, values: [] };
        byFont.set(key, entry);
      }
      if (!entry.values.includes(value)) entry.values.push(value);
    }
  }
  return [...byFont.values()];
}

// ─── 窓の中で字形を比べる ────────────────────────────────────────────────────────────────

/** 字形を比べるときの字の大きさと、canvas の大きさ・字を置く位置（外枠がはみ出す字は比べない）。 */
export const PDF_GLYPH_PROBE_FONT_PX = 64;
export const PDF_GLYPH_PROBE_CANVAS_PX = 160;
const GLYPH_ORIGIN_X = 48;
const GLYPH_BASELINE_Y = 112;

/**
 * 窓で評価する固定の関数（引数は JSON の 1 つ）。書体ごとに、`local()` の書体は `FontFace` を足して読み（内部の名前は
 * 固定の接頭辞と番号。測った後に外す）、CSS の書体はそのまま使う。T の字を幅と外枠で分け、対象の字と同じ組の字だけを、
 * 別の総称を後ろに置いても同じか（書体がその字を持つか）と、画素まで比べる。
 * 返す値: 書体ごとに `null`（書体を読めない・`font` を受け付けない）か、対象の字ごとの `null`（比べられない）か同じ字形の
 * T の字の並び。
 */
const GLYPH_PROBE_FUNCTION = `(async (input) => {
  const canvas = document.createElement('canvas');
  canvas.width = input.canvas;
  canvas.height = input.canvas;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  const faces = [];
  const setFont = (family, generic) => {
    context.font = '13px serif';
    context.font = input.size + 'px ' + family + ', ' + generic;
    return context.font.indexOf(input.size + 'px') !== -1;
  };
  const key = (text) => {
    const metrics = context.measureText(text);
    return metrics.width + ',' + metrics.actualBoundingBoxLeft + ',' + metrics.actualBoundingBoxRight + ',' +
      metrics.actualBoundingBoxAscent + ',' + metrics.actualBoundingBoxDescent;
  };
  const draw = (text) => {
    const metrics = context.measureText(text);
    if (metrics.actualBoundingBoxLeft >= input.x || metrics.actualBoundingBoxRight >= input.canvas - input.x ||
        metrics.actualBoundingBoxAscent >= input.y || metrics.actualBoundingBoxDescent >= input.canvas - input.y) return null;
    context.clearRect(0, 0, input.canvas, input.canvas);
    context.fillText(text, input.x, input.y);
    return context.getImageData(0, 0, input.canvas, input.canvas).data;
  };
  const same = (left, right) => {
    if (left.length !== right.length) return false;
    for (let index = 0; index < left.length; index += 1) if (left[index] !== right[index]) return false;
    return true;
  };
  try {
    const results = [];
    for (let index = 0; index < input.fonts.length; index += 1) {
      const font = input.fonts[index];
      let family = font.family;
      if (font.local !== null) {
        family = '"nyoze-glyph-probe-' + index + '"';
        try {
          const face = new FontFace('nyoze-glyph-probe-' + index, 'local(' + font.local + ')');
          faces.push(face);
          document.fonts.add(face);
          await face.load();
          if (face.status !== 'loaded') { results.push(null); continue; }
        } catch (error) {
          results.push(null);
          continue;
        }
      }
      if (!setFont(family, 'serif')) { results.push(null); continue; }
      const groups = new Map();
      for (const char of input.characters) {
        const value = key(char);
        const group = groups.get(value);
        if (group) group.push(char); else groups.set(value, [char]);
      }
      const pending = font.targets.map((target) => (groups.get(key(target)) || []).filter((char) => char !== target));
      if (!setFont(family, 'monospace')) { results.push(null); continue; }
      const checked = pending.map((list, target) => {
        if (list.length === 0) return list;
        const targetKey = key(font.targets[target]);
        return list.filter((char) => key(char) === targetKey);
      });
      setFont(family, 'serif');
      results.push(checked.map((list, target) => {
        if (list.length === 0) return [];
        const targetPixels = draw(font.targets[target]);
        if (targetPixels === null) return null;
        return list.filter((char) => {
          const pixels = draw(char);
          return pixels !== null && same(pixels, targetPixels);
        });
      }));
    }
    return results;
  } finally {
    for (const face of faces) document.fonts.delete(face);
  }
})`;

/** 字形を比べる書体（書体の判定で解決した方法で読む）。 */
export type PdfGlyphProbeFont = { name: string | null; family: string | null; values: readonly string[]; local: string | null; css: string | null };

/** 書体の判定（S5b）の解決の方法から、字形を比べる書体を決める。解決できない書体は入れない。 */
export function selectGlyphProbeFonts(targets: PdfGlyphTargets, judgment: PdfFontProbeJudgment): PdfGlyphProbeFont[] {
  const fonts: PdfGlyphProbeFont[] = [];
  for (const target of targets) {
    const probed = judgment.fonts.find((font) => font.name === target.name && font.family === target.family);
    if (!probed || target.values.length === 0) continue;
    if (probed.method === "local" && target.name !== null) {
      fonts.push({ ...target, local: escapeCssString(target.name), css: null });
    } else if (probed.method === "css-name" && target.name !== null) {
      fonts.push({ ...target, local: null, css: escapeCssString(target.name) });
    } else if (probed.method === "css-family" && target.family !== null) {
      fonts.push({ ...target, local: null, css: escapeCssString(target.family) });
    }
  }
  return fonts;
}

/** 窓で評価する式を作る。名前は CSS の文字列にして、T の字と対象の字と一緒に JSON で埋め込むだけ。 */
export function buildPdfGlyphProbeScript(fonts: readonly PdfGlyphProbeFont[], characters: ReadonlySet<string>): string {
  const input = {
    size: PDF_GLYPH_PROBE_FONT_PX,
    canvas: PDF_GLYPH_PROBE_CANVAS_PX,
    x: GLYPH_ORIGIN_X,
    y: GLYPH_BASELINE_Y,
    characters: [...characters].filter((char) => {
      const codePoint = singleCodePoint(char);
      return codePoint !== null && codePoint > 0x20 && codePoint !== 0x7f;
    }),
    fonts: fonts.map((font) => ({ local: font.local, family: font.css, targets: font.values })),
  };
  const json = JSON.stringify(input).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return GLYPH_PROBE_FUNCTION + "(" + json + ")";
}

/** 字形の比べの結果: 書体（`pdfFontKey`）→ 対象の値 → 同じ字形の T の字（比べられなければ `null`）。 */
export type PdfGlyphMatches = ReadonlyMap<string, ReadonlyMap<string, readonly string[] | null>>;

/** 窓の返事を検査する。形が違う・T に無い字を返した、は `null`（判定なし）。 */
export function readPdfGlyphProbeReply(
  raw: unknown,
  fonts: readonly PdfGlyphProbeFont[],
  characters: ReadonlySet<string>,
): PdfGlyphMatches | null {
  if (!Array.isArray(raw) || raw.length !== fonts.length) return null;
  const result = new Map<string, Map<string, readonly string[] | null>>();
  for (let index = 0; index < fonts.length; index += 1) {
    const font = fonts[index];
    const reply = raw[index] as unknown;
    if (reply === null) continue;
    if (!Array.isArray(reply) || reply.length !== font.values.length) return null;
    const matches = new Map<string, readonly string[] | null>();
    for (let target = 0; target < font.values.length; target += 1) {
      const list = reply[target] as unknown;
      if (list === null) {
        matches.set(font.values[target], null);
        continue;
      }
      if (!Array.isArray(list) || !list.every((char) => typeof char === "string" && characters.has(char))) return null;
      matches.set(font.values[target], [...new Set(list as string[])]);
    }
    result.set(pdfFontKey(font), matches);
  }
  return result;
}

// ─── 書き換えの計画 ──────────────────────────────────────────────────────────────────────

/** 1 つの値の候補（3 つの規則の和。T にある値かどうかは、呼び出し側が `isToUnicodeTarget` で先に決める）。 */
export function findToUnicodeCandidates(
  value: string,
  characters: ReadonlySet<string>,
  glyphMatches: ReadonlyMap<string, readonly string[] | null> | undefined,
): string[] {
  const codePoint = singleCodePoint(value);
  if (codePoint === null) return [];
  const candidates = new Set<string>();
  if (isVerticalPresentationForm(codePoint)) {
    const normalized = value.normalize("NFKC");
    for (const char of characters) {
      const candidatePoint = singleCodePoint(char);
      if (candidatePoint !== null && isEastAsianWideOrFullwidth(candidatePoint) && !isVerticalPresentationForm(candidatePoint) &&
          char.normalize("NFKC") === normalized) {
        candidates.add(char);
      }
    }
  } else if (isPdfControlCharacter(codePoint)) {
    if (characters.has(" ")) candidates.add(" ");
  } else {
    for (const char of glyphMatches?.get(value) ?? []) if (characters.has(char)) candidates.add(char);
  }
  return [...candidates];
}

/** 1 つの stream の書き換え。 */
export type PdfToUnicodeStreamFix = {
  objectNumber: number;
  generation: number;
  name: string | null;
  family: string | null;
  /** 元の CMap の文字列。 */
  text: string;
  /** 書き換えた後の対応（code → 値）。 */
  map: ReadonlyMap<string, string>;
  /** 書き換えた code → 新しい値。 */
  changes: ReadonlyMap<string, string>;
};

/** 書き換えなかった値（T に無いまま残る）と、その候補。 */
export type PdfToUnicodeRemaining = {
  value: string;
  /** 3 つの規則で見つかった T の字（0 か 2 つ以上なら書き換えない）。 */
  candidates: readonly string[];
  /** その値が残る書体（stream）の数。 */
  fontCount: number;
};

export type PdfToUnicodeFixPlan = {
  /** 書き換える stream（書き換えが 0 の stream は入れない）。 */
  streams: readonly PdfToUnicodeStreamFix[];
  /** 書き換えた（原稿の字へ直した）字。重複なし。 */
  fixed: readonly { value: string; source: string }[];
  remaining: readonly PdfToUnicodeRemaining[];
};

/**
 * 書き換えを決める。`glyphs` が `null`（判定なし）なら何も書き換えない（対象は、候補なしで残る字として数える）。
 */
export function planToUnicodeFix(
  streams: readonly PdfToUnicodeStream[],
  characters: ReadonlySet<string>,
  glyphs: PdfGlyphMatches | null,
): PdfToUnicodeFixPlan {
  const fixes: PdfToUnicodeStreamFix[] = [];
  const fixed = new Map<string, { value: string; source: string }>();
  const remaining = new Map<string, { candidates: Set<string>; fontCount: number }>();
  const seen = new Set<string>();
  for (const stream of streams) {
    const id = stream.objectNumber + " " + stream.generation;
    if (seen.has(id)) continue;
    seen.add(id);
    const original = parseToUnicodeCMap(stream.text);
    const map = new Map(original);
    const changes = new Map<string, string>();
    const glyphMatches = glyphs?.get(pdfFontKey(stream));
    const left = new Map<string, readonly string[]>();
    for (const [code, value] of original) {
      if (!isToUnicodeTarget(value, characters)) continue;
      const candidates = glyphs === null ? [] : findToUnicodeCandidates(value, characters, glyphMatches);
      if (candidates.length === 1) {
        map.set(code, candidates[0]);
        changes.set(code, candidates[0]);
        fixed.set(value + "\u0000" + candidates[0], { value, source: candidates[0] });
      } else {
        left.set(value, candidates);
      }
    }
    for (const [value, candidates] of left) {
      const entry = remaining.get(value) ?? { candidates: new Set<string>(), fontCount: 0 };
      for (const candidate of candidates) entry.candidates.add(candidate);
      entry.fontCount += 1;
      remaining.set(value, entry);
    }
    if (changes.size > 0) {
      fixes.push({ objectNumber: stream.objectNumber, generation: stream.generation, name: stream.name, family: stream.family, text: stream.text, map, changes });
    }
  }
  return {
    streams: fixes,
    fixed: [...fixed.values()],
    remaining: [...remaining].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([value, entry]) => ({ value, candidates: [...entry.candidates], fontCount: entry.fontCount })),
  };
}

// ─── CMap の書き直し ──────────────────────────────────────────────────────────────────────

function toUtf16Hex(value: string): string {
  let hex = "";
  for (let index = 0; index < value.length; index += 1) hex += value.charCodeAt(index).toString(16).toUpperCase().padStart(4, "0");
  return hex;
}

/** 1 つの `beginbfchar` に入れる対応の数（PDF の規則の上限）。 */
const BFCHAR_CHUNK = 100;

/**
 * CMap の対応の部分（最初の `beginbfchar`・`beginbfrange` の前の数から、最後の `endbfchar`・`endbfrange` まで）を、
 * `map` の `bfchar` に書き直す。前後（`begincmap`・`codespacerange`・`endcmap` など）は元のまま残す。対応の部分が
 * 見つからなければ `null`。
 */
export function rewriteToUnicodeCMap(text: string, map: ReadonlyMap<string, string>): string | null {
  const first = /(\d+)\s+begin(?:bfchar|bfrange)\b/.exec(text);
  const ends = [...text.matchAll(/end(?:bfchar|bfrange)\b/g)];
  if (!first || ends.length === 0) return null;
  const last = ends[ends.length - 1];
  const tail = (last.index as number) + last[0].length;
  if (tail <= first.index) return null;
  const entries = [...map].sort(([left], [right]) => (left.length - right.length) || (left < right ? -1 : left > right ? 1 : 0));
  let body = "";
  for (let start = 0; start < entries.length; start += BFCHAR_CHUNK) {
    const chunk = entries.slice(start, start + BFCHAR_CHUNK);
    body += chunk.length + " beginbfchar\n" + chunk.map(([code, value]) => "<" + code + "> <" + toUtf16Hex(value) + ">").join("\n") + "\nendbfchar\n";
  }
  return text.slice(0, first.index) + body.trimEnd() + text.slice(tail);
}

/** 2 つの対応が同じか。 */
export function sameToUnicodeMap(left: ReadonlyMap<string, string>, right: ReadonlyMap<string, string>): boolean {
  if (left.size !== right.size) return false;
  for (const [code, value] of left) if (right.get(code) !== value) return false;
  return true;
}

// ─── 表示 ──────────────────────────────────────────────────────────────────────────────

/** 書き換えた後に、コピー・検索で別の文字になる字（書体の検査の表示）。 */
export type PdfCopyTextMapping = {
  /** PDF の中の字（ToUnicode の値）。 */
  char: string;
  /** `U+2F3E` の形。 */
  label: string;
  /** 字形の比べで分かった原稿の字（候補がちょうど 1 つのとき）。分からなければ `null`。 */
  source: string | null;
  /** その字が残る書体の数。 */
  fontCount: number;
};

export type PdfCopyTextSummary = {
  /** コピー・検索の文字を直した字の数（原稿の字の重複なし）。 */
  fixedCount: number;
  /** 書き換えた後に残った、T に無い値。 */
  remaining: readonly PdfCopyTextMapping[];
};

function codePointLabel(value: string): string {
  return [...value].map((char) => "U+" + (char.codePointAt(0) as number).toString(16).toUpperCase().padStart(4, "0")).join(" ");
}

/**
 * 表示の値を作る。`applied` が false（書き換えに失敗した）なら、直した字は 0 で、書き換えるはずだった字も残る字に入る
 * （原稿の字は、候補がちょうど 1 つだったもの）。
 */
export function summarizeCopyText(plan: PdfToUnicodeFixPlan, applied: boolean): PdfCopyTextSummary {
  const remaining = new Map<string, PdfCopyTextMapping>();
  for (const entry of plan.remaining) {
    remaining.set(entry.value, {
      char: entry.value,
      label: codePointLabel(entry.value),
      source: entry.candidates.length === 1 ? entry.candidates[0] : null,
      fontCount: entry.fontCount,
    });
  }
  if (!applied) {
    for (const stream of plan.streams) {
      for (const [code, source] of stream.changes) {
        const value = parseToUnicodeCMap(stream.text).get(code) as string;
        const existing = remaining.get(value);
        remaining.set(value, existing
          ? { ...existing, fontCount: existing.fontCount + 1 }
          : { char: value, label: codePointLabel(value), source, fontCount: 1 });
      }
    }
  }
  const sources = new Set(plan.fixed.map((entry) => entry.source));
  return {
    fixedCount: applied ? sources.size : 0,
    remaining: [...remaining.values()].sort((left, right) => (left.char < right.char ? -1 : left.char > right.char ? 1 : 0)),
  };
}
