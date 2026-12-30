/**
 * SETTINGS-PATCH1: `settings.json` の、最新の全体を持つ所（main に 1 つ）。
 *
 * 今までは、窓（renderer）が自分の覚えに変更を重ね、設定の全体を送っていた。ページビューアと編集の窓は、別の覚えを
 * 持つので、片方が書くと、もう片方がその後に変えた設定が前の値へ戻った。
 *
 * - 窓は、変えた項目だけを送る（`patch`）。ここで、最新の全体へ重ねる。
 * - 最新の全体は、最後に受けた依頼の結果（書き込みの途中・失敗でも、次の依頼の土台にする。窓の覚えと同じ）。まだ 1 度も
 *   受けていないときだけ、ディスクから読む。読めないときは、`patch` を断る（既にある設定を、一部だけの中身で消さない）。
 * - 窓が開く時の読み取り（`read`）も、ここを通す。**窓に渡した中身と、次の変更の土台を、いつも同じにする**。まだ書けていない
 *   変更があれば最新の全体を、無ければディスクの中身を渡し、それを土台にする（窓を閉じている間に、控えから戻した・手で直した
 *   設定を、古い土台で書き戻さない）。
 * - 大きすぎる結果・検査に通らない結果は、土台にも入れない。
 */
export type SettingsJsonStoreDeps<T extends object> = {
  read: () => Promise<Record<string, unknown> | null>;
  /** 大きさ・形の確かめと、項目ごとの検査。通らなければ null。 */
  sanitize: (value: unknown) => T | null;
};

export type SettingsJsonStore<T extends object> = {
  /** 窓が開く時に渡す設定。読めなければ null。 */
  read: () => Promise<Record<string, unknown> | null>;
  /** 依頼の結果（`replace`・`patch` が返した全体）を、ディスクへ書けた。 */
  markWritten: (written: T) => void;
  /** 全体を置き換える（最初の起動の移行だけ）。 */
  replace: (value: unknown) => T | null;
  /** 変えた項目だけを重ねる。書くべき全体を返す。 */
  patch: (value: unknown) => Promise<T | null>;
};

export function createSettingsJsonStore<T extends object>(deps: SettingsJsonStoreDeps<T>): SettingsJsonStore<T> {
  let latest: T | null = null;
  /** `latest` に、まだディスクへ書けていない変更がある。 */
  let unwritten = false;
  let loading: Promise<Record<string, unknown> | null> | null = null;

  const loadOnce = async (): Promise<Record<string, unknown> | null> => {
    loading ??= deps.read().finally(() => {
      loading = null;
    });
    return loading;
  };

  const accept = (next: T | null): T | null => {
    if (next) {
      latest = next;
      unwritten = true;
    }
    return next;
  };

  return {
    async read() {
      if (latest && unwritten) return latest as Record<string, unknown>;
      const before = latest;
      const loaded = await deps.read();
      // 読んでいる間に変更が来ていれば、読んだ中身は古い。
      if (latest !== before) return latest as Record<string, unknown> | null;
      const next = loaded && deps.sanitize(loaded);
      if (next) latest = next;
      return loaded;
    },
    markWritten(written) {
      if (written === latest) unwritten = false;
    },
    replace: (value) => accept(deps.sanitize(value)),
    async patch(value) {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
      // 読んでいる間に来た依頼が先に土台を作っていれば、そちらが新しい。
      const loaded = latest ?? (await loadOnce());
      const base = latest ?? loaded;
      if (!base) return null;
      return accept(deps.sanitize({ ...base, ...value }));
    },
  };
}
