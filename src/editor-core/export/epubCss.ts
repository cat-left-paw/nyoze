/**
 * PUBLICATION-EXPORT-S4a: EPUB の CSS（1 枚。`EPUB/css/nyoze.css`）。設計 §6.2・§6.3。
 *
 * 本文の規則は `buildContentCss({ target: 'reflow' })`（Web Book・PDF と共通の正本）で、ここは EPUB の殻の規則
 * （書字方向、縦中横、改ページ、画像の上限、扉の配置、表紙）だけを足す。
 *
 * EPUB はリフロー型なので、次を出さない:
 * - ルートの文字の大きさ・行間・配色（読む人がリーダーで選ぶ）
 * - 紙面だけの規則（`@page`、ページ番号、mm・pt の長さ、`orphans`・`widows`）
 * - `@import`、Web Book の基準の変数（`--wb-*`）
 *
 * 接頭辞つきの指定（`-epub-`・`-webkit-`）は、標準の指定の前に並べる。今も要るかは S4b の実機確認で決める。
 */
import type { ExportWritingMode } from './singleDocumentExportRequest'
import { buildContentCss } from './contentCss'
import type { PublicationTypesetting } from './publicationTypesetting'
import type { PublicationTypography } from './publicationTypography'

/** 本文の CSS の scope。章の XHTML の `<html>` に付ける（`<body>` の `nyoze-linebreak-strict` が子孫として当たる）。 */
export const EPUB_CONTENT_SCOPE_CLASS = 'nyoze-content'
/** 表紙のページの `<body>` の class。 */
export const EPUB_COVER_BODY_CLASS = 'nyoze-cover'
/**
 * PUBLICATION-EXPORT-PV-4b2 追記 2: 「中央」の扉の XHTML の `<html>` にだけ足す class（`epubCenterTitlePageCss` の鎖の起点）。
 * 目次・本文・表紙のページ・nav には付けない。
 */
export const EPUB_TITLE_PAGE_ROOT_CLASS = 'nyoze-title-page-root'

const SCOPE = '.' + EPUB_CONTENT_SCOPE_CLASS

/** 章の XHTML の `<body>` に付ける、書字方向の class。 */
export function epubWritingModeBodyClass(writingMode: ExportWritingMode): string {
  return writingMode === 'vertical-rl' ? 'nyoze-vertical-rl' : 'nyoze-horizontal-tb'
}

/**
 * CSS のコメントを取り除く（文字列の中の `/*` は残す）。本文の CSS のコメントは Web Book の内部の説明で、
 * 配る EPUB には要らない。
 */
export function stripCssComments(css: string): string {
  let result = ''
  let index = 0
  let quote: string | null = null
  while (index < css.length) {
    const char = css[index]
    if (quote) {
      result += char
      if (char === '\\' && index + 1 < css.length) {
        result += css[index + 1]
        index += 2
        continue
      }
      if (char === quote) quote = null
      index += 1
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      result += char
      index += 1
      continue
    }
    if (char === '/' && css[index + 1] === '*') {
      const end = css.indexOf('*/', index + 2)
      index = end === -1 ? css.length : end + 2
      continue
    }
    result += char
    index += 1
  }
  // コメントだけだった行（空白だけが残った行）を落とす。
  return result.split('\n').filter((line) => line.trim().length > 0).join('\n')
}

function writingModeDeclarations(writingMode: ExportWritingMode): string[] {
  return [
    '  -epub-writing-mode: ' + writingMode + ';',
    '  -webkit-writing-mode: ' + writingMode + ';',
    '  writing-mode: ' + writingMode + ';',
  ]
}

const TEXT_COMBINE_DECLARATIONS = [
  '  -epub-text-combine: horizontal;',
  '  -webkit-text-combine: horizontal;',
  '  text-combine-upright: all;',
]

const TITLE_PAGE = SCOPE + ' .nyoze-document-info--title-page'

const BODY_HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const
/** 本文の見出しの規則（`contentCss.ts`）と同じ除外。詳細度もその規則より高くなる。 */
const BODY_HEADING_EXCLUSIONS = ':not(.nyoze-document-title):not(.nyoze-chapter-title):not(.nyoze-toc-title)'

/**
 * PUBLICATION-EXPORT-PV-4b2（作者の判断、2026-12-12。設計 §15 の第 69 版）: 改ページの後の本文の見出しの前の余白（見出しの
 * `margin` の前の側、1.25em）を 0 にする。PDF（`pagedMediaCss.ts` の PV-1c 追記 2）とそろえる。
 *
 * EPUB は、文書の直下の改ページ・章の始まりでファイルを分ける（spine の順で改ページする）ので、次の 3 つの見出しが改ページの後に来る。
 * - ファイルの先頭: `<body>` の最初の子の見出し（改ページで分かれたファイル。改ページの class が見出しに合流している）。
 * - 章の始まりの印（中身の無い `.nyoze-chapter-root`。章のファイルの最初の子）の直後の見出し。
 * - 装飾の中の改ページの印 `div.nyoze-break-before-page[aria-hidden="true"]` の直後の見出し（PDF と同じ印。**`.nyoze-break-before-page`
 *   だけで書かない**: 文書の直下の改ページは次の block の class へ合流するので、その段落の次の見出しはページの先頭ではない）。
 *
 * 見出しの前の余白は物理の向きで書いてある（縦書きは右、横書きは上。`contentCss.ts` の `reflowHeadingMargin`）ので、同じ向きだけを
 * 0 にする。章の情報・扉・目次の題は、もとから対象外（同じ除外）。古いリーダーでも効く selector だけを使う（`:is()` は使わない）。
 */
