import { splitLeadingFrontmatter } from '../../editor-core/io/frontmatter'

/**
 * frontmatter を除いた本文の Unicode コードポイント数を返す。
 *
 * BETA-SP10: Array.from(str) は N 要素の配列を生成するため、大文書では
 * メモリ負荷が高い。for...of ループで配列生成せずにカウントする。
 *
 * EDITOR-CHARCOUNT-CRLF1: CRLF（`\r\n`）は 1 文字として数える。読み込んだ
 * ファイルの本文（CRLF のまま）と、エディタの本文（読み込みで LF へ揃える。
 * `parseMarkdown.ts` の `normalizeLineEndings`）で同じ数になるようにするため。
 * 単独の `\r` は、読み込みで `\n` 1 つになるので、1 文字のまま数える。
 */
export function countBodyCharacters(markdown: string): number {
  const { body } = splitLeadingFrontmatter(markdown)
  let n = 0
  let previous = ''
  // for...of は Unicode コードポイント単位で反復する（サロゲートペアも 1 文字扱い）
  for (const ch of body) {
    if (!(ch === '\n' && previous === '\r')) n++
    previous = ch
  }
  return n
}
