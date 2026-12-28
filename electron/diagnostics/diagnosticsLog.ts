/**
 * DIAG-LOG1: 診断ログの書き込み（部分の切り替え・残す数・頻度の上限）。fs と時計は差し替えられる。
 *
 * - 1 件ずつ、開いた fd へ同期で追記する（`fsync` はしない。D-3）。
 * - 1 つの部分は `partMaxBytes` まで。超える行は次の部分へ書く（行を部分の間で分けない）。最初の部分（見出し）と、
 *   新しい 2 つだけを残す（1 回の起動で最大約 3 部分。D-10）。
 * - 起動の回は、正常の回を新しい `keepNormalRuns` 回（今の回を含む）、正常に終わらなかった回を別に新しい
 *   `keepAbnormalRuns` 回まで残す（D-11）。
 * - 書けない時（フォルダーが作れない・容量がない・書き込みの失敗）は、黙ってその起動の記録を止める（例外を外へ出さない）。
 */

import {
  abnormalFileName,
  diagnosticsPath,
  MARKER_FILE_NAME,
  parseDiagnosticsFileName,
  partFileName,
  type DiagnosticsFs,
} from "./diagnosticsFs";
import { createRateLimiter, DIAGNOSTICS_RATE_LIMITS, type RateLimitRule } from "./diagnosticsRateLimit";
import type { DiagnosticsEventName, DiagnosticsProcessKind } from "./diagnosticsVocabulary";

export const DEFAULT_PART_MAX_BYTES = 1024 * 1024;
export const DEFAULT_KEEP_NORMAL_RUNS = 20;
export const DEFAULT_KEEP_ABNORMAL_RUNS = 10;
/** 1 行の上限。超える行は、中身を捨てて `truncated` だけを書く。 */
export const MAX_LINE_BYTES = 16 * 1024;

export type DiagnosticsClock = {
  /** UTC の時刻（ミリ秒）。 */
  nowMs: () => number;
  /** main の起動からの単調な時刻（ミリ秒）。 */
  uptimeMs: () => number;
};

export type RunRetentionLimits = { keepNormalRuns: number; keepAbnormalRuns: number };

/**
 * 消すファイルを決める（純粋）。今の回のファイルは消さない（部分の整理は書き込みの側が行う）。
 * 決まりに合わない名前のファイルと、印（`running.json`）には触らない。
 */
export function planRunRetention(files: readonly string[], currentRunId: string, limits: RunRetentionLimits): string[] {
  const partsByRun = new Map<string, number[]>();
  const abnormalRuns = new Set<string>();
  const allRuns = new Set<string>();
  for (const name of files) {
    const parsed = parseDiagnosticsFileName(name);
    if (!parsed || parsed.kind === "marker" || parsed.kind === "marker-tmp") continue;
    if (parsed.runId === currentRunId) continue;
    allRuns.add(parsed.runId);
    if (parsed.kind === "abnormal") {
      abnormalRuns.add(parsed.runId);
    } else {
      const list = partsByRun.get(parsed.runId) ?? [];
      list.push(parsed.part);
      partsByRun.set(parsed.runId, list);
    }
  }
  const newestFirst = [...allRuns].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const keep = new Set<string>();
  // 今の回は正常の回として 1 つ数える（今の回は消さない）。
  let normalSlots = Math.max(0, limits.keepNormalRuns - 1);
  let abnormalSlots = Math.max(0, limits.keepAbnormalRuns);
  for (const runId of newestFirst) {
    if (abnormalRuns.has(runId)) {
      if (abnormalSlots > 0) {
        keep.add(runId);
        abnormalSlots -= 1;
      }
    } else if (normalSlots > 0) {
      keep.add(runId);
      normalSlots -= 1;
    }
  }
  const remove: string[] = [];
  for (const runId of newestFirst) {
    const parts = (partsByRun.get(runId) ?? []).slice().sort((a, b) => a - b);
    if (!keep.has(runId)) {
      for (const part of parts) remove.push(partFileName(runId, part));
      if (abnormalRuns.has(runId)) remove.push(abnormalFileName(runId));
      continue;
    }
    // 残す回でも、最初の部分と新しい 2 つの外は消す（途中で落ちて整理が済まなかった場合の後始末）。
    const newest = parts.slice(-2);
    for (const part of parts) {
      if (part !== 0 && !newest.includes(part)) remove.push(partFileName(runId, part));
    }
  }
  return remove;
}

