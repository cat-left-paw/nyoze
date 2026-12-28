/**
 * DIAG-LOG1: 表示設定の「サポート」の節の、診断ログの切り替え（設定 `diagnosticsLogEnabled`）と
 * 「いまある診断情報を消す」。
 *
 * 設定は settings.json を正本にし（`patchSettingsJson`）、main は `settings:write` で受けてその場で記録を止める・
 * 再開する。表示設定が開いている間だけ使う小さな状態なので、App の state には置かない。
 */

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_DIAGNOSTICS_LOG_ENABLED } from "../../settings/defaults";
import { loadSettingsJson, patchSettingsJson } from "../../settings/storage";

export type DiagnosticsClearStatus = "idle" | "done" | "failed";

export function useDiagnosticsLogSetting() {
  const [enabled, setEnabled] = useState<boolean>(DEFAULT_DIAGNOSTICS_LOG_ENABLED);
  const [clearStatus, setClearStatus] = useState<DiagnosticsClearStatus>("idle");

  useEffect(() => {
    let alive = true;
    void loadSettingsJson().then((settings) => {
      if (alive && typeof settings.diagnosticsLogEnabled === "boolean") setEnabled(settings.diagnosticsLogEnabled);
    });
    return () => {
      alive = false;
    };
  }, []);

  const changeEnabled = useCallback((next: boolean) => {
    setEnabled(next);
    setClearStatus("idle");
    void patchSettingsJson({ diagnosticsLogEnabled: next });
  }, []);

  const clearDiagnostics = useCallback(async () => {
    let ok = false;
    try {
      ok = (await window.nyozeBridge?.diagnostics?.clear()) === true;
    } catch {
      ok = false;
    }
    setClearStatus(ok ? "done" : "failed");
  }, []);

  return { enabled, changeEnabled, clearDiagnostics, clearStatus };
}
