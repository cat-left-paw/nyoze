export type { SelectionCharacterCountStore } from "../hooks/selectionCharacterCountStore";

/**
 * EDITOR-SELECTION-CHARCOUNT1: 選択範囲の文字数を出す（数える）場面。左ペインを閉じている間と、
 * Source Mode・段落プレーン編集の間は出さず、store を購読しない（数えもしない）。
 */
export function shouldShowSelectionCharacterCount(input: {
  leftPaneOpen: boolean;
  sourceModeActive: boolean;
  paragraphPlainActive: boolean;
}): boolean {
  return input.leftPaneOpen && !input.sourceModeActive && !input.paragraphPlainActive;
}

/** `{selected}` と `{total}` を、書式を整えた数で置き換える。 */
export function fillSelectionCharacterCountText(template: string, selected: string, total: string): string {
  return template.replace("{selected}", () => selected).replace("{total}", () => total);
}
