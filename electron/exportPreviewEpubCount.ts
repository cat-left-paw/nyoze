/**
 * PUBLICATION-EXPORT-PV-4b2 追記（作者の確認の後の直し 2）: EPUB のタブのページの表示の、本全体のページを数える（表示のためだけ）。
 *
 * - 数える単位（鍵）は「組み（plan）・文字の大きさ・ページの箱」の組（背景の白・黒は入れない）。鍵は pane が作る。
 * - 数える専用の view を 1 つ作り、隠したまま窓に付ける（`spare` と同じ置き方。大きさは中身の場所と同じ。`vw`・`vh` を使う扉の
 *   CSS があるため）。spine のファイルを、今のファイルを先に、その後は 0 番から順に読み、表示の CSS（pane の今の `displayCss()`）を
 *   入れ、固定の式（`epubCountPagesScript`）でページの数と、そのファイルの左の欄の見出しのページの番号を読む。数え終えたら view は
 *   捨てる（結果だけ持つ）。
 * - 鍵が変わったら（作り直し・文字の大きさ・ページの箱）、数えている途中のものを捨てて（世代）数え直す。続けて変わる間に何度も
 *   始め直さないよう、始めるのを `EXPORT_PREVIEW_EPUB_COUNT_DELAY_MS` だけ待つ（表示のためだけの待ち。ページの位置・移動の根拠に
 *   しない）。スクロールの表示の間は数えない（結果は持ったまま。同じ鍵へ戻れば使う）。
 * - 見えている view のページの数（pane の `settle` の答え）と数えた数が違ったら、見えている view の数を正とし、違った回数を数える。
 *
 * 中身へ入れるものは、固定の CSS と検査した fragment の並びの式だけ（中身に listener を残さない）。Electron の実物は import しない。
 */
import type { WebContentsView } from "electron";
import type { ExportPreviewContentBounds } from "../src/ui/export-preview/exportPreviewProtocol";
import type { ExportPreviewEpubViewHandle } from "./exportPreviewEnvironment";
import { epubCountPagesScript, epubCountResult } from "./exportPreviewEpubPages";

/** 数え始めるまでの待ち（ms。窓の大きさを続けて変える間に何度も始め直さない。表示のためだけ。長さはこの 1 か所）。 */
export const EXPORT_PREVIEW_EPUB_COUNT_DELAY_MS = 250;

/** 数える組み（pane の plan のうち、数えるのに使う部分）。 */
export type EpubCountPlan = {
  spine: readonly string[];
  headings: readonly { file: number; fragment: string | null }[];
};

/** 数える仕事（pane の今の状態から作る。ページの表示でなければ `null`）。 */
export type EpubCountJob<Plan extends EpubCountPlan = EpubCountPlan> = {
  key: string;
  plan: Plan;
  /** 表示の CSS（pane の今の `displayCss()`）。 */
  css: string;
  /** 先に数えるファイル（今のファイル）。 */
  firstFile: number;
};

/** 数えた表（1 つだけ持つ）。`counts`・`headingPages` は分からなければ `null`。 */
export type EpubCountTable<Plan extends EpubCountPlan = EpubCountPlan> = {
  key: string;
  plan: Plan;
  /** spine のファイルごとのページの数。 */
  counts: (number | null)[];
  /** 左の欄の見出しごとの、そのファイルの中のページの番号（無ければ -1）。 */
  headingPages: (number | null)[];
  complete: boolean;
};

/** 試験・診断の数え（試験の入口だけが読む）。 */
export type EpubCountCounters = {
  /** 数え終えた回数。 */
  countRuns: number;
  /** 数えるのをやめた（読めない・式の答えが違う）回数。 */
  countFailures: number;
  /** 見えている view の数と数えた数が違った回数。 */
  countMismatches: number;
  /** 最後に数え終えた 1 回の時間（ms）と、数え終えた回の時間の和。 */
  countLastMs: number | null;
  countTotalMs: number;
};

export type EpubPageCounterDeps<Plan extends EpubCountPlan> = {
  /** 数える view を開く（`plan.spine[file]` を最初に読む。fragment は付けない）。 */
  open: (plan: Plan, file: number) => ExportPreviewEpubViewHandle;
  host: {
    attach: (view: WebContentsView) => void;
    detach: (view: WebContentsView) => void;
    bounds: () => ExportPreviewContentBounds;
  };
  /** 今の仕事（ページの表示でなければ `null`）。 */
  job: () => EpubCountJob<Plan> | null;
  /** 数えた表が変わった（1 つのファイルを数えるたびと、数え終えたとき）。 */
  onProgress: () => void;
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  now: () => number;
};

export type EpubPageCounter<Plan extends EpubCountPlan = EpubCountPlan> = {
  /** 今の仕事に合わせる（同じ鍵を数え終えた・数えているなら何もしない。違えば今の数えを捨て、待ってから始める）。 */
  request: () => void;
  /** 数えている途中のもの・待ちを捨てる（表は持ったまま）。 */
  cancel: () => void;
  table: () => EpubCountTable<Plan> | null;
  /** 見えている view のページの数を知らせる（数えた数と違えば見えている数を正とし、数える。違ったら `true`）。 */
  noteVisibleCount: (key: string, file: number, count: number) => boolean;
  counters: () => EpubCountCounters;
  dispose: () => void;
};

