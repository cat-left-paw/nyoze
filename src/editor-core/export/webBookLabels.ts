/**
 * WEB-BOOK-LANGUAGE1: 書き出した Web Book の中の画面（ページ移動・目次・表示設定）の文言（純粋）。
 *
 * EPUB（`epubLabels.ts`）と同じで、本の言語で決める。主の subtag（`-` の前）が `ja` なら日本語、それ以外は英語
 * （アプリの表示の言語では決めない。読む人のための文言なので）。日本語の文をそのまま鍵にする。
 */
const ENGLISH = {
  ページ移動: 'Page navigation',
  前のページ: 'Previous page',
  次のページ: 'Next page',
  現在のページ: 'Current page',
  目次: 'Contents',
  設定: 'Settings',
  表示設定: 'Display settings',
  本文: 'Text',
  文字サイズ: 'Text size',
  文字を小さく: 'Smaller text',
  文字を大きく: 'Larger text',
  書体: 'Font',
  明朝: 'Mincho',
  ゴシック: 'Gothic',
  見出し書体: 'Heading font',
  本文と同じ: 'Same as text',
  書字方向: 'Direction',
  縦書き: 'Vertical',
  横書き: 'Horizontal',
  テーマ: 'Theme',
  ページ: 'Page',
  '上・下余白は最低16pxに選択値を加算します。': 'The top and bottom margins add this value to a minimum of 16px.',
  上余白: 'Top margin',
  下余白: 'Bottom margin',
  左右余白: 'Side margins',
  用紙枠: 'Page frame',
  表示する: 'Show',
  ページ遷移: 'Page transition',
  なし: 'None',
  フェード: 'Fade',
  スライド: 'Slide',
  ズーム: 'Zoom',
  遷移速度: 'Transition speed',
  ヘッダー: 'Header',
  ヘッダーを表示: 'Show header',
  ヘッダー位置: 'Header position',
  ヘッダーにタイトルを表示: 'Show title in header',
  ヘッダーに著者を表示: 'Show author in header',
  フッター: 'Footer',
  フッターを表示: 'Show footer',
  フッター位置: 'Footer position',
  タイトル: 'Title',
  著者: 'Author',
  左: 'Left',
  中央: 'Center',
  右: 'Right',
  初期設定に戻す: 'Reset to defaults',
} as const

export type WebBookLabelKey = keyof typeof ENGLISH
export type WebBookLabel = (key: WebBookLabelKey) => string

export const WEB_BOOK_LABEL_KEYS = Object.keys(ENGLISH) as readonly WebBookLabelKey[]

/** 言語の tag（BCP 47）から文言を選ぶ。 */
export function resolveWebBookLabel(language: string): WebBookLabel {
  const japanese = language.trim().split('-')[0].toLowerCase() === 'ja'
  return (key) => (japanese ? key : ENGLISH[key])
}
