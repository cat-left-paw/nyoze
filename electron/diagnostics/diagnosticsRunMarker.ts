/**
 * DIAG-LOG1: 動いている印（`running.json`）と、前回の終わり方の判定（D-20〜D-23）。
 *
 * - 起動の時（多重起動の錠を取った後）に印を書き、正常な終わり（`quit`）の最後に消す。印は、記録がオフでも書く
 *   （前回の終わり方の判定と、後の復元の入り口に要る）。
 * - 起動の時に印が残っていれば、前回は正常に終わっていない。前回の回の最後の行を読み、最後のほうに
 *   `session-end` があれば OS の終了（`os-shutdown`）、最後が `suspend` なら スリープのまま（`suspend`）、
 *   それ以外は `abnormal` とする。
 *
 * 判定（`judgePreviousEnd`）と、ログの後ろの読み方（`summarizeLogTail`）は純粋。ファイルを読む部分は薄くする。
 */

import {
  diagnosticsPath,
  MARKER_FILE_NAME,
  MARKER_TEMP_FILE_NAME,
  parseDiagnosticsFileName,
  partFileName,
  RUN_ID_PATTERN,
  type DiagnosticsFs,
} from "./diagnosticsFs";
import { isDiagnosticsEventName } from "./diagnosticsVocabulary";

export type MarkerContent = { runId: string; pid: number; startT: string };

export function serializeMarker(marker: MarkerContent): string {
  return `${JSON.stringify({ v: 1, runId: marker.runId, pid: marker.pid, startT: marker.startT })}\n`;
}

export type MarkerRead = { kind: "absent" } | { kind: "broken" } | ({ kind: "ok" } & MarkerContent);

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** 印の中身を読む（`null` は印が無い）。形が違えば `broken`。 */
export function parseMarker(text: string | null): MarkerRead {
  if (text === null) return { kind: "absent" };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: "broken" };
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return { kind: "broken" };
  const record = value as Record<string, unknown>;
  if (typeof record.runId !== "string" || !RUN_ID_PATTERN.test(record.runId)) return { kind: "broken" };
  if (typeof record.pid !== "number" || !Number.isInteger(record.pid) || record.pid < 0) return { kind: "broken" };
  if (typeof record.startT !== "string" || !ISO_TIME.test(record.startT)) return { kind: "broken" };
  return { kind: "ok", runId: record.runId, pid: record.pid, startT: record.startT };
}

export type TailSummary = {
  /** 最後に読めた行の出来事（決めた語でなければ `unknown`）。読めた行が無ければ `null`。 */
  lastEv: string | null;
  lastT: string | null;
  lastUp: number | null;
  /** 最後のほうに `session-end` があったか。 */
  sessionEnd: boolean;
  /** `suspend` の後に `resume` が無いまま終わったか。 */
  suspended: boolean;
  /** 読めなかった行の数（書きかけの行など）。 */
  brokenLines: number;
};

/** 見る行の数（最後のほう）。 */
export const TAIL_LINES = 200;

/** ログの後ろ（複数の部分を古い順につないだ文字列でもよい）から、最後の出来事などを読む。 */
export function summarizeLogTail(text: string | null): TailSummary {
  const summary: TailSummary = { lastEv: null, lastT: null, lastUp: null, sessionEnd: false, suspended: false, brokenLines: 0 };
  if (text === null) return summary;
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  const window = lines.slice(-TAIL_LINES);
  let lastSuspendOrResume: "suspend" | "resume" | null = null;
  for (const line of window) {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      summary.brokenLines += 1;
      continue;
    }
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      summary.brokenLines += 1;
      continue;
    }
    const record = value as Record<string, unknown>;
    const ev = isDiagnosticsEventName(record.ev) ? record.ev : "unknown";
    summary.lastEv = ev;
    summary.lastT = typeof record.t === "string" && ISO_TIME.test(record.t) ? record.t : null;
    summary.lastUp = typeof record.up === "number" && Number.isFinite(record.up) && record.up >= 0 ? Math.round(record.up) : null;
    if (ev === "session-end") summary.sessionEnd = true;
    if (ev === "suspend" || ev === "resume") lastSuspendOrResume = ev;
  }
  summary.suspended = lastSuspendOrResume === "suspend";
  return summary;
}

export type PreviousEnd =
  | { end: "clean" }
  | {
      end: "abnormal" | "os-shutdown" | "suspend";
      runId?: string;
      markerBroken?: true;
      lastEv: string | null;
      lastT?: string;
      uptimeMs?: number;
      startT?: string;
      sinceStartMs?: number;
      brokenLines?: number;
    };

