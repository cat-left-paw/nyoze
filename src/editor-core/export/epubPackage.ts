/**
 * PUBLICATION-EXPORT-S4a: 出力パッケージ（`PublicationPackage`）から、EPUB 3.3 のファイルの一覧を作る（純粋）。
 * 設計 §6.1。
 *
 * - 返すのは「zip へ入れる順のファイルの一覧（path・中身・圧縮の方式）」と警告だけ。zip は `electron/epubArchive.ts`、
 *   検査は `epubSelfCheck.ts`。この module は fs・electron・時計・乱数に触れない（識別子と時刻は外から受け取る）。
 * - XHTML は最初から整形式の文字列として書く（main には `DOMParser` が無い）。本文は S3 の節のひな形を
 *   `materializeWebBookTemplate` で埋めるだけで、本文の文字は変えない。
 * - 章は変換が返す境界で分ける。目次と同じ章の fragment リンクは、分けた後のファイルへ向ける。
 *   EPUB の中で行き先を持たない利用者のリンクは、`<a>` を外して本文の文字だけを出し、警告にする。
 * - EPUB の中に書く文言（目次・表紙など）は固定で持たず、入力で受け取る（本の言語で決める。`epubLabels.ts`）。
 * - ここでは XML 1.0 で使えない文字を消さない・置き換えない（`epubSelfCheck.ts` が見つけて書き出しを止める）。
 */
import { reflowCssSpecifiesFonts } from './contentCss'
import type { PublicationTypesetting } from './publicationTypesetting'
import type { PublicationTypography } from './publicationTypography'
import type { ExportWritingMode } from './singleDocumentExportRequest'
import { DEFAULT_EPUB_BLANK_PAGE_MODE, type EpubBlankPageMode } from './epubBlankPageMode'
import {
  EPUB_BLANK_PAGE_CSS, EPUB_CONTENT_SCOPE_CLASS, EPUB_COVER_BODY_CLASS, EPUB_TITLE_PAGE_ROOT_CLASS, buildEpubCss,
  epubWritingModeBodyClass,
} from './epubCss'
import type { EpubLabels } from './epubLabels'
import {
  classifyEpubReference,
  decodeEpubUrlPart,
  isEpubReferenceUsable,
  type EpubReferenceLookup,
  type EpubReferenceVerdict,
} from './epubReference'
import { escapeXmlAttribute, escapeXmlText, scanXmlStartTags } from './epubXml'
import { formatWebBookChapterRootId } from './htmlExportSemantic'
import type { PublicationPackage, PublicationSection, PublicationTocEntry } from './publicationPackage'
import { materializeWebBookTemplate, type HtmlTemplatePart } from './webBookAssetPlan'
import { describeXmlText } from './xmlCharacterCheck'

export const EPUB_MIMETYPE = 'application/epub+zip'
export const EPUB_MIMETYPE_PATH = 'mimetype'
export const EPUB_CONTAINER_PATH = 'META-INF/container.xml'
/** OPF・nav・本文を置くフォルダ。 */
export const EPUB_CONTENT_DIR = 'EPUB'
export const EPUB_PACKAGE_PATH = EPUB_CONTENT_DIR + '/package.opf'
export const EPUB_NAV_PATH = EPUB_CONTENT_DIR + '/nav.xhtml'
const NAV_HREF = 'nav.xhtml'
const STYLESHEET_HREF = 'css/nyoze.css'
const BLANK_STYLESHEET_HREF = 'css/blank-note.css'
export const EPUB_STYLESHEET_PATH = EPUB_CONTENT_DIR + '/' + STYLESHEET_HREF
export const EPUB_BLANK_STYLESHEET_PATH = EPUB_CONTENT_DIR + '/' + BLANK_STYLESHEET_HREF
const XHTML_DIR = 'xhtml'
const IMAGES_DIR = 'images'
const COVER_PAGE_HREF = XHTML_DIR + '/cover.xhtml'
const TITLE_PAGE_HREF = XHTML_DIR + '/title.xhtml'
const TOC_PAGE_HREF = XHTML_DIR + '/toc.xhtml'

/** 警告に載せる、外したリンクの一覧の上限（数は全体を数える）。 */
export const EPUB_UNLINKED_LINK_REPORT_LIMIT = 100
/** 警告に載せる `href` の長さの上限。 */
const EPUB_UNLINKED_HREF_DISPLAY_LENGTH = 200

export type EpubImage = {
  sha256: string
  extension: 'png' | 'jpg' | 'webp' | 'gif'
  mediaType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'
  bytes: Uint8Array
}

/** 表紙の画像（PNG・JPEG だけ。設計 §6.1）。 */
export type EpubCoverImage = {
  extension: 'png' | 'jpg'
  mediaType: 'image/png' | 'image/jpeg'
  bytes: Uint8Array
}

