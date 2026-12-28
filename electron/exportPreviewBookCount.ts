/**
 * PUBLICATION-EXPORT-PV-1d 段階 B: 「正確にする」（Book の章を数える）の部品（純粋。Electron に依存しない）。設計 §15 の 3・4、
 * 依頼文 §3、追記 2 §4。
 *
 * - 数えた結果の記録（`BookCountRecord`）: 章ごとのページ数（Core の文書ごとの状態の `pages`。奇数ページ起こしの白紙は含めない。
 *   開始ページの計算が足す）、章ごとの見出しのページ（章の文書の中の番号）、見出しを全部読んだ章、扉・目次のページ数。
 * - 記録の鍵（`computeBookCountKey`）: ページの切れ目に効くものすべて（並べる文書のファイル: 章の XHTML（原稿の文字列）・画像の
 *   中身・紙面の CSS（設定・組版の写し・書体）、扉・目次の文書、奇数ページ起こし、出力の版）の hash。
 * - 記録の置き場（`BookCountCache`）: この窓が開いている間だけ、新しいものから 5 組。
 * - 数える順（`planCountBatches`）: 章の順に 3 つずつ。ページ数と見出しのページが分かっている章は飛ばす。
 * - 全ページ（`computeBookTotalPages`）: 書き出した PDF のページ数（扉・目次と、その後ろの白紙、奇数ページ起こしの白紙を含む。
 *   原稿の形は白紙を足さない）。
 * - 状態の遷移（`countTransition`）: 押す・1 回分を数え終える・全部を数え終える・作り直し終える・キャンセル・設定の変更・読み直し・
 *   閉じる・失敗。数える view は 1 度に 1 つだけで、止めるときは必ず壊す。表示の番号は、全部を数え終えて作り直したときだけ変わる。
 */
import { createHash } from "node:crypto";
import { frontPaddingNeeded } from "./pdfFrontPadding";
import type { PdfPrintFiles } from "./pdfPrintWindow";

/** 1 つの数える view で組む章の数（30 万字・30 章で、時間と最大のメモリの釣り合いがよい値。レビュー担当の確かめ）。 */
export const COUNT_BATCH_SIZE = 3;

/** 記録を持つ組の数（原稿と設定の組。新しいものから）。 */
export const COUNT_CACHE_LIMIT = 5;

/** 出力の版（ページの切れ目に効く出力の作り方を変えたら上げる。記録の鍵に入れる）。 */
export const BOOK_COUNT_OUTPUT_VERSION = "pv1d-1";

/** 数えた結果の記録（原稿と設定の組ごと）。 */
export type BookCountRecord = {
  chapterPages: Map<number, number>;
  headingPages: Map<number, Map<string, number>>;
  headingsComplete: Set<number>;
  /** 扉・目次の文書のページ数（扉・目次が無い・まだ数えていなければ `null`）。 */
  frontPages: number | null;
};

export function createBookCountRecord(): BookCountRecord {
  return { chapterPages: new Map(), headingPages: new Map(), headingsComplete: new Set(), frontPages: null };
}

/** ファイルの集まりの hash（path の順に、path と中身）。 */
function hashFiles(hash: ReturnType<typeof createHash>, label: string, files: PdfPrintFiles): void {
  hash.update("\u0000files:" + label + "\u0000");
  for (const key of [...files.keys()].sort()) {
    const file = files.get(key)!;
    hash.update(key + "\u0000" + file.contentType + "\u0000" + String(file.bytes.byteLength) + "\u0000");
    hash.update(file.bytes);
  }
}

/**
 * 記録の鍵。章ごとの準備のファイル（XHTML・紙面の CSS・画像）、扉・目次の文書（あれば）、奇数ページ起こし、出力の版。
 * 紙面の CSS には、判型・組・文字の大きさ・ルビ・ぶら下げ・禁則・柱・ノンブル・書体（組版の写し）が入る。
 * PV-2b-1: 奇数ページ起こしは効く値（原稿の形では `false`）。原稿の形では印刷の形も鍵に入れる（本の形の鍵は今と同じ）。
 */
export function computeBookCountKey(input: {
  chapters: readonly { index: number; files: PdfPrintFiles }[];
  front: PdfPrintFiles | null;
  oddPageStart: boolean;
  /** PV-2b-1: 印刷の形（省くと本の形）。 */
  printForm?: "book" | "manuscript";
  version?: string;
}): string {
  const hash = createHash("sha256");
  hash.update("nyoze-book-count\u0000" + (input.version ?? BOOK_COUNT_OUTPUT_VERSION) + "\u0000odd:" + String(input.oddPageStart));
  if (input.printForm === "manuscript") hash.update("\u0000form:manuscript");
  for (const chapter of [...input.chapters].sort((a, b) => a.index - b.index)) hashFiles(hash, "chapter:" + String(chapter.index), chapter.files);
  if (input.front) hashFiles(hash, "front", input.front);
  return hash.digest("hex");
}

/** 記録の置き場（新しいものから `COUNT_CACHE_LIMIT` 組。使うと新しくなる）。 */
export type BookCountCache = {
  /** 鍵の記録（無ければ作る）。使ったものを新しくする。 */
  take: (key: string) => BookCountRecord;
  has: (key: string) => boolean;
  size: () => number;
  clear: () => void;
};

