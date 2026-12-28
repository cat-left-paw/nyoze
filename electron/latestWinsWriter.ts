/**
 * SETTINGS-WRITE-ATOMIC1: 同じファイルへの書き込みを 1 度に 1 つにし、書いている間に来た依頼は最新の 1 つだけを残す。
 *
 * `settings.json` は、表示設定のスライダーを動かす間、1 回の操作で数百回書かれる。今までは依頼ごとに
 * `fs.promises.writeFile` で直接書き、書き込みが重なりうるうえ、途中で落ちると中身が壊れた。
 *
 * - 依頼の中身は、毎回ファイルの全体（設定の全部）。だから、待っている間に新しい依頼が来たら、古いものは書かなくてよい。
 * - 書いている間に来た依頼は、待ちの枠 1 つにまとめる。後から来た中身で上書きし、待っていた依頼の答えは、
 *   その枠を書いた結果にする（自分の中身より新しい中身が書けたら true）。
 * - 書き込みは前のものが終わってから始める（重ならない）。最後に書かれる中身は、いつも最後に来た依頼の中身。
 * - 書き込みが失敗しても、待ちの枠があれば続けて書く。失敗した依頼の答えは false（今までどおり）。
 * - timer は使わない。
 */
export type LatestWinsWriter = {
  /** 中身を書く。書けたら（またはもっと新しい中身が書けたら）true。 */
  write: (content: string) => Promise<boolean>;
};

type Slot = { content: string; waiters: Array<(ok: boolean) => void> };

export function createLatestWinsWriter(persist: (content: string) => Promise<void>): LatestWinsWriter {
  let writing = false;
  let pending: Slot | null = null;

  const start = (slot: Slot): void => {
    writing = true;
    let result: Promise<void>;
    try {
      result = persist(slot.content);
    } catch (error) {
      result = Promise.reject(error);
    }
    void result
      .then(
        () => true,
        () => false,
      )
      .then((ok) => {
        for (const resolve of slot.waiters) resolve(ok);
        writing = false;
        const next = pending;
        pending = null;
        if (next) start(next);
      });
  };

  return {
    write(content) {
      return new Promise<boolean>((resolve) => {
        if (!writing) {
          start({ content, waiters: [resolve] });
          return;
        }
        if (pending) {
          pending.content = content;
          pending.waiters.push(resolve);
        } else {
          pending = { content, waiters: [resolve] };
        }
      });
    },
  };
}
