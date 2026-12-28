/**
 * PUBLICATION-EXPORT-PV-1c: PDF のプレビューの窓の色（編集の窓のテーマの写し）。純粋（DOM・Electron に依存しない）。
 *
 * - 開くときに、編集の窓が計算済みの値を読み（ページビューアと同じ方法。`captureUiThemeTokens`）、開く要求に入れる。
 *   値の読み方と検査（色の構文の許可リスト）は、ページビューアと同じ部品（`pageViewerUiTheme.ts`）を使い、ここは
 *   対応表だけを持つ。main は開く要求の検査で、対応表に無い key を拒否してから、同じ部品で検査する（`exportPreviewIpc.ts`）。
 * - 窓の UI は、受けた値を CSS の変数（編集の窓と同じ名前。`--bg-panel` など）として窓の根の要素に置く。値が無いときは、
 *   CSS が持つ mist の値で表示する（`ExportPreviewWindowRoot.css` の `.export-preview` の既定）。
 * - ページの外の灰色（中身の view の背景）は、窓の背景から作る（`deriveExportPreviewAroundColor`。明るいテーマは少し暗い灰、
 *   暗いテーマは窓より暗い色）。中身へ渡す色は、この関数が作る `#rrggbb` と、検査済みのアクセントの色だけ。
 * - 開いている間にテーマを変えても、プレビューは変わらない（開き直すと変わる。ページビューアと同じ）。
 */
import { captureUiThemeTokens, validateUiThemeTokens } from '../page-viewer/pageViewerUiTheme'

/** プレビューの窓が使う色（編集の窓の CSS custom property の値）。 */
export type ExportPreviewUiTheme = {
  /** 窓の背景。 */
  panel: string
  /** 左右の欄の背景。 */
  pane: string
  /** 面（分類の枠・選んでいる項目）。 */
  surface: string
  /** 入力欄・選んでいる絵の背景。 */
  input: string
  /** ボタン。 */
  button: string
  /** ボタンの hover。 */
  buttonHover: string
  /** 吹き出し（ⓘ の説明）。 */
  dialog: string
  /** 上の帯。 */
  topbar: string
  /** 枠（主）。 */
  borderMain: string
  /** 枠（薄い）。 */
  borderLight: string
  /** 区切り。 */
  borderDivider: string
  /** 文字（主）。 */
  textPrimary: string
  /** 文字（副。小さな文字に使う読める側）。 */
  textSecondary: string
  /** 見出しの文字。 */
  textHeading: string
  /** 薄い文字。 */
  textMuted: string
  /** アクセント（選んでいる・開いている・目立たせる枠）。 */
  accent: string
}

/** field → 編集の窓の CSS custom property。窓の UI も同じ名前の変数を、窓の根の要素に置く。 */
export const EXPORT_PREVIEW_UI_THEME_CSS_VAR_MAP: Readonly<Record<keyof ExportPreviewUiTheme, string>> = {
  panel: '--bg-panel',
  pane: '--bg-pane',
  surface: '--bg-surface',
  input: '--bg-input',
  button: '--bg-button',
  buttonHover: '--bg-button-hover',
  dialog: '--bg-dialog',
  topbar: '--bg-topbar',
  borderMain: '--border-main',
  borderLight: '--border-light',
  borderDivider: '--border-divider',
  textPrimary: '--text-primary',
  textSecondary: '--text-secondary',
  textHeading: '--text-heading',
  textMuted: '--text-muted',
  accent: '--accent',
}

export const EXPORT_PREVIEW_UI_THEME_FIELDS = Object.keys(EXPORT_PREVIEW_UI_THEME_CSS_VAR_MAP) as (keyof ExportPreviewUiTheme)[]

