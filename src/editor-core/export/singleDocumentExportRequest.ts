/**
 * PUBLICATION-EXPORT-S1: 単体の文書の外部出力（PDF・EPUB。S4・S5 から）で、renderer が main へ送る要求の形。
 *
 * - 中身は「保存したら書かれる文字列（frontmatter を含む `peekMarkdown()`）」と、読み方（実効の改行の方式・
 *   Markdown options・ルビ）と、出力の情報（書字方向・題名・著者・訳者・言語）だけ。編集中のエディタの状態は送らない。
 * - 見出しの見た目・自動の縦中横・配色などの、出力の形式ごとの設定の写しは、S3・S4 で足す。
 * - main の側の検査は `electron/singleDocumentExportRequestValidation.ts`。上限はページビューアの snapshot の上限
 *   （`src/ui/page-viewer/pageViewerTypes.ts`）と同じ値で、今のページビューアで開ける文書を拒否しない。
 *
 * fs・electron・React・`features/`・`ui/` に依存しない。
 */
import type { LineBreakPolicy, MarkdownDocumentOptions } from '../types'

export type ExportWritingMode = 'vertical-rl' | 'horizontal-tb'

export type SingleDocumentExportRequest = {
  /** `flushDeferredUiSync` の後の `peekMarkdown()`（frontmatter を含む）。 */
  markdown: string
  /** そのタブの実効の改行の方式（`getLineBreakPolicy()`）。 */
  lineBreakPolicy: LineBreakPolicy
  /** そのタブの実効の Markdown options（`getDocumentMarkdownOptions()`。読み込み時の自動保護を含む）。 */
  markdownOptions: MarkdownDocumentOptions
  /** ルビの有効・無効（`isRubyEnabled()`）。 */
  enableRuby: boolean
  /** タブの書字方向。 */
  writingMode: ExportWritingMode
  /** 題名。frontmatter の `title`、無ければタブの題名（拡張子を除く）。 */
  title: string
  /** 著者。frontmatter の `author`（今の書き出しと同じ）。 */
  authors: readonly string[]
  /** 訳者。frontmatter の `translator`（今の書き出しと同じ）。 */
  translators: readonly string[]
  /** BCP 47。無ければ `'ja'`。 */
  language: string
}

/** 要求の key（過不足なく、この順）。 */
export const SINGLE_DOCUMENT_EXPORT_REQUEST_KEYS = [
  'markdown',
  'lineBreakPolicy',
  'markdownOptions',
  'enableRuby',
  'writingMode',
  'title',
  'authors',
  'translators',
  'language',
] as const satisfies readonly (keyof SingleDocumentExportRequest)[]

export const SINGLE_DOCUMENT_EXPORT_MARKDOWN_OPTIONS_KEYS = [
  'preserveEmptyParagraphs',
] as const satisfies readonly (keyof MarkdownDocumentOptions)[]

/** Markdown の上限（文字数）。ページビューアの `MAX_PAGE_VIEWER_MARKDOWN_LENGTH`・`ipcSecurity.ts` の `MAX_CONTENT_LENGTH` と同じ。 */
export const MAX_EXPORT_REQUEST_MARKDOWN_LENGTH = 50 * 1024 * 1024
/** 題名・著者・訳者の 1 つの上限（文字数）。ページビューアの `MAX_PAGE_VIEWER_TITLE_LENGTH` と同じ。 */
export const MAX_EXPORT_REQUEST_TEXT_LENGTH = 500
/** 著者・訳者の数の上限。ページビューアの `MAX_PAGE_VIEWER_CREDIT_COUNT` と同じ。 */
export const MAX_EXPORT_REQUEST_CREDIT_COUNT = 32
/** 言語の tag の上限（文字数）。 */
export const MAX_EXPORT_REQUEST_LANGUAGE_LENGTH = 35
/** 言語が無いときの値。 */
export const DEFAULT_EXPORT_LANGUAGE = 'ja'
/** 言語の tag の形（BCP 47 の主な形: 言語 2〜3 字＋ `-` で続く 1〜8 字の英数字）。 */
export const EXPORT_LANGUAGE_TAG_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/