export type EpubFileOrigin =
  | { kind: 'mimetype' }
  | { kind: 'container' }
  | { kind: 'package' }
  | { kind: 'navigation' }
  | { kind: 'cover-page' }
  | { kind: 'section'; role: PublicationSection['role']; chapterNumber?: number; title: string }
  | { kind: 'stylesheet' }
  | { kind: 'image' }
  | { kind: 'cover-image' }

export type EpubFile = {
  /** zip の中の path（`/` 区切り）。 */
  path: string
  data: string | Uint8Array
  compression: 'STORE' | 'DEFLATE'
  /** このファイルの由来（失敗の報告で、どの節かを示すために使う）。 */
  origin: EpubFileOrigin
}

/** 外したリンク 1 つ（警告の一覧の項目）。 */
export type EpubUnlinkedLink = {
  chapterNumber: number
  /** 章の題名（表示できる形）。 */
  chapterTitle: string
  /** 元の `href`（表示できる形。長いものは切ってある）。 */
  href: string
  reason: Exclude<EpubReferenceVerdict, 'resolved' | 'external'>
}

export type EpubWarning =
  /** 白紙のページを、改ページ 1 回として出した（設計 §6.3）。 */
  | { code: 'blank-page-as-page-break' }
  | { code: 'nested-blank-pages-as-page-break'; count: number }
  /** 本文の `:::style-<id>` に、定義の無いスタイルがあった（D10。装飾なしで出した）。 */
  | { code: 'undefined-style'; styleIds: readonly string[] }
  /**
   * EPUB の中で行き先を持たないリンクを外し、本文の文字だけを出した（作者の決定、2026-11-17）。
   * `count` は外した数の全体、`links` は最初の `EPUB_UNLINKED_LINK_REPORT_LIMIT` 件。
   */
  | { code: 'unresolved-links-unlinked'; count: number; links: readonly EpubUnlinkedLink[] }

export type EpubPackageInput = {
  package: PublicationPackage
  blankPageMode?: EpubBlankPageMode
  typography?: PublicationTypography
  /** 書き出しの組版の設定（ぶら下げ・禁則の強さ）。省くと既定。 */
  typesetting?: PublicationTypesetting
  /** LAYOUT1: 簡易表紙を縦書きで組むか（`publicationHasVerticalTitlePage`）。省くと `false`。 */
  verticalTitlePage?: boolean
  /**
   * PUBLICATION-EXPORT-PV-4b2 追記 2: 簡易表紙を「中央」に置くか（`publicationHasCenterTitlePage`）。`true` なら扉の XHTML の
   * `<html>` に `EPUB_TITLE_PAGE_ROOT_CLASS` を足す。省くと `false`（印を付けない）。
   */
  centerTitlePage?: boolean
  /** 画像の穴（`refId`）→ 解決済みの画像。出力パッケージの `assetRequests` のすべてを含むこと。 */
  imagesByRefId: ReadonlyMap<string, EpubImage>
  cover?: EpubCoverImage | null
  /** `urn:uuid:…`（`electron/epubIdentifier.ts` が作る）。 */
  identifier: string
  /** `dcterms:modified` の時刻。 */
  modified: Date
  /** BCP 47。 */
  language: string
  /** EPUB の中に書く文言（`epubLabels.ts` の `resolveEpubLabels(language)`）。 */
  labels: EpubLabels
}

export type EpubPackageFiles = {
  files: readonly EpubFile[]
  warnings: readonly EpubWarning[]
  /** PUBLICATION-EXPORT-PV-4b2 追記: プレビューの左の欄と上の帯のための nav の項目（メモリーだけ。EPUB の中には書かない）。 */
  outline: EpubNavigationOutline
}

/**
 * PV-4b2 追記: nav.xhtml の目次と同じ項目（字・段・ファイル・fragment。並びも同じ）と、本文のファイルの先頭の見出し。
 *
 * - `toc` は nav を組む所で作る（`nav.xhtml` を読み直さない）。`path` は EPUB の中の path（`EPUB/xhtml/…`）、`fragment` は nav の
 *   `href` の `#` の後ろ（encode した id）。`chapterRoot` は章の始まりの印（`wb-cN-chapter-root`。章そのものの項目）。目次が空で nav
 *   が本文の始まりへの項目を 1 つ置くときは、ここは空。
 * - `startHeadings` は、先頭が見出しで始まる本文のファイル（改ページ・白紙・章の始まりの直後の見出し。変換の
 *   `pageStartHeadings`）と、その見出しの id と字。ファイルは、目次の行き先と同じ id → ファイルの対応で決める。
 */
export type EpubNavigationOutline = {
  toc: readonly { text: string; level: number; path: string; fragment: string; id: string; chapterRoot: boolean }[]
  startHeadings: readonly { path: string; id: string; text: string }[]
}

/** `dcterms:modified` の形（UTC、秒まで、`Z`）。 */
export function formatEpubModified(modified: Date): string {
  if (Number.isNaN(modified.getTime())) throw new Error('formatEpubModified: invalid date')
  return modified.toISOString().slice(0, 19) + 'Z'
}

