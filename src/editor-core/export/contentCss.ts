import { buildBlockDecorationCss, epubGenericFontFamily, type BlockStyleCssTarget } from '../style/blockStyleCss'
import { BUILTIN_BLOCK_STYLE_DEFINITIONS } from '../style/blockStyleDefinitions'
import { DEFAULT_PUBLICATION_TYPESETTING, type PublicationTypesetting } from './publicationTypesetting'
import { DEFAULT_PUBLICATION_TYPOGRAPHY, type PublicationTypography } from './publicationTypography'

/**
 * EDITOR-HEADING-FONT-SCALE1: 本文見出し h1〜h6 の既定の大きさ（em）。ブラウザ既定と同じ値で、
 * 倍率 1 のとき従来の計算値と一致する。synthetic タイトル（文書タイトル / 章タイトル / 目次の見出し）は対象外。
 */
const WEB_BOOK_HEADING_DEFAULT_EM = [
  ['h1', '2em'],
  ['h2', '1.5em'],
  ['h3', '1.17em'],
  ['h4', '1em'],
  ['h5', '0.83em'],
  ['h6', '0.67em'],
] as const

const WEB_BOOK_HEADING_FONT_SIZE_RULES: readonly string[] = WEB_BOOK_HEADING_DEFAULT_EM.map(
  ([tag, em]) =>
    `.nyoze-web-book-flow ${tag}:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) { font-size: calc(${em} * var(--wb-heading-font-scale, 1)); }`,
)

const REFLOW_HEADING_ALIGN = {
  start: ['  text-align: left;', '  text-align: start;'],
  center: ['  text-align: center;'],
  end: ['  text-align: right;', '  text-align: end;'],
} as const

function buildReflowHeadingRules(typography: PublicationTypography, vertical: boolean): string[] {
  const border = vertical ? 'border-left' : 'border-bottom'
  return WEB_BOOK_HEADING_DEFAULT_EM.flatMap(([tag, em]) => {
    const selector = '.nyoze-web-book-flow ' + tag +
      ':not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title)'
    const size = Number((parseFloat(em) * typography.headingFontScale / 100).toFixed(4))
    const sizeRule = selector + ' { font-size: ' + size + 'em; }'
    if (!typography.headingDividerLevels[tag]) return [sizeRule]
    return [
      sizeRule,
      selector + ' {',
      '  ' + border + ': 1px solid;',
      '  ' + border + '-color: rgba(128, 128, 128, 0.5);',
      '}',
    ]
  })
}

export const STRICT_PARAGRAPH_SPACING = {
  'horizontal-tb': { paragraph: 0.86, beforeHeading: 1.15, afterHeading: 0.45 },
  'vertical-rl': { paragraph: 0.86, beforeHeading: 1.15, afterHeading: 0.45 },
} as const

type ContentCssOptions = {
  scope: string
  target: BlockStyleCssTarget
  /** S4・S5 の出力の書字方向。縦横の余白を独立して調整できる。 */
  writingMode?: keyof typeof STRICT_PARAGRAPH_SPACING
  typography?: PublicationTypography
  /**
   * 書き出しの組版の設定（ぶら下げ・禁則の強さ）。`'paged'`・`'reflow'` だけが使う。省くと既定。
   * `'screen'`（Web Book）は、この値を使わない（出力をバイト単位で変えない）。
   */
  typesetting?: PublicationTypesetting
  /**
   * WEBBOOK-TCY1: 簡易表紙を明示の縦書きで組むか（`hasExplicitVerticalTitlePage`）。`'screen'`（Web Book）だけが使い、真の
   * ときだけ、簡易表紙の中の自動の縦中横を効かせる規則を 1 つ足す（読む人が横書きに切り替えても、明示の縦書きの扉は縦書きの
   * まま）。省くと `false`（出力は変える前とバイト単位で同じ）。PDF・EPUB は、それぞれの CSS が同じ判定で足す。
   */
  verticalTitlePage?: boolean
}

