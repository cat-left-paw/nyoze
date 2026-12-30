/**
 * EXPORT-NOTICE-TEXT1: 書き出しの変換の知らせ（converter が英語で書く文）を、画面の言語の文へ替える（純粋）。
 *
 * - converter は画面を知らないので、文は書き換えず、見せる所で替える（青空文庫・でんでん・LeME・Web Book・EPUB・PDF）。
 * - 表に無い文は converter の文のまま出す。converter に文を足したら、ここにも足す
 *   （`tests/conversion-warning-text1.test.ts` が、converter の全部の文に訳があることを見る）。
 */
import { AOZORA_ALIGN_CENTER_WARNING, AOZORA_ALIGN_END_WARNING } from '../../editor-core/export/aozoraTextExport'
import { currentUiMessage } from '../i18n/currentUiText'
import type { UiTextKey } from '../i18n/uiText'

/** 文の中の、エディタの中の名前（装飾・要素の type の名前）を、画面の言葉にする。表に無い名前はそのまま出す。 */
const TYPE_NAMES: ReadonlyMap<string, UiTextKey> = new Map(Object.entries({
  bold: 'exportWarning.name.bold',
  italic: 'exportWarning.name.italic',
  strike: 'exportWarning.name.strike',
  highlight: 'exportWarning.name.highlight',
  underline: 'exportWarning.name.underline',
  code: 'exportWarning.name.code',
  link: 'exportWarning.name.link',
  paragraph: 'exportWarning.name.paragraph',
  heading: 'exportWarning.name.heading',
  blockquote: 'exportWarning.name.blockquote',
  bulletList: 'exportWarning.name.bulletList',
  orderedList: 'exportWarning.name.orderedList',
  listItem: 'exportWarning.name.listItem',
  codeBlock: 'exportWarning.name.codeBlock',
  horizontalRule: 'exportWarning.name.horizontalRule',
  hardBreak: 'exportWarning.name.hardBreak',
  nyoze_image: 'exportWarning.name.image',
  noteAnchor: 'exportWarning.name.noteAnchor',
  aozoraRuby: 'exportWarning.name.ruby',
  aozoraTcy: 'exportWarning.name.tcy',
  nyozePageBreak: 'exportWarning.name.pageBreak',
  nyozeBlankPage: 'exportWarning.name.blankPage',
} as const satisfies Record<string, UiTextKey>))

/** 文の形と、文言の鍵。`(…)` で取った値は、`{value}` に入る（3 つ目が真なら、`TYPE_NAMES` で画面の言葉にする）。 */
const PATTERNS: readonly (readonly [RegExp, UiTextKey, boolean?])[] = [
  [/^Unsupported mark "(.*)" was stripped during .+ export$/s, 'exportWarning.markStripped', true],
  [/^Unsupported inline node "(.*)" was exported as text content only$/s, 'exportWarning.nodeTextOnly', true],
  [/^Unsupported inline node "(.*)" was omitted$/s, 'exportWarning.nodeOmitted', true],
  [/^Unsupported block node "(.*)" was exported as (?:text content only|plain content only|a plain paragraph)$/s, 'exportWarning.nodeTextOnly', true],
  [/^Unsupported directive block "(.*)" was exported as plain (?:text|content) only$/s, 'exportWarning.directiveTextOnly'],
  [/^style directive "(.*)" was exported as plain text only$/s, 'exportWarning.styleTextOnly'],
  // 文の中の HTML はタグだけが消え、挟んだ文字は残る。ブロックの HTML は、中の文字ごと消える。
  [/^html_inline_atom raw HTML (?:tags were|was) omitted during .+ export$/, 'exportWarning.htmlTagsRemoved'],
  [/^html_block_atom raw HTML (?:tags were|was) omitted during .+ export$/, 'exportWarning.htmlBlockOmitted'],
  [/^Raw (?:inline HTML|HTML block) was escaped and not rendered as executable HTML$/, 'exportWarning.htmlEscaped'],
  [/^Heading has no plain title text for Aozora heading annotation$/, 'exportWarning.headingEmpty'],
  [/^Task list item was downgraded to a plain bullet list item for .+$/s, 'exportWarning.taskListPlain'],
  [/^Ruby base or reading contains .+; exported as Aozora-style ruby instead of Denden ruby$/, 'exportWarning.rubyAozoraStyle'],
  [/^GFM table-like paragraph inside align directive was exported without alignment for LeME compatibility$/, 'exportWarning.tableAlignDropped'],
  [/^Blank page \(count=(\d+)\) was approximated using \d+ ［＃改ページ］ annotations .+$/s, 'exportWarning.blankPageAozora'],
  [/^Blank page \(count=(\d+)\) was approximated using \d+ consecutive <div> block\(s\) .+$/s, 'exportWarning.blankPageDiv'],
  [/^Link with an unsafe href was exported as plain text only$/, 'exportWarning.linkUnsafe'],
  [/^Image had no src and was omitted during HTML export$/, 'exportWarning.imageNoSource'],
  [/^Image with an unsafe src scheme was omitted during HTML export$/, 'exportWarning.imageUnsafe'],
  [/^Image with an absolute local path was omitted during HTML export .+$/s, 'exportWarning.imageAbsolutePath'],
]

export function conversionWarningText(message: string): string {
  if (message === AOZORA_ALIGN_CENTER_WARNING) return currentUiMessage('exportWarning.alignCenter')
  if (message === AOZORA_ALIGN_END_WARNING) return currentUiMessage('exportWarning.alignEnd')
  for (const [pattern, key, isTypeName] of PATTERNS) {
    const match = pattern.exec(message)
    if (!match) continue
    const value = match[1] ?? ''
    const name = isTypeName ? TYPE_NAMES.get(value) : undefined
    return currentUiMessage(key, { value: name ? currentUiMessage(name) : value })
  }
  return message
}
