/**
 * PUBLICATION-EXPORT-S4b: EPUB の中に Nyoze が書く文言（純粋）。
 *
 * 本の言語（`dc:language`）で決める。主の subtag（`-` の前）が `ja` なら日本語、それ以外は英語
 * （アプリの表示の言語では決めない。読む人のための文言なので）。設計 §15 の第 15 版。
 */

export type EpubLabels = {
  /** nav の見出し、landmarks の「目次」、本文の中の目次の節の見出し。 */
  contents: string
  /** landmarks の見出し。 */
  guide: string
  /** landmarks の「表紙」と、表紙の画像の代替テキスト。 */
  cover: string
  /** landmarks の「本文」（本文の始まり）。 */
  start: string
  /** 題名が空のとき（`dc:title`・`<title>`）。 */
  untitled: string
  /** 題名の無い章の、目次の項目と `<title>`。 */
  untitledChapter: (chapterNumber: number) => string
}

const JAPANESE: EpubLabels = {
  contents: '目次',
  guide: 'ガイド',
  cover: '表紙',
  start: '本文',
  untitled: '無題',
  untitledChapter: (chapterNumber) => '第' + chapterNumber + '章',
}

const ENGLISH: EpubLabels = {
  contents: 'Contents',
  guide: 'Guide',
  cover: 'Cover',
  start: 'Start',
  untitled: 'Untitled',
  untitledChapter: (chapterNumber) => 'Chapter ' + chapterNumber,
}

/** 言語の tag（BCP 47）から文言を選ぶ。 */
export function resolveEpubLabels(language: string): EpubLabels {
  const primary = language.trim().split('-')[0].toLowerCase()
  return primary === 'ja' ? JAPANESE : ENGLISH
}
