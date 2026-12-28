/**
 * DIAG-LOG1: 例外の文とスタックの伏せ方（純粋）。
 *
 * 診断ログで自由な文として書くのは、例外の文だけ。その文も、次を伏せてから書く。
 * - 引用符の中（`'…'`・`"…"`・`` `…` ``・`「…」`・`『…』`・`“…”`・`‘…’`。閉じていない引用符は、そこから終わりまで）。
 * - パスらしい語（`/`・`\`・`file:`・ドライブ文字・`~` で始まる語）。パスに空白が入っていると、後ろの
 *   部分（フォルダーの名前）が別の語に見えるので、**最初のパスらしい語から文の終わりまで**を伏せる。
 * - `@` を含む語（メールアドレス・利用者名）、IPv4 の形。
 * - 点で区切られ、点の後ろが英字で始まる語（`原稿.md`・`MyNovel.md`・`my-macbook.local` などのファイル・機械の名前）。
 *   `JSON.parse` のような識別子も伏せるが、名前を書かないほうを取る。数だけの並び（版など）は残す。
 * - ASCII の外の文字の並び（日本語の本文・パスの一部が、引用符・区切りなしに入る場合）。
 *
 * スタックは、各行のファイルの名前（パスを落とした basename）と行・列だけにする（関数の名前も書かない）。
 */

export const REDACTED_QUOTE = "<q>";
export const REDACTED_PATH = "<path>";
export const REDACTED_TEXT = "<text>";
export const REDACTED_AT = "<at>";
export const REDACTED_IP = "<ip>";
export const REDACTED_FILE = "<file>";
export const REDACTED_NAME = "<name>";

/** 伏せた後の文の長さの上限。 */
export const MAX_REDACTED_MESSAGE_LENGTH = 200;
/** 伏せる前に見る長さの上限（長い文で手間が増えないように）。 */
const MAX_INPUT_LENGTH = 2000;
/** スタックの行の数の上限。 */
export const MAX_STACK_FRAMES = 12;

const QUOTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["'", "'"],
  ['"', '"'],
  ["`", "`"],
  ["「", "」"],
  ["『", "』"],
  ["“", "”"],
  ["‘", "’"],
];

function redactQuotes(text: string): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const ch = text[index];
    const pair = QUOTE_PAIRS.find(([open]) => open === ch);
    if (!pair) {
      // 対になる開きの無い閉じの引用符（」』”’）も伏せる（その後ろは普通の文として続ける）。
      out += QUOTE_PAIRS.some(([, close]) => close === ch && close !== ch) ? REDACTED_QUOTE : ch;
      index += 1;
      continue;
    }
    const close = text.indexOf(pair[1], index + 1);
    out += REDACTED_QUOTE;
    if (close < 0) return out; // 閉じていない引用符: そこから終わりまでを伏せる。
    index = close + 1;
  }
  return out;
}