export type DiagnosticsLogOptions = {
  dir: string;
  fs: DiagnosticsFs;
  clock: DiagnosticsClock;
  runId: string;
  partMaxBytes?: number;
  retention?: RunRetentionLimits;
  rateLimits?: Readonly<Record<string, RateLimitRule>>;
};

export type DiagnosticsLog = {
  readonly runId: string;
  isEnabled: () => boolean;
  /** 書き込みに失敗して止まったか。 */
  isFailed: () => boolean;
  /** 頻度の上限を通して 1 件書く。書いたら `true`。 */
  record: (ev: DiagnosticsEventName, p: DiagnosticsProcessKind, fields?: Record<string, unknown>) => boolean;
  /** 起動の始めに呼ぶ: 古い回を整理し、見出しを書く（記録がオンのときだけ）。 */
  begin: (header: Record<string, unknown>) => void;
  /** 記録を再開する（`log-resumed` を 1 件）。 */
  enable: (fields: Record<string, unknown>) => void;
  /** 記録を止める（その場で。fd を閉じる）。 */
  disable: () => void;
  /** 数えただけの分を `dropped` の出来事として書く。 */
  flushDropped: (force: boolean) => void;
  /** 正常な終わり: 数えた分を書き、`run-end` を書いて閉じる。 */
  end: (fields?: Record<string, unknown>) => void;
  /**
   * 診断の情報を消す（印 `running.json` 以外の、決まりに合う名前のファイルを全部）。記録がオンなら、新しい最初の
   * 部分へ `log-resumed` を書いて続ける。消せなかったファイルがあれば `false`。
   */
  clear: (resumeFields: Record<string, unknown>) => boolean;
  /** 前回の回へ、正常に終わらなかった目印を付ける。 */
  markAbnormal: (runId: string) => void;
  /** 試験と性能の確かめ用。 */
  stats: () => { part: number; bytesInPart: number; linesWritten: number };
};

