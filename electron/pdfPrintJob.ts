/**
 * PUBLICATION-EXPORT-S5a: 組版の job（印刷用の窓でページを組み、PDF にする）。設計 §5.4・§5.5、§15 の第 4 版。
 *
 * 流れ: job を登録して窓を作る → ホストを読む → 500 ms ごとに `{ state, pages, fraction, error }` を読む（読むだけ）→
 * `state === 'complete'` で、全画像の `decode()` と `document.fonts.ready` を待つ（上限つき）→ `printToPDF`。
 *
 * - 同時に走る job は 1 つだけ（2 つ目は `busy`）。
 * - 失敗は型のある結果: ホストのエラー（`pagination-failed`）、ページ数が 60 秒増えない（`pagination-stalled`）、
 *   全体の 30 分（`timeout`）、`printToPDF` の失敗（`print-failed`）、キャンセル（`canceled`）、そのほか（`internal-error`）。
 * - キャンセルは `AbortSignal`。どの段階でも、窓を壊して `canceled` を返す。窓が外から閉じられたとき（アプリの終了、
 *   最後の編集の窓が閉じた）も `canceled`。
 * - どの終わり方でも、`finally` で片付け（窓を壊す・job の登録を消す・storage を消す）を 1 回だけ行う。
 * - 印刷メディアへの切り替え（CDP）は入れない（設計 §15 の第 4 版）。
 * - 「組んで PDF にする」（`mode: 'pdf'`）と「組むだけ」（`mode: 'paginate'`。将来のプレビューのための形）を分ける。
 * - S5b 追記 2: 要求に `afterPrint` があれば、**PDF にした後・窓を壊す前**に 1 回だけ呼ぶ（書体の幅を窓の中で測る）。
 *   PDF の中身には触れない（PDF のバイトは変わらない）。上限は短く（`afterPrintTimeoutMs`、全体の残りより短い方）、
 *   時間切れ・失敗・窓の renderer が落ちたときは「判定なし」（`afterPrint: 'unavailable'`）として PDF を返す。
 *   キャンセルと、窓が外から閉じられたとき（SEC-7.1 の 8）は、ほかの段階と同じく `canceled`。
 *
 * Electron に依存しない（窓は `PdfPrintSurface` の面で受ける。時計は差し替えられる。値は 1 か所の定数）。
 */
import type { PdfPrintFiles, PdfPrintJobKind, PdfPrintJobStats, PdfPrintSurface } from "./pdfPrintWindow";

/** 待ちの値（1 か所）。試験では短い値を注入する。 */
export type PdfPrintJobTimings = {
  /** 状態を読む間隔。 */
  pollIntervalMs: number;
  /** ページ数がこの時間増えなければ、行き詰まり。 */
  stallTimeoutMs: number;
  /** job の全体の上限（安全網）。 */
  totalTimeoutMs: number;
  /** 組み終わった後、画像の `decode()` と書体を待つ上限。超えたら、警告を付けて PDF にする。 */
  readinessTimeoutMs: number;
  /** PDF にした後・窓を壊す前の段（`afterPrint`）の上限。超えたら「判定なし」で PDF を返す。 */
  afterPrintTimeoutMs: number;
};

export const PDF_PRINT_JOB_TIMINGS: PdfPrintJobTimings = {
  pollIntervalMs: 500,
  stallTimeoutMs: 60_000,
  totalTimeoutMs: 30 * 60_000,
  readinessTimeoutMs: 60_000,
  afterPrintTimeoutMs: 3_000,
};

