/**
 * PUBLICATION-EXPORT-S1: 外部出力（PDF・EPUB。S4・S5 からつなぐ）の入力の境界。
 *
 * - 入力は「Markdown の文字列＋Book・章の情報＋設定」だけ。編集中のエディタの状態（`editor.state`・`view`）を読まない。
 *   単体の文書は、renderer が `flushDeferredUiSync` の後の `peekMarkdown()` を送る（`singleDocumentExportRequest.ts`）。
 * - Markdown は `parseMarkdown` だけで読む（この module は `markdown-it` を import しない）。
 * - 章ごとに、その章の改行の方式と Markdown options で読む（設計 §2.7）。方式と options は、エディタの読み込みと
 *   同じ関数で決める: 互換の `nyozeLineBreakPolicy` → Document Type → 呼び出し側が渡すアプリの既定
 *   （`resolveEffectiveLineBreakPolicy`）、options は `resolveEffectiveDocumentMarkdownOptionsForLoad`（Article の
 *   空段落の自動保護を含む）。
 * - frontmatter は `splitLeadingFrontmatter` で分け、本文に混ぜない。
 * - schema は呼び出し側から受け取る（main は Book と同じ `getSchema(buildExtensions())`）。
 * - 既存の `bookExportConversion.ts`・`bookExportAssembly.ts` の既定の動き（全章を 1 つの方式で読む）は変えない。
 *
 * fs・electron・React・`features/`・`ui/` に依存しない。まだどの出力にもつないでいない。
 */
import type { Node as PMNode, Schema } from '@tiptap/pm/model'
import type { LineBreakPolicy, MarkdownDocumentOptions } from '../types'
import { parseMarkdown } from '../io/parseMarkdown'
import { serializeStrictForLineReading } from '../io/serializeMarkdown'
import { parseFrontmatterFields, splitLeadingFrontmatter } from '../io/frontmatter'
import { resolveEffectiveLineBreakPolicy } from '../io/frontmatterDocumentSettings'
import { resolveEffectiveDocumentMarkdownOptionsForLoad } from '../io/emptyParagraphPreservation'
import {
  DEFAULT_EXPORT_LANGUAGE,
  type ExportWritingMode,
  type SingleDocumentExportRequest,
} from './singleDocumentExportRequest'

export type ExportSourceChapter = {
  /** 章の識別子。Book は books.json v3 の item.path。単体は 'document'。 */
  id: string
  title: string
  authors?: readonly string[]
  translators?: readonly string[]
  /** frontmatter を除いた本文。読めなかった章は null（1つでもあれば全体を失敗にする）。 */
  markdown: string | null
  /** この章を読む改行の方式（§2.7。出力の形式ごとの決め方は呼び出し側が解決して渡す）。 */
  lineBreakPolicy: LineBreakPolicy
  /** この章を読むときの Markdown options（preserveEmptyParagraphs など）。 */
  markdownOptions: MarkdownDocumentOptions
}

export type ExportPublicationMetadata = {
  title: string
  authors: readonly string[]
  translators: readonly string[]
  /** BCP 47。無ければ 'ja'。 */
  language: string
  writingMode: ExportWritingMode
  /** EPUB の識別子の元。Book は books.json v3 の book.id。単体は null（出すたびに新しい値）。 */
  stableId: string | null
}

export type ExportSource = {
  kind: 'document' | 'book'
  metadata: ExportPublicationMetadata
  chapters: readonly ExportSourceChapter[]
  enableRuby: boolean
}

/** 章を読む方式と options。 */
export type ExportChapterReadSettings = {
  lineBreakPolicy: LineBreakPolicy
  markdownOptions: MarkdownDocumentOptions
}

/** 単体の文書の章の識別子。 */
export const SINGLE_DOCUMENT_CHAPTER_ID = 'document'

