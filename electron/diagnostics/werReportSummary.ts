/**
 * DIAG-LOG1: Windows の異常終了の記録（`Report.wer`）の、種類だけの写し（D-25〜D-27 の一部）。
 *
 * - 前回が正常に終わっていない時、`C:\ProgramData\Microsoft\Windows\WER\ReportArchive` の直下のフォルダーのうち、
 *   名前に Store 版の印（`LeftPawStudio.Ny`）か `Nyoze` を含み、更新の時刻が前回の起動より新しいものを見る。
 * - 中の `Report.wer`（UTF-16LE、BOM あり・なし、CRLF）を読み、`AppName`・`AppPath` の basename・`NsAppName` などで
 *   Nyoze の記録と確かめてから、許可した鍵だけを写す: `EventType`、`EventTime`、`Sig[n]` のうち例外のコード・例外の
 *   データ・落ちたモジュールの名前・版・位置（`Sig[n].Name` の名前で選ぶ。値にパスが入っていたら basename にする）。
 * - 探す時間は 2 秒まで。読めない・見つからない・時間を超えた時は、その旨だけを返す（起動を止めない）。
 *
 * DLL の名前の一覧（`LoadedModule[n]`）・OS の情報・利用者の情報は写さない。
 */

export const WER_SEARCH_TIMEOUT_MS = 2000;
export const WER_MAX_REPORTS = 3;
/** これより大きい `Report.wer` は読まない（`unreadable`）。 */
export const WER_MAX_FILE_BYTES = 4 * 1024 * 1024;
/** 見るフォルダーの数の上限（ReportArchive に古い記録が溜まっていても手間を増やさない）。 */
export const WER_MAX_CANDIDATE_FOLDERS = 64;

export function defaultWerArchiveDir(env: NodeJS.ProcessEnv): string {
  const programData = typeof env.ProgramData === "string" && env.ProgramData !== "" ? env.ProgramData : "C:\\ProgramData";
  return `${programData.replace(/[\\/]+$/, "")}\\Microsoft\\Windows\\WER\\ReportArchive`;
}

/** `Report.wer` のバイト列を文字列にする（UTF-16LE の BOM・BOM なし、UTF-8）。 */
export function decodeWerText(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  // BOM なし: 2 バイト目が 0 なら UTF-16LE（鍵は ASCII で始まる）。
  if (bytes.length >= 2 && bytes[1] === 0x00) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

/** `鍵=値` の行を読む（最初の `=` で分ける。同じ鍵は最初のものを使う）。 */
export function parseWerKeyValues(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split(/\r\n|\r|\n/)) {
    const index = line.indexOf("=");
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    if (!map.has(key)) map.set(key, line.slice(index + 1));
  }
  return map;
}

function basenameOf(value: string): string {
  return value.split(/[\\/]/).pop() ?? "";
}

/** Nyoze の記録か（ほかのアプリの記録は写さない）。 */
export function isNyozeWerReport(map: ReadonlyMap<string, string>): boolean {
  const appName = (map.get("AppName") ?? "").trim().toLowerCase();
  if (appName === "nyoze") return true;
  const appPath = map.get("AppPath");
  if (appPath !== undefined && basenameOf(appPath.trim()).toLowerCase() === "nyoze.exe") return true;
  for (const key of ["NsAppName", "TargetAppId"]) {
    const value = map.get(key);
    if (value !== undefined && value.includes("LeftPawStudio.Nyoze")) return true;
  }
  return false;
}

/** フォルダーの名前が、Nyoze の記録の候補か。 */
export function isWerFolderCandidate(name: string): boolean {
  return name.includes("LeftPawStudio.Ny") || name.toLowerCase().includes("nyoze");
}

type WerSigField = "module" | "moduleVersion" | "offset" | "code" | "data";

/** `Sig[n].Name` の名前（英語・日本語）から、写す項目へ。 */
const WER_SIG_FIELD_BY_NAME: ReadonlyMap<string, WerSigField> = new Map<string, WerSigField>([
  ["Fault Module Name", "module"],
  ["Fault Module Version", "moduleVersion"],
  ["Exception Offset", "offset"],
  ["Exception Code", "code"],
  ["Exception Data", "data"],
  ["障害モジュールの名前", "module"],
  ["障害モジュールのバージョン", "moduleVersion"],
  ["例外オフセット", "offset"],
  ["例外コード", "code"],
  ["例外データ", "data"],
]);

const WER_SIG_VALUE_PATTERN: Readonly<Record<WerSigField, RegExp>> = {
  module: /^[A-Za-z0-9._+-]{1,80}$/,
  moduleVersion: /^[0-9A-Za-z.]{1,40}$/,
  offset: /^[0-9A-Za-z_+.x-]{1,80}$/,
  code: /^[0-9A-Fa-fx]{1,40}$/,
  data: /^[0-9A-Fa-fx]{1,40}$/,
};

export type WerReportSummary = {
  event?: string;
  reportT?: string;
  module?: string;
  moduleVersion?: string;
  offset?: string;
  code?: string;
  data?: string;
  /** 名前で選べなかった `Sig[n]` の数（ほかの言語の記録など）。 */
  unmatchedSigs?: number;
  /** 形が合わず写さなかった値の数。 */
  redacted?: number;
};

/** FILETIME（1601 年からの 100 ナノ秒）を ISO の時刻へ。 */
export function fileTimeToIso(value: string): string | null {
  if (!/^\d{1,20}$/.test(value.trim())) return null;
  try {
    const ms = BigInt(value.trim()) / 10000n - 11644473600000n;
    const date = new Date(Number(ms));
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  } catch {
    return null;
  }
}

