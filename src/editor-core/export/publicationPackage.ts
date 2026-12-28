import type { Node as PMNode, Schema } from '@tiptap/pm/model'
import type { LineBreakPolicy } from '../types'
import { NYOZE_DIRECTIVE_NODE_NAME, NYOZE_PAGE_BREAK_NODE_NAME } from '../io/customBlockDirective'
import { isEmptyTopLevelParagraphNode, isTopLevelPageBreakNode } from '../io/pageBreakRenderModel'
import type { BlockStyleDefinition } from '../style/blockStyleDefinitions'
import {
  resolveBookExportChapterBoundaryOptions,
  shouldInsertBookExportChapterPageBreak,
  type BookExportChapterBoundaryOptions,
} from './bookExportAssembly'
import { parseExportSource, type ExportPublicationMetadata, type ExportSource } from './exportSource'
import { resolveExternalExportOptions } from './externalExportOptions'
import {
  buildHtmlSemanticMainContent,
  hasCenterTitlePage,
  hasExplicitVerticalTitlePage,
  type HtmlExportOptions,
  type HtmlExportWarning,
  type HtmlSemanticLabels,
  type PublicationLevelOneHeading,
  type PublicationPageBoundary,
  type PublicationPageStartHeading,
} from './htmlExportSemantic'
import type { HtmlTemplatePart, WebBookAssetRequest } from './webBookAssetPlan'
import type { WebBookAutoTcySnapshot } from './webBookAutoTcySnapshot'

export type PublicationSection = {
  role: 'front-title' | 'front-toc' | 'chapter'
  /** One-based chapter number, matching the wb-c{n}- namespace. */
  chapterNumber?: number
  title: string
  lineBreakPolicy: LineBreakPolicy
  template: readonly HtmlTemplatePart[]
  /** Offsets relative to this section's template. Present on generated chapters. */
  pageBoundaries?: readonly PublicationPageBoundary[]
  chapterContentOffset?: number
  hasChapterInfo?: boolean
  emptyParagraphPartOffsets?: ReadonlySet<number>
}

export type PublicationTocEntry = { level: number; text: string; sectionIndex: number; id: string }

export type PublicationPackage = {
  metadata: ExportPublicationMetadata
  sections: readonly PublicationSection[]
  toc: readonly PublicationTocEntry[]
  assetRequests: readonly WebBookAssetRequest[]
  undefinedStyleIds: readonly string[]
  warnings: readonly HtmlExportWarning[]
  nestedBlankPageCount: number
  /** PUBLICATION-EXPORT-S6a-2b 追記 1: 大見出しの id と字（PDF の柱。EPUB・Web Book の出力には使わない）。 */
  levelOneHeadings: readonly PublicationLevelOneHeading[]
  /** PUBLICATION-EXPORT-PV-4b2 追記: ページの始まりにある見出しの id と字（EPUB のプレビューの上の帯。出力には使わない）。 */
  pageStartHeadings: readonly PublicationPageStartHeading[]
}

export type PublicationPackageOptions = {
  html?: Pick<HtmlExportOptions,
    'includeDocumentInfo' | 'includeTableOfContents' | 'tableOfContentsMaxLevel' |
    'includeChapterInfo' | 'showRoleLabels' | 'breakAfterDocumentInfo' |
    'documentInfoTitlePage' | 'documentInfoTitlePageWritingMode' | 'documentInfoTitlePageLayout' |
    'headingAlignment' | 'pageBreak' | 'pageBreakBeforeHeading' | 'pageBreakBeforeHeadingMaxLevel'>
  boundary?: BookExportChapterBoundaryOptions
  blockStyles: readonly BlockStyleDefinition[]
  autoTcy?: WebBookAutoTcySnapshot | null
  /** 既定は `SINGLE_DOCUMENT_TOC_INCLUDES_TITLE_ENTRY`。試験が両方の形を確かめるための指定。 */
  singleDocumentTocTitleEntry?: boolean
  /** 変換が書く文言（目次の見出し、題名の無い章の項目）。各出力が、本の言語から決めて渡す。省くと今の既定。 */
  labels?: HtmlSemanticLabels
  /**
   * LAYOUT1: 「見出しの前で改ページ」の設定で区切る所の印。`'column'` は改段の印（`nyoze-break-before-column`）で、
   * 2 段組の PDF だけが渡す（`effectivePagedHeadingBreak`）。省くと改ページ（今の動き。EPUB は渡さない）。
   */
  headingBreak?: 'page' | 'column'
}

