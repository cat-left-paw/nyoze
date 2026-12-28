/**
 * PUBLICATION-EXPORT-S4b: EPUB の表紙の画像の選び方（設計 §15 の第 15 版、D14）。
 *
 * - 表紙のファイルは、main が自分の open の dialog で選ばせたものだけを読む。renderer から読むパスを受けない。
 * - 読んだ bytes は、**送ってきた window ごとに 1 つの枠**に、乱数の token と一緒に置く。選び直すと枠を置き換え、
 *   window が閉じたら枠を消す。
 * - 書き出しの要求は token だけを持つ。同じ window の枠の token と一致するときだけ、その bytes を使う
 *   （別の window の token・選び直す前の token・作り話の token は受けない）。
 * - 保存しない（`settings.json` にも disk にも書かない）。
 *
 * Electron に依存しない（dialog は呼び出し側が渡す）。
 */
import fs from "node:fs";
import { validateEpubCoverImage, type PublicationEpubCoverFailureReason } from "./publicationEpubBuild";
import { MAX_WEB_BOOK_IMAGE_BYTES, readExactlyOrFail } from "./webBookAssetResolution";

/** token の形（`crypto.randomUUID()` の UUID）。 */
export const EPUB_COVER_TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type EpubCoverSlot = { token: string; bytes: Uint8Array };

export type EpubCoverStore = {
  /** その window の枠を置き換えて、新しい token を返す。 */
  put: (windowId: number, bytes: Uint8Array) => string;
  /** 同じ window の枠の token と一致するときだけ bytes を返す。 */
  resolve: (windowId: number, token: unknown) => Uint8Array | null;
  /** window が閉じたとき、その枠を消す。 */
  clear: (windowId: number) => void;
};

export function createEpubCoverStore(randomUuid: () => string): EpubCoverStore {
  const slots = new Map<number, EpubCoverSlot>();
  return {
    put(windowId, bytes) {
      const token = randomUuid().toLowerCase();
      if (!EPUB_COVER_TOKEN_PATTERN.test(token)) throw new Error("epubCover: the generator returned an invalid token");
      slots.set(windowId, { token, bytes });
      return token;
    },
    resolve(windowId, token) {
      if (typeof token !== "string" || !EPUB_COVER_TOKEN_PATTERN.test(token)) return null;
      const slot = slots.get(windowId);
      return slot && slot.token === token ? slot.bytes : null;
    },
    clear(windowId) {
      slots.delete(windowId);
    },
  };
}

export type EpubCoverChoiceFailureReason =
  | PublicationEpubCoverFailureReason
  /** ファイルを読めなかった（通常のファイルでない、読み込みの失敗）。 */
  | "unreadable";

export type EpubCoverChoiceResult =
  | { kind: "chosen"; token: string; fileName: string; width: number; height: number }
  | { kind: "canceled" }
  | { kind: "invalid"; reason: EpubCoverChoiceFailureReason };

export type EpubCoverChoiceDeps = {
  /** main の open の dialog（`dialogInitialFolders.showOpen("image", …)`）。 */
  showOpenDialog: (options: Electron.OpenDialogOptions) => Promise<{ canceled: boolean; filePaths: string[] }>;
  /**
   * 選ばれたファイルを、上限までの大きさのときだけ読む。上限を超える・通常のファイルでない・読めないときは
   * 理由を返す（大きさは読む前に確かめる）。
   */
  readFile: (filePath: string, maxBytes: number) => { ok: true; bytes: Uint8Array } | { ok: false; reason: "too-large" | "unreadable" };
  basename: (filePath: string) => string;
  store: EpubCoverStore;
};

/**
 * dialog で選ばれたファイルを読む。1 つの fd で、大きさを確かめてから（上限を超えるものは読まない）、確かめた
 * 大きさのちょうどの bytes を読む（本文の画像の読み方と同じ。`webBookAssetResolution.ts`）。
 */
export function readEpubCoverFile(
  filePath: string,
  maxBytes: number,
): { ok: true; bytes: Uint8Array } | { ok: false; reason: "too-large" | "unreadable" } {
  let fd: number;
  try {
    fd = fs.openSync(filePath, "r");
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return { ok: false, reason: "unreadable" };
    if (stat.size > maxBytes) return { ok: false, reason: "too-large" };
    const bytes = readExactlyOrFail((buffer, offset, length, position) => fs.readSync(fd, buffer, offset, length, position), stat.size);
    return bytes ? { ok: true, bytes } : { ok: false, reason: "unreadable" };
  } catch {
    return { ok: false, reason: "unreadable" };
  } finally {
    try {
      fs.closeSync(fd);
    } catch {
      // best-effort
    }
  }
}

export const EPUB_COVER_DIALOG_OPTIONS: Electron.OpenDialogOptions = {
  properties: ["openFile"],
  filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg"] }],
};

/** 表紙の画像を選ばせ、検査に通ったら、その window の枠に置く。 */
export async function chooseEpubCover(deps: EpubCoverChoiceDeps, windowId: number): Promise<EpubCoverChoiceResult> {
  const dialogResult = await deps.showOpenDialog(EPUB_COVER_DIALOG_OPTIONS);
  if (dialogResult.canceled || dialogResult.filePaths.length !== 1) return { kind: "canceled" };
  const filePath = dialogResult.filePaths[0];
  const read = deps.readFile(filePath, MAX_WEB_BOOK_IMAGE_BYTES);
  if (!read.ok) return { kind: "invalid", reason: read.reason };
  const validated = validateEpubCoverImage(read.bytes);
  if (!validated.ok) return { kind: "invalid", reason: validated.reason };
  return {
    kind: "chosen",
    token: deps.store.put(windowId, read.bytes),
    fileName: deps.basename(filePath),
    width: validated.dimensions.width,
    height: validated.dimensions.height,
  };
}
