/**
 * PUBLICATION-EXPORT-S5a: PDF の書体の並び（純粋）。設計 §5.10、§15 の第 5 版・第 21 版。
 *
 * - PDF は、利用者が表示設定で選んだ書体（本文・見出し。明朝体／ゴシック体／登録した書体）をそのまま使う。
 *   書体のファイルは同梱しない（F1 は保留）。PC に入っている書体を名前で指定するだけなので、Type3 になることがある
 *   （許容する）。
 * - 入力は S4d の `PublicationTypography`（書き出しを始めた時点の表示設定の写し）。PDF の側で第二の型を作らない。
 * - 明朝・ゴシックの並びは、エディタの `src/styles.css` の `:root` の `--font-stack-mincho`・`--font-stack-gothic` と
 *   **同じ文字列**（`tests/publication-export-s5a-fonts.test.ts` が一致を固定する）。EPUB の総称の並び
 *   （`serif-ja, serif` など）とは別の定数（EPUB はリーダーに任せる）。
 * - 登録した書体の名前は、CSS の文字列として escape して並びの先頭に置く。制御文字を含む名前・長すぎる名前は使わず、
 *   明朝の並びにして、書き出した後の書体の検査の情報に「使わなかった書体の名前」として出す。
 */
import type { PublicationFontChoice, PublicationTypography } from './publicationTypography'

/** `src/styles.css` の `--font-stack-mincho` と同じ並び。 */
export const PRINT_FONT_STACK_MINCHO = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif'
/** `src/styles.css` の `--font-stack-gothic` と同じ並び。 */
export const PRINT_FONT_STACK_GOTHIC =
  '"Hiragino Sans", "Yu Gothic", "Yu Gothic UI", "Noto Sans JP", "Meiryo", sans-serif'

/** 明朝・ゴシックの並びの中の、書体の名前（総称を除く）。並びの文字列と同じ順（unit が一致を固定する）。 */
export const PRINT_FONT_FAMILIES_MINCHO: readonly string[] = ['Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP']
export const PRINT_FONT_FAMILIES_GOTHIC: readonly string[] =
  ['Hiragino Sans', 'Yu Gothic', 'Yu Gothic UI', 'Noto Sans JP', 'Meiryo']
/**
 * 本文の CSS（`contentCss.ts`）が `code`・`pre` に指定する等幅の書体の名前（総称・`ui-monospace` を除く。unit が
 * 本文の CSS との一致を固定する）。`SF Mono` は、`ui-monospace` が macOS で選ぶ書体。
 */
export const PRINT_FONT_FAMILIES_CODE: readonly string[] = ['SFMono-Regular', 'SF Mono', 'Menlo', 'Consolas']

/** 登録した書体の名前の長さの上限（`electron/settingsSanitizer.ts` の `MAX_CUSTOM_FONT_LENGTH` と同じ値）。 */
export const PRINT_FONT_NAME_MAX_LENGTH = 200

/**
 * 書体の出どころ（設計 §5.10）。今は `system` だけを作る。`bundled`（書体のファイルを同梱して `@font-face` で読む）は、
 * F1 を入れることになったときの形として残す。
 */
export type PdfFontPlan =
  | { kind: 'system'; stack: string }
  | { kind: 'bundled'; family: string; files: readonly string[] }

export type PrintFontFamilies = {
  /** 本文の `font-family` の値。 */
  body: string
  /** 見出しの `font-family` の値。 */
  heading: string
  /** スタイルの `fontFamily: 'mincho'` の値。 */
  mincho: string
  /** スタイルの `fontFamily: 'gothic'` の値。 */
  gothic: string
  /** 並びの先頭に置いた、登録した書体の名前（本文・見出しの順。重複なし）。書き出した後の検査で PDF の中の名前と比べる。 */
  customNames: readonly string[]
  /** 使わなかった書体の名前（制御文字を含む・長すぎる）。表示できる形にしてある。 */
  rejectedNames: readonly string[]
  /**
   * PDF に出てよい書体の名前（明朝・ゴシックの並び、等幅の並び、登録した書体）。書き出した後の検査が、PDF の中の
   * フォントの名前と比べる。
   */
  expectedFamilies: readonly string[]
}