export function createDiagnosticsLog(options: DiagnosticsLogOptions, initiallyEnabled: boolean): DiagnosticsLog {
  const { dir, fs, clock, runId } = options;
  const partMaxBytes = options.partMaxBytes ?? DEFAULT_PART_MAX_BYTES;
  const retention = options.retention ?? {
    keepNormalRuns: DEFAULT_KEEP_NORMAL_RUNS,
    keepAbnormalRuns: DEFAULT_KEEP_ABNORMAL_RUNS,
  };
  const limiter = createRateLimiter(options.rateLimits ?? DIAGNOSTICS_RATE_LIMITS);

  let enabled = initiallyEnabled;
  let failed = false;
  let fd: number | null = null;
  let part = 0;
  let bytesInPart = 0;
  let linesWritten = 0;
  let dirReady = false;

  const fail = () => {
    failed = true;
    if (fd !== null) {
      try {
        fs.close(fd);
      } catch {
        // 閉じられなくても、もう書かない。
      }
      fd = null;
    }
  };

  const ensureDir = () => {
    if (dirReady) return;
    fs.mkdirp(dir);
    dirReady = true;
  };

  const openPart = (index: number) => {
    ensureDir();
    const opened = fs.openAppend(diagnosticsPath(dir, partFileName(runId, index)));
    fd = opened.fd;
    part = index;
    bytesInPart = opened.size;
  };

  const writeLine = (line: string): boolean => {
    if (failed) return false;
    try {
      const lineBytes = Buffer.byteLength(line, "utf8");
      if (fd === null) openPart(part);
      if (bytesInPart > 0 && bytesInPart + lineBytes > partMaxBytes) {
        const previousFd = fd;
        fd = null;
        if (previousFd !== null) fs.close(previousFd);
        openPart(part + 1);
        // 最初の部分と、新しい 2 つ（part と part - 1）を残す。
        const stale = part - 2;
        if (stale >= 1) fs.remove(diagnosticsPath(dir, partFileName(runId, stale)));
      }
      fs.write(fd as number, line);
      bytesInPart += lineBytes;
      linesWritten += 1;
      return true;
    } catch {
      fail();
      return false;
    }
  };

  const buildLine = (ev: string, p: string, fields: Record<string, unknown> | undefined): string => {
    const record: Record<string, unknown> = {
      t: new Date(clock.nowMs()).toISOString(),
      up: Math.max(0, Math.round(clock.uptimeMs())),
      ev,
      p,
    };
    if (fields) {
      for (const key of Object.keys(fields)) {
        if (key === "t" || key === "up" || key === "ev" || key === "p") continue;
        const value = fields[key];
        if (value !== undefined) record[key] = value;
      }
    }
    let line: string;
    try {
      line = `${JSON.stringify(record)}\n`;
    } catch {
      line = `${JSON.stringify({ t: record.t, up: record.up, ev, p, truncated: true })}\n`;
    }
    if (Buffer.byteLength(line, "utf8") > MAX_LINE_BYTES) {
      line = `${JSON.stringify({ t: record.t, up: record.up, ev, p, truncated: true })}\n`;
    }
    return line;
  };

  const writeEvent = (ev: string, p: string, fields?: Record<string, unknown>): boolean => {
    if (!enabled || failed) return false;
    return writeLine(buildLine(ev, p, fields));
  };

  const flushDropped = (force: boolean) => {
    if (!enabled || failed) return;
    for (const pending of limiter.flush(clock.uptimeMs(), force)) {
      writeEvent("dropped", "main", { of: pending.of, n: pending.n, ...(pending.maxMs !== undefined ? { maxMs: pending.maxMs } : {}) });
    }
  };

  const record: DiagnosticsLog["record"] = (ev, p, fields) => {
    if (!enabled || failed) return false;
    const ms = fields && typeof fields.ms === "number" ? fields.ms : undefined;
    const decision = limiter.admit(ev, clock.uptimeMs(), ms);
    if (!decision.write) return false;
    const merged = Object.keys(decision.extra).length > 0 ? { ...(fields ?? {}), ...decision.extra } : fields;
    return writeEvent(ev, p, merged);
  };

  const prune = () => {
    let files: string[];
    try {
      files = fs.list(dir);
    } catch {
      return;
    }
    for (const name of planRunRetention(files, runId, retention)) {
      try {
        fs.remove(diagnosticsPath(dir, name));
      } catch {
        // 消せなくても、記録は続ける（次の起動でまた試す）。
      }
    }
  };

  const closeFd = () => {
    if (fd === null) return;
    const previousFd = fd;
    fd = null;
    try {
      fs.close(previousFd);
    } catch {
      // 閉じられなくても続ける。
    }
  };

  return {
    runId,
    isEnabled: () => enabled,
    isFailed: () => failed,
    record,
    begin: (header) => {
      if (!enabled || failed) return;
      try {
        ensureDir();
      } catch {
        fail();
        return;
      }
      prune();
      writeEvent("run-start", "main", { runId, ...header });
    },
    enable: (fields) => {
      if (enabled) return;
      enabled = true;
      writeEvent("log-resumed", "main", { runId, ...fields });
    },
    disable: () => {
      if (!enabled) return;
      enabled = false;
      closeFd();
    },
    flushDropped,
    end: (fields) => {
      flushDropped(true);
      writeEvent("run-end", "main", fields);
      closeFd();
    },
    clear: (resumeFields) => {
      closeFd();
      let ok = true;
      let files: string[] = [];
      try {
        files = fs.list(dir);
      } catch {
        files = [];
      }
      for (const name of files) {
        const parsed = parseDiagnosticsFileName(name);
        if (!parsed || name === MARKER_FILE_NAME || parsed.kind === "marker") continue;
        try {
          fs.remove(diagnosticsPath(dir, name));
        } catch {
          ok = false;
        }
      }
      part = 0;
      bytesInPart = 0;
      if (enabled && !failed) writeEvent("log-resumed", "main", { runId, ...resumeFields });
      return ok;
    },
    markAbnormal: (previousRunId) => {
      if (!enabled || failed) return;
      try {
        ensureDir();
        const opened = fs.openAppend(diagnosticsPath(dir, abnormalFileName(previousRunId)));
        fs.close(opened.fd);
      } catch {
        // 目印が書けなくても、記録は続ける（残す数の分け方が変わるだけ）。
      }
    },
    stats: () => ({ part, bytesInPart, linesWritten }),
  };
}
