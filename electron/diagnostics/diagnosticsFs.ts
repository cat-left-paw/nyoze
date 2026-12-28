/**
 * DIAG-LOG1: 診断ログが使うファイルの操作（差し替えられる形）と、ファイルの名前の決まり。
 *
 * 置き場所は `<userData>/diagnostics/`。
 * - `running.json`: 動いている印（`diagnosticsRunMarker.ts`）。
 * - `run-<runId>.<n>.jsonl`: 起動の回の部分（0 が最初の部分。見出しを含む）。
 * - `run-<runId>.abnormal`: 正常に終わらなかった回の目印（次の起動が前回の終わり方を判定したときに作る。中身は空）。
 */

import fs from "node:fs";
import path from "node:path";

export const DIAGNOSTICS_DIR_NAME = "diagnostics";
export const MARKER_FILE_NAME = "running.json";
export const MARKER_TEMP_FILE_NAME = "running.json.tmp";

/** 起動の回の番号: UTC の `YYYYMMDD-HHMMSS` と 4 文字の英小文字・数字。 */
export const RUN_ID_PATTERN = /^\d{8}-\d{6}-[a-z0-9]{4}$/;

export function partFileName(runId: string, part: number): string {
  return `run-${runId}.${part}.jsonl`;
}

export function abnormalFileName(runId: string): string {
  return `run-${runId}.abnormal`;
}

export type DiagnosticsFileName =
  | { kind: "part"; runId: string; part: number }
  | { kind: "abnormal"; runId: string }
  | { kind: "marker" }
  | { kind: "marker-tmp" };

/** 診断のフォルダーの中のファイルの名前を読む。決まりに合わなければ `null`（触らない）。 */
export function parseDiagnosticsFileName(name: string): DiagnosticsFileName | null {
  if (name === MARKER_FILE_NAME) return { kind: "marker" };
  if (name === MARKER_TEMP_FILE_NAME) return { kind: "marker-tmp" };
  const part = /^run-(\d{8}-\d{6}-[a-z0-9]{4})\.(\d{1,6})\.jsonl$/.exec(name);
  if (part) return { kind: "part", runId: part[1], part: Number(part[2]) };
  const abnormal = /^run-(\d{8}-\d{6}-[a-z0-9]{4})\.abnormal$/.exec(name);
  if (abnormal) return { kind: "abnormal", runId: abnormal[1] };
  return null;
}

/** 起動の回の番号を作る（`nowMs` は UTC の時刻、`random` は 4 文字の英小文字・数字）。 */
export function createRunId(nowMs: number, random: string): string {
  const date = new Date(nowMs);
  const pad = (value: number, width = 2) => String(value).padStart(width, "0");
  const stamp =
    `${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`;
  const suffix = random.toLowerCase().replace(/[^a-z0-9]/g, "0").padEnd(4, "0").slice(0, 4);
  return `${stamp}-${suffix}`;
}

export type SmallFileRead = { state: "absent" } | { state: "unreadable" } | { state: "ok"; text: string };

export type DiagnosticsFs = {
  mkdirp: (dir: string) => void;
  /** 追記で開く（無ければ作る）。今の大きさも返す。 */
  openAppend: (file: string) => { fd: number; size: number };
  write: (fd: number, text: string) => void;
  close: (fd: number) => void;
  list: (dir: string) => string[];
  remove: (file: string) => void;
  /** 後ろの `maxBytes` だけ読む（UTF-8）。途中から読んだら `truncated`。無ければ `null`。 */
  readTail: (file: string, maxBytes: number) => { text: string; truncated: boolean } | null;
  /** 小さいファイルを読む。無い時は `absent`、あるが大きすぎる・読めない時は `unreadable`。 */
  readSmall: (file: string, maxBytes: number) => SmallFileRead;
  /** 一時のファイルへ書いて名前を変える（印の書き込み）。 */
  writeReplace: (file: string, tempFile: string, text: string) => void;
};

export function createNodeDiagnosticsFs(): DiagnosticsFs {
  return {
    mkdirp: (dir) => {
      fs.mkdirSync(dir, { recursive: true });
    },
    openAppend: (file) => {
      const fd = fs.openSync(file, "a");
      let size = 0;
      try {
        size = fs.fstatSync(fd).size;
      } catch {
        size = 0;
      }
      return { fd, size };
    },
    write: (fd, text) => {
      fs.writeSync(fd, text);
    },
    close: (fd) => {
      fs.closeSync(fd);
    },
    list: (dir) => fs.readdirSync(dir),
    remove: (file) => {
      fs.rmSync(file, { force: true });
    },
    readTail: (file, maxBytes) => {
      let fd: number;
      try {
        fd = fs.openSync(file, "r");
      } catch {
        return null;
      }
      try {
        const size = fs.fstatSync(fd).size;
        const length = Math.min(size, maxBytes);
        const buffer = Buffer.alloc(length);
        fs.readSync(fd, buffer, 0, length, size - length);
        return { text: buffer.toString("utf8"), truncated: size > length };
      } finally {
        fs.closeSync(fd);
      }
    },
    readSmall: (file, maxBytes) => {
      try {
        const stat = fs.statSync(file);
        if (!stat.isFile() || stat.size > maxBytes) return { state: "unreadable" };
        return { state: "ok", text: fs.readFileSync(file, "utf8") };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        return code === "ENOENT" ? { state: "absent" } : { state: "unreadable" };
      }
    },
    writeReplace: (file, tempFile, text) => {
      fs.writeFileSync(tempFile, text, "utf8");
      fs.renameSync(tempFile, file);
    },
  };
}

export function diagnosticsPath(dir: string, name: string): string {
  return path.join(dir, name);
}
