/**
 * PUBLICATION-EXPORT-PV-1b: main から、プレビューを開いた編集の窓への頼み（読み直しの写し・既定として保存）と、その答え
 * （純粋。Electron の実物に依存しない。送る口と timer は deps）。
 *
 * - 頼みは id（`randomUUID`）で答えと対にする。答えは、頼んだ窓の main frame から来た、知っている id の最初の 1 つだけを
 *   受ける（知らない id・二度目の答え・別の窓や subframe からの答えは捨てる）。
 * - 答えの中は、頼んだ種類ごとの厳密な検査（`exportPreviewIpc.ts`）を通す。形の違う答えは「答えなし」（`null`）。
 * - 待ちには上限を置く（`EDITOR_REQUEST_TIMEOUT_MS`）。上限を超えた・送れなかったときも `null`（呼び出し側は失敗として
 *   知らせる）。
 * - PV-2b-2: 自分のプリセットの保存・消す（`save-preset`・`delete-preset`）も同じ頼みと答え。答えの一覧は開く要求と同じ検査。
 */
import type {
  ExportPreviewEditorRequest,
  ExportPreviewPresetAnswer,
  ExportPreviewReloadAnswer,
  ExportPreviewSaveAnswer,
} from "../src/ui/export-preview/exportPreviewProtocol";
import {
  isExportPreviewRequestId,
  parseExportPreviewPresetAnswer,
  parseExportPreviewReloadAnswer,
  parseExportPreviewSaveAnswer,
  readExportPreviewEditorResponse,
} from "./exportPreviewIpc";

/**
 * 編集の窓の答えを待つ上限。編集の窓の仕事は同期の処理（読み直しは gate → 全文の同期 → `peekMarkdown()`。41 万字で
 * 数十 ms。保存は設定の 1 回の書き込みの依頼）だけなので、普通は 1 秒もかからない。編集の窓が止まっている
 * （devtools の一時停止・応答しない renderer）ときに、プレビューの読み直し・保存の表示を待たせ続けないための上限で、
 * 大きな文書や遅い PC の揺れを見込んで 10 秒にする。上限を超えたら失敗として知らせる（遅れて届いた答えは捨てる）。
 */
export const EDITOR_REQUEST_TIMEOUT_MS = 10_000;

type RequestBody = ExportPreviewEditorRequest extends infer R ? (R extends unknown ? Omit<R, "requestId"> : never) : never;

type Answer = ExportPreviewReloadAnswer | ExportPreviewSaveAnswer | ExportPreviewPresetAnswer;

type Pending = {
  targetId: number;
  kind: ExportPreviewEditorRequest["kind"];
  resolve: (answer: Answer | null) => void;
  timer: unknown;
};

export type ExportPreviewEditorBridgeDeps = {
  randomUuid: () => string;
  /** 編集の窓（webContents の id）へ頼みを送る。窓が無ければ `false`。 */
  send: (targetId: number, request: ExportPreviewEditorRequest) => boolean;
  timeoutMs?: number;
  setTimeout?: (callback: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
};

export type ExportPreviewEditorBridge = {
  requestReload: (targetId: number, body: Omit<Extract<ExportPreviewEditorRequest, { kind: "reload-document" }>, "requestId" | "kind">) => Promise<ExportPreviewReloadAnswer | null>;
  requestSave: (targetId: number, body: Omit<Extract<ExportPreviewEditorRequest, { kind: "save-default" }>, "requestId" | "kind">) => Promise<ExportPreviewSaveAnswer | null>;
  /** PV-2b-2: 自分のプリセットに足す・消す。 */
  requestSavePreset: (targetId: number, body: Omit<Extract<ExportPreviewEditorRequest, { kind: "save-preset" }>, "requestId" | "kind">) => Promise<ExportPreviewPresetAnswer | null>;
  requestDeletePreset: (targetId: number, body: Omit<Extract<ExportPreviewEditorRequest, { kind: "delete-preset" }>, "requestId" | "kind">) => Promise<ExportPreviewPresetAnswer | null>;
  /** 答えを受ける。受けたら `true`（送り元・id・二度目・形の検査で捨てたら `false`）。 */
  respond: (sender: { id: number; isMainFrame: boolean }, raw: unknown) => boolean;
  pendingCount: () => number;
};

export function createExportPreviewEditorBridge(deps: ExportPreviewEditorBridgeDeps): ExportPreviewEditorBridge {
  const pending = new Map<string, Pending>();
  const setTimer = deps.setTimeout ?? ((callback: () => void, ms: number) => setTimeout(callback, ms));
  const clearTimer = deps.clearTimeout ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const timeoutMs = deps.timeoutMs ?? EDITOR_REQUEST_TIMEOUT_MS;

  const request = (targetId: number, body: RequestBody): Promise<Answer | null> =>
    new Promise((resolve) => {
      const requestId = deps.randomUuid().toLowerCase();
      if (!isExportPreviewRequestId(requestId)) throw new Error("exportPreviewEditorBridge: invalid request id");
      const finish = (answer: Answer | null): void => {
        const entry = pending.get(requestId);
        if (!entry) return;
        pending.delete(requestId);
        clearTimer(entry.timer);
        resolve(answer);
      };
      pending.set(requestId, { targetId, kind: body.kind, resolve: finish, timer: setTimer(() => finish(null), timeoutMs) });
      let sent = false;
      try {
        sent = deps.send(targetId, { ...body, requestId } as ExportPreviewEditorRequest);
      } catch {
        sent = false;
      }
      if (!sent) finish(null);
    });

  return {
    requestReload: (targetId, body) =>
      request(targetId, { kind: "reload-document", ...body }) as Promise<ExportPreviewReloadAnswer | null>,
    requestSave: (targetId, body) =>
      request(targetId, { kind: "save-default", ...body }) as Promise<ExportPreviewSaveAnswer | null>,
    requestSavePreset: (targetId, body) =>
      request(targetId, { kind: "save-preset", ...body }) as Promise<ExportPreviewPresetAnswer | null>,
    requestDeletePreset: (targetId, body) =>
      request(targetId, { kind: "delete-preset", ...body }) as Promise<ExportPreviewPresetAnswer | null>,
    respond(sender, raw) {
      const envelope = readExportPreviewEditorResponse(raw);
      if (!envelope) return false;
      const entry = pending.get(envelope.requestId);
      // 知らない id・答えた後の id・頼んでいない窓や subframe からの答えは捨てる（待ちはそのまま）。
      if (!entry || entry.targetId !== sender.id || !sender.isMainFrame) return false;
      const answer = entry.kind === "reload-document"
        ? parseExportPreviewReloadAnswer(envelope.answer)
        : entry.kind === "save-default"
          ? parseExportPreviewSaveAnswer(envelope.answer)
          : parseExportPreviewPresetAnswer(envelope.answer);
      entry.resolve(answer);
      return answer !== null;
    },
    pendingCount: () => pending.size,
  };
}