/** 時計（試験で偽物に差し替える）。 */
export type PdfPrintClock = {
  now: () => number;
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

const SYSTEM_CLOCK: PdfPrintClock = {
  now: () => performance.now(),
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export type PdfPrintProgress =
  | { stage: "paginating"; pages: number; fraction: number }
  | { stage: "printing" };

/** PDF にした後・窓を壊す前の段に渡すもの。 */
export type PdfPrintAfterPrintContext = {
  /** できた PDF（読むだけ。変えない）。 */
  pdf: Uint8Array;
  /** 印刷用の窓で固定の式を評価する。段が終わった後は、窓に触れずに失敗する。 */
  evaluate: (script: string) => Promise<unknown>;
};

/** PDF にした後の段の結果。`'unavailable'`: 時間切れ・失敗・窓の renderer が落ちた（判定なし。PDF は返す）。 */
export type PdfPrintAfterPrintOutcome = "done" | "unavailable";

export type PdfPrintJobRequest = {
  /** job が返す文書のファイル（`doc/…`）。 */
  files: PdfPrintFiles;
  /** `'pdf'`: 組んで PDF にする。`'paginate'`: 組むだけ（PDF にしない）。 */
  mode: "pdf" | "paginate";
  signal?: AbortSignal;
  onProgress?: (progress: PdfPrintProgress) => void;
  /** PDF にした後・窓を壊す前に 1 回だけ呼ぶ（`mode: 'pdf'` のとき。任意）。 */
  afterPrint?: (context: PdfPrintAfterPrintContext) => Promise<void>;
};

/** 組み終わった後の、画像と書体の待ちの結果。 */
export type PdfPrintReadiness = {
  /** 組んだページの中の画像の数。 */
  images: number;
  /** `decode()` が失敗した画像の数。 */
  decodeFailed: number;
  /** 待ちの上限を超えた（画像・書体が揃ったかを確かめられていない）。 */
  timedOut: boolean;
};

export type PdfPrintJobResult =
  | {
      kind: "ok";
      /** `mode: 'paginate'` では `null`。 */
      pdf: Uint8Array | null;
      pages: number;
      readiness: PdfPrintReadiness;
      stats: PdfPrintJobStats;
      /** 要求に `afterPrint` があり、PDF にしたときだけ。 */
      afterPrint?: PdfPrintAfterPrintOutcome;
    }
  /** ほかの job が走っている。 */
  | { kind: "busy" }
  | { kind: "canceled"; stats: PdfPrintJobStats | null }
  /** ホストのページがエラーを出した（Vivliostyle の組版の失敗、ホストを読めない）。 */
  | { kind: "pagination-failed"; message: string; pages: number; stats: PdfPrintJobStats | null }
  /** ページ数が増えなくなった。そのときのページ数と、読み込めていない画像の数（読めなければ `null`）を添える。 */
  | { kind: "pagination-stalled"; pages: number; pendingImages: number | null; stats: PdfPrintJobStats | null }
  | { kind: "timeout"; pages: number; stats: PdfPrintJobStats | null }
  | { kind: "print-failed"; message: string; pages: number; stats: PdfPrintJobStats | null }
  | { kind: "internal-error"; stats: PdfPrintJobStats | null };

export type PdfPrintJobRunner = {
  run: (request: PdfPrintJobRequest) => Promise<PdfPrintJobResult>;
  isBusy: () => boolean;
};

export type PdfPrintJobRunnerDeps = {
  /** job を登録して窓を作る（`pdfPrintWindow.ts` の `environment.open`）。 */
  open: (files: PdfPrintFiles, kind: PdfPrintJobKind) => PdfPrintSurface;
  clock?: PdfPrintClock;
  timings?: Partial<PdfPrintJobTimings>;
};

/** ホストのページの状態を読む式（読むだけ）。 */
export const PDF_PRINT_STATUS_SCRIPT = `(() => {
  const viewer = window.coreViewer;
  const progress = window.__nyozePrintProgress;
  const error = window.__nyozePrintError;
  return {
    state: viewer ? String(viewer.readyState) : 'none',
    pages: document.querySelectorAll('[data-vivliostyle-page-container]').length,
    fraction: progress && typeof progress.fraction === 'number' ? progress.fraction : 0,
    error: typeof error === 'string' ? error : null,
  };
})()`;

/** 読み込めていない画像の数を読む式（行き詰まりの報告に添える）。 */
export const PDF_PRINT_PENDING_IMAGES_SCRIPT =
  "Array.from(document.images).filter((image) => !image.complete).length";

/** 組み終わった後、全画像の `decode()` と書体を待つ式。 */
export const PDF_PRINT_READINESS_SCRIPT = `(async () => {
  const images = Array.from(document.querySelectorAll('[data-vivliostyle-page-container] img'));
  const settled = await Promise.allSettled(images.map((image) => image.decode()));
  await document.fonts.ready;
  return { images: images.length, decodeFailed: settled.filter((item) => item.status === 'rejected').length };
})()`;

type HostStatus = { state: string; pages: number; fraction: number; error: string | null };

function readHostStatus(value: unknown): HostStatus | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const { state, pages, fraction, error } = record;
  if (typeof state !== "string" || typeof pages !== "number" || !Number.isInteger(pages) || pages < 0) return null;
  return {
    state,
    pages,
    fraction: typeof fraction === "number" && Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0,
    error: typeof error === "string" ? error : null,
  };
}

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

/** 待ちを打ち切る理由。 */
type Interruption = "canceled" | "stalled" | "timeout" | "readiness-timeout" | "after-print-timeout";

class JobInterruption extends Error {
  constructor(readonly reason: Interruption) {
    super("pdfPrintJob: " + reason);
  }
}

const ERROR_MESSAGE_LIMIT = 500;

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.length > ERROR_MESSAGE_LIMIT ? message.slice(0, ERROR_MESSAGE_LIMIT) + "…" : message;
}

