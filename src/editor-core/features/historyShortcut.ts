/**
 * Undo / Redoのshortcutの割り当てとAltGrの拒否（Host・PIS・Edit menuが共有する正本）。
 * LOCAL-WINDOW-RETIRE1（2026-11）で、Local Windowのhistory handoffの判定（`resolveLocalImeHistoryHandoff`）と
 * Local Windowのkeydown用の分類（`classifyLocalImeHistoryShortcut`）を撤去した。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeHistoryHandoffState.ts`）。
 */
export type HistoryOperation = 'undo' | 'redo'

/**
 * LOCAL-WINDOW-WINDOWS1: `getModifierState('AltGraph')`の観測結果（typed）。
 *
 * `indeterminate`は「AltGrかどうかを識別できなかった」状態で、**AltGr扱い（拒否）へ
 * 収束させる**。ここをfalse相当へ倒すとAltGr中のCtrl+Zを許してしまうため、
 * fail-openにしない。
 */
export type AltGraphState = 'off' | 'on' | 'indeterminate'

/** `getModifierState`が無い / throwするeventは`indeterminate`（= 拒否側）。 */
export function readAltGraphState(
  event: Pick<KeyboardEvent, 'getModifierState'>,
): AltGraphState {
  if (typeof event.getModifierState !== 'function') return 'indeterminate'
  try {
    return event.getModifierState('AltGraph') ? 'on' : 'off'
  } catch {
    return 'indeterminate'
  }
}

/** classifierへ渡すboolean。`off`だけがfalse（＝shortcutを許可してよい）。 */
export function isAltGraphBlocking(state: AltGraphState): boolean {
  return state !== 'off'
}

export type HistoryChordProbe = {
  readonly key: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
  /**
   * LOCAL-WINDOW-WINDOWS1: `getModifierState('AltGraph')`。
   *
   * Windows AltGrは`ctrlKey` + `altKey`として届くが、その暗黙依存を契約にしない。
   * AltGrは**すべてのhistory shortcutより先に**拒否し、通常文字入力を`beforeinput`へ委ねる。
   * 識別不能（`readAltGraphState`が`indeterminate`）も`true`で渡すこと。
   */
  readonly altGraphKey?: boolean
}

/**
 * `Cmd/Ctrl+Z`、`Cmd/Ctrl+Shift+Z`、`Ctrl+Y`を同じtyped operationへ正規化する**唯一の正本**。
 *
 * host PM（Edit menu keyboard capture）、PISの入力面、Edit menu accelerator IPCが
 * この1つを共有する。片方だけがCtrl+Yを知っている、片方だけがAltGrを拒否する、という
 * ownership差を作らないための共有classifierである。
 *
 * `Ctrl+Y`はWindows標準のRedoなので`ctrlKey`限定にし、`Cmd+Y` / `Ctrl+Shift+Y`は対象外。
 */
export function classifyHistoryChord(
  probe: HistoryChordProbe,
): HistoryOperation | null {
  // AltGrは全history shortcutより先に拒否する（printableはbeforeinputが正本）。
  if (probe.altGraphKey === true) return null
  if (probe.key === 'Process' || probe.key === 'Unidentified') return null
  if ((!probe.metaKey && !probe.ctrlKey) || probe.altKey) return null
  const key = probe.key.toLowerCase()
  if (key === 'z') return probe.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && probe.ctrlKey && !probe.metaKey && !probe.shiftKey) return 'redo'
  return null
}