/** パスらしい語か（前後の括弧・句読点を外して見る）。 */
export function isPathLikeToken(token: string): boolean {
  if (token.includes("/") || token.includes("\\")) return true;
  if (/file:/i.test(token)) return true;
  if (/%2f|%5c/i.test(token)) return true;
  // ドライブ文字（`C:`）: 語の先頭か、英字でない文字（`=`・括弧など）の直後の「英字 1 つ＋`:`」。
  if (/(^|[^A-Za-z])[A-Za-z]:/.test(token)) return true;
  if (token.replace(/^[([{<,;:.!?=]+/, "").startsWith("~")) return true;
  return false;
}

/** 絶対のパスらしい始まり（`/`・`\\`・`~`・ドライブ文字・`file:`。前の括弧・引用符は飛ばす）。 */
const ABSOLUTE_PATH_START = /^[([{<'"`]*(?:[\\/~]|[A-Za-z]:|file:)/i;
/** 文の区切り（相対のパスの前を、ここまでさかのぼって伏せる）。伏せた印（`<q>` など）も区切りとして扱う。 */
const CLAUSE_BOUNDARY = /[,;:([{<>]$|^<[a-z]+>$/;

/** 点の後ろが英字で始まる語（ファイル・機械の名前らしい語）。 */
const DOTTED_NAME = /[^\s.]\.[A-Za-z]/;

/** 例外の文を伏せる。文字列でなければ空の文。 */
export function redactErrorMessage(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const firstLine = raw.slice(0, MAX_INPUT_LENGTH).split(/\r\n|\r|\n|\u2028|\u2029/)[0] ?? "";
  const unquoted = redactQuotes(firstLine);
  const parts = unquoted.split(/(\s+)/);
  const out: string[] = [];
  for (const part of parts) {
    if (part.trim() === "") {
      out.push(part);
      continue;
    }
    if (isPathLikeToken(part)) {
      // 相対のパス（`フォルダー名/…`）は、前の語もフォルダーの名前（空白を含む名前）の一部かもしれない。
      // 句読点・伏せた印までさかのぼって伏せる。
      if (!ABSOLUTE_PATH_START.test(part)) {
        while (out.length > 0 && !CLAUSE_BOUNDARY.test(out[out.length - 1])) out.pop();
      }
      out.push(REDACTED_PATH);
      break; // パスに空白が入る場合に備え、そこから終わりまでを伏せる。
    }
    if (part.includes("@")) {
      out.push(REDACTED_AT);
      continue;
    }
    if (DOTTED_NAME.test(part)) {
      out.push(REDACTED_NAME);
      continue;
    }
    out.push(part);
  }
  const joined = out
    .join("")
    .replace(/\s+/g, " ")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, REDACTED_IP)
    .replace(/[^\x20-\x7e]+/g, REDACTED_TEXT)
    .trim();
  return joined.length > MAX_REDACTED_MESSAGE_LENGTH ? joined.slice(0, MAX_REDACTED_MESSAGE_LENGTH) : joined;
}

/**
 * スタックに書いてよいファイルの名前: プログラムのファイル（`.js` など）か、Node の内部（`node:…`）だけ。
 * 利用者のファイル・フォルダーの名前（`.md` や拡張子の無い名前）は、スタックの場所に来ても `<file>` にする。
 */
const SAFE_CODE_BASENAME = /^[A-Za-z0-9._-]{1,80}\.(?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$/;
const SAFE_NODE_BASENAME = /^[A-Za-z0-9_-]{1,80}$/;

/** スタックの 1 行の場所（`…/file.js:12:34`）から、basename と行・列だけを作る。 */
function frameFromLocation(location: string): string {
  const trimmed = location.trim();
  if (trimmed === "native" || trimmed === "<anonymous>") return trimmed;
  const match = /^(.*?):(\d{1,9}):(\d{1,9})$/.exec(trimmed);
  if (!match) return REDACTED_FILE;
  const filePart = match[1].replace(/[?#].*$/, "");
  const isNodeInternal = /^node:[A-Za-z0-9_/-]+$/.test(filePart);
  const base = (isNodeInternal ? filePart.slice("node:".length) : filePart).split(/[\\/]/).pop() ?? "";
  const name = SAFE_CODE_BASENAME.test(base) || (isNodeInternal && SAFE_NODE_BASENAME.test(base)) ? base : REDACTED_FILE;
  return `${name}:${match[2]}:${match[3]}`;
}

/** スタックを、ファイルの名前と行・列の並びにする（最大 {@link MAX_STACK_FRAMES} 行）。 */
export function redactStack(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  const frames: string[] = [];
  const lines = raw.slice(0, 20_000).split(/\r\n|\r|\n/);
  for (const line of lines) {
    if (frames.length >= MAX_STACK_FRAMES) break;
    const trimmed = line.trim();
    if (!trimmed.startsWith("at ")) continue;
    const body = trimmed.slice(3).trim();
    const paren = /\(([^()]*)\)\s*$/.exec(body);
    frames.push(frameFromLocation(paren ? paren[1] : body));
  }
  return frames;
}

/** 例外の名前（決めた語。一覧に無ければ `other`）。 */
export const ERROR_NAMES = [
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "EvalError",
  "URIError",
  "AggregateError",
  "DOMException",
  "AbortError",
  "SecurityError",
  "NotFoundError",
  "InvalidStateError",
  "QuotaExceededError",
  "NetworkError",
  "TimeoutError",
  "DataCloneError",
  "NotAllowedError",
  "NotSupportedError",
  "InternalError",
] as const;

export function normalizeErrorName(raw: unknown): string {
  return typeof raw === "string" && (ERROR_NAMES as readonly string[]).includes(raw) ? raw : "other";
}

/** Node・Chromium の誤りの code（`ENOENT`・`ERR_…` の形だけ）。形が違えば `null`。 */
export function normalizeErrorCode(raw: unknown): string | null {
  return typeof raw === "string" && /^[A-Z][A-Z0-9_]{1,40}$/.test(raw) ? raw : null;
}

/** 例外（`Error` など）から、書いてよい形を作る。 */
export function describeErrorForDiagnostics(error: unknown): {
  name: string;
  code?: string;
  message: string;
  stack?: string[];
} {
  if (error instanceof Error) {
    const code = normalizeErrorCode((error as { code?: unknown }).code);
    const stack = redactStack(error.stack);
    return {
      name: normalizeErrorName(error.name),
      ...(code ? { code } : {}),
      message: redactErrorMessage(error.message),
      ...(stack.length > 0 ? { stack } : {}),
    };
  }
  return { name: "other", message: redactErrorMessage(typeof error === "string" ? error : "") };
}

/**
 * Node の `UnhandledPromiseRejectionWarning` の文（理由が Error なら、そのスタックの文字列）から書く形を作る。
 * 1 行目は `名前: 文`、2 行目から下はスタックの行。
 */
export function describeWarningTextForDiagnostics(text: string): { name: string; message: string; stack?: string[] } {
  const firstLine = text.split(/\r\n|\r|\n/)[0] ?? "";
  const match = /^([A-Za-z]{1,40}): ?(.*)$/.exec(firstLine);
  const name = match ? normalizeErrorName(match[1]) : "other";
  const message = redactErrorMessage(match ? match[2] : firstLine);
  const stack = redactStack(text);
  return { name, message, ...(stack.length > 0 ? { stack } : {}) };
}