/** 制御文字（U+0000〜U+001F、U+007F）か。 */
function isControlCharCode(unit: number): boolean {
  return unit <= 0x1f || unit === 0x7f
}

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) if (isControlCharCode(value.charCodeAt(index))) return true
  return false
}
/** CSS の文字列の中に、そのまま書く文字（ASCII の英数字・空白・`-`・`_`・`.`）。ほかの ASCII は 16 進の escape にする。 */
const RAW_ASCII = /[A-Za-z0-9 \-_.]/

/** 登録した書体の名前として使えるか。空・空白だけ・制御文字を含む・長すぎる名前は使わない。 */
export function isUsablePrintFontName(name: string): boolean {
  return name.trim().length > 0 && name.length <= PRINT_FONT_NAME_MAX_LENGTH && !hasControlCharacter(name)
}

/**
 * 文字列を、CSS の二重引用符の文字列にする。
 *
 * そのまま書くのは、ASCII の英数字・空白・`-`・`_`・`.` と、U+00A0 以上の文字（対になったサロゲートを含む）だけ。
 * ほかの文字（`"`・`\`・`;`・`}`・`<`・`/`・改行・制御文字・対になっていないサロゲートなど）は、`\` ＋ 16 進 ＋ 空白の
 * escape にする。出力に、文字列を閉じる・宣言や規則の外へ出る文字がそのまま現れない。
 */
export function escapeCssString(value: string): string {
  let result = '"'
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = index + 1 < value.length ? value.charCodeAt(index + 1) : 0
      if (next >= 0xdc00 && next <= 0xdfff) {
        result += value[index] + value[index + 1]
        index += 1
        continue
      }
    }
    const lone = unit >= 0xd800 && unit <= 0xdfff
    const raw = !lone && (unit >= 0xa0 || RAW_ASCII.test(value[index]))
    // 対になっていないサロゲートは、CSS では U+FFFD になる（書体の名前としては一致しないだけ）。
    result += raw ? value[index] : '\\' + (lone ? 0xfffd : unit).toString(16) + ' '
  }
  return result + '"'
}

/** 使わなかった名前を、表示できる形にする（制御文字は `U+0001` の形。長い名前は切る）。 */
function describeRejectedName(name: string): string {
  const shown = name.length > 60 ? name.slice(0, 60) + '…' : name
  let result = ''
  for (const char of shown) {
    const unit = char.charCodeAt(0)
    result += char.length === 1 && isControlCharCode(unit)
      ? 'U+' + unit.toString(16).toUpperCase().padStart(4, '0')
      : char
  }
  return result
}

function presetStack(kind: 'mincho' | 'gothic'): string {
  return kind === 'mincho' ? PRINT_FONT_STACK_MINCHO : PRINT_FONT_STACK_GOTHIC
}

/** 表示設定の写しから、PDF の `font-family` の値を作る。 */
export function resolvePrintFontFamilies(
  typography: Pick<PublicationTypography, 'bodyFont' | 'headingFont'>,
): PrintFontFamilies {
  const customNames: string[] = []
  const rejectedNames: string[] = []
  const resolve = (choice: PublicationFontChoice, fallback: string): string => {
    if (choice.kind !== 'custom') return presetStack(choice.kind)
    if (!isUsablePrintFontName(choice.name)) {
      const described = describeRejectedName(choice.name)
      if (!rejectedNames.includes(described)) rejectedNames.push(described)
      return fallback
    }
    if (!customNames.includes(choice.name)) customNames.push(choice.name)
    return escapeCssString(choice.name) + ', ' + fallback
  }
  // 登録した書体に無い字は、本文は明朝の並び、見出しは本文の並びへ落ちる。
  const body = resolve(typography.bodyFont, PRINT_FONT_STACK_MINCHO)
  const heading = typography.headingFont.kind === 'same-as-body' ? body : resolve(typography.headingFont, body)
  return {
    body,
    heading,
    mincho: PRINT_FONT_STACK_MINCHO,
    gothic: PRINT_FONT_STACK_GOTHIC,
    customNames,
    rejectedNames,
    expectedFamilies: [
      ...customNames, ...PRINT_FONT_FAMILIES_MINCHO, ...PRINT_FONT_FAMILIES_GOTHIC, ...PRINT_FONT_FAMILIES_CODE,
    ],
  }
}

/** 今の書体の出どころ（PC の書体を名前で指定する）。 */
export function resolvePdfFontPlan(families: PrintFontFamilies): PdfFontPlan {
  return { kind: 'system', stack: families.body }
}