/**
 * 単体の文書の目次（構造化目次と、本文の中の目次の節）の先頭に、文書の題名の項目（level 1）を入れるか。
 *
 * 単体の文書も章が 1 つの Book として扱うので、今は Book と同じ形（題名の項目が level 1、見出しが 1 段ずつ下がる）。
 * `false` にすると、題名の項目が無く、見出しの段がそのままの目次になる（Web Book の単体の目次と同じ形）。
 * どちらにするかは、作者が S4b の EPUB の実機確認で決める（設計 §15 の第 10 版・第 12 版）。決める場所はここだけ。
 */
export const SINGLE_DOCUMENT_TOC_INCLUDES_TITLE_ENTRY = true

export type PublicationPackageResult =
  | { kind: 'ok'; package: PublicationPackage }
  | { kind: 'missing-chapters'; missingChapterIds: readonly string[] }

/** 章の構文木の先頭（空の段落を飛ばした最初の block）が改ページか。章の境界の改ページの判定に使う。 */
export function publicationChapterStartsWithPageBreak(doc: PMNode): boolean {
  for (let index = 0; index < doc.childCount; index++) {
    const node = doc.child(index)
    if (!isEmptyTopLevelParagraphNode(node)) return isTopLevelPageBreakNode(node)
  }
  return false
}

function collectUndefinedStyleIds(doc: PMNode, blockStyles: readonly BlockStyleDefinition[]): string[] {
  const definedIds = new Set(blockStyles.map((style) => style.id))
  const undefinedIds = new Set<string>()
  doc.descendants((node) => {
    if (node.type.name === NYOZE_DIRECTIVE_NODE_NAME && node.attrs.kind === 'style') {
      const id = node.attrs.name as string
      if (!definedIds.has(id)) undefinedIds.add(id)
    }
  })
  return [...undefinedIds]
}

/**
 * LAYOUT1: 簡易表紙を縦書きで組むか（文書情報・簡易表紙を出し、簡易表紙の書字方向が `'vertical-rl'`）。本文が横書きの
 * 本で、簡易表紙の中の自動の縦中横を効かせる規則を足すかを、PDF・EPUB の CSS が同じ判定で決める（判定は Web Book の CSS と
 * 共有の `hasExplicitVerticalTitlePage`。第二の判定を書かない）。
 */
export function publicationHasVerticalTitlePage(options: Pick<PublicationPackageOptions, 'html'>): boolean {
  return hasExplicitVerticalTitlePage(options.html)
}

/**
 * PUBLICATION-EXPORT-PV-4b2 追記 2: 簡易表紙を「中央」に置くか。EPUB が、扉の XHTML の `<html>` に中央の扉の印
 * （`EPUB_TITLE_PAGE_ROOT_CLASS`）を付けるかを決める（判定は `hasCenterTitlePage`。第二の判定を書かない）。
 */
export function publicationHasCenterTitlePage(options: Pick<PublicationPackageOptions, 'html'>): boolean {
  return hasCenterTitlePage(options.html)
}

