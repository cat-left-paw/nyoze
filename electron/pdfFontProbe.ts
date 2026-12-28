/**
 * PUBLICATION-EXPORT-S5b 追記 2・3: 書体が PC にあるか・PDF の中の書体が登録した書体と同じかを、印刷用の窓の中で文字の
 * 幅と字の形の外枠を測って決める（ここは純粋な部分。窓で評価する式を作る・返事を検査する・判定する・結果を組み立てる）。
 *
 * 登録した書体の名前は、OS の書体の一覧の日本語の名前か、利用者が打った名前で、PDF の中の名前（英語の family の名前・
 * PostScript の名前）とは文字列では比べられない（凸版文久明朝・Toppan Bunkyu Mincho・ToppanBunkyuMinchoPr6N-Regular）。
 * そこで、PDF にした後・窓を壊す前に、窓の中の canvas の `measureText` で測って比べる（`pdfPrintJob.ts` の「PDF にした後」
 * の段）。1 つの見本は、幅と字の形の外枠（`actualBoundingBoxLeft`・`Right`・`Ascent`・`Descent`）の 5 つの値。3 つの総称
 * （serif・sans-serif・monospace）× 3 つの文字列（ラテン・かな・漢字）で 9 つの見本を測る。幅だけでは、BIZ UD明朝と
 * BIZ UDゴシックのように別の書体が同じになる（追記 3）。
 *
 * - **登録した書体**は、CSS の `font-family` だけで測る（書き出しは CSS で書体を選ぶので、CSS で解決できない名前の書体は
 *   PDF に使われていない）。available(名前): 9 つの見本のどれかで、幅か外枠が総称だけのときと違えば、その書体がある。
 * - **PDF の中の書体**は、次の候補を順に試し、最初に解決できたもので測る（追記 3。Windows の CSS の `font-family` は
 *   PostScript の名前を解決しないが、`FontFace` の `local()` は解決する）。
 *   1. PostScript の名前を `local()` で読む（`FontFace` の内部の名前は固定の接頭辞と番号だけ。測った後に外す）。
 *   2. PostScript の名前を CSS の `font-family` で解決する。
 *   3. family の名前を CSS の `font-family` で解決する。
 * - same(PDF の書体, 登録した書体): 登録した書体が available で、PDF の書体の 9 つの見本（幅と外枠のすべて）が、登録した
 *   書体のふつうの太さか太字の 9 つの見本と、すべて同じなら同じ書体。値は丸めずに比べる。
 * - 判定できない（測れない・返事の形が違う・時間切れ）ときは何も決めない。「無い」とは言わない。
 *
 * 窓で評価する式は固定の async 関数の文字列で、引数（CSS の文字列にした名前）は `JSON.stringify` で埋め込むだけ。名前は
 * `escapeCssString`（`\`・`"`・制御文字などを 16 進の escape にする）で CSS の文字列にする（`local("…")` の中も同じ）。
 * canvas は document へ足さない。足した `FontFace` は測った後に `document.fonts.delete` で外す。`local()` は通信しない。
 */
import { escapeCssString, PRINT_FONT_NAME_MAX_LENGTH } from "../src/editor-core/export/printFonts";
import type { PdfFontEntry, PdfFontReport } from "./pdfPostprocess";

/** 測る総称（どれかで値が変われば、その名前の書体がある）。 */
export const PDF_FONT_PROBE_GENERICS = ["serif", "sans-serif", "monospace"] as const;
/** 試験の文字列（ラテン・かな・漢字）。 */
export const PDF_FONT_PROBE_TEXTS = ["mmmmmmmmmmlli WwQq0123", "あいうえおアイウエオ", "永遠鬱蒼東京書体"] as const;
/** 1 回に測る書体の数の上限（登録した書体を先に入れる）。 */
export const PDF_FONT_PROBE_NAME_LIMIT = 64;
/** 1 つの書体の見本の数（総称 × 文字列）。 */
export const PDF_FONT_PROBE_SAMPLE_COUNT = PDF_FONT_PROBE_GENERICS.length * PDF_FONT_PROBE_TEXTS.length;
/** 1 つの見本の値の数（幅、外枠の左・右・上・下）。 */
export const PDF_FONT_PROBE_SAMPLE_VALUES = 5;
/** PDF の中の書体を解決する候補の順。 */
export const PDF_FONT_PROBE_METHOD_ORDER = ["local", "css-name", "css-family"] as const;