export function createEpubPageCounter<Plan extends EpubCountPlan>(deps: EpubPageCounterDeps<Plan>): EpubPageCounter<Plan> {
  let table: EpubCountTable<Plan> | null = null;
  let running: { key: string; handle: ExportPreviewEpubViewHandle } | null = null;
  let timer: unknown = null;
  /** 待ちの間の鍵（同じ鍵の request で待ちを延ばさない）。 */
  let waitingKey: string | null = null;
  let version = 0;
  let disposed = false;
  const counters: EpubCountCounters = { countRuns: 0, countFailures: 0, countMismatches: 0, countLastMs: null, countTotalMs: 0 };

  const stopTimer = (): void => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
    waitingKey = null;
  };
  const release = (handle: ExportPreviewEpubViewHandle): void => {
    try {
      deps.host.detach(handle.view);
    } catch {
      // 窓が先に壊れたとき。
    }
    handle.dispose();
  };
  const drop = (): void => {
    version += 1;
    stopTimer();
    const mine = running;
    running = null;
    if (mine) release(mine.handle);
  };

  const start = (): void => {
    const job = deps.job();
    if (!job || disposed) return;
    if (table && table.key === job.key && table.complete) return;
    drop();
    const mine = version;
    const fileCount = job.plan.spine.length;
    if (fileCount === 0) return;
    const first = Math.min(fileCount - 1, Math.max(0, job.firstFile));
    const order = [first, ...job.plan.spine.map((_path, file) => file).filter((file) => file !== first)];
    const headingsOf = job.plan.spine.map(() => [] as number[]);
    job.plan.headings.forEach((heading, index) => headingsOf[heading.file]?.push(index));
    const own: EpubCountTable<Plan> = {
      key: job.key,
      plan: job.plan,
      counts: job.plan.spine.map(() => null),
      headingPages: job.plan.headings.map(() => null),
      complete: false,
    };
    table = own;
    let handle: ExportPreviewEpubViewHandle;
    try {
      handle = deps.open(job.plan, first);
    } catch {
      counters.countFailures += 1;
      return;
    }
    running = { key: job.key, handle };
    // 隠したまま、中身の場所と同じ大きさで窓に付ける（`vw`・`vh` が見せる view と同じになる）。
    handle.view.setBounds(deps.host.bounds());
    handle.view.setVisible(false);
    deps.host.attach(handle.view);
    const live = (): boolean => version === mine && !disposed && !handle.isDisposed() && !handle.webContents.isDestroyed();
    const startedAt = deps.now();
    void (async () => {
      try {
        for (let step = 0; step < order.length; step += 1) {
          const file = order[step];
          if (step === 0) await handle.load();
          else await handle.navigate(job.plan.spine[file], null);
          if (!live()) return;
          // 読み込みのたびに新しい文書（前に入れた CSS は文書と一緒に消えている）。
          await handle.webContents.insertCSS(job.css);
          if (!live()) return;
          const fragments = headingsOf[file].map((index) => job.plan.headings[index].fragment);
          const answer = epubCountResult(await handle.evaluate(epubCountPagesScript(fragments)), fragments.length);
          if (!live()) return;
          if (!answer) throw new Error("exportPreviewEpubCount: the count script answered in an unexpected shape");
          // 見えている view がすでに知らせた数があれば、それを正とする。
          if (own.counts[file] === null) own.counts[file] = answer.count;
          else if (own.counts[file] !== answer.count) counters.countMismatches += 1;
          headingsOf[file].forEach((index, at) => {
            own.headingPages[index] = answer.headings[at];
          });
          if (step < order.length - 1) deps.onProgress();
        }
        own.complete = true;
        const spent = Math.max(0, deps.now() - startedAt);
        counters.countRuns += 1;
        counters.countLastMs = spent;
        counters.countTotalMs += spent;
        if (running?.handle === handle) running = null;
        release(handle);
        deps.onProgress();
      } catch {
        if (version !== mine || disposed) return;
        counters.countFailures += 1;
        if (running?.handle === handle) running = null;
        release(handle);
      }
    })();
  };

  return {
    request() {
      if (disposed) return;
      const job = deps.job();
      if (!job) {
        drop();
        return;
      }
      if (table && table.key === job.key && (table.complete || running?.key === job.key)) return;
      if (timer !== null && waitingKey === job.key) return;
      drop();
      waitingKey = job.key;
      timer = deps.setTimeout(() => {
        timer = null;
        waitingKey = null;
        start();
      }, EXPORT_PREVIEW_EPUB_COUNT_DELAY_MS);
    },
    cancel: drop,
    table: () => table,
    noteVisibleCount(key, file, count) {
      if (!table || table.key !== key || file < 0 || file >= table.counts.length) return false;
      const counted = table.counts[file];
      if (counted === null) {
        // まだ数えていない: 見えている view の数を先に置く（数えた数が違えば、数えたときに数える）。
        table.counts[file] = count;
        return false;
      }
      if (counted === count) return false;
      counters.countMismatches += 1;
      table.counts[file] = count;
      return true;
    },
    counters: () => ({ ...counters }),
    dispose() {
      if (disposed) return;
      drop();
      disposed = true;
      table = null;
    },
  };
}
