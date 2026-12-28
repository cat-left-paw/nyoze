/**
 * エディタ本文（host PM）とPersistent Input Surfaceの入力面の **表示専用** 組版契約の正本。
 *
 * LOCAL-WINDOW-TYPOGRAPHY-PARITY1でhost PMとLocal Windowの共有契約として作った。
 * LOCAL-WINDOW-RETIRE1（2026-11）でLocal Windowを撤去した後は、hostの`src/styles.css`の
 * 共有の規則（`.editor-core-host .ProseMirror`）が持つべきpropertyの一覧と、PISの入力面が
 * 本文から写すpropertyの一覧（`inputSurface/surfaceTypography.ts`）の正本として残す。
 * `tests/editor-typography-contract1.test.ts`がhostの規則との一致を静的に固定する。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeLocalWindowTypographyParity.ts`）。
 *
 * このmoduleはownership / scheduler / transaction / commitを一切持たない。
 *
 * 原稿保全: paragraph末補正はCSS generated content（`::after`）だけで行い、
 * WJ / ZWSPをPM Doc、Markdown、clipboard、Undo history、DOM `textContent`へ
 * 混入させない。DOM `textContent`を編集SoTにしない契約も変えない。
 */

/** 共有組版contractを与えるhost PM側selector。 */
export const EDITOR_TYPOGRAPHY_HOST_SELECTOR =
  '.editor-core-host .ProseMirror'

/**
 * host PMとPISの入力面で一致していなければならないlayout影響property。
 * 実機で確認したlayout shiftのroot causeは`text-align` / `text-align-last` /
 * `text-justify` / `text-wrap`の欠落だったが、再発防止のため行分割・font metrics
 * 一式をまとめてこのwhitelistで固定する。
 */
export const EDITOR_TYPOGRAPHY_PROPERTIES = [
  'writing-mode',
  'text-orientation',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-stretch',
  'font-variant',
  'font-variant-east-asian',
  'font-feature-settings',
  'line-height',
  'letter-spacing',
  'word-spacing',
  'white-space',
  'line-break',
  'word-break',
  'overflow-wrap',
  'hanging-punctuation',
  'text-wrap',
  'text-align',
  'text-align-last',
  'text-justify',
  'text-spacing-trim',
  'text-transform',
] as const

export type EditorTypographyProperty =
  (typeof EDITOR_TYPOGRAPHY_PROPERTIES)[number]

/**
 * editor 本文の折り返し行末揃え。host の共有 contract rule が
 * writing-mode を問わず持つ。Page Viewer / export の縦書き専用 justify とは独立。
 */
export const EDITOR_TYPOGRAPHY_JUSTIFY_PROPERTIES = [
  'text-align',
  'text-align-last',
  'text-justify',
] as const

/** 共有 contract rule が持つべき property（justify を含む）。 */
export const EDITOR_TYPOGRAPHY_SHARED_CONTRACT_PROPERTIES =
  EDITOR_TYPOGRAPHY_PROPERTIES

/** hostのparagraph末へ出す表示専用文字（縦書き。DOMには入らない）。 */
export const EDITOR_TYPOGRAPHY_PARAGRAPH_END_GENERATED_CONTENT =
  '"\\200B" / ""'

/**
 * CSS textを比較するときの空白正規化。prettierが入れる改行 / indentと、
 * `:has(` / `:is(` の内側に入る折返し空白を吸収する。
 */
export function normalizeEditorTypographyCssText(cssText: string): string {
  return cssText
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim()
}
