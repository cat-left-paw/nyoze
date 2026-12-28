/**
 * DIAG-LOG1: 起動の回の始まりと終わり（印・前回の終わり方・古い回の整理・見出し・`run-end`）。
 *
 * main の受け口（`diagnosticsMainWiring.ts`）と単体の試験が、同じ順で使う。順は次のとおり。
 * 1. 前回の印とログの後ろを読み、前回の終わり方を決める（記録がオフでも決める）。
 * 2. 今の回の印を書く（記録がオフでも書く）。
 * 3. 記録がオンなら: 前回が正常に終わっておらずログが残っていれば目印（`.abnormal`）を付け、古い回を整理し、
 *    見出し（`run-start`）を書く。
 */

import type { DiagnosticsFs } from "./diagnosticsFs";
import { createDiagnosticsLog, type DiagnosticsClock, type DiagnosticsLog, type RunRetentionLimits } from "./diagnosticsLog";
import { judgePreviousEnd, readPreviousRun, removeMarker, writeMarker, type PreviousEnd } from "./diagnosticsRunMarker";

export type BeginDiagnosticsRunInput = {
  fs: DiagnosticsFs;
  dir: string;
  clock: DiagnosticsClock;
  runId: string;
  pid: number;
  enabled: boolean;
  /** 見出しの項目（前回の終わり方を受けて作る）。 */
  header: (previousEnd: PreviousEnd) => Record<string, unknown>;
  partMaxBytes?: number;
  retention?: RunRetentionLimits;
};

export type DiagnosticsRun = {
  log: DiagnosticsLog;
  previousEnd: PreviousEnd;
  previousRunId: string | null;
};

export function beginDiagnosticsRun(input: BeginDiagnosticsRunInput): DiagnosticsRun {
  const { fs, dir, clock, runId } = input;
  const log = createDiagnosticsLog(
    { dir, fs, clock, runId, partMaxBytes: input.partMaxBytes, retention: input.retention },
    input.enabled,
  );
  let previousEnd: PreviousEnd = { end: "clean" };
  let previousRunId: string | null = null;
  let previousHasLog = false;
  try {
    const previous = readPreviousRun(fs, dir, runId);
    previousEnd = judgePreviousEnd(previous.marker, previous.tail, clock.nowMs());
    previousRunId = previous.previousRunId;
    previousHasLog = previous.previousHasLog;
  } catch {
    previousEnd = { end: "clean" };
  }
  writeMarker(fs, dir, { runId, pid: input.pid, startT: new Date(clock.nowMs()).toISOString() });
  // 目印は、前の回のログが残っているときだけ付ける（記録がオフだった回には、空の目印を作らない）。
  if (previousEnd.end !== "clean" && previousRunId && previousHasLog) log.markAbnormal(previousRunId);
  log.begin(input.header(previousEnd));
  return { log, previousEnd, previousRunId };
}

/** 正常な終わりの最後: `run-end` を書いて閉じ、印を消す。 */
export function endDiagnosticsRun(fs: DiagnosticsFs, dir: string, log: DiagnosticsLog): void {
  try {
    log.end({});
  } catch {
    // 書けなくても、印は消す。
  }
  removeMarker(fs, dir, log.runId);
}