export function epubFileStartHeadingCss(writingMode: ExportWritingMode): string {
  const selectors = BODY_HEADING_TAGS.flatMap((tag) => [
    SCOPE + ' body > ' + tag + BODY_HEADING_EXCLUSIONS + ':first-child',
    SCOPE + ' body > .nyoze-chapter-root:first-child + ' + tag + BODY_HEADING_EXCLUSIONS,
    SCOPE + ' div.nyoze-break-before-page[aria-hidden="true"] + ' + tag + BODY_HEADING_EXCLUSIONS,
  ])
  return [
    selectors.join(',\n') + ' {',
    writingMode === 'vertical-rl' ? '  margin-right: 0;' : '  margin-top: 0;',
    '}',
  ].join('\n')
}

const TITLE_PAGE_ROOT = SCOPE + '.' + EPUB_TITLE_PAGE_ROOT_CLASS
const CENTER_TITLE_PAGE = TITLE_PAGE_ROOT + ' .nyoze-document-info--title-page[data-nyoze-title-page-layout="center"]'

/**
 * PUBLICATION-EXPORT-PV-4b2 追記 2（作者の判断、2026-12-13。案 D）: 「中央」の扉で、題・著者をページの真ん中に置く。
 *
 * 扉に 1 ページの大きさを持たせないと、「中央」でも縦書きは右の端、横書きは上の端に寄る。扉の XHTML の `<html>` に
 * `EPUB_TITLE_PAGE_ROOT_CLASS` を付け（「中央」の扉だけ）、文書の block の向き（縦書きは幅、横書きは高さ）で次の鎖を作る。
 * - `<html>`・`<body>`・扉の節を、その向きで 100%（＝ページの大きさ）にする。`<body>` はその向きの余白を 0 にし、padding を含めて数える。
 * - 群（`.nyoze-document-info-group`）は、その向きで「画面の大きさ（`100vw`・`100vh`）、ただしページを超えない（`max-*: 100%`）」。
 *   ページの大きさが分かるリーダーではページの真ん中に、鎖が効かない（ページの大きさが分からない）リーダーでは画面の真ん中に来る。
 * - 扉だけ書字方向が文書と違う（群が直交する）ときは、群のもう一方の軸も同じ形にする（直交する群は、その軸の大きさが中身で
 *   決まり、ページの端に寄るため）。
 * 試し（`.local-notes/publication-export-pv4b2-check/扉の中央の試し/`）の D と、継承の 2 通りは同じ意味。Kindle（リフロー）は
 * どの案でも真ん中に来ない（既知の制限）。物理の向きの指定にするのは、論理の指定を読まないリーダーのため。
 */
export function epubCenterTitlePageCss(writingMode: ExportWritingMode): string {
  const vertical = writingMode === 'vertical-rl'
  const size = vertical ? 'width' : 'height'
  const viewport = vertical ? '100vw' : '100vh'
  const margins = vertical ? ['margin-left', 'margin-right'] : ['margin-top', 'margin-bottom']
  const crossSize = vertical ? 'height' : 'width'
  const crossViewport = vertical ? '100vh' : '100vw'
  const orthogonal: ExportWritingMode = vertical ? 'horizontal-tb' : 'vertical-rl'
  return [
    'html' + TITLE_PAGE_ROOT + ' {',
    '  ' + size + ': 100%;',
    '}',
    TITLE_PAGE_ROOT + ' > body {',
    '  box-sizing: border-box;',
    '  ' + size + ': 100%;',
    '  ' + margins[0] + ': 0;',
    '  ' + margins[1] + ': 0;',
    '}',
    CENTER_TITLE_PAGE + ' {',
    '  box-sizing: border-box;',
    '  ' + size + ': 100%;',
    '  margin: 0;',
    '  padding: 0;',
    '}',
    CENTER_TITLE_PAGE + ' .nyoze-document-info-group {',
    '  box-sizing: border-box;',
    '  ' + size + ': ' + viewport + ';',
    '  max-' + size + ': 100%;',
    '}',
    CENTER_TITLE_PAGE + '[data-nyoze-title-page-writing-mode="' + orthogonal + '"] .nyoze-document-info-group {',
    '  ' + crossSize + ': ' + crossViewport + ';',
    '  max-' + crossSize + ': 100%;',
    '}',
  ].join('\n')
}