function buildStrictParagraphCss(
  scope: string,
  writingMode: keyof typeof STRICT_PARAGRAPH_SPACING,
  headingMarginAfter: number = STRICT_PARAGRAPH_SPACING[writingMode].afterHeading,
): string {
  const spacing = STRICT_PARAGRAPH_SPACING[writingMode]
  const strict = scope + ' .nyoze-linebreak-strict'
  const headings = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
  // 共通の見出し規則と同じ除外を持たせ、margin shorthand より詳細度を高くする。
  const headingExclusions = ':not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title)'
  return [
    strict + ' p { margin-block: 0; margin-inline: 0; }',
    strict + ' p + p { margin-block-start: ' + spacing.paragraph + 'em; }',
    headings.map(tag => strict + ' p + ' + tag + headingExclusions).join(',\n') +
      ' { margin-block-start: ' + spacing.beforeHeading + 'em; }',
    headings.map(tag => strict + ' ' + tag + ' + p').join(',\n') +
      ' { margin-block-start: ' + headingMarginAfter + 'em; }',
  ].join('\n')
}

/** EPUB の CSS（`target: 'reflow'`）に、本文か見出しの書体（明朝・ゴシック）が書かれるか。登録したフォントだけなら false。 */
export function reflowCssSpecifiesFonts({ bodyFont, headingFont }: PublicationTypography = DEFAULT_PUBLICATION_TYPOGRAPHY): boolean {
  return [bodyFont, headingFont].some((font) => epubGenericFontFamily(font.kind) !== undefined)
}

/**
 * 本文の共通規則。Web Book 専用の body 属性による上書きと自動縦中横は screen に限る。
 * paged / reflow の書体・方向・自動縦中横の設定は各出力の殻が所有する。
 */