/** 値が無い・壊れているときの色（Nyoze の既定のテーマ mist の値。CSS の既定と同じ）。 */
export const EXPORT_PREVIEW_UI_THEME_FALLBACK: Readonly<ExportPreviewUiTheme> = {
  panel: '#e6e4de',
  pane: '#dedbd4',
  surface: '#e9e6e1',
  input: '#eae7e2',
  button: '#ddd9d2',
  buttonHover: '#d3cfc8',
  dialog: '#ece9e3',
  topbar: 'rgba(231, 229, 223, 0.92)',
  borderMain: '#c9c5bd',
  borderLight: '#d5d1ca',
  borderDivider: '#d8d3cc',
  textPrimary: '#7c6e6a',
  textSecondary: '#676d6b',
  textHeading: '#565b58',
  textMuted: '#858986',
  accent: '#8a9994',
}

/** 編集の窓の計算済みの値を読む（`readCssVar` は `getComputedStyle(documentElement).getPropertyValue`）。 */
export function captureExportPreviewUiTheme(readCssVar: (cssVarName: string) => string): ExportPreviewUiTheme {
  return captureUiThemeTokens(EXPORT_PREVIEW_UI_THEME_CSS_VAR_MAP, readCssVar)
}

/** 色の構文の検査（ページビューアと同じ許可リスト）。どれかが無い・不正なら `null`。対応表に無い key は呼び出し側が拒否する。 */
export function validateExportPreviewUiTheme(value: unknown): ExportPreviewUiTheme | null {
  return validateUiThemeTokens(EXPORT_PREVIEW_UI_THEME_CSS_VAR_MAP, value)
}

/**
 * 窓の UI が根の要素に置く CSS の変数（値が無ければ空。CSS の既定 = mist で表示する）。PV-1c 追記 1: 紙の上のアクセント
 * （`--pv-paper-accent`。`derivePaperAccent`）も置く。
 */
export function exportPreviewUiThemeStyle(theme: ExportPreviewUiTheme | null): Record<string, string> {
  if (!theme) return {}
  const style: Record<string, string> = {}
  for (const field of EXPORT_PREVIEW_UI_THEME_FIELDS) style[EXPORT_PREVIEW_UI_THEME_CSS_VAR_MAP[field]] = theme[field]
  style['--pv-paper-accent'] = derivePaperAccent(theme)
  return style
}

// ─── ページの外の灰色 ─────────────────────────────────────────────────────────────────

type Rgb = { r: number; g: number; b: number }