/**
 * 章の frontmatter（`splitLeadingFrontmatter` の prefix）と本文から、エディタの読み込みと同じ方式と options を決める。
 * エディタ: タブの方式は `resolveEffectiveLineBreakPolicy(tab.frontmatterFields, tab.lineBreakPolicy)`（新しいタブの
 * `lineBreakPolicy` はアプリの既定）、読み込みの options は `EditorCore.ts` の `applyDocumentMarkdownOptionsForLoad`
 * （`resolveEffectiveDocumentMarkdownOptionsForLoad(parseFrontmatterFields(prefix), body, policy)`）。
 * `fallbackPolicy` は、frontmatter で決まらないときのアプリの既定の方式。
 */
export function resolveExportChapterReadSettings(
  frontmatterPrefix: string,
  body: string,
  fallbackPolicy: LineBreakPolicy,
): ExportChapterReadSettings {
  const fields = parseFrontmatterFields(frontmatterPrefix)
  const lineBreakPolicy = resolveEffectiveLineBreakPolicy(fields, fallbackPolicy)
  return {
    lineBreakPolicy,
    markdownOptions: resolveEffectiveDocumentMarkdownOptionsForLoad(fields, body, lineBreakPolicy),
  }
}

/**
 * 章のファイルの Markdown（frontmatter を含み得る）を、frontmatter を除いた本文と、その章を読む方式・options に分ける
 * （Book の章。S4 から使う）。frontmatter は方式と options を決めるためだけに読み、書き換えない。
 */
export function splitExportChapterMarkdown(
  markdown: string,
  fallbackPolicy: LineBreakPolicy,
): ExportChapterReadSettings & { body: string } {
  const split = splitLeadingFrontmatter(markdown)
  return {
    body: split.body,
    ...resolveExportChapterReadSettings(split.frontmatterPrefix, split.body, fallbackPolicy),
  }
}

/** 単体の文書の要求（main で検査した後の値）から、章が 1 つの `ExportSource` を作る。frontmatter は本文に混ぜない。 */
export function buildSingleDocumentExportSource(request: SingleDocumentExportRequest): ExportSource {
  const { body } = splitLeadingFrontmatter(request.markdown)
  const authors = [...request.authors]
  const translators = [...request.translators]
  return {
    kind: 'document',
    metadata: {
      title: request.title,
      authors,
      translators,
      language: request.language,
      writingMode: request.writingMode,
      stableId: null,
    },
    chapters: [
      {
        id: SINGLE_DOCUMENT_CHAPTER_ID,
        title: request.title,
        authors,
        translators,
        markdown: body,
        lineBreakPolicy: request.lineBreakPolicy,
        markdownOptions: { preserveEmptyParagraphs: request.markdownOptions.preserveEmptyParagraphs === true },
      },
    ],
    enableRuby: request.enableRuby,
  }
}

/** Book の出力（PDF・EPUB）の入力。main が `.nyoze/books.json` v3 と disk の章から作る値だけを受ける。 */
export type BookExportSourceInput = {
  /** books.json v3 の本の要約（`electron/bookExportChapterLoader.ts` の `BookExportBookSummary` と同じ形）。 */
  book: {
    id: string
    name: string
    authors: readonly string[]
    language: string | null
  }
  /**
   * 本文の章（books.json v3 の順）。`markdown` は章のファイルの中身（frontmatter を含む）。読めなかった章は `null`。
   * 題名・著者・訳者は books.json v3 の item の値（frontmatter からは取らない）。
   */
  chapters: readonly {
    path: string
    title: string
    authors?: readonly string[]
    translators?: readonly string[]
    markdown: string | null
  }[]
  writingMode: ExportWritingMode
  /** 章の frontmatter で改行の方式が決まらないときの方式（要求の `lineBreakPolicy`。無ければアプリの既定）。 */
  fallbackLineBreakPolicy: LineBreakPolicy
  enableRuby: boolean
}

