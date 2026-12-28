/**
 * DIAG-LOG1: 起動の前に settings.json から読む、診断ログの設定と、見出しに書く設定の一部。
 *
 * `app.whenReady()` より前に呼ぶので、`rendererAccessibilityStartup.ts`・`classicInputStartup.ts` と同じく同期で読む。
 * schema の正本は既存の `sanitizeSettingsJson()` で、ここに第二の schema を作らない。読めない・壊れている時は、
 * 記録は既定のオン（`DEFAULT_DIAGNOSTICS_LOG_ENABLED`）、見出しの設定は空にする。
 *
 * 見出しに書くのは、真偽・決まった語の設定だけ（入力の方式、アクセシビリティ無効、ルビの表示、言語、
 * 縦書き・横書きの既定）。利用者が名前を付けられるもの（テーマの名前など）は書かない。
 */

import fs from "node:fs";
import { DEFAULT_DIAGNOSTICS_LOG_ENABLED } from "../../src/settings/defaults";
import type { SettingsJson } from "../../src/settings/types";
import { MAX_SETTINGS_FILE_SIZE, sanitizeSettingsJson } from "../settingsSanitizer";

export type DiagnosticsHeaderSettings = {
  inputMethod: "pis" | "classic";
  disableRendererAccessibilitySetting?: boolean;
  rubyVisible?: boolean;
  uiLanguage?: "ja" | "en" | "mixed";
  writingModeNovel?: string;
  writingModeArticle?: string;
  writingModeUnset?: string;
};

export type DiagnosticsStartupSettings = {
  enabled: boolean;
  header: DiagnosticsHeaderSettings;
};

/** sanitize 済みの設定から（純粋）。 */
export function resolveDiagnosticsStartupSettings(sanitized: SettingsJson | null): DiagnosticsStartupSettings {
  if (!sanitized) return { enabled: DEFAULT_DIAGNOSTICS_LOG_ENABLED, header: { inputMethod: "pis" } };
  const header: DiagnosticsHeaderSettings = {
    inputMethod: sanitized.classicInputEnabled === true ? "classic" : "pis",
  };
  if (typeof sanitized.disableRendererAccessibilityOnWindows === "boolean") {
    header.disableRendererAccessibilitySetting = sanitized.disableRendererAccessibilityOnWindows;
  }
  if (typeof sanitized.rubyVisible === "boolean") header.rubyVisible = sanitized.rubyVisible;
  if (sanitized.uiLanguageMode === "ja" || sanitized.uiLanguageMode === "en" || sanitized.uiLanguageMode === "mixed") {
    header.uiLanguage = sanitized.uiLanguageMode;
  }
  const writingMode = (value: unknown): string | undefined =>
    value === "vertical-rl" || value === "horizontal-tb" ? value : undefined;
  const novel = writingMode(sanitized.defaultNovelWritingMode);
  const article = writingMode(sanitized.defaultArticleWritingMode);
  const unset = writingMode(sanitized.defaultUnsetDocumentWritingMode);
  if (novel) header.writingModeNovel = novel;
  if (article) header.writingModeArticle = article;
  if (unset) header.writingModeUnset = unset;
  return {
    enabled: typeof sanitized.diagnosticsLogEnabled === "boolean" ? sanitized.diagnosticsLogEnabled : DEFAULT_DIAGNOSTICS_LOG_ENABLED,
    header,
  };
}

/** 欠損・破損・巨大ファイル・読み取り失敗は、既定（記録はオン）へ倒す。 */
export function readDiagnosticsStartupSettings(settingsJsonPath: string): DiagnosticsStartupSettings {
  try {
    const stat = fs.statSync(settingsJsonPath);
    if (!stat.isFile() || stat.size > MAX_SETTINGS_FILE_SIZE) return resolveDiagnosticsStartupSettings(null);
    return resolveDiagnosticsStartupSettings(sanitizeSettingsJson(JSON.parse(fs.readFileSync(settingsJsonPath, "utf8"))));
  } catch {
    return resolveDiagnosticsStartupSettings(null);
  }
}