export function buildContentCss({
  scope, target, writingMode = 'horizontal-tb', typography = DEFAULT_PUBLICATION_TYPOGRAPHY,
  typesetting = DEFAULT_PUBLICATION_TYPESETTING, verticalTitlePage = false,
}: ContentCssOptions): string {
  // Web Book（`'screen'`）は `allow-end`。PDF・EPUB は書き出しの設定の値。段落の先頭の開き括弧を行の外へ出す
  // `first` は、どの出力でも出さない（Vivliostyle と WebKit が実行し、WebKit は縦書きで段落全体を 1 字ぶん上へずらす。
  // WEB-BOOK-SAFARI-LAYOUT1）。
  const screen = target === 'screen'
  const lineBreak = screen ? 'strict' : typesetting.lineBreak
  const hangingPunctuation = screen ? 'allow-end' : typesetting.hangingPunctuation
  // EPUB の設定は reflow の規則にだけ使う。共通部の配色とルートの文字サイズ・行間はリーダーに任せる。
  const reflow = target === 'reflow'
  const vertical = writingMode === 'vertical-rl'
  const bodyFont = reflow ? epubGenericFontFamily(typography.bodyFont.kind) : undefined
  const headingFont = reflow ? epubGenericFontFamily(typography.headingFont.kind) : undefined
  // 古いリーダーでも、見出しの行頭・行末に余白が入らない物理方向で書く。
  const reflowHeadingMargin = (vertical ? '0 1.25em 0 ' : '1.25em 0 ') + typography.headingMarginAfter + 'em'
  const wb = (line: string, reflowLine?: string): string[] =>
    reflow ? (reflowLine === undefined ? [] : [reflowLine]) : [line]
  return [
    '.nyoze-web-book-flow {',
    // EPUB のスタイルシートは `direction` を書けない（EPUBCheck の CSS-001）。
    ...wb('  direction: ltr;'),
    '  box-sizing: border-box;',
    ...wb('  font-family: var(--wb-font-family);', bodyFont && '  font-family: ' + bodyFont + ';'),
    ...wb('  color: var(--wb-fg);'),
    '  line-break: ' + lineBreak + ';',
    '  word-break: normal;',
    '  overflow-wrap: break-word;',
    '  hanging-punctuation: ' + hangingPunctuation + ';',
    // `text-wrap: pretty` は PDF（Chromium で組む）だけ。Safari 26 の pretty は、縦書きの両端揃えで 1 行に収まる文を
    // 2 行に分けて前の行を引き伸ばす（WEB-BOOK-SAFARI-LAYOUT1）ので、Safari・Apple Books で開く Web Book と EPUB には出さない。
    ...(target === 'paged' ? ['  text-wrap: pretty;'] : []),
    '}',
    '.nyoze-web-book-flow p { margin: 0; }',
    // PUBLICATION-EXPORT-S6a-1: PDF（`'paged'`）では出さない。段落の最後の行がちょうど一杯で「。」で終わると、この
    // ゼロ幅の空白だけが次の行へ送られ、段落の間に空の行ができる。Chromium 156 では、補正なしでも巻き戻りが起きない
    // （`PUBLICATION-EXPORT-E1` の規則 (e)）。Web Book（`'screen'`）・EPUB（`'reflow'`）はバイト単位で今のまま。
    ...(target === 'paged' ? [] : [
      '/* Chromium inline 境界折り返し補正（HTML export / Editor / Page Viewer と同意図）。',
      '   段落末が全角閉じ括弧で、手前に ruby / strong / link / TCY 等の inline 境界があるとき、',
      '   Chromium は行末で境界まで折り返し位置を巻き戻すことがある',
      '   （docs/vertical-inline-boundary-line-break-investigation.md）。',
      '   CSS generated content の U+200B のみで回避し、semantic HTML / textContent /',
      '   Markdown / reader script には混入させない。空 alternative text で SR 非露出。',
      '   対象は通常 paragraph のみ（見出し / TOC / chrome / code は対象外）。',
      '   静的 HTML のため writing-mode を問わず適用し、screen / print で共有する。 */',
      '.nyoze-web-book-flow p::after {',
      '  content: "\\200B" / "";',
      '}',
      '/* 空段落（<br> のみ）は閉じ括弧問題が起きないため補正対象外。 */',
      '.nyoze-web-book-flow p:has(> br:only-child)::after {',
      '  content: none;',
      '}',
    ]),
    '/* WB-R8: 本文見出し appearance（Display Settings snapshot）。',
    '   文書タイトル / 章タイトル / TOC 見出しは対象外。色は既存 --wb-heading。 */',
    '.nyoze-web-book-flow h1:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
    '.nyoze-web-book-flow h2:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
    '.nyoze-web-book-flow h3:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
    '.nyoze-web-book-flow h4:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
    '.nyoze-web-book-flow h5:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
    '.nyoze-web-book-flow h6:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
    ...wb('  margin: 1.25em 0 0;', '  margin: ' + reflowHeadingMargin + ';'),
    ...wb('  margin-block-end: var(--wb-heading-margin-after, 0.45em);'),
    '  line-height: 1.4;',
    ...wb('  font-family: var(--wb-font-family);', headingFont && '  font-family: ' + headingFont + ';'),
    ...(reflow ? REFLOW_HEADING_ALIGN[vertical ? typography.headingAlignVertical : typography.headingAlignHorizontal] : []),
    ...wb('  color: var(--wb-heading);'),
    ...wb('  border-block-end-style: solid;'),
    ...wb('  border-block-end-width: 0;'),
    ...wb('  border-block-end-color: color-mix(in srgb, var(--wb-heading) 34%, var(--wb-bg) 66%);'),
    '}',
    '/* EDITOR-HEADING-FONT-SCALE1: 見出しの文字サイズ（本文比）。段ごとの値はブラウザ既定',
    '   （h1 2em / h2 1.5em / h3 1.17em / h4 1em / h5 0.83em / h6 0.67em）のまま、写しの倍率',
    '   --wb-heading-font-scale（既定 1）を掛ける。倍率 1 のとき計算値は従来と同じ。 */',
    ...(reflow ? buildReflowHeadingRules(typography, vertical) : WEB_BOOK_HEADING_FONT_SIZE_RULES),
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-writing-mode="horizontal-tb"] .nyoze-web-book-flow h1:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="horizontal-tb"] .nyoze-web-book-flow h2:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="horizontal-tb"] .nyoze-web-book-flow h3:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="horizontal-tb"] .nyoze-web-book-flow h4:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="horizontal-tb"] .nyoze-web-book-flow h5:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="horizontal-tb"] .nyoze-web-book-flow h6:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  text-align: var(--wb-heading-align-h, start);',
      '}',
    ] : []),
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-flow h1:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-flow h2:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-flow h3:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-flow h4:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-flow h5:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-flow h6:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  text-align: var(--wb-heading-align-v, start);',
      '}',
    ] : []),
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-heading-font="mincho"] .nyoze-web-book-flow h1:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="mincho"] .nyoze-web-book-flow h2:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="mincho"] .nyoze-web-book-flow h3:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="mincho"] .nyoze-web-book-flow h4:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="mincho"] .nyoze-web-book-flow h5:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="mincho"] .nyoze-web-book-flow h6:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  font-family: var(--wb-font-family-mincho);',
      '}',
    ] : []),
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-heading-font="gothic"] .nyoze-web-book-flow h1:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="gothic"] .nyoze-web-book-flow h2:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="gothic"] .nyoze-web-book-flow h3:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="gothic"] .nyoze-web-book-flow h4:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="gothic"] .nyoze-web-book-flow h5:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="gothic"] .nyoze-web-book-flow h6:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  font-family: var(--wb-font-family-gothic);',
      '}',
    ] : []),
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-heading-font="same-as-body"] .nyoze-web-book-flow h1:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="same-as-body"] .nyoze-web-book-flow h2:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="same-as-body"] .nyoze-web-book-flow h3:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="same-as-body"] .nyoze-web-book-flow h4:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="same-as-body"] .nyoze-web-book-flow h5:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title),',
      'body.nyoze-web-book-root[data-wb-heading-font="same-as-body"] .nyoze-web-book-flow h6:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  font-family: var(--wb-font-family);',
      '}',
    ] : []),
    ...(reflow ? [] : [
      '.nyoze-web-book-flow h1:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  border-block-end-width: calc(var(--wb-heading-divider-h1, 0) * 1px);',
      '}',
    ]),
    ...(reflow ? [] : [
      '.nyoze-web-book-flow h2:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  border-block-end-width: calc(var(--wb-heading-divider-h2, 0) * 1px);',
      '}',
    ]),
    ...(reflow ? [] : [
      '.nyoze-web-book-flow h3:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  border-block-end-width: calc(var(--wb-heading-divider-h3, 0) * 1px);',
      '}',
    ]),
    ...(reflow ? [] : [
      '.nyoze-web-book-flow h4:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  border-block-end-width: calc(var(--wb-heading-divider-h4, 0) * 1px);',
      '}',
    ]),
    ...(reflow ? [] : [
      '.nyoze-web-book-flow h5:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  border-block-end-width: calc(var(--wb-heading-divider-h5, 0) * 1px);',
      '}',
    ]),
    ...(reflow ? [] : [
      '.nyoze-web-book-flow h6:not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title) {',
      '  border-block-end-width: calc(var(--wb-heading-divider-h6, 0) * 1px);',
      '}',
    ]),
    '/* WB-R8: synthetic タイトルは本文見出し appearance の対象外。色だけ theme に合わせる。 */',
    '.nyoze-web-book-flow .nyoze-document-title,',
    '.nyoze-web-book-flow .nyoze-chapter-title {',
    '  margin: 0 0 0.25em;',
    '  line-height: 1.4;',
    '  font-family: inherit;',
    ...wb('  color: var(--wb-heading);'),
    '  text-align: start;',
    '  border-block-end: none;',
    '}',
    '/* WB-R15: 章ファイル情報タイトルは H1 相当（2em / bold）。本文見出し appearance は非適用。 */',
    '.nyoze-web-book-flow .nyoze-chapter-title {',
    '  margin-block-end: 0.2em;',
    '  font-size: 2em;',
    '  font-weight: bold;',
    '}',
    '/* WB-R15: 章先頭ナビ専用 root。geometry / pageCount を変えない。 */',
    '.nyoze-web-book-flow .nyoze-chapter-root {',
    '  display: block;',
    '  width: 0;',
    '  height: 0;',
    '  margin: 0;',
    '  padding: 0;',
    '  border: 0;',
    '  overflow: hidden;',
    '  visibility: hidden;',
    '  pointer-events: none;',
    '  font-size: 0;',
    '  line-height: 0;',
    '}',
    '/* リンクはブラウザ既定色ではなく theme の accent（Dark で判読できるように）。 */',
    '.nyoze-web-book-flow a {',
    ...wb('  color: var(--wb-accent);'),
    '  text-underline-offset: 3px;',
    '}',
    '.nyoze-web-book-flow ruby { ruby-position: over; }',
    '.nyoze-web-book-flow rt { font-size: 0.55em; }',
    '.nyoze-web-book-flow code, .nyoze-web-book-flow pre {',
    '  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;',
    '  text-align: start;',
    '}',
    buildBlockDecorationCss(BUILTIN_BLOCK_STYLE_DEFINITIONS, target, {
      style: id => '.nyoze-web-book-flow .nyoze-style-' + id,
      indent: '.nyoze-web-book-flow .nyoze-indent',
      align: name => '.nyoze-web-book-flow .nyoze-align-' + name,
      indentLevelVar: '--nyoze-indent-level',
      screenColor: token => 'var(--wb-' + ({ text: 'fg', secondary: 'muted', muted: 'muted', heading: 'heading' }[token]) + ')',
      fontFamily: family => 'var(--wb-font-family-' + family + ')',
      indentComment: [
    '/* WB-R10: :::indent-N — エディタと同じ行頭側の字下げ（logical padding-inline-start）。',
    '   既存の inline --nyoze-indent-level を使う。縦書きでは上側、横書きでは左側。 */',
      ].join('\n'),
      stylesComment: [
    '/* WB-R10: 組み込み :::style-*（letter / muted / heading）。theme token で Classic〜Paper',
    '   + Author と print 中立 palette に追従。未知 style 用ルールは追加しない（本文相当）。',
    '   .nyoze-style-heading は本文見出しの WB-R8 snapshot / Reader 見出し書体の対象外。 */',
      ].join('\n'),
    }),
    '/* WB-R10: task list — native marker を消し、checkbox と先頭段落を同じ line box へ',
    '   （先頭 p を inline 化）。物理 margin の片側合わせではなく logical な inline flow。',
    '   2 段落目以降 / nested list は従来どおり block。text-align: start は下記の',
    '   justify 除外セレクタと共有。 */',
    '.nyoze-web-book-flow li.nyoze-task-item {',
    '  list-style: none;',
    '}',
    '.nyoze-web-book-flow li.nyoze-task-item > input[type="checkbox"] {',
    '  margin-inline-end: 0.35em;',
    '}',
    '.nyoze-web-book-flow li.nyoze-task-item > input[type="checkbox"] + p {',
    '  display: inline;',
    '}',
    '.nyoze-web-book-flow .nyoze-toc,',
    '.nyoze-web-book-flow .nyoze-document-info,',
    '.nyoze-web-book-flow .nyoze-chapter-info,',
    '.nyoze-web-book-flow li.nyoze-task-item { text-align: start; }',
    '/* WB-R7: 著者/訳者行は地付き（logical end）。info 全体の start と flow justify より',
    '   class 2つの specificity で勝つ。 */',
    '.nyoze-web-book-flow .nyoze-document-credit,',
    '.nyoze-web-book-flow .nyoze-chapter-credit { text-align: end; }',
    '/* WB-R7: 文書情報 / 章ファイル情報の後余白（約3行。line-height 1.9 × 3）。',
    '   直後が TOC でも同じ 3 行。独立ページ化（nyoze-break-after-page）時は 0。 */',
    '.nyoze-web-book-flow .nyoze-document-info,',
    '.nyoze-web-book-flow .nyoze-chapter-info { margin-block-end: 5.7em; }',
    '.nyoze-web-book-flow .nyoze-document-info.nyoze-break-after-page,',
    '.nyoze-web-book-flow .nyoze-chapter-info.nyoze-break-after-page { margin-block-end: 0; }',
    '/* WB-R9: 簡易表紙（title page）。Tategaki 書籍モードの frontmatter 独立ページに',
    '   揃えた normal / center の 2 レイアウト。section は 1 ページ相当の slot、内側の',
    '   .nyoze-document-info-group がレイアウト container 兼 書字方向 override の対象で、',
    '   その中に「タイトル群」「著者・訳者群」を別 group として持つ（空 group は出力されない）。',
    '   group の書字方向 override は group 自身にだけ効き、本文 / TOC / chrome は変えない。',
    '   chapterInfo にはこの variant を出さない（semantic serializer 側の契約）。 */',
    '.nyoze-web-book-flow .nyoze-document-info--title-page {',
    '  box-sizing: border-box;',
    '  margin: 0;',
    '}',
    '.nyoze-web-book-flow .nyoze-document-info-group {',
    '  box-sizing: border-box;',
    '  min-inline-size: 0;',
    '  min-block-size: 0;',
    '  max-inline-size: 100%;',
    '  max-block-size: 100%;',
    '}',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-writing-mode="vertical-rl"] .nyoze-document-info-group { writing-mode: vertical-rl; }',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-writing-mode="horizontal-tb"] .nyoze-document-info-group { writing-mode: horizontal-tb; }',
    '/* title / credit の各 group は page slot 内に収める。長いタイトルは通常の日本語改行に',
    '   加え overflow-wrap: anywhere で連続文字列も折り返す（overflow: hidden の切り捨ては',
    '   使わない）。 */',
    '.nyoze-web-book-flow .nyoze-document-info-title-group,',
    '.nyoze-web-book-flow .nyoze-document-info-credit-group {',
    '  box-sizing: border-box;',
    '  min-inline-size: 0;',
    '  min-block-size: 0;',
    '  max-inline-size: 100%;',
    '  max-block-size: 100%;',
    '  overflow-wrap: anywhere;',
    '}',
    '/* normal レイアウト（Tategaki 通常）: タイトル群は開始側（上付き）、著者・訳者群は',
    '   地付き（text-align: end。縦書きでは下、横書きでは終了側）。 */',
    '.nyoze-web-book-flow .nyoze-document-info-title-group { margin-block-end: 1em; }',
    '.nyoze-web-book-flow .nyoze-document-info-credit-group { text-align: end; }',
    '/* center レイアウト（Tategaki 中央）: 実効書字方向（group 自身の書字方向）で判定する。',
    '   実効 horizontal: 単一の中央グループ（flex column + 両軸 center + text-align center）。 */',
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-writing-mode="horizontal-tb"] .nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"][data-nyoze-title-page-writing-mode="inherit"] .nyoze-document-info-group,',
      '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"][data-nyoze-title-page-writing-mode="horizontal-tb"] .nyoze-document-info-group {',
      '  display: flex;',
      '  flex-direction: column;',
      '  justify-content: center;',
      '  align-items: center;',
      '}',
    ] : []),
    '/* 実効 vertical: Tategaki と同じく flex-direction: row + justify-content: space-between',
    '   （主軸 = inline = 上→下: タイトル上付き / 著者・訳者下付き）+ 交差軸 center',
    '   （physical horizontal center）。 */',
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"][data-nyoze-title-page-writing-mode="inherit"] .nyoze-document-info-group,',
      '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"][data-nyoze-title-page-writing-mode="vertical-rl"] .nyoze-document-info-group {',
      '  display: flex;',
      '  flex-direction: row;',
      '  justify-content: space-between;',
      '  align-items: center;',
      '}',
    ] : []),
    '/* center: title / credit の text-align も center。normal の start / end を上書きする。 */',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"] .nyoze-document-info-title-group,',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"] .nyoze-document-info-credit-group {',
    '  text-align: center;',
    '  margin-block-end: 0;',
    '}',
    '/* center: 長いタイトルで credit 群が flex-shrink に潰されて page 外へあふれないよう、',
    '   縮むのはタイトル群側にする（縦書きではタイトルの inline-size 縮小が自然な再折返しになる）。 */',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"] .nyoze-document-info-credit-group {',
    '  flex-shrink: 0;',
    '}',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"] .nyoze-document-title,',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"] .nyoze-document-credit {',
    '  text-align: center;',
    '}',
    '/* center: タイトルのみ / credit のみの場合は、単独 group を自然に中央へ',
    '   （space-between の主軸開始寄せを auto margin が吸収する）。 */',
    '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"] .nyoze-document-info-group > div:only-child {',
    '  margin: auto;',
    '}',
    '/* 表紙タイトル typography: Tategaki と同じ 2em 基準 + bold。ただし本文 h1（2em）より',
    '   明確に大きくするため 2.4em。色は theme の見出し色ではなく必ず本文色（--wb-fg）。',
    '   本文見出しの alignment / divider / margin-after は .nyoze-document-title 除外で',
    '   引き続き漏れない。 */',
    '.nyoze-web-book-flow .nyoze-document-info--title-page .nyoze-document-title {',
    '  font-size: 2.4em;',
    '  font-weight: bold;',
    '  margin: 0;',
    ...wb('  color: var(--wb-fg);'),
    '}',
    ...(reflow ? [] : [
      '.nyoze-web-book-flow .nyoze-document-info--title-page .nyoze-document-credit {',
      '  color: var(--wb-fg);',
      '}',
    ]),
    '/* 表紙 title / credit は Reader の見出し書体切替（見出し書体意味論）へ追従する。 */',
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-heading-font="mincho"] .nyoze-web-book-flow .nyoze-document-info--title-page .nyoze-document-info-group { font-family: var(--wb-font-family-mincho); }',
    ] : []),
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-heading-font="gothic"] .nyoze-web-book-flow .nyoze-document-info--title-page .nyoze-document-info-group { font-family: var(--wb-font-family-gothic); }',
    ] : []),
    ...(target === 'screen' ? [
      'body.nyoze-web-book-root[data-wb-heading-font="same-as-body"] .nyoze-web-book-flow .nyoze-document-info--title-page .nyoze-document-info-group { font-family: var(--wb-font-family); }',
    ] : []),
    '/* WB-R7 / WB-R8: 目次は通し番号なし + H1〜H6 の階層字下げ（flat list + level class）。',
    '   nested ol は作らない。論理 padding-inline-start のみ。',
    '   「目次」見出しは専用 class `.nyoze-toc-title` で固定見た目（本文見出し appearance 非適用）。',
    '   2文字分字下げ + 直後に約1行分の空行（margin-block-end: 1.9em）。 */',
    '.nyoze-web-book-flow .nyoze-toc-title {',
    '  margin: 0;',
    '  margin-block-end: 1.9em;',
    '  padding-inline-start: 2em;',
    '  font-size: 1.17em;',
    '  line-height: 1.9;',
    '  font-weight: bold;',
    '  font-family: inherit;',
    ...wb('  color: var(--wb-heading);'),
    '  text-align: start;',
    '  border-block-end: none;',
    '}',
    '.nyoze-web-book-flow .nyoze-toc ol {',
    '  margin: 0;',
    '  padding-inline-start: 1em;',
    '  list-style: none;',
    '}',
    '.nyoze-web-book-flow .nyoze-toc-level-1 { padding-inline-start: 0; }',
    '.nyoze-web-book-flow .nyoze-toc-level-2 { padding-inline-start: 1em; }',
    '.nyoze-web-book-flow .nyoze-toc-level-3 { padding-inline-start: 2em; }',
    '.nyoze-web-book-flow .nyoze-toc-level-4 { padding-inline-start: 3em; }',
    '.nyoze-web-book-flow .nyoze-toc-level-5 { padding-inline-start: 4em; }',
    '.nyoze-web-book-flow .nyoze-toc-level-6 { padding-inline-start: 5em; }',
    (target === 'screen' ? '' : '.nyoze-web-book-flow ') + '.nyoze-tcy { text-combine-upright: all; -webkit-text-combine: horizontal; }',
    /* WB-R12: auto TCY は縦書きのときだけ combine。横書き・横書き print では無効。 */
    ...(target === 'screen' ? [
      'body[data-wb-writing-mode="vertical-rl"] .nyoze-web-book-auto-tcy {',
      '  text-combine-upright: all;',
      '  -webkit-text-combine: horizontal;',
      '}',
    ] : []),
    /* WEBBOOK-TCY1: 明示の縦書きの簡易表紙の中は、本文の書字方向（読む人の切り替え）に依らず自動の縦中横を効かせる。 */
    ...(target === 'screen' && verticalTitlePage ? [
      '.nyoze-web-book-flow .nyoze-document-info--title-page[data-nyoze-title-page-writing-mode="vertical-rl"] .nyoze-web-book-auto-tcy {',
      '  text-combine-upright: all;',
      '  -webkit-text-combine: horizontal;',
      '}',
    ] : []),
    ...(target === 'screen' ? [] : [buildStrictParagraphCss('.nyoze-web-book-flow', writingMode, reflow ? typography.headingMarginAfter : undefined)]),
  ].join('\n').split('.nyoze-web-book-flow').join(scope)
}