/** PDF の中の書体を、どの方法で解決したか（利用者には出さない）。 */
export type PdfFontProbeMethod = (typeof PDF_FONT_PROBE_METHOD_ORDER)[number] | "unresolved";

/** 測る名前として使える形か（空・空白だけ・長すぎる名前は使わない）。 */
function usableName(name: string | null): string | null {
  return name !== null && name.trim().length > 0 && name.length <= PRINT_FONT_NAME_MAX_LENGTH ? name : null;
}

/** 測る相手: 登録した書体の名前と、PDF の中の書体（名前の照合で「別の書体」になったもの。元の名前のまま）。 */
export type PdfFontProbeTargets = {
  customNames: readonly string[];
  pdfFonts: readonly Pick<PdfFontEntry, "name" | "family">[];
};

/**
 * 測る相手を選ぶ: 登録した書体の名前（先に）と、PDF の中の書体のうち名前の照合で `different` になったもの（PostScript の
 * 名前か family の名前のどちらかが使えるもの）、続けて `extraFonts`（TOUNICODE1: 字形を比べる書体。解決の方法を決める
 * ため）。重複なし・合わせて上限 `PDF_FONT_PROBE_NAME_LIMIT`。
 */
export function selectPdfFontProbeTargets(
  customFontNames: readonly string[],
  report: PdfFontReport,
  extraFonts: readonly Pick<PdfFontEntry, "name" | "family">[] = [],
): PdfFontProbeTargets {
  const customNames: string[] = [];
  for (const name of customFontNames) {
    if (usableName(name) === null || customNames.includes(name) || customNames.length >= PDF_FONT_PROBE_NAME_LIMIT) continue;
    customNames.push(name);
  }
  const pdfFonts: Pick<PdfFontEntry, "name" | "family">[] = [];
  const add = (font: Pick<PdfFontEntry, "name" | "family">): void => {
    if (customNames.length + pdfFonts.length >= PDF_FONT_PROBE_NAME_LIMIT) return;
    if (usableName(font.name) === null && usableName(font.family) === null) return;
    if (pdfFonts.some((item) => item.name === font.name && item.family === font.family)) return;
    pdfFonts.push({ name: font.name, family: font.family });
  };
  if (report.kind === "inspected") {
    for (const font of report.fonts) if (font.match === "different") add(font);
  }
  for (const font of extraFonts) add(font);
  return { customNames, pdfFonts };
}

/**
 * 窓で評価する固定の関数（引数は JSON の 1 つ）。`font` が受け付けられなかったとき（`72px` を含まない）は、その見本を
 * `null` にする（前の `font` のまま測った値を使わない）。`local()` の `FontFace` は、内部の名前を固定の接頭辞と番号に
 * して足し、測った後に外す。`load()` の失敗は「読めない」として扱う。
 */
const PROBE_FUNCTION = `(async (input) => {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return null;
  const measure = (prefix) => input.generics.flatMap((generic) => input.texts.map((text) => {
    context.font = '13px serif';
    context.font = prefix + generic;
    if (context.font.indexOf('72px') === -1) return null;
    const metrics = context.measureText(text);
    return [metrics.width, metrics.actualBoundingBoxLeft, metrics.actualBoundingBoxRight,
      metrics.actualBoundingBoxAscent, metrics.actualBoundingBoxDescent];
  }));
  const faces = [];
  const readLocal = async (source, index) => {
    if (source === null) return null;
    const family = 'nyoze-font-probe-' + index;
    try {
      const face = new FontFace(family, 'local(' + source + ')');
      faces.push(face);
      document.fonts.add(face);
      await face.load();
      if (face.status !== 'loaded') return { loaded: false, normal: null };
      return { loaded: true, normal: measure('72px "' + family + '", ') };
    } catch (error) {
      return { loaded: false, normal: null };
    }
  };
  try {
    const base = measure('72px ');
    const custom = input.custom.map((family) => ({
      normal: measure('72px ' + family + ', '),
      bold: measure('bold 72px ' + family + ', '),
    }));
    const locals = await Promise.all(input.pdf.map((font, index) => readLocal(font.local, index)));
    const pdf = input.pdf.map((font, index) => ({
      local: locals[index],
      cssName: font.cssName === null ? null : measure('72px ' + font.cssName + ', '),
      cssFamily: font.cssFamily === null ? null : measure('72px ' + font.cssFamily + ', '),
    }));
    return { base, custom, pdf };
  } finally {
    for (const face of faces) document.fonts.delete(face);
  }
})`;

