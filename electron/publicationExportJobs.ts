/**
 * PUBLICATION-EXPORT-S5b: PDF の書き出しの job（進み具合・キャンセル・持ち主の窓）。設計 §5.5・§9.3。
 *
 * - 同時に 1 つだけ。書き出しの入口（`publicationPdfExportOperation.ts`）が、入力の検査の後・準備の前に `begin` する。
 *   job があるあいだの 2 つ目の `begin` は `null`（呼び出し側が「書き出し中です」を返す）。EPUB・ほかの書き出しは、
 *   この job を使わない（止めない）。
 * - 進み具合（`export:progress`）は、job を始めた窓（持ち主）へだけ送る。段階は「原稿を読んでいます」→「ページを組んで
 *   います（n ページ）」→「PDF を書いています」の順で、戻らない。ページの数は増えるときだけ送る。
 * - キャンセル（`export:cancel`）は、job の id が一致し、送り元が持ち主の窓のときだけ受ける（ほかの窓からは受けない）。
 *   受けたら `AbortSignal` を abort する（組版の job が窓を壊して `canceled` で終わる。S5a）。
 * - 持ち主の窓が閉じた・renderer が落ちたら、job を abort する（S5a で `AbortSignal` を受けられる形にしてある）。
 *   アプリの終了（Cmd+Q）の途中でも同じ。終了・未保存の確認の経路（`appQuitIntent.ts`）には触れない。
 * - `end` の後は、送らない・受けない・監視を外す（何度呼んでも 1 回だけ）。
 * - PV-CLOSE1: 窓を閉じる・終了するときの確認（`exportCloseGuard.ts`）のために、今の job の段階（`current().stage`）・
 *   「書き出し中」の判定（`isPublicationExportInProgress`。保存先を選んだ後 = `paginating` 以降で、abort されていない）・
 *   main から job を止める口（`abort(jobId)`。id が今の job と一致するときだけ）・job の終わりを待つ口（`whenEnded(jobId)`。
 *   `end` で解決する。timer は使わない）を持つ。進み具合の送り方・キャンセルの規則・持ち主の窓の監視は変えていない。
 *
 * Electron の実物は import しない（持ち主の窓は `{ id }` を持つ object として受け、送る口と監視は deps が持つ。
 * `webContentsExportJobDeps` が Electron の `WebContents` の形の deps を作る。unit で偽物を渡せる）。timer は使わない。
 */
import type { WebContents } from "electron";

/** 書き出しの段階（表示の文言は renderer が決める）。 */
export type PublicationExportStage = "reading" | "paginating" | "printing";

export const PUBLICATION_EXPORT_STAGES: readonly PublicationExportStage[] = ["reading", "paginating", "printing"];

/** 今の job の写し（試験・診断と、窓を閉じる・終了するときの確認の判定）。 */
export type PublicationExportJobSnapshot = {
  jobId: string;
  ownerId: number;
  /** 最後に報告した段階（まだ報告していなければ `null`）。 */
  stage: PublicationExportStage | null;
  /** キャンセル・持ち主の窓が閉じた・main が止めた、のどれかで abort 済み（`end` を待っている）。 */
  aborted: boolean;
};

/**
 * PV-CLOSE1: 「書き出し中」（窓を閉じる・終了すると、組んだものを失う）か。**判定はこの 1 か所**。
 *
 * 保存先を選んだ後（段階が `paginating` 以降）から job が終わるまで。準備・保存の dialog の間（`reading`・まだ報告していない）は
 * 数えない。abort 済みの job も数えない（もう止まる途中で、確認で守るものが無い。Windows・Linux で最後の窓が閉じた後の
 * `window-all-closed` → `app.quit()` を、窓の無いまま止めないため）。
 */
export function isPublicationExportInProgress(job: Pick<PublicationExportJobSnapshot, "stage" | "aborted"> | null): boolean {
  if (!job || job.aborted || job.stage === null) return false;
  return PUBLICATION_EXPORT_STAGES.indexOf(job.stage) >= PUBLICATION_EXPORT_STAGES.indexOf("paginating");
}

/** main → renderer（`export:progress`）。 */
export type PublicationExportProgress = {
  jobId: string;
  format: "pdf";
  stage: PublicationExportStage;
  /** 組んだページの数（`paginating` の前は 0）。 */
  pages: number;
};

/** 書き出しの操作が持つ job の面。 */
export type PublicationExportJob = {
  jobId: string;
  /** キャンセル・持ち主の窓が閉じたときに abort される。 */
  signal: AbortSignal;
  /** 段階とページの数を、持ち主の窓へ送る。前の段階へは戻らない。 */
  report: (stage: PublicationExportStage, pages?: number) => void;
  /** job を終える（成功・失敗・キャンセルのどれでも、`finally` で呼ぶ）。 */
  end: () => void;
};

/** 持ち主の窓（`webContents`）。`id` で、キャンセルの送り元と照合する。 */
export type PublicationExportJobOwner = { readonly id: number };

export type PublicationExportJobsDeps<TOwner extends PublicationExportJobOwner> = {
  randomUuid: () => string;
  /** 持ち主の窓へだけ送る。窓が無ければ何もしない。 */
  send: (owner: TOwner, progress: PublicationExportProgress) => void;
  /**
   * 持ち主の窓が閉じた・renderer が落ちたときに `onGone` を呼ぶ登録。解除する関数を返す。窓がもう無ければ、
   * その場で `onGone` を呼んでよい。
   */
  watchOwner: (owner: TOwner, onGone: () => void) => () => void;
};