export function createBookCountCache(limit = COUNT_CACHE_LIMIT): BookCountCache {
  const records = new Map<string, BookCountRecord>();
  return {
    take(key) {
      const record = records.get(key) ?? createBookCountRecord();
      records.delete(key);
      records.set(key, record);
      while (records.size > limit) records.delete(records.keys().next().value as string);
      return record;
    },
    has: (key) => records.has(key),
    size: () => records.size,
    clear: () => records.clear(),
  };
}

/** 数える章（章の順。読めない章は入れない）。ページ数と見出しのページが分かっている章は飛ばす。3 つずつ。 */
export function planCountBatches(input: { available: readonly boolean[]; record: BookCountRecord; batchSize?: number }): number[][] {
  const size = input.batchSize ?? COUNT_BATCH_SIZE;
  const todo = input.available.flatMap((available, index) =>
    available && !(input.record.chapterPages.has(index) && input.record.headingsComplete.has(index)) ? [index] : []);
  const batches: number[][] = [];
  for (let start = 0; start < todo.length; start += size) batches.push(todo.slice(start, start + size));
  return batches;
}

/**
 * 全ページ（書き出した PDF のページ数）: 扉・目次のページ数（奇数なら後ろの白紙 1 つ。書き出しと同じ判断）と、最後の章の
 * 最後のページのノンブル（奇数ページ起こしの白紙はノンブルを進めるので、ここに入る）。分からなければ `null`。
 */
export function computeBookTotalPages(input: {
  starts: readonly number[];
  chapterPages: ReadonlyMap<number, number>;
  available: readonly boolean[];
  front: boolean;
  frontPages: number | null;
  /** PV-2b-1: 扉・目次の後に白紙を足すか（効く値。原稿の形では `false`。省くと本の形の足す）。 */
  frontPadding?: boolean;
}): number | null {
  if (input.available.length === 0 || !input.available.every(Boolean)) return null;
  const last = input.available.length - 1;
  const pages = input.chapterPages.get(last);
  if (pages === undefined || pages < 1 || input.starts[last] === undefined) return null;
  for (let index = 0; index < last; index += 1) if (!input.chapterPages.has(index)) return null;
  let frontTotal = 0;
  if (input.front) {
    if (input.frontPages === null || input.frontPages < 1) return null;
    frontTotal = input.frontPages + (input.frontPadding !== false && frontPaddingNeeded(input.frontPages) ? 1 : 0);
  }
  return frontTotal + input.starts[last] + pages - 1;
}

// ─── 状態の遷移 ────────────────────────────────────────────────────────────────────

/** 数える状態。`viewOpen`: 数える view があるか（1 度に 1 つだけ）。 */
export type CountState =
  | { status: "idle" }
  | { status: "counting"; viewOpen: boolean }
  | { status: "rebuilding" };

export type CountEvent =
  /** 「正確にする」を押した（`blocked`: 押せない理由があるか。`remaining`: 数える 1 回分が残っているか）。 */
  | { kind: "press"; blocked: boolean; remaining: boolean }
  /** 1 回分を数え終えた（`remaining`: まだ残っているか）。 */
  | { kind: "counted"; remaining: boolean }
  /** 作り直し（正確な開始ページの表示）を差し替え終えた。 */
  | { kind: "rebuilt" }
  | { kind: "cancel" }
  | { kind: "settings" }
  | { kind: "reload" }
  | { kind: "close" }
  | { kind: "fail" };

/** 遷移で行うこと（controller が実行する）。 */
export type CountEffect = "open-view" | "close-view" | "rebuild" | "notify-failed";

export function countTransition(state: CountState, event: CountEvent): { state: CountState; effects: CountEffect[] } {
  const stop = (effects: CountEffect[] = []): { state: CountState; effects: CountEffect[] } => ({
    state: { status: "idle" },
    effects: state.status === "counting" && state.viewOpen ? ["close-view", ...effects] : effects,
  });
  switch (event.kind) {
    case "press":
      if (state.status !== "idle" || event.blocked) return { state, effects: [] };
      return event.remaining
        ? { state: { status: "counting", viewOpen: true }, effects: ["open-view"] }
        : { state: { status: "rebuilding" }, effects: ["rebuild"] };
    case "counted":
      if (state.status !== "counting" || !state.viewOpen) return { state, effects: [] };
      return event.remaining
        ? { state: { status: "counting", viewOpen: true }, effects: ["close-view", "open-view"] }
        : { state: { status: "rebuilding" }, effects: ["close-view", "rebuild"] };
    case "rebuilt":
      return state.status === "rebuilding" ? { state: { status: "idle" }, effects: [] } : { state, effects: [] };
    case "cancel":
      return state.status === "counting" ? stop() : { state, effects: [] };
    case "settings":
    case "reload":
    case "close":
      // 作り直しの途中なら、作り直しは設定の変更・読み直しの作り直しに替わる（数える view は無い）。
      return state.status === "idle" ? { state, effects: [] } : stop();
    case "fail":
      return state.status === "counting" ? stop(["notify-failed"]) : { state, effects: [] };
  }
}