function titlePageGroupSelector(layoutWritingMode: 'inherit' | ExportWritingMode): string {
  return TITLE_PAGE + '[data-nyoze-title-page-layout="center"][data-nyoze-title-page-writing-mode="' +
    layoutWritingMode + '"] .nyoze-document-info-group'
}

/** EPUB の殻の規則。本文の CSS の後ろに置く。 */
function buildEpubShellCss(writingMode: ExportWritingMode, verticalTitlePage: boolean): string {
  const vertical = writingMode === 'vertical-rl'
  // 扉の「中央」の配置は、group 自身の実効の書字方向で決める（Web Book と同じ規則。`inherit` は本の書字方向）。
  const verticalGroups = [titlePageGroupSelector('vertical-rl'), ...(vertical ? [titlePageGroupSelector('inherit')] : [])]
  const horizontalGroups = [titlePageGroupSelector('horizontal-tb'), ...(vertical ? [] : [titlePageGroupSelector('inherit')])]
  return [
    'html {',
    ...writingModeDeclarations(writingMode),
    '}',
    TITLE_PAGE + '[data-nyoze-title-page-writing-mode="vertical-rl"] .nyoze-document-info-group {',
    ...writingModeDeclarations('vertical-rl'),
    '}',
    TITLE_PAGE + '[data-nyoze-title-page-writing-mode="horizontal-tb"] .nyoze-document-info-group {',
    ...writingModeDeclarations('horizontal-tb'),
    '}',
    horizontalGroups.join(',\n') + ' {',
    '  display: flex;',
    '  flex-direction: column;',
    '  justify-content: center;',
    '  align-items: center;',
    '}',
    verticalGroups.join(',\n') + ' {',
    '  display: flex;',
    '  flex-direction: row;',
    '  justify-content: space-between;',
    '  align-items: center;',
    '}',
    epubCenterTitlePageCss(writingMode),
    SCOPE + ' .nyoze-tcy {',
    ...TEXT_COMBINE_DECLARATIONS,
    '}',
    // 自動の縦中横は、縦書きのときだけ効かせる。
    ...(vertical ? [
      SCOPE + ' .nyoze-auto-tcy {',
      ...TEXT_COMBINE_DECLARATIONS,
      '}',
    ] : []),
    // LAYOUT1: 本文が横書きで簡易表紙が縦書きのときは、簡易表紙の中の自動の縦中横だけを効かせる。
    ...(!vertical && verticalTitlePage ? [
      TITLE_PAGE + '[data-nyoze-title-page-writing-mode="vertical-rl"] .nyoze-auto-tcy {',
      ...TEXT_COMBINE_DECLARATIONS,
      '}',
    ] : []),
    SCOPE + ' img {',
    '  max-inline-size: 100%;',
    '  max-block-size: 100%;',
    '}',
    SCOPE + ' .nyoze-break-before-page {',
    '  break-before: page;',
    '  page-break-before: always;',
    '}',
    // ファイルの先頭は spine の順だけで改ページする。入れ子の改ページは既存の CSS で扱う。
    SCOPE + ' body > .nyoze-break-before-page {',
    '  break-before: auto;',
    '  page-break-before: auto;',
    '}',
    SCOPE + ' .nyoze-break-after-page {',
    '  break-after: page;',
    '  page-break-after: always;',
    '}',
    epubFileStartHeadingCss(writingMode),
    // 白紙のページは、EPUB では改ページ 1 回として扱う（設計 §6.3）。
    SCOPE + ' .nyoze-blank-page {',
    '  break-before: page;',
    '  page-break-before: always;',
    '}',
    SCOPE + ' .' + EPUB_COVER_BODY_CLASS + ' {',
    '  margin: 0;',
    '  padding: 0;',
    '  text-align: center;',
    '}',
  ].join('\n')
}

/** EPUB の 1 枚の CSS を作る。 */
export function buildEpubCss({ writingMode, typography, typesetting, verticalTitlePage }: {
  writingMode: ExportWritingMode
  typography?: PublicationTypography
  /** 書き出しの組版の設定（ぶら下げ・禁則の強さ）。省くと既定。 */
  typesetting?: PublicationTypesetting
  /** LAYOUT1: 簡易表紙を縦書きで組むか（`publicationHasVerticalTitlePage`）。省くと `false`。 */
  verticalTitlePage?: boolean
}): string {
  const content = stripCssComments(buildContentCss({ scope: SCOPE, target: 'reflow', writingMode, typography, typesetting }))
  return content + '\n' + buildEpubShellCss(writingMode, verticalTitlePage === true) + '\n'
}

/** 方法 6b。白紙の XHTML だけが、本文の CSS の後に読む。 */
export const EPUB_BLANK_PAGE_CSS =
  'html, body { margin: 0; padding: 0; height: 100%; }\n' +
  '.blank-note { color: transparent; font-size: 0.1px; }\n'
