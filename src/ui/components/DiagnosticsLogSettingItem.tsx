/**
 * DIAG-LOG1: 表示設定の「サポート」の節の、診断ログの項目（切り替え・説明・「いまある診断情報を消す」）。
 */

import type { UiTextKey, UiTextVariant } from "../i18n/uiText";
import { useDiagnosticsLogSetting } from "../hooks/useDiagnosticsLogSetting";

type Props = {
  t: (key: UiTextKey, variant?: UiTextVariant) => string;
};

export function DiagnosticsLogSettingItem({ t }: Props) {
  const { enabled, changeEnabled, clearDiagnostics, clearStatus } = useDiagnosticsLogSetting();
  return (
    <div className="setting-item" data-testid="settings-diagnostics-log">
      <div className="setting-item-info">
        <label className="setting-checkbox-label">
          <input
            type="checkbox"
            data-testid="settings-diagnostics-log-toggle"
            checked={enabled}
            onChange={(event) => changeEnabled(event.target.checked)}
          />
          {t("displaySettings.support.diagnosticsLog")}
        </label>
        <div className="setting-item-desc setting-item-desc-multiline">
          {t("displaySettings.support.diagnosticsLog", "helper")}
        </div>
      </div>
      <div className="setting-item-control">
        <button
          type="button"
          className="font-register-btn"
          data-testid="settings-diagnostics-clear"
          onClick={() => void clearDiagnostics()}
        >
          {t("displaySettings.support.clearDiagnostics")}
        </button>
        {clearStatus !== "idle" && (
          <span className="slider-value" data-testid="settings-diagnostics-clear-status">
            {clearStatus === "done"
              ? t("displaySettings.support.clearDiagnosticsDone")
              : t("displaySettings.support.clearDiagnosticsFailed")}
          </span>
        )}
      </div>
    </div>
  );
}