/** 前回の終わり方（純粋）。`tail` は前回の回のログの後ろ（無ければ `null`）。 */
export function judgePreviousEnd(marker: MarkerRead, tail: TailSummary | null, nowMs: number): PreviousEnd {
  if (marker.kind === "absent") return { end: "clean" };
  const summary = tail ?? summarizeLogTail(null);
  const end = summary.sessionEnd ? "os-shutdown" : summary.suspended ? "suspend" : "abnormal";
  const result: PreviousEnd = { end, lastEv: summary.lastEv };
  if (marker.kind === "ok") {
    result.runId = marker.runId;
    result.startT = marker.startT;
    const started = Date.parse(marker.startT);
    if (Number.isFinite(started) && nowMs >= started) result.sinceStartMs = nowMs - started;
  } else {
    result.markerBroken = true;
  }
  if (summary.lastT !== null) result.lastT = summary.lastT;
  if (summary.lastUp !== null) result.uptimeMs = summary.lastUp;
  if (summary.brokenLines > 0) result.brokenLines = summary.brokenLines;
  return result;
}

/** 前回の回のログの後ろとして読む長さ（部分ごと）。 */
const TAIL_BYTES = 64 * 1024;
const MARKER_MAX_BYTES = 4096;

/**
 * 前回の回を読む（薄い fs）。印が読めれば、その回のログ。印が壊れていれば、今の回より前の最も新しい回のログ。
 * 新しい 2 つの部分の後ろを、古い順につないで読む（部分が切り替わった直後でも、最後のほうが読めるように）。
 */
/** 印を読む。あるが大きすぎる・読めない印は `broken`（無い印とは扱わない）。 */
export function readMarker(fs: DiagnosticsFs, dir: string): MarkerRead {
  const read = fs.readSmall(diagnosticsPath(dir, MARKER_FILE_NAME), MARKER_MAX_BYTES);
  if (read.state === "absent") return { kind: "absent" };
  if (read.state === "unreadable") return { kind: "broken" };
  return parseMarker(read.text);
}

export function readPreviousRun(
  fs: DiagnosticsFs,
  dir: string,
  currentRunId: string,
): { marker: MarkerRead; tail: TailSummary | null; previousRunId: string | null; previousHasLog: boolean } {
  const marker = readMarker(fs, dir);
  if (marker.kind === "absent") return { marker, tail: null, previousRunId: null, previousHasLog: false };
  let files: string[] = [];
  try {
    files = fs.list(dir);
  } catch {
    files = [];
  }
  const partsByRun = new Map<string, number[]>();
  for (const name of files) {
    const parsed = parseDiagnosticsFileName(name);
    if (!parsed || parsed.kind !== "part" || parsed.runId === currentRunId) continue;
    const list = partsByRun.get(parsed.runId) ?? [];
    list.push(parsed.part);
    partsByRun.set(parsed.runId, list);
  }
  const previousRunId =
    marker.kind === "ok"
      ? marker.runId
      : ([...partsByRun.keys()].sort().pop() ?? null);
  if (previousRunId === null) return { marker, tail: null, previousRunId: null, previousHasLog: false };
  const parts = (partsByRun.get(previousRunId) ?? []).sort((a, b) => a - b).slice(-2);
  // 前の回の記録がオフだった（ログのファイルが無い）。
  if (parts.length === 0) return { marker, tail: summarizeLogTail(null), previousRunId, previousHasLog: false };
  let text = "";
  for (const part of parts) {
    try {
      const chunk = fs.readTail(diagnosticsPath(dir, partFileName(previousRunId, part)), TAIL_BYTES);
      if (chunk === null) continue;
      // 途中から読んだときの最初の行は切れているので捨てる。
      const body = chunk.truncated ? chunk.text.slice(chunk.text.indexOf("\n") + 1) : chunk.text;
      if (body === "") continue;
      text += body.endsWith("\n") ? body : `${body}\n`;
    } catch {
      // 読めない部分は飛ばす。
    }
  }
  return { marker, tail: summarizeLogTail(text), previousRunId, previousHasLog: true };
}

/** 今の回の印を書く。書けなくても例外を出さない（`false`）。 */
export function writeMarker(fs: DiagnosticsFs, dir: string, marker: MarkerContent): boolean {
  try {
    fs.mkdirp(dir);
    fs.writeReplace(diagnosticsPath(dir, MARKER_FILE_NAME), diagnosticsPath(dir, MARKER_TEMP_FILE_NAME), serializeMarker(marker));
    return true;
  } catch {
    return false;
  }
}

/** 正常な終わりの最後に印を消す。今の回の印でなければ消さない。 */
export function removeMarker(fs: DiagnosticsFs, dir: string, runId: string): boolean {
  try {
    const current = readMarker(fs, dir);
    if (current.kind === "ok" && current.runId !== runId) return false;
    fs.remove(diagnosticsPath(dir, MARKER_FILE_NAME));
    return true;
  } catch {
    return false;
  }
}