export function epubPageProgressionDirection(writingMode: ExportWritingMode): 'rtl' | 'ltr' {
  return writingMode === 'vertical-rl' ? 'rtl' : 'ltr'
}

/** 章のファイルの名前（OPF からの相対）。 */
export function epubChapterHref(chapterNumber: number, part = 1): string {
  const suffix = part === 1 ? '' : '-' + String(part).padStart(2, '0')
  return XHTML_DIR + '/chapter-' + String(chapterNumber).padStart(3, '0') + suffix + '.xhtml'
}

function sectionHref(section: PublicationSection): string {
  if (section.role === 'front-title') return TITLE_PAGE_HREF
  if (section.role === 'front-toc') return TOC_PAGE_HREF
  return epubChapterHref(section.chapterNumber ?? 1)
}

function baseName(href: string): string {
  return href.slice(href.lastIndexOf('/') + 1)
}

/**
 * リンクの fragment（`#` の後ろ）にする。見出しの id は原稿の見出しの文字から作るので、`%` などの URL として
 * 特別な文字を含み得る。percent-encode して、URL として必ず読める形にする（リーダーは decode して id と照合する）。
 * 対になっていないサロゲートは encode できないので、そのまま返す（自己検査の文字の検査が書き出しを止める）。
 */
export function encodeEpubFragment(id: string): string {
  try {
    return encodeURIComponent(id)
  } catch {
    return id
  }
}

function imageHref(image: Pick<EpubImage, 'sha256' | 'extension'>): string {
  return IMAGES_DIR + '/' + image.sha256 + '.' + image.extension
}

function displayTitle(title: string, fallback: string): string {
  return title.trim().length > 0 ? title : fallback
}

type XhtmlDocumentParts = {
  language: string
  title: string
  /** この文書から CSS への相対の参照。`null` なら CSS を読まない（nav）。 */
  stylesheetHref: string | null
  blankStylesheetHref?: string
  /** `<html>` に、本文の CSS の scope の後ろへ足す class（PV-4b2 追記 2: 「中央」の扉だけ）。省くと足さない。 */
  htmlExtraClasses?: readonly string[]
  bodyClasses: readonly string[]
  bodyEpubType?: string
  body: string
}