/** 許可した鍵だけを写す（Nyoze の記録だと確かめた後に呼ぶ）。 */
export function summarizeWerReport(map: ReadonlyMap<string, string>): WerReportSummary {
  const summary: WerReportSummary = {};
  let redacted = 0;
  let unmatched = 0;
  const eventType = map.get("EventType")?.trim();
  if (eventType !== undefined) {
    if (/^[A-Za-z0-9_]{1,40}$/.test(eventType)) summary.event = eventType;
    else redacted += 1;
  }
  const eventTime = map.get("EventTime");
  if (eventTime !== undefined) {
    const iso = fileTimeToIso(eventTime);
    if (iso) summary.reportT = iso;
    else redacted += 1;
  }
  for (let index = 0; index < 64; index += 1) {
    const name = map.get(`Sig[${index}].Name`);
    if (name === undefined) continue;
    const field = WER_SIG_FIELD_BY_NAME.get(name.trim());
    if (!field) {
      if (!/^(パッケージのフル ネーム|アプリケーション名|アプリケーションのバージョン|アプリケーションのタイムスタンプ|障害モジュールのタイムスタンプ|Package Full Name|Application Name|Application Version|Application Timestamp|Fault Module Timestamp)$/.test(name.trim())) {
        unmatched += 1;
      }
      continue;
    }
    const raw = map.get(`Sig[${index}].Value`);
    if (raw === undefined) continue;
    const value = field === "module" ? basenameOf(raw.trim()) : raw.trim();
    if (WER_SIG_VALUE_PATTERN[field].test(value)) summary[field] = value;
    else redacted += 1;
  }
  if (unmatched > 0) summary.unmatchedSigs = unmatched;
  if (redacted > 0) summary.redacted = redacted;
  return summary;
}

export type WerFs = {
  readdir: (dir: string) => Promise<string[]>;
  stat: (file: string) => Promise<{ mtimeMs: number; size: number; isDirectory: () => boolean; isFile: () => boolean }>;
  readFile: (file: string) => Promise<Uint8Array>;
};

export type WerSearchResult =
  | { status: "ok"; reports: WerReportSummary[] }
  | { status: "none" }
  | { status: "unreadable" }
  | { status: "timeout" };

export type WerSearchOptions = {
  fs: WerFs;
  archiveDir: string;
  /** 前回の起動の時刻（ミリ秒）。これより新しいフォルダーだけを見る。 */
  sinceMs: number;
  timeoutMs?: number;
  maxReports?: number;
  /** 時間の上限の timer（差し替えられる）。取り消しの関数を返す。 */
  startTimer?: (ms: number, callback: () => void) => () => void;
  joinPath?: (dir: string, name: string) => string;
};

const defaultStartTimer = (ms: number, callback: () => void): (() => void) => {
  const timer = setTimeout(callback, ms);
  (timer as { unref?: () => void }).unref?.();
  return () => clearTimeout(timer);
};

const defaultJoin = (dir: string, name: string): string => `${dir.replace(/[\\/]+$/, "")}\\${name}`;

async function searchWer(options: WerSearchOptions, isCancelled: () => boolean): Promise<WerSearchResult> {
  const join = options.joinPath ?? defaultJoin;
  let names: string[];
  try {
    names = await options.fs.readdir(options.archiveDir);
  } catch {
    return { status: "unreadable" };
  }
  const candidates: Array<{ dir: string; mtimeMs: number }> = [];
  let unreadable = 0;
  for (const name of names.filter(isWerFolderCandidate).slice(0, WER_MAX_CANDIDATE_FOLDERS * 4)) {
    if (isCancelled()) return { status: "timeout" };
    const dir = join(options.archiveDir, name);
    try {
      const stat = await options.fs.stat(dir);
      if (stat.isDirectory() && stat.mtimeMs > options.sinceMs) candidates.push({ dir, mtimeMs: stat.mtimeMs });
    } catch {
      unreadable += 1;
    }
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const reports: WerReportSummary[] = [];
  const maxReports = options.maxReports ?? WER_MAX_REPORTS;
  for (const candidate of candidates.slice(0, WER_MAX_CANDIDATE_FOLDERS)) {
    if (reports.length >= maxReports) break;
    if (isCancelled()) return { status: "timeout" };
    const file = join(candidate.dir, "Report.wer");
    try {
      const stat = await options.fs.stat(file);
      if (!stat.isFile() || stat.size > WER_MAX_FILE_BYTES) {
        unreadable += 1;
        continue;
      }
      const map = parseWerKeyValues(decodeWerText(await options.fs.readFile(file)));
      if (!isNyozeWerReport(map)) continue;
      reports.push(summarizeWerReport(map));
    } catch {
      unreadable += 1;
    }
  }
  if (reports.length > 0) return { status: "ok", reports };
  return unreadable > 0 ? { status: "unreadable" } : { status: "none" };
}

/** 記録を探す。2 秒（`timeoutMs`）を超えたら `timeout` を返して打ち切る。例外は出さない。 */
export function findWerReportSummaries(options: WerSearchOptions): Promise<WerSearchResult> {
  const timeoutMs = options.timeoutMs ?? WER_SEARCH_TIMEOUT_MS;
  const startTimer = options.startTimer ?? defaultStartTimer;
  let cancelled = false;
  return new Promise<WerSearchResult>((resolve) => {
    let settled = false;
    let cancelTimer: () => void = () => {};
    const finish = (result: WerSearchResult) => {
      if (settled) return;
      settled = true;
      cancelTimer();
      resolve(result);
    };
    cancelTimer = startTimer(timeoutMs, () => {
      cancelled = true;
      finish({ status: "timeout" });
    });
    if (settled) return;
    searchWer(options, () => cancelled).then(finish, () => finish({ status: "unreadable" }));
  });
}