/** Assemble one publication from chapter Markdown and a snapshot of its settings. */
export function buildPublicationPackage(
  schema: Schema,
  source: ExportSource,
  options: PublicationPackageOptions,
): PublicationPackageResult {
  const parsed = parseExportSource(schema, source)
  if (parsed.kind !== 'ok') return parsed

  const boundary = resolveBookExportChapterBoundaryOptions({
    ...options.boundary,
    pageBreakEnabled: options.boundary?.pageBreakEnabled ?? resolveExternalExportOptions(options.html).pageBreak,
  })
  const blocks: PMNode[] = []
  const chapterStartIndices: number[] = []
  for (const [index, { doc }] of parsed.chapters.entries()) {
    if (shouldInsertBookExportChapterPageBreak(boundary, {
      isFirstChapter: index === 0,
      missing: false,
      startsWithExplicitPageBreak: publicationChapterStartsWithPageBreak(doc),
    })) {
      blocks.push(schema.nodes[NYOZE_PAGE_BREAK_NODE_NAME].create())
    }
    chapterStartIndices.push(blocks.length)
    doc.forEach((node) => blocks.push(node))
  }

  const doc = schema.topNodeType.create(null, blocks)
  const { metadata, chapters } = source
  const semantic = buildHtmlSemanticMainContent(doc, {
    ...options.html,
    documentInfo: { title: metadata.title, author: metadata.authors.join('、'), translator: metadata.translators.join('、') },
    chapterInfos: options.html?.includeChapterInfo ? chapters.map((chapter, index) => ({
      index: chapterStartIndices[index],
      title: chapter.title,
      authors: chapter.authors,
      translators: chapter.translators,
    })) : undefined,
  }, {
    variant: 'publication',
    syntax: 'xhtml',
    chapterStartIndices,
    outlineChapters: source.kind === 'document' &&
      !(options.singleDocumentTocTitleEntry ?? SINGLE_DOCUMENT_TOC_INCLUDES_TITLE_ENTRY)
      ? undefined
      : chapters.map((chapter, index) => ({ chapter: index + 1, title: chapter.title })),
    documentAssetOrigin: source.kind === 'document',
    autoTcy: options.autoTcy,
    labels: options.labels,
    ...(options.headingBreak === 'column' ? { headingBreak: 'column' as const } : {}),
  })

  const {
    frontTitle, frontToc, chapterPartOffsets, chapterContentPartOffsets, chapterHasInfo,
    pageBoundaries, emptyParagraphPartOffsets, nestedBlankPageCount, tocEntries, levelOneHeadings, pageStartHeadings,
  } = semantic.publication
  const sections: PublicationSection[] = []
  // Front matter is generated markup with no Markdown paragraph structure.
  if (frontTitle.length) {
    sections.push({ role: 'front-title', title: metadata.title, lineBreakPolicy: 'obsidian-paragraph', template: frontTitle })
  }
  if (frontToc.length) {
    sections.push({
      role: 'front-toc',
      title: options.labels?.tableOfContentsTitle ?? '目次',
      lineBreakPolicy: 'obsidian-paragraph',
      template: frontToc,
    })
  }

  const firstChapterSectionIndex = sections.length
  let boundaryIndex = 0
  let emptyParagraphIndex = 0
  chapters.forEach((chapter, index) => {
    const start = chapterPartOffsets[index]
    const end = chapterPartOffsets[index + 1] ?? semantic.template.length
    const sectionBoundaries: PublicationPageBoundary[] = []
    while (boundaryIndex < pageBoundaries.length && pageBoundaries[boundaryIndex].offset < end) {
      const boundary = pageBoundaries[boundaryIndex++]
      sectionBoundaries.push(boundary.kind === 'blank-pages'
        ? { ...boundary, offset: boundary.offset - start, endOffset: boundary.endOffset - start }
        : { ...boundary, offset: boundary.offset - start })
    }
    const sectionEmptyParagraphOffsets = new Set<number>()
    while (emptyParagraphIndex < emptyParagraphPartOffsets.length &&
        emptyParagraphPartOffsets[emptyParagraphIndex] < end) {
      sectionEmptyParagraphOffsets.add(emptyParagraphPartOffsets[emptyParagraphIndex++] - start)
    }
    sections.push({
      role: 'chapter',
      chapterNumber: index + 1,
      title: chapter.title,
      lineBreakPolicy: chapter.lineBreakPolicy,
      template: semantic.template.slice(start, end),
      pageBoundaries: sectionBoundaries,
      chapterContentOffset: chapterContentPartOffsets[index] - start,
      hasChapterInfo: chapterHasInfo[index],
      emptyParagraphPartOffsets: sectionEmptyParagraphOffsets,
    })
  })

  return {
    kind: 'ok',
    package: {
      metadata,
      sections,
      toc: tocEntries.map(({ level, text, id, chapterNumber }) => ({
        level, text, id, sectionIndex: firstChapterSectionIndex + chapterNumber - 1,
      })),
      assetRequests: semantic.assetRequests,
      undefinedStyleIds: collectUndefinedStyleIds(doc, options.blockStyles),
      warnings: semantic.warnings,
      nestedBlankPageCount,
      levelOneHeadings,
      pageStartHeadings,
    },
  }
}