function buildXhtmlDocument(parts: XhtmlDocumentParts): string {
  const language = escapeXmlAttribute(parts.language)
  const bodyClass = parts.bodyClasses.length > 0 ? ' class="' + escapeXmlAttribute(parts.bodyClasses.join(' ')) + '"' : ''
  const bodyType = parts.bodyEpubType ? ' epub:type="' + escapeXmlAttribute(parts.bodyEpubType) + '"' : ''
  const htmlClass = escapeXmlAttribute([EPUB_CONTENT_SCOPE_CLASS, ...(parts.htmlExtraClasses ?? [])].join(' '))
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE html>',
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="' + language +
      '" lang="' + language + '" class="' + htmlClass + '">',
    '<head>',
    '<meta charset="UTF-8" />',
    '<title>' + escapeXmlText(parts.title) + '</title>',
    ...(parts.stylesheetHref === null
      ? []
      : ['<link rel="stylesheet" type="text/css" href="' + escapeXmlAttribute(parts.stylesheetHref) + '" />']),
    ...(parts.blankStylesheetHref
      ? ['<link rel="stylesheet" type="text/css" href="' + escapeXmlAttribute(parts.blankStylesheetHref) + '" />']
      : []),
    '</head>',
    '<body' + bodyClass + bodyType + '>',
    parts.body,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

const TOC_LINK_OPEN = '<a href="#'

/**
 * 本文の中の目次の節（S3 の `front-toc`）のリンクを、章のファイルへのリンクに書き換える。
 *
 * 本文の `<` は escape されているので、`<a href="#` はタグの始まりにしか現れない（文字列の検索で本文の文字に
 * 当たらない）。構造化目次（`toc`）にある id だけを書き換え、無い id はそのまま残す（自己検査が見つける）。
 */
function rewriteTocSectionLinks(
  template: readonly HtmlTemplatePart[],
  hrefById: ReadonlyMap<string, string>,
): HtmlTemplatePart[] {
  return template.map((part) => {
    if (part.kind !== 'html' || !part.value.includes(TOC_LINK_OPEN)) return part
    const [head, ...rest] = part.value.split(TOC_LINK_OPEN)
    let value = head
    for (const chunk of rest) {
      const end = chunk.indexOf('"')
      const href = end === -1 ? undefined : hrefById.get(chunk.slice(0, end))
      value += href === undefined
        ? TOC_LINK_OPEN + chunk
        : '<a href="' + escapeXmlAttribute(href) + chunk.slice(end)
    }
    return { kind: 'html', value }
  })
}

const ANCHOR_TAG = /<a(?=[\s>])[^>]*>|<\/a>/g
/** タグだけの並び（文字を含まない）。 */
const ONLY_TAGS = /^(?:<[^>]*>)*$/

/**
 * `<a href="…">` のうち、`keep` が `false` を返したものを、対応する `</a>` と一緒に取り除く。本文の文字・ほかの
 * 書式・画像には触れない。本文の `<` `>` は escape されているので、`<a …>` と `</a>` はタグにしか現れない。
 * `<a>` は入れ子にならないが、開始と終了の対応は積み重ねて取る（対応しない `</a>` は残す）。
 */
export function unlinkAnchors(
  xhtml: string,
  keep: (href: string) => boolean,
): { xhtml: string; removed: readonly string[] } {
  const removed: string[] = []
  const open: { drop: boolean; href: string | undefined }[] = []
  let result = ''
  let last = 0
  let dropped = false
  // 直前に閉じた `<a>`（終わりの位置と href）。書式の違う文字や画像を含むリンクは、変換が `<a>` を文字のまとまり
  // ごとに分けて出す（画像は `<a>` の外に出る）。同じ href の `<a>` が、間に文字を挟まずに続くときは、1 つのリンクと
  // して数える。
  let previous: { end: number; href: string | undefined } | null = null
  for (const match of xhtml.matchAll(ANCHOR_TAG)) {
    const tag = match[0]
    const index = match.index ?? 0
    let drop = false
    if (tag === '</a>') {
      const closing = open.pop()
      drop = closing?.drop === true
      previous = closing ? { end: index + tag.length, href: closing.href } : null
    } else {
      const href = scanXmlStartTags(tag).tags[0]?.attributes.get('href')
      drop = href !== undefined && !keep(href)
      const continues = previous !== null && previous.href === href &&
        ONLY_TAGS.test(xhtml.slice(previous.end, index))
      if (drop && !continues) removed.push(href as string)
      open.push({ drop, href })
      previous = null
    }
    if (!drop) continue
    dropped = true
    result += xhtml.slice(last, index)
    last = index + tag.length
  }
  return dropped ? { xhtml: result + xhtml.slice(last), removed } : { xhtml, removed }
}

/** 同じ章に残っている fragment を、分割で移動したファイルへ向ける。 */
function rewriteChapterFragmentLinks(
  xhtml: string,
  currentPath: string,
  hrefById: ReadonlyMap<string, string>,
  lookup: EpubReferenceLookup,
): string {
  return xhtml.replace(ANCHOR_TAG, (tag) => {
    if (tag === '</a>') return tag
    const href = scanXmlStartTags(tag).tags[0]?.attributes.get('href')
    if (!href?.startsWith('#') || href.length === 1) return tag
    const fragment = href.slice(1)
    const decoded = decodeEpubUrlPart(fragment)
    const target = hrefById.get(fragment) ?? (decoded === null ? undefined : hrefById.get(decoded))
    if (!target || EPUB_CONTENT_DIR + '/' + target === currentPath) return tag
    const rebased = baseName(target) + href
    if (classifyEpubReference(rebased, currentPath, lookup) !== 'resolved') return tag
    return tag.replace(/(\shref=")[^"]*"/, (_, prefix: string) => prefix + escapeXmlAttribute(rebased) + '"')
  })
}

type ChapterPage = { href: string; body: string; blank?: true }

function buildChapterPages(
  section: PublicationSection,
  imageUrlByRefId: ReadonlyMap<string, string>,
  includeBlankPages: boolean,
): ChapterPage[] {
  const chapterNumber = section.chapterNumber ?? 1
  const materialize = (parts: readonly HtmlTemplatePart[]) => materializeWebBookTemplate(parts, imageUrlByRefId)
  const pages: ChapterPage[] = []
  // 章の情報が見える場合は、先頭の改ページより前の本文として数える。
  let start = section.hasChapterInfo ? 0 : (section.chapterContentOffset ?? 0)
  let pending = materialize(section.template.slice(0, start))
  let lastBody: ChapterPage | undefined
  let bodyCount = 0
  let blankCount = 0
  const appendThrough = (end: number) => {
    if (start >= end) return
    const parts = section.template.slice(start, end)
    pending += materialize(parts)
    // 空段落だけの範囲は次の本文に渡し、連続する白紙の間にもう 1 枚作らない。
    if (parts.every((_, index) => section.emptyParagraphPartOffsets?.has(start + index))) return
    lastBody = { href: epubChapterHref(chapterNumber, ++bodyCount), body: pending }
    pages.push(lastBody)
    pending = ''
  }

  for (const boundary of section.pageBoundaries ?? []) {
    appendThrough(boundary.offset)
    start = boundary.offset
    if (boundary.kind === 'blank-pages') {
      start = boundary.endOffset
      if (includeBlankPages) {
        for (let index = 0; index < boundary.count; index++) {
          const suffix = '-blank-' + String(++blankCount).padStart(2, '0') + '.xhtml'
          const href = epubChapterHref(chapterNumber).replace('.xhtml', suffix)
          pages.push({ href, blank: true, body: '<p class="blank-note">・</p>' })
        }
      }
    }
  }
  appendThrough(section.template.length)
  if (lastBody) lastBody.body += pending
  else pages.push({ href: epubChapterHref(chapterNumber), body: pending })
  return pages
}

function collectXhtmlIds(xhtml: string): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const tag of scanXmlStartTags(xhtml).tags) {
    const id = tag.attributes.get('id')
    if (id !== undefined) ids.add(id)
  }
  return ids
}

