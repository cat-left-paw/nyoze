/**
 * DIAG-LOG1: 表示設定を開いた・閉じたを、診断ログへ送る（`display-settings`）。
 * 開閉が変わったときだけ送る（StrictMode の 2 回の effect でも 1 回）。
 */

import { useEffect, useRef } from "react";
import { recordRendererDiagnostics } from "../diagnostics/rendererDiagnostics";

export function useDisplaySettingsDiagnostics(open: boolean): void {
  const lastRecorded = useRef(false);
  useEffect(() => {
    if (open === lastRecorded.current) return;
    lastRecorded.current = open;
    recordRendererDiagnostics("display-settings", { phase: open ? "open" : "close" });
  }, [open]);
}