/**
 * Book の `ExportSource` を作る（PUBLICATION-EXPORT-S4b）。単体の文書の `buildSingleDocumentExportSource` と同じ形。
 * - 題名・著者・言語は本の情報（books.json v3）。本の単位の訳者は v3 に無いので空。`stableId` は `book.id`。
 * - 各章は `splitExportChapterMarkdown` で、frontmatter を除いた本文と、その章の方式・options に分ける（設計 §2.7）。
 *   frontmatter は読むだけで、書き換えない。
 * - 読めなかった章は `markdown: null`（`parseExportSource` が、どれも読まずに `missing-chapters` にする）。
 */
export function buildBookExportSource(input: BookExportSourceInput): ExportSource {
  const { book } = input
  return {
    kind: 'book',
    metadata: {
      title: book.name,
      authors: [...book.authors],
      translators: [],
      language: book.language ? book.language : DEFAULT_EXPORT_LANGUAGE,
      writingMode: input.writingMode,
      stableId: book.id,
    },
    chapters: input.chapters.map((chapter) => {
      const base = {
        id: chapter.path,
        title: chapter.title,
        authors: [...(chapter.authors ?? [])],
        translators: [...(chapter.translators ?? [])],
      }
      if (chapter.markdown === null) {
        return {
          ...base,
          markdown: null,
          lineBreakPolicy: input.fallbackLineBreakPolicy,
          markdownOptions: { preserveEmptyParagraphs: false },
        }
      }
      const split = splitExportChapterMarkdown(chapter.markdown, input.fallbackLineBreakPolicy)
      return {
        ...base,
        markdown: split.body,
        lineBreakPolicy: split.lineBreakPolicy,
        markdownOptions: { preserveEmptyParagraphs: split.markdownOptions.preserveEmptyParagraphs === true },
      }
    }),
    enableRuby: input.enableRuby,
  }
}

/** 章を、その章の方式と options で読む。`markdown === null` の章は呼ばない（`parseExportSource` が先に失敗にする）。 */
export function parseExportSourceChapter(
  schema: Schema,
  chapter: ExportSourceChapter & { markdown: string },
  enableRuby: boolean,
): PMNode {
  return parseMarkdown(schema, chapter.markdown, chapter.lineBreakPolicy, {
    enableRuby,
    preserveEmptyParagraphs: chapter.markdownOptions.preserveEmptyParagraphs,
  })
}

export type ParsedExportSource =
  | { kind: 'ok'; chapters: readonly { chapter: ExportSourceChapter; doc: PMNode }[] }
  | { kind: 'missing-chapters'; missingChapterIds: readonly string[] }

/** すべての章を読む。読めなかった章（`markdown === null`）が 1 つでもあれば、どれも読まずに失敗にする。 */
export function parseExportSource(schema: Schema, source: ExportSource): ParsedExportSource {
  const missingChapterIds = source.chapters.filter((chapter) => chapter.markdown === null).map((chapter) => chapter.id)
  if (missingChapterIds.length > 0) return { kind: 'missing-chapters', missingChapterIds }
  return {
    kind: 'ok',
    chapters: source.chapters.map((chapter) => ({
      chapter,
      doc: parseExportSourceChapter(schema, chapter as ExportSourceChapter & { markdown: string }, source.enableRuby),
    })),
  }
}

/**
 * Web Book 用の 2 段の変換。S7a より前の `EditorCore.resolveHtmlExportDoc()` と同じ手順:
 * `commonmark-strict` の章は、strict で読む → `serializeStrictForLineReading` で書く → `obsidian-paragraph` で読む（最後の
 * 読み込みはルビの設定だけを渡す）。それ以外の章は、その章の方式で読む。
 */
export function parseExportSourceChapterForWebBook(
  schema: Schema,
  chapter: ExportSourceChapter & { markdown: string },
  enableRuby: boolean,
): PMNode {
  const doc = parseExportSourceChapter(schema, chapter, enableRuby)
  if (chapter.lineBreakPolicy !== 'commonmark-strict') return doc
  const markdownForWebBook = serializeStrictForLineReading(doc, chapter.markdownOptions)
  return parseMarkdown(schema, markdownForWebBook, 'obsidian-paragraph', { enableRuby })
}