type NavNode = { text: string; href: string; level: number; children: NavNode[] }

/** 段（level）の並びを入れ子にする。段が飛んでいても（1 → 3）、直前の浅い項目の子にする。 */
function nestTocEntries(entries: readonly { text: string; href: string; level: number }[]): NavNode[] {
  const roots: NavNode[] = []
  const stack: NavNode[] = []
  for (const entry of entries) {
    const node: NavNode = { ...entry, children: [] }
    while (stack.length > 0 && stack[stack.length - 1].level >= node.level) stack.pop()
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(node)
    else roots.push(node)
    stack.push(node)
  }
  return roots
}

function renderNavList(nodes: readonly NavNode[]): string {
  const items = nodes.map((node) =>
    '<li><a href="' + escapeXmlAttribute(node.href) + '">' + escapeXmlText(node.text) + '</a>' +
    (node.children.length > 0 ? renderNavList(node.children) : '') + '</li>')
  return '<ol>' + items.join('') + '</ol>'
}

type ManifestItem = { id: string; href: string; mediaType: string; properties?: string }

function renderManifestItem(item: ManifestItem): string {
  return '<item id="' + escapeXmlAttribute(item.id) + '" href="' + escapeXmlAttribute(item.href) +
    '" media-type="' + escapeXmlAttribute(item.mediaType) + '"' +
    (item.properties ? ' properties="' + escapeXmlAttribute(item.properties) + '"' : '') + ' />'
}

const CONTAINER_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">',
  '<rootfiles>',
  '<rootfile full-path="' + EPUB_PACKAGE_PATH + '" media-type="application/oebps-package+xml" />',
  '</rootfiles>',
  '</container>',
  '',
].join('\n')

