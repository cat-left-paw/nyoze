import type { UiLanguageMode } from "../../settings/types";
import shortcutsEnRaw from "../../../nyoze_shortcuts_en.md?raw";
import shortcutsJaRaw from "../../../nyoze_shortcuts_ja.md?raw";
import { normalizeEmbeddedDocLineEndings } from "./normalizeEmbeddedDocLineEndings";
import {
  resolveShortcutBundleKey,
  type ShortcutBundleKey,
} from "./resolveShortcutBundleKey";

// EDITOR-CHARCOUNT-CRLF1: Windows の clone で作った build でも、改行を LF に揃える。
const shortcutsEn = normalizeEmbeddedDocLineEndings(shortcutsEnRaw);
const shortcutsJa = normalizeEmbeddedDocLineEndings(shortcutsJaRaw);

export type ShortcutReferenceContent = {
  markdown: string;
  bundleKey: ShortcutBundleKey;
};

export function getShortcutReferenceContent(
  uiLanguageMode: UiLanguageMode,
): ShortcutReferenceContent {
  const bundleKey = resolveShortcutBundleKey(uiLanguageMode);
  const markdown = bundleKey === "en" ? shortcutsEn : shortcutsJa;
  return { markdown, bundleKey };
}