/** 窓で評価する式を作る。名前は CSS の文字列にして、JSON で埋め込むだけ。 */
export function buildPdfFontProbeScript(targets: PdfFontProbeTargets): string {
  const css = (name: string | null): string | null => {
    const usable = usableName(name);
    return usable === null ? null : escapeCssString(usable);
  };
  const input = {
    generics: PDF_FONT_PROBE_GENERICS,
    texts: PDF_FONT_PROBE_TEXTS,
    custom: targets.customNames.slice(0, PDF_FONT_PROBE_NAME_LIMIT).map(escapeCssString),
    pdf: targets.pdfFonts.slice(0, Math.max(0, PDF_FONT_PROBE_NAME_LIMIT - targets.customNames.length)).map((font) => ({
      local: css(font.name),
      cssName: css(font.name),
      cssFamily: css(font.family),
    })),
  };
  // JSON は JS の式として読める（U+2028・U+2029 も念のため escape する）。
  const json = JSON.stringify(input).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return PROBE_FUNCTION + "(" + json + ")";
}

/** 1 つの見本（幅、外枠の左・右・上・下）。 */
export type PdfFontProbeSample = readonly [number, number, number, number, number];
type Samples = readonly (PdfFontProbeSample | null)[];

/** 窓の返事（検査済み）。`custom`・`pdf` は、測る相手の順。 */
export type PdfFontProbeReply = {
  base: readonly PdfFontProbeSample[];
  custom: readonly { normal: Samples; bold: Samples }[];
  pdf: readonly {
    local: { loaded: boolean; normal: Samples | null } | null;
    cssName: Samples | null;
    cssFamily: Samples | null;
  }[];
};

const INVALID = Symbol("invalid");

function readSample(value: unknown): PdfFontProbeSample | null | typeof INVALID {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length !== PDF_FONT_PROBE_SAMPLE_VALUES) return INVALID;
  return value.every((item) => typeof item === "number" && Number.isFinite(item)) ? value as unknown as PdfFontProbeSample : INVALID;
}

function readSamples(value: unknown, allowNull: boolean): Samples | null {
  if (!Array.isArray(value) || value.length !== PDF_FONT_PROBE_SAMPLE_COUNT) return null;
  const samples: (PdfFontProbeSample | null)[] = [];
  for (const item of value) {
    const sample = readSample(item);
    if (sample === INVALID || (sample === null && !allowNull)) return null;
    samples.push(sample);
  }
  return samples;
}

/** `null` か、検査した見本の並び。形が違えば INVALID。 */
function readOptionalSamples(value: unknown): Samples | null | typeof INVALID {
  if (value === null) return null;
  return readSamples(value, true) ?? INVALID;
}

function readLocal(value: unknown): PdfFontProbeReply["pdf"][number]["local"] | typeof INVALID {
  if (value === null) return null;
  if (typeof value !== "object" || value === null) return INVALID;
  const record = value as Record<string, unknown>;
  if (typeof record.loaded !== "boolean") return INVALID;
  const normal = readOptionalSamples(record.normal);
  if (normal === INVALID) return INVALID;
  return { loaded: record.loaded, normal };
}