/** `#rgb`・`#rrggbb`・`#rrggbbaa`・`rgb()`・`rgba()` を読む（読めなければ `null`。透明度は無視する）。 */
export function parseCssRgb(value: string): Rgb | null {
  const text = value.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)
  if (hex) {
    const digits = hex[1].length === 3 ? hex[1].split('').map((digit) => digit + digit).join('') : hex[1].slice(0, 6)
    return { r: parseInt(digits.slice(0, 2), 16), g: parseInt(digits.slice(2, 4), 16), b: parseInt(digits.slice(4, 6), 16) }
  }
  const functional = /^rgba?\(\s*([0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)(?:\s*[,/]\s*[0-9.]+%?)?\s*\)$/.exec(text)
  if (functional) {
    const channels = functional.slice(1, 4).map(Number)
    if (channels.every((channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255)) {
      return { r: channels[0], g: channels[1], b: channels[2] }
    }
  }
  return null
}

function relativeLuminance({ r, g, b }: Rgb): number {
  const channel = (value: number): number => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function toHex({ r, g, b }: Rgb): string {
  return '#' + [r, g, b].map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('')
}

/** 明るいテーマで窓の背景に掛ける比（mist の #e6e4de → #cfcdc8。決定案の `around` #cfccc5 に近い）。 */
export const AROUND_LIGHT_FACTOR = 0.9
/** 暗いテーマで窓の背景に掛ける比（dark の #22252c → #15171b。決定案の `around` #15171c に近い）。 */
export const AROUND_DARK_FACTOR = 0.62
/** 背景が読めず、文字が暗い（明るいテーマ）・明るい（暗いテーマ）ときの色（決定案の `around`）。 */
export const AROUND_FALLBACK_LIGHT = '#cfccc5'
export const AROUND_FALLBACK_DARK = '#15171c'

/**
 * ページの外の灰色（中身の view の背景）。窓の背景（無ければ欄の背景）が明るければ少し暗い灰、暗ければ窓より暗い色。
 * 読めなければ、文字の色の明るさで決めた固定の色。返す値はいつも `#rrggbb`（中身の CSS に入れてよい形）。
 */
export function deriveExportPreviewAroundColor(theme: ExportPreviewUiTheme | null): string {
  const source = theme ?? EXPORT_PREVIEW_UI_THEME_FALLBACK
  const base = parseCssRgb(source.panel) ?? parseCssRgb(source.pane)
  if (!base) {
    const text = parseCssRgb(source.textPrimary)
    return text && relativeLuminance(text) > 0.5 ? AROUND_FALLBACK_DARK : AROUND_FALLBACK_LIGHT
  }
  const factor = relativeLuminance(base) > 0.4 ? AROUND_LIGHT_FACTOR : AROUND_DARK_FACTOR
  return toHex({ r: base.r * factor, g: base.g * factor, b: base.b * factor })
}

/**
 * 目立たせる枠の色（ページの上、つまり白い紙の上に描く）。PV-1c 追記 1: 右の欄の紙の絵と同じく、テーマのアクセントを紙に
 * 対して 3:1 以上まで暗くした `#rrggbb`（`derivePaperAccent`。明るいアクセントのテーマでも枠が紙に溶けない）。読めなければ
 * mist のアクセントから作る。
 */
export function exportPreviewHighlightColor(theme: ExportPreviewUiTheme | null): string {
  return derivePaperAccent(theme)
}

// ─── 紙の上に描くものの色（PV-1c 追記 1） ─────────────────────────────────────────────

/**
 * 右の欄の紙の絵（判型・向き・段・柱・ノンブル、小さなページの図）の紙の色。テーマに依らず白い紙（`ExportPreviewWindowRoot.css`
 * の `--pv-paper` と同じ）。
 */
export const PREVIEW_PAPER_COLOR = '#fffdf9'
/** 紙の上の線・印の色（テーマに依らない墨。紙に対して 3:1 以上。CSS の `--pv-ink` と同じ）。 */
export const PREVIEW_PAPER_INK = '#6e6a63'
/** 紙の上の図形に求めるコントラスト（WCAG の図形の 3:1）。 */
export const PAPER_MARK_MIN_CONTRAST = 3
/** 暗くするときの 1 歩の比。 */
const PAPER_ACCENT_STEP = 0.92

/** 2 つの色のコントラスト比（WCAG）。読めなければ 1。 */
export function contrastRatio(a: string, b: string): number {
  const x = parseCssRgb(a)
  const y = parseCssRgb(b)
  if (!x || !y) return 1
  const [hi, lo] = [relativeLuminance(x), relativeLuminance(y)].sort((p, q) => q - p)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * 紙の上のアクセント（選んでいる印・開いている場所）。テーマのアクセントを、紙に対して 3:1 以上になるまで暗くした色
 * （`#rrggbb`）。読めなければ mist のアクセントから作る。
 */
export function derivePaperAccent(theme: ExportPreviewUiTheme | null): string {
  let color = parseCssRgb((theme ?? EXPORT_PREVIEW_UI_THEME_FALLBACK).accent) ?? parseCssRgb(EXPORT_PREVIEW_UI_THEME_FALLBACK.accent)!
  for (let step = 0; step < 60 && contrastRatio(toHex(color), PREVIEW_PAPER_COLOR) < PAPER_MARK_MIN_CONTRAST; step += 1) {
    color = { r: color.r * PAPER_ACCENT_STEP, g: color.g * PAPER_ACCENT_STEP, b: color.b * PAPER_ACCENT_STEP }
  }
  return toHex(color)
}
