import { useSyncExternalStore } from "react";
import type { UiTextKey } from "../i18n/uiText";
import { fillSelectionCharacterCountText, type SelectionCharacterCountStore } from "./fileExplorerDocInfoCountText";

const subscribeNothing = () => () => {};
const readNothing = (): number | null => null;

/**
 * 左ペインの下の文書情報の 1 行目の数。選択が空（caret・GapCursor）のときは、全体の数だけ（以前と同じ markup）。
 * 選択が空でないときは「選択 N ／ 全体」。選択の数は store から `useSyncExternalStore` で受け、App を描き直さない。
 */
export function FileExplorerDocInfoCount({
  totalText,
  numberLocale,
  t,
  store,
}: {
  /** 全体の数（書式を整えた文字列。以前の表示と同じ）。 */
  totalText: string;
  /** 選択の数の書式（全体の数と同じ locale）。 */
  numberLocale: string;
  t: (key: UiTextKey) => string;
  /** 選択の数の store。null なら出さない（購読しない。Source Mode・段落プレーン編集・左ペインを閉じている間）。 */
  store: SelectionCharacterCountStore | null;
}) {
  const selected = useSyncExternalStore(
    store ? store.subscribe : subscribeNothing,
    store ? store.getSnapshot : readNothing,
    store ? store.getSnapshot : readNothing,
  );
  if (selected === null) {
    return <span className="file-explorer-doc-info-summary-count">{totalText}</span>;
  }
  const selectedText = selected.toLocaleString(numberLocale);
  return (
    <span
      className="file-explorer-doc-info-summary-count"
      aria-label={fillSelectionCharacterCountText(t("explorer.docInfo.selectionCountLabel"), selectedText, totalText)}
    >
      {fillSelectionCharacterCountText(t("explorer.docInfo.selectionCount"), selectedText, totalText)}
    </span>
  );
}