/** 組版の job を走らせる口。アプリに 1 つ（同時に 1 つだけ走らせるため）。 */
export function createPdfPrintJobRunner(deps: PdfPrintJobRunnerDeps): PdfPrintJobRunner {
  const clock = deps.clock ?? SYSTEM_CLOCK;
  const timings: PdfPrintJobTimings = { ...PDF_PRINT_JOB_TIMINGS, ...deps.timings };
  let busy = false;

  const run = async (request: PdfPrintJobRequest): Promise<PdfPrintJobResult> => {
    const { signal } = request;
    const startedAt = clock.now();
    let surface: PdfPrintSurface | null = null;
    let pages = 0;
    /** 窓が外から閉じられた・renderer が落ちたときの理由（PDF にした後の段で、両者を分ける）。 */
    let goneReason: "closed" | "renderer-gone" | null = null;
    // キャンセル・窓が閉じた、を、どの待ちからも抜けられる 1 つの Promise にする。
    const control: { interrupt: (reason: Interruption) => void } = { interrupt: () => undefined };
    const interrupted = new Promise<never>((_resolve, reject) => {
      control.interrupt = (reason) => reject(new JobInterruption(reason));
    });
    interrupted.catch(() => undefined);
    const onAbort = (): void => control.interrupt("canceled");
    // 進み具合の受け手の例外で、job を止めない。
    const report = (progress: PdfPrintProgress): void => {
      try {
        request.onProgress?.(progress);
      } catch {
        // 受け手の失敗は無視する。
      }
    };

    /** `promise` を待つ。キャンセル・窓が閉じた・時間切れで抜ける。 */
    const wait = async <T>(promise: Promise<T>, timeoutMs: number, onTimeout: Interruption): Promise<T> => {
      // 待ちを抜けた後に `promise` が失敗しても、未処理の拒否にしない。
      promise.catch(() => undefined);
      let handle: unknown;
      const expired = new Promise<never>((_resolve, reject) => {
        handle = clock.setTimeout(() => reject(new JobInterruption(onTimeout)), Math.max(0, timeoutMs));
      });
      expired.catch(() => undefined);
      try {
        return await Promise.race([promise, interrupted, expired]);
      } finally {
        clock.clearTimeout(handle);
      }
    };
    const sleep = (ms: number): Promise<void> =>
      new Promise<void>((resolve) => {
        clock.setTimeout(resolve, ms);
      });
    const totalRemaining = (): number => timings.totalTimeoutMs - (clock.now() - startedAt);

    /**
     * PDF にした後・窓を壊す前の段。上限は `afterPrintTimeoutMs` と全体の残りの短い方。時間切れ・失敗・窓の renderer が
     * 落ちたときは `'unavailable'`（PDF は返す）。キャンセルと、窓が外から閉じられたときは、ほかの段階と同じく `canceled`。
     */
    const runAfterPrint = async (
      step: NonNullable<PdfPrintJobRequest["afterPrint"]>,
      pdf: Uint8Array,
      target: PdfPrintSurface,
    ): Promise<PdfPrintAfterPrintOutcome> => {
      const remaining = totalRemaining();
      if (remaining <= 0) return "unavailable";
      let open = true;
      const evaluate = (script: string): Promise<unknown> =>
        open ? target.evaluate(script) : Promise.reject(new Error("the after-print step has ended"));
      try {
        await wait(
          Promise.resolve().then(() => step({ pdf, evaluate })),
          Math.min(timings.afterPrintTimeoutMs, remaining),
          "after-print-timeout",
        );
        return "done";
      } catch (error) {
        if (signal?.aborted || goneReason === "closed") throw new JobInterruption("canceled");
        if (!(error instanceof JobInterruption)) console.warn("[Nyoze] PDF after-print step failed:", describeError(error));
        return "unavailable";
      } finally {
        open = false;
      }
    };

    try {
      if (signal?.aborted) return { kind: "canceled", stats: null };
      signal?.addEventListener("abort", onAbort, { once: true });
      surface = deps.open(request.files, "pdf");
      surface.onGone((reason) => {
        goneReason = reason;
        control.interrupt("canceled");
      });

      await wait(surface.load(), Math.min(timings.stallTimeoutMs, totalRemaining()), "stalled");

      // 組版を待つ。ページ数が増えたら、行き詰まりの時計を戻す。
      let lastPageChangeAt = clock.now();
      for (;;) {
        const stallRemaining = timings.stallTimeoutMs - (clock.now() - lastPageChangeAt);
        const total = totalRemaining();
        if (total <= 0) throw new JobInterruption("timeout");
        if (stallRemaining <= 0) throw new JobInterruption("stalled");
        const status = readHostStatus(await wait(
          surface.evaluate(PDF_PRINT_STATUS_SCRIPT),
          Math.min(stallRemaining, total),
          total < stallRemaining ? "timeout" : "stalled",
        ));
        if (!status) return { kind: "pagination-failed", message: "invalid-host-status", pages, stats: surface.stats() };
        if (status.pages > pages) {
          pages = status.pages;
          lastPageChangeAt = clock.now();
        }
        report({ stage: "paginating", pages, fraction: status.fraction });
        if (status.error !== null) {
          return { kind: "pagination-failed", message: describeError(status.error), pages, stats: surface.stats() };
        }
        if (status.state === "complete") break;
        await wait(sleep(timings.pollIntervalMs), totalRemaining(), "timeout");
      }

      // 全画像の `decode()` と書体を待つ（上限つき）。上限を超えたら、警告を付けて先へ進む。
      let readiness: PdfPrintReadiness = { images: 0, decodeFailed: 0, timedOut: false };
      try {
        const raw = await wait(
          surface.evaluate(PDF_PRINT_READINESS_SCRIPT),
          Math.min(timings.readinessTimeoutMs, totalRemaining()),
          "readiness-timeout",
        );
        const record = typeof raw === "object" && raw !== null ? raw as Record<string, unknown> : {};
        readiness = {
          images: readCount(record.images) ?? 0,
          decodeFailed: readCount(record.decodeFailed) ?? 0,
          timedOut: false,
        };
      } catch (error) {
        if (!(error instanceof JobInterruption) || error.reason !== "readiness-timeout") throw error;
        if (totalRemaining() <= 0) throw new JobInterruption("timeout");
        readiness = { images: 0, decodeFailed: 0, timedOut: true };
      }

      if (request.mode === "paginate") {
        return { kind: "ok", pdf: null, pages, readiness, stats: surface.stats() };
      }

      report({ stage: "printing" });
      let pdf: Uint8Array;
      try {
        pdf = await wait(surface.printToPdf(), totalRemaining(), "timeout");
      } catch (error) {
        if (error instanceof JobInterruption) throw error;
        return { kind: "print-failed", message: describeError(error), pages, stats: surface.stats() };
      }
      if (pdf.byteLength === 0) {
        return { kind: "print-failed", message: "empty-pdf", pages, stats: surface.stats() };
      }
      if (!request.afterPrint) return { kind: "ok", pdf, pages, readiness, stats: surface.stats() };
      const afterPrint = await runAfterPrint(request.afterPrint, pdf, surface);
      return { kind: "ok", pdf, pages, readiness, stats: surface.stats(), afterPrint };
    } catch (error) {
      const stats = surface ? surface.stats() : null;
      if (!(error instanceof JobInterruption)) {
        // ホストを読めない（`loadURL` の失敗）は、組版の失敗として返す。そのほかは起きるはずのない不整合。
        if (surface && pages === 0 && error instanceof Error && /ERR_|loadURL/i.test(error.message)) {
          return { kind: "pagination-failed", message: describeError(error), pages, stats };
        }
        console.warn("[Nyoze] PDF print job failed unexpectedly:", describeError(error));
        return { kind: "internal-error", stats };
      }
      if (error.reason === "canceled") return { kind: "canceled", stats };
      if (error.reason === "timeout") return { kind: "timeout", pages, stats };
      // 行き詰まり: 待っていたもの（読み込めていない画像の数）を添える。読めなくても報告は返す。
      let pendingImages: number | null = null;
      if (surface) {
        try {
          pendingImages = readCount(await wait(surface.evaluate(PDF_PRINT_PENDING_IMAGES_SCRIPT), 1_000, "stalled"));
        } catch {
          pendingImages = null;
        }
      }
      return { kind: "pagination-stalled", pages, pendingImages, stats };
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (surface) {
        try {
          await surface.dispose();
        } catch (error) {
          console.warn("[Nyoze] PDF print job cleanup failed:", describeError(error));
        }
      }
    }
  };

  return {
    isBusy: () => busy,
    async run(request) {
      if (busy) return { kind: "busy" };
      busy = true;
      try {
        return await run(request);
      } finally {
        busy = false;
      }
    },
  };
}