/** 出力パッケージから EPUB のファイルの一覧を作る。 */
export function buildEpubPackage(input: EpubPackageInput): EpubPackageFiles {
  const { metadata, sections, toc, assetRequests, undefinedStyleIds } = input.package
  const language = input.language
  const writingMode = metadata.writingMode
  const labels = input.labels
  const bookTitle = displayTitle(metadata.title, labels.untitled)
  const writingModeClass = epubWritingModeBodyClass(writingMode)

  // 画像: 中身（SHA-256）ごとに 1 つ。順は本文に最初に現れた順。
  const images: EpubImage[] = []
  const seenImages = new Set<string>()
  const imageUrlByRefId = new Map<string, string>()
  for (const request of assetRequests) {
    const image = input.imagesByRefId.get(request.refId)
    if (!image) throw new Error('buildEpubPackage: unresolved image "' + request.refId + '"')
    if (!seenImages.has(image.sha256)) {
      seenImages.add(image.sha256)
      images.push(image)
    }
    // 章の XHTML（EPUB/xhtml/）から見た相対の URL。XML の属性値として escape してから埋める。
    imageUrlByRefId.set(request.refId, escapeXmlAttribute('../' + imageHref(image)))
  }

  const includeBlankPages = (input.blankPageMode ?? DEFAULT_EPUB_BLANK_PAGE_MODE) === 'include'
  const pagesBySection = sections.map((section) =>
    section.role === 'chapter' ? buildChapterPages(section, imageUrlByRefId, includeBlankPages) : [])
  const idsByPath = new Map<string, ReadonlySet<string>>()
  const hrefByIdBySection = pagesBySection.map((pages) => {
    const hrefById = new Map<string, string>()
    for (const { href, body, blank } of pages) {
      if (blank) continue
      const ids = collectXhtmlIds(body)
      idsByPath.set(EPUB_CONTENT_DIR + '/' + href, ids)
      for (const id of ids) hrefById.set(id, href)
    }
    return hrefById
  })

  const tocTargets = toc.map((entry: PublicationTocEntry) => {
    const section = sections[entry.sectionIndex]
    if (!section) throw new Error('buildEpubPackage: toc entry points outside the sections')
    // 行き先が見つからない目次は、元のファイルを指して自己検査で止める。
    const href = hrefByIdBySection[entry.sectionIndex].get(entry.id) ?? sectionHref(section)
    return { entry, href, fragment: encodeEpubFragment(entry.id) }
  })
  // 本文の目次は章と同じフォルダ。変換が escape した属性値を鍵にする。
  const tocSectionHrefById = new Map<string, string>()
  for (const { entry, href, fragment } of tocTargets) {
    tocSectionHrefById.set(escapeXmlAttribute(entry.id), baseName(href) + '#' + fragment)
  }

  const splitChapterLinksByPath = new Map<string, ReadonlyMap<string, string>>()
  const sectionFiles: EpubFile[] = []
  const sectionItems: ManifestItem[] = []
  let hasBlankFile = false
  let tocPageHref: string | null = null
  let firstChapterHref: string | null = null
  for (const [index, section] of sections.entries()) {
    const href = sectionHref(section)
    if (section.role === 'front-toc') tocPageHref = href
    if (section.role === 'chapter' && firstChapterHref === null) firstChapterHref = href
    const pages: ChapterPage[] = section.role === 'chapter' ? pagesBySection[index] : [{
      href,
      body: materializeWebBookTemplate(section.role === 'front-toc'
        ? rewriteTocSectionLinks(section.template, tocSectionHrefById)
        : section.template, imageUrlByRefId),
    }]
    for (const page of pages) {
      const path = EPUB_CONTENT_DIR + '/' + page.href
      const id = section.role === 'front-title' ? 'title-page'
        : section.role === 'front-toc' ? 'toc-page'
        : baseName(page.href).slice(0, -'.xhtml'.length)
      if (!page.blank && pages.length > 1) splitChapterLinksByPath.set(path, hrefByIdBySection[index])
      if (page.blank) hasBlankFile = true
      sectionItems.push({ id, href: page.href, mediaType: 'application/xhtml+xml' })
      sectionFiles.push({
        path,
        data: buildXhtmlDocument({
          language,
          title: displayTitle(
            section.title,
            section.role === 'chapter' ? labels.untitledChapter(section.chapterNumber ?? 1) : bookTitle,
          ),
          stylesheetHref: '../' + STYLESHEET_HREF,
          blankStylesheetHref: page.blank ? '../' + BLANK_STYLESHEET_HREF : undefined,
          htmlExtraClasses: section.role === 'front-title' && input.centerTitlePage === true ? [EPUB_TITLE_PAGE_ROOT_CLASS] : undefined,
          bodyClasses: [
            writingModeClass,
            ...(!page.blank && section.lineBreakPolicy === 'commonmark-strict' ? ['nyoze-linebreak-strict'] : []),
          ],
          bodyEpubType: page.blank ? undefined : section.role === 'front-title' ? 'titlepage'
            : section.role === 'front-toc' ? 'toc'
            : 'bodymatter',
          body: page.body,
        }),
        compression: 'DEFLATE',
        origin: { kind: 'section', role: section.role, chapterNumber: section.chapterNumber, title: section.title },
      })
    }
  }
  if (firstChapterHref === null) throw new Error('buildEpubPackage: the publication has no chapter')

  // 表紙（選んだときだけ）。landmarks の「表紙」は XHTML を指す必要があるので、画像を 1 枚だけ置いたページを作る。
  const cover = input.cover ?? null
  const coverImageHref = cover ? IMAGES_DIR + '/cover.' + cover.extension : null
  const coverPageFile: EpubFile | null = coverImageHref === null ? null : {
    path: EPUB_CONTENT_DIR + '/' + COVER_PAGE_HREF,
    data: buildXhtmlDocument({
      language,
      title: bookTitle,
      stylesheetHref: '../' + STYLESHEET_HREF,
      bodyClasses: [writingModeClass, EPUB_COVER_BODY_CLASS],
      bodyEpubType: 'cover',
      body: '<div class="nyoze-cover-image"><img src="' + escapeXmlAttribute('../' + coverImageHref) +
        '" alt="' + escapeXmlAttribute(labels.cover) + '" /></div>',
    }),
    compression: 'DEFLATE',
    origin: { kind: 'cover-page' },
  }

  // nav.xhtml: 目次（入れ子）と landmarks。
  const navRoots = nestTocEntries(tocTargets.map(({ entry, href, fragment }) => ({
    text: entry.text,
    level: entry.level,
    href: href + '#' + fragment,
  })))
  // 目次の `ol` は空にできない。項目が無いときは、本文の始まりへの項目を 1 つ置く。
  const navList = renderNavList(navRoots.length > 0
    ? navRoots
    : [{ text: bookTitle, href: firstChapterHref, level: 1, children: [] }])
  const landmarks = [
    ...(coverPageFile ? [{ type: 'cover', href: COVER_PAGE_HREF, label: labels.cover }] : []),
    ...(tocPageHref ? [{ type: 'toc', href: tocPageHref, label: labels.contents }] : []),
    { type: 'bodymatter', href: firstChapterHref, label: labels.start },
  ]
  const navXhtml = buildXhtmlDocument({
    language,
    title: bookTitle,
    stylesheetHref: null,
    bodyClasses: [],
    body: [
      '<nav epub:type="toc" id="toc"><h1>' + escapeXmlText(labels.contents) + '</h1>' + navList + '</nav>',
      '<nav epub:type="landmarks" id="landmarks" hidden="hidden"><h2>' + escapeXmlText(labels.guide) + '</h2><ol>' +
        landmarks.map((landmark) =>
          '<li><a epub:type="' + landmark.type + '" href="' + escapeXmlAttribute(landmark.href) + '">' +
          escapeXmlText(landmark.label) + '</a></li>').join('') +
        '</ol></nav>',
    ].join('\n'),
  })

  // OPF。
  const manifestItems: ManifestItem[] = [
    { id: 'nav', href: NAV_HREF, mediaType: 'application/xhtml+xml', properties: 'nav' },
    ...(coverPageFile ? [{ id: 'cover-page', href: COVER_PAGE_HREF, mediaType: 'application/xhtml+xml' }] : []),
    ...sectionItems,
    { id: 'stylesheet', href: STYLESHEET_HREF, mediaType: 'text/css' },
    ...(hasBlankFile ? [{ id: 'blank-stylesheet', href: BLANK_STYLESHEET_HREF, mediaType: 'text/css' }] : []),
    ...images.map((image, index) => ({
      id: 'image-' + String(index + 1).padStart(3, '0'),
      href: imageHref(image),
      mediaType: image.mediaType,
    })),
    ...(cover && coverImageHref
      ? [{ id: 'cover-image', href: coverImageHref, mediaType: cover.mediaType, properties: 'cover-image' }]
      : []),
  ]
  const creators = [
    ...metadata.authors.map((name) => ({ name, role: 'aut' })),
    ...metadata.translators.map((name) => ({ name, role: 'trl' })),
  ].filter((creator) => creator.name.trim().length > 0)
  const spineIds = [...(coverPageFile ? ['cover-page'] : []), ...sectionItems.map((item) => item.id)]
  // EPUB-APPLE-BOOKS-FONTS1: Apple の「ブック」は、この印がないと、CSS に書いた本文の書体を使わない（いつも明朝になる）。
  // 書体を書かない EPUB（登録したフォントを使っているとき）には付けない。
  const specifiesFonts = reflowCssSpecifiesFonts(input.typography)
  const opf = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="publication-id" xml:lang="' +
      escapeXmlAttribute(language) + '"' +
      (specifiesFonts ? ' prefix="ibooks: http://vocabulary.itunes.apple.com/rdf/ibooks/vocabulary-extensions-1.0/"' : '') + '>',
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '<dc:identifier id="publication-id">' + escapeXmlText(input.identifier) + '</dc:identifier>',
    '<dc:title>' + escapeXmlText(bookTitle) + '</dc:title>',
    '<dc:language>' + escapeXmlText(language) + '</dc:language>',
    ...creators.flatMap((creator, index) => {
      const id = 'creator-' + String(index + 1).padStart(2, '0')
      return [
        '<dc:creator id="' + id + '">' + escapeXmlText(creator.name) + '</dc:creator>',
        '<meta refines="#' + id + '" property="role" scheme="marc:relators">' + creator.role + '</meta>',
      ]
    }),
    '<meta property="dcterms:modified">' + formatEpubModified(input.modified) + '</meta>',
    // EPUB 2 の読み方をするリーダー（表紙の画像を name="cover" で探す）のための指定。
    ...(cover ? ['<meta name="cover" content="cover-image" />'] : []),
    ...(specifiesFonts ? ['<meta property="ibooks:specified-fonts">true</meta>'] : []),
    '</metadata>',
    '<manifest>',
    ...manifestItems.map(renderManifestItem),
    '</manifest>',
    '<spine page-progression-direction="' + epubPageProgressionDirection(writingMode) + '">',
    ...spineIds.map((id) => '<itemref idref="' + escapeXmlAttribute(id) + '" />'),
    '</spine>',
    '</package>',
    '',
  ].join('\n')

  const files: EpubFile[] = [
    { path: EPUB_MIMETYPE_PATH, data: EPUB_MIMETYPE, compression: 'STORE', origin: { kind: 'mimetype' } },
    { path: EPUB_CONTAINER_PATH, data: CONTAINER_XML, compression: 'DEFLATE', origin: { kind: 'container' } },
    { path: EPUB_PACKAGE_PATH, data: opf, compression: 'DEFLATE', origin: { kind: 'package' } },
    { path: EPUB_NAV_PATH, data: navXhtml, compression: 'DEFLATE', origin: { kind: 'navigation' } },
    ...(coverPageFile ? [coverPageFile] : []),
    ...sectionFiles,
    {
      path: EPUB_STYLESHEET_PATH,
      data: buildEpubCss({
        writingMode,
        typography: input.typography,
        typesetting: input.typesetting,
        verticalTitlePage: input.verticalTitlePage,
      }),
      compression: 'DEFLATE',
      origin: { kind: 'stylesheet' },
    },
    ...(hasBlankFile ? [{
      path: EPUB_BLANK_STYLESHEET_PATH,
      data: EPUB_BLANK_PAGE_CSS,
      compression: 'DEFLATE' as const,
      origin: { kind: 'stylesheet' as const },
    }] : []),
    // 画像（PNG・JPEG・WebP・GIF・表紙）は圧縮済みの形式なので、圧縮しない（設計 §15 の第 14 版）。
    ...images.map((image): EpubFile => ({
      path: EPUB_CONTENT_DIR + '/' + imageHref(image),
      data: image.bytes,
      compression: 'STORE',
      origin: { kind: 'image' },
    })),
    ...(cover && coverImageHref
      ? [{
          path: EPUB_CONTENT_DIR + '/' + coverImageHref,
          data: cover.bytes,
          compression: 'STORE' as const,
          origin: { kind: 'cover-image' as const },
        }]
      : []),
  ]

  // 章の中の、利用者が書いたリンクのうち、EPUB の中で行き先を持たないものを外す。判定は自己検査の (4) と同じ
  // `classifyEpubReference`。`<a>` を外しても id とファイルの集合は変わらないので、外す前の一覧から引ける。
  // nav・目次の節・扉・表紙のページのリンクは Nyoze 自身が作るもので、外さない（行き先が無ければ自己検査が止める）。
  const resourcePaths = new Set<string>()
  for (const file of files) {
    const kind = file.origin.kind
    if (kind === 'mimetype' || kind === 'container' || kind === 'package') continue
    resourcePaths.add(file.path)
    if ((kind === 'navigation' || kind === 'cover-page' || kind === 'section') &&
        typeof file.data === 'string' && !idsByPath.has(file.path)) {
      idsByPath.set(file.path, collectXhtmlIds(file.data))
    }
  }
  const lookup: EpubReferenceLookup = {
    hasResource: (path) => resourcePaths.has(path),
    idsOf: (path) => idsByPath.get(path) ?? null,
  }
  const unlinked: EpubUnlinkedLink[] = []
  let unlinkedCount = 0
  const finalFiles = files.map((file): EpubFile => {
    const origin = file.origin
    if (origin.kind !== 'section' || origin.role !== 'chapter' || typeof file.data !== 'string') return file
    const verdicts = new Map<string, EpubReferenceVerdict>()
    const hrefById = splitChapterLinksByPath.get(file.path)
    const xhtml = hrefById ? rewriteChapterFragmentLinks(file.data, file.path, hrefById, lookup) : file.data
    const result = unlinkAnchors(xhtml, (href) => {
      const verdict = classifyEpubReference(href, file.path, lookup)
      verdicts.set(href, verdict)
      return isEpubReferenceUsable(verdict)
    })
    if (result.xhtml === file.data) return file
    for (const href of result.removed) {
      unlinkedCount += 1
      if (unlinked.length >= EPUB_UNLINKED_LINK_REPORT_LIMIT) continue
      const display = describeXmlText(href)
      unlinked.push({
        chapterNumber: origin.chapterNumber ?? 1,
        chapterTitle: describeXmlText(origin.title),
        href: display.length > EPUB_UNLINKED_HREF_DISPLAY_LENGTH
          ? display.slice(0, EPUB_UNLINKED_HREF_DISPLAY_LENGTH) + '…'
          : display,
        reason: verdicts.get(href) as EpubUnlinkedLink['reason'],
      })
    }
    return { ...file, data: result.xhtml }
  })

  const warnings: EpubWarning[] = []
  const { nestedBlankPageCount } = input.package
  if (includeBlankPages) {
    if (nestedBlankPageCount > 0) warnings.push({ code: 'nested-blank-pages-as-page-break', count: nestedBlankPageCount })
  } else if (nestedBlankPageCount > 0 ||
      sections.some((section) => section.pageBoundaries?.some((boundary) => boundary.kind === 'blank-pages'))) {
    warnings.push({ code: 'blank-page-as-page-break' })
  }
  if (undefinedStyleIds.length > 0) warnings.push({ code: 'undefined-style', styleIds: [...undefinedStyleIds] })
  if (unlinkedCount > 0) warnings.push({ code: 'unresolved-links-unlinked', count: unlinkedCount, links: unlinked })

  // PV-4b2 追記: プレビューのための nav の項目と、ファイルの先頭の見出し（EPUB の中には書かない）。
  const hrefById = new Map<string, string>()
  for (const map of hrefByIdBySection) for (const [id, href] of map) if (!hrefById.has(id)) hrefById.set(id, href)
  const outline: EpubNavigationOutline = {
    toc: tocTargets.map(({ entry, href, fragment }) => ({
      text: entry.text,
      level: entry.level,
      path: EPUB_CONTENT_DIR + '/' + href,
      fragment,
      id: entry.id,
      chapterRoot: entry.id === formatWebBookChapterRootId(sections[entry.sectionIndex]?.chapterNumber ?? 1),
    })),
    startHeadings: input.package.pageStartHeadings.flatMap(({ id, text }) => {
      const href = hrefById.get(id)
      return href === undefined ? [] : [{ path: EPUB_CONTENT_DIR + '/' + href, id, text }]
    }),
  }
  return { files: finalFiles, warnings, outline }
}
