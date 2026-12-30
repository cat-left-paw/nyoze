/**
 * SMALL-FIXES3: その場で作る文（知らせ・エラー・確認の画面）と、props で言語を受け取っていない小さな対話のための、
 * 「今の UI の言語」の置き場。React も Electron も使わない（main と renderer のそれぞれが、自分の写しを持つ）。
 *
 * - renderer: 窓の根が `useCurrentUiLanguageSync` で合わせる（編集の窓は `App.tsx`、プレビューの窓は
 *   `ExportPreviewWindowRoot.tsx`）。部品は `useCurrentUiText` で読む（言語が変わったら描き直す）。
 * - main: メニューの言語（`currentMenuUiLanguageMode`）を変える所で合わせる。
 * - 合わせる前の値は日本語（unit test など）。
 * - 出した後に言語が変わった知らせは、出した時の言語のまま（次に出す時から変わる）。
 */
import type { UiLanguageMode } from '../../settings/types'
import { getUiText, type UiTextKey } from './uiText'

let currentMode: UiLanguageMode = 'ja'
const listeners = new Set<() => void>()

export function setCurrentUiLanguageMode(next: UiLanguageMode): void {
  if (next === currentMode) return
  currentMode = next
  for (const listener of Array.from(listeners)) listener()
}

export function readCurrentUiLanguageMode(): UiLanguageMode {
  return currentMode
}

export function subscribeCurrentUiLanguageMode(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export type UiTextValues = Readonly<Record<string, string | number>>

/** `{名前}` に値を入れる。値の中の `{…}` や `$&` は、そのままの文字として入る（一度に読み、二度は読まない）。 */
export function fillUiText(template: string, values: UiTextValues): string {
  return template.replace(/\{(\w+)\}/g, (mark, name: string) => (Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : mark))
}

/** 今の言語の、題・ボタン・欄の名前。 */
export function currentUiLabel(key: UiTextKey, values?: UiTextValues): string {
  const text = getUiText(currentMode, key)
  return values ? fillUiText(text, values) : text
}

/** 今の言語の、説明・知らせ・エラーの文（混在の表示では日本語）。 */
export function currentUiMessage(key: UiTextKey, values?: UiTextValues): string {
  const text = getUiText(currentMode, key, 'helper')
  return values ? fillUiText(text, values) : text
}
