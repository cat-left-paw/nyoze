/**
 * テキストの書き出し（青空文庫・でんでん・LeME）で、リストの 1 項目を組み立てる。
 *
 * `blocks` は項目の中のかたまり（段落・入れ子のリスト・コード・引用）。2 つ目からは、かたまりの**全部の行**を字下げする
 * （1 行目だけだと、入れ子のリストの 2 つ目の子や、コードの 2 行目から先が、項目の外へ出る）。
 * 初めのかたまりは段落（項目の本文。空なら `''` を渡す）で、その中の改行は今までどおり字下げしない。空の行には、行末の空白を作らない。
 */
export function joinExportListItem(marker: string, blocks: readonly string[]): string {
  const indent = ' '.repeat(marker.length)
  const indentLines = (block: string) => block.split('\n').map((line) => (line ? indent + line : line)).join('\n')
  const [first = '', ...rest] = blocks
  return [`${marker}${first}`, ...rest.map(indentLines)].join('\n')
}