/** 窓の返事を検査する。形が違えば `null`（判定なし）。 */
export function readPdfFontProbeReply(raw: unknown, targets: PdfFontProbeTargets): PdfFontProbeReply | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const base = readSamples(record.base, false) as readonly PdfFontProbeSample[] | null;
  if (!base || !Array.isArray(record.custom) || !Array.isArray(record.pdf)) return null;
  if (record.custom.length !== targets.customNames.length || record.pdf.length !== targets.pdfFonts.length) return null;
  const custom: { normal: Samples; bold: Samples }[] = [];
  for (const item of record.custom as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const normal = readSamples((item as Record<string, unknown>).normal, true);
    const bold = readSamples((item as Record<string, unknown>).bold, true);
    if (!normal || !bold) return null;
    custom.push({ normal, bold });
  }
  const pdf: PdfFontProbeReply["pdf"][number][] = [];
  for (const item of record.pdf as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const entry = item as Record<string, unknown>;
    const local = readLocal(entry.local);
    const cssName = readOptionalSamples(entry.cssName);
    const cssFamily = readOptionalSamples(entry.cssFamily);
    if (local === INVALID || cssName === INVALID || cssFamily === INVALID) return null;
    pdf.push({ local, cssName, cssFamily });
  }
  return { base, custom, pdf };
}

function sameSample(left: PdfFontProbeSample, right: PdfFontProbeSample): boolean {
  return left.every((value, index) => value === right[index]);
}

/**
 * 見本から、その名前の書体があるか。どれかの見本の幅か外枠が総称だけのときと違えば `true`。測れない見本があって決まら
 * なければ `null`。
 */
export function judgeFontAvailable(base: readonly PdfFontProbeSample[], samples: Samples): boolean | null {
  let unmeasured = false;
  for (let index = 0; index < base.length; index += 1) {
    const sample = samples[index];
    if (sample === null || sample === undefined) unmeasured = true;
    else if (!sameSample(sample, base[index])) return true;
  }
  return unmeasured ? null : false;
}

/** 2 つの見本の並びが、すべて測れていて、幅と外枠のすべてで同じか。 */
function sameSamples(left: Samples, right: Samples): boolean {
  if (left.length !== right.length) return false;
  return left.every((sample, index) => {
    const other = right[index];
    return sample !== null && other !== null && other !== undefined && sameSample(sample, other);
  });
}

/** PDF の中の書体を、候補の順に試して、最初に解決できたもので測った見本を返す。 */
export function resolvePdfFontSamples(
  base: readonly PdfFontProbeSample[],
  entry: PdfFontProbeReply["pdf"][number],
  order: readonly (typeof PDF_FONT_PROBE_METHOD_ORDER)[number][] = PDF_FONT_PROBE_METHOD_ORDER,
): { method: PdfFontProbeMethod; samples: Samples | null } {
  for (const method of order) {
    if (method === "local") {
      const normal = entry.local?.loaded === true ? entry.local.normal : null;
      if (normal !== null && normal.every((sample) => sample !== null)) return { method, samples: normal };
      continue;
    }
    const samples = method === "css-name" ? entry.cssName : entry.cssFamily;
    if (samples !== null && judgeFontAvailable(base, samples) === true) return { method, samples };
  }
  return { method: "unresolved", samples: null };
}

/**
 * 同じ書体か: 登録した書体が PC にあり（CSS で解決でき）、PDF の書体の見本（幅と外枠）が、登録した書体のふつうの太さか
 * 太字の見本と、すべて同じ。
 */
export function judgeSameFont(
  base: readonly PdfFontProbeSample[],
  pdfSamples: Samples,
  customFont: { normal: Samples; bold: Samples },
): boolean {
  if (judgeFontAvailable(base, customFont.normal) !== true) return false;
  return sameSamples(pdfSamples, customFont.normal) || sameSamples(pdfSamples, customFont.bold);
}

/** PDF の中の 1 つの書体の判定。 */
export type PdfFontProbeFont = Pick<PdfFontEntry, "name" | "family"> & {
  /** どの方法で解決したか。 */
  method: PdfFontProbeMethod;
  /** 同じ書体だった登録した書体の名前（登録した書体の順で最初のもの）。無ければ `null`。 */
  sameAs: string | null;
};

