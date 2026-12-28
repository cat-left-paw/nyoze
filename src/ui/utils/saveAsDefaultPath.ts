/**
 * RECOVERY-RESTORE1: 「名前を付けて保存」の最初の候補（`defaultPath`）。
 *
 * `saveAsHint` は、元のファイルが見つからない控えを無題として開いた行にだけある、元のパス。
 * 読むのはここだけで、保存先・許可・未保存の判定には使わない（main は `defaultPath` を表示にだけ使う）。
 * 保存先が決まったら、`clearSaveAsHint` を行へ当てて外す。
 */
export function resolveSaveAsDefaultPath(tab: { filePath: string | null; title?: string; saveAsHint?: string }): string {
  return tab.filePath ?? tab.saveAsHint ?? (tab.title || 'document.md')
}

/** 保存先が決まった時に行へ当てる。候補を持たない行には何も足さない。 */
export function clearSaveAsHint(tab: { saveAsHint?: string } | undefined): { saveAsHint?: undefined } {
  return tab?.saveAsHint === undefined ? {} : { saveAsHint: undefined }
}