export type PublicationExportJobs<TOwner extends PublicationExportJobOwner> = {
  /** job を始める。ほかの job があれば `null`（同時に 1 つ）。 */
  begin: (owner: TOwner) => PublicationExportJob | null;
  /** キャンセル。job の id と持ち主の窓が一致したときだけ abort して `true`。 */
  cancel: (senderId: number, jobId: unknown) => boolean;
  isBusy: () => boolean;
  /** 今の job（試験・診断と、窓を閉じる・終了するときの確認の判定）。 */
  current: () => PublicationExportJobSnapshot | null;
  /**
   * PV-CLOSE1: main から job を止める（窓を閉じる・終了するときの確認で「止める」と答えたとき）。id が今の job と一致する
   * ときだけ abort して `true`。送り元の確かめのある `cancel` とは別の口（renderer からは呼べない）。
   */
  abort: (jobId: string) => boolean;
  /**
   * PV-CLOSE1: その job が終わる（`end`）のを待つ。今の job でなければ、すぐに解決する。timer は使わない。何度呼んでもよい。
   */
  whenEnded: (jobId: string) => Promise<void>;
};

const JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** job の id の形（小文字の UUID）。 */
export function isPublicationExportJobId(value: unknown): value is string {
  return typeof value === "string" && JOB_ID_PATTERN.test(value);
}

type JobRecord = {
  jobId: string;
  ownerId: number;
  controller: AbortController;
  stageIndex: number;
  pages: number;
  unwatch: () => void;
  /** `whenEnded` で待っている相手（`end` で 1 回だけ呼ぶ）。 */
  endWaiters: (() => void)[];
};

/** 書き出しの job の表（アプリに 1 つ）。 */
export function createPublicationExportJobs<TOwner extends PublicationExportJobOwner>(
  deps: PublicationExportJobsDeps<TOwner>,
): PublicationExportJobs<TOwner> {
  let current: JobRecord | null = null;

  const begin = (owner: TOwner): PublicationExportJob | null => {
    if (current) return null;
    const ownerId = owner.id;
    const jobId = deps.randomUuid().toLowerCase();
    if (!isPublicationExportJobId(jobId)) throw new Error("publicationExportJobs: invalid job id");
    const record: JobRecord = {
      jobId,
      ownerId,
      controller: new AbortController(),
      stageIndex: -1,
      pages: 0,
      unwatch: () => undefined,
      endWaiters: [],
    };
    current = record;
    let ended = false;
    const end = (): void => {
      if (ended) return;
      ended = true;
      record.unwatch();
      if (current === record) current = null;
      const waiters = record.endWaiters;
      record.endWaiters = [];
      for (const resolve of waiters) resolve();
    };
    // 持ち主の窓が閉じた・renderer が落ちたら、job を止める（組版の job は `canceled` で終わる）。
    record.unwatch = deps.watchOwner(owner, () => {
      if (!ended) record.controller.abort();
    });
    return {
      jobId,
      signal: record.controller.signal,
      report(stage, pages = 0) {
        if (ended) return;
        const stageIndex = PUBLICATION_EXPORT_STAGES.indexOf(stage);
        if (stageIndex < record.stageIndex) return;
        const nextPages = stageIndex === record.stageIndex ? Math.max(record.pages, pages) : pages;
        // 同じ段階で、ページの数が増えないときは送らない。
        if (stageIndex === record.stageIndex && nextPages === record.pages) return;
        record.stageIndex = stageIndex;
        record.pages = nextPages;
        try {
          deps.send(owner, { jobId, format: "pdf", stage, pages: nextPages });
        } catch {
          // 送れなくても（窓が閉じかけている）、job は止めない。
        }
      },
      end,
    };
  };

  return {
    begin,
    cancel(senderId, jobId) {
      if (!current || !isPublicationExportJobId(jobId)) return false;
      if (current.jobId !== jobId || current.ownerId !== senderId) return false;
      current.controller.abort();
      return true;
    },
    isBusy: () => current !== null,
    current: () =>
      current
        ? {
          jobId: current.jobId,
          ownerId: current.ownerId,
          stage: current.stageIndex >= 0 ? PUBLICATION_EXPORT_STAGES[current.stageIndex] : null,
          aborted: current.controller.signal.aborted,
        }
        : null,
    abort(jobId) {
      if (!current || current.jobId !== jobId) return false;
      current.controller.abort();
      return true;
    },
    whenEnded(jobId) {
      const record = current;
      if (!record || record.jobId !== jobId) return Promise.resolve();
      return new Promise<void>((resolve) => {
        record.endWaiters.push(resolve);
      });
    },
  };
}

/** main → renderer の進み具合の channel。 */
export const PUBLICATION_EXPORT_PROGRESS_CHANNEL = "export:progress";

/** Electron の `WebContents` の、この module が使う面（型だけ。実物は main が渡す）。 */
export type ExportJobWebContents = Pick<WebContents, "id" | "isDestroyed" | "send" | "on" | "removeListener">;

/**
 * 持ち主の窓を Electron の `WebContents` にした deps。送るのは持ち主の窓へだけ（`export:progress`）。持ち主の窓が
 * 壊れた（窓が閉じた）・renderer が落ちたら `onGone`。
 */
export function webContentsExportJobDeps(randomUuid: () => string): PublicationExportJobsDeps<ExportJobWebContents> {
  return {
    randomUuid,
    send: (owner, progress) => {
      if (!owner.isDestroyed()) owner.send(PUBLICATION_EXPORT_PROGRESS_CHANNEL, progress);
    },
    watchOwner: (owner, onGone) => {
      if (owner.isDestroyed()) {
        onGone();
        return () => undefined;
      }
      const listener = (): void => onGone();
      owner.on("destroyed", listener);
      owner.on("render-process-gone", listener);
      return () => {
        owner.removeListener("destroyed", listener);
        owner.removeListener("render-process-gone", listener);
      };
    },
  };
}
