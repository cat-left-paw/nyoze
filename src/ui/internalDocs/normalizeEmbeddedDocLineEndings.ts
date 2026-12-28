/**
 * EDITOR-CHARCOUNT-CRLF1: build に埋め込む文書（`?raw` で取り込む Markdown）の
 * 改行を LF へ揃える。Windows の clone では作業ファイルの改行が CRLF になり得るので、
 * どの OS で build しても組み込みの文書が同じ本文・同じ文字数になるようにする。
 */
export function normalizeEmbeddedDocLineEndings(markdown: string): string {
  return markdown.replace(/\r\n?/g, '\n')
}