/** 測った結果の判定。 */
export type PdfFontProbeJudgment = {
  /** 登録した書体の名前 → この PC の CSS で解決できるか（判定できた名前だけ）。 */
  available: ReadonlyMap<string, boolean>;
  /** PDF の中の書体（測る相手の順）。 */
  fonts: readonly PdfFontProbeFont[];
};

/** 測った見本から判定する。 */
export function judgePdfFontProbe(targets: PdfFontProbeTargets, reply: PdfFontProbeReply): PdfFontProbeJudgment {
  const available = new Map<string, boolean>();
  targets.customNames.forEach((name, index) => {
    const value = judgeFontAvailable(reply.base, reply.custom[index].normal);
    if (value !== null) available.set(name, value);
  });
  const fonts = targets.pdfFonts.map((font, index): PdfFontProbeFont => {
    const { method, samples } = resolvePdfFontSamples(reply.base, reply.pdf[index]);
    const sameIndex = samples === null
      ? -1
      : targets.customNames.findIndex((_name, custom) => judgeSameFont(reply.base, samples, reply.custom[custom]));
    return { name: font.name, family: font.family, method, sameAs: sameIndex === -1 ? null : targets.customNames[sameIndex] };
  });
  return { available, fonts };
}

/**
 * 窓の中で測って判定する（`evaluate` は印刷用の窓で式を評価する口）。測る相手が無い・返事の形が違うときは `null`。
 * `evaluate` の失敗は、そのまま投げる（呼び出し側が「判定なし」にする）。
 */
export async function probePdfFonts(
  report: PdfFontReport,
  customFontNames: readonly string[],
  evaluate: (script: string) => Promise<unknown>,
  extraFonts: readonly Pick<PdfFontEntry, "name" | "family">[] = [],
): Promise<PdfFontProbeJudgment | null> {
  const targets = selectPdfFontProbeTargets(customFontNames, report, extraFonts);
  if (targets.customNames.length === 0 && targets.pdfFonts.length === 0) return null;
  const reply = readPdfFontProbeReply(await evaluate(buildPdfFontProbeScript(targets)), targets);
  return reply ? judgePdfFontProbe(targets, reply) : null;
}

/** 登録した書体と同じだった PDF の中の書体を、`expected`（指定の並びの書体）にする。 */
export function applyPdfFontProbe(report: PdfFontReport, judgment: PdfFontProbeJudgment | null): PdfFontReport {
  if (report.kind !== "inspected" || judgment === null || !judgment.fonts.some((font) => font.sameAs !== null)) return report;
  return {
    ...report,
    fonts: report.fonts.map((font) => {
      const probed = judgment.fonts.find((item) => item.name === font.name && item.family === font.family);
      return font.match === "different" && probed !== undefined && probed.sameAs !== null ? { ...font, match: "expected" } : font;
    }),
  };
}

/**
 * 登録した書体のうち、この PC に無いと判定した名前。PDF を検査できなかったときは `null`。判定なし（時間切れ・失敗・
 * 測れない）の名前は入れない（誤って「無い」と言わない）。
 */
export function findAbsentCustomFontNames(
  report: PdfFontReport,
  customFontNames: readonly string[],
  judgment: PdfFontProbeJudgment | null,
): string[] | null {
  if (report.kind !== "inspected") return null;
  if (judgment === null) return [];
  return customFontNames.filter((name) => judgment.available.get(name) === false);
}

/** 判定を、試験の入口が返せる値（Map を使わない形）にする。 */
export type PdfFontProbeSummary = {
  available: readonly (readonly [string, boolean])[];
  fonts: readonly PdfFontProbeFont[];
};

export function summarizePdfFontProbe(judgment: PdfFontProbeJudgment | null): PdfFontProbeSummary | null {
  return judgment === null ? null : { available: [...judgment.available], fonts: judgment.fonts.map((font) => ({ ...font })) };
}
