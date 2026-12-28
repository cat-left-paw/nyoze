/**
 * PUBLICATION-EXPORT-S5a: PDF の組版に渡す 1 つの XHTML（`book.xhtml`）を作る（純粋）。設計 §5.2、§15 の第 4 版。
 *
 * - 扉・目次・全章を、読む順につないだ 1 つの文書にする（章ごとの複数の文書にしない。ページ番号と目次のページ番号が
 *   CSS だけで合う）。CSS は `<link rel="stylesheet" href="css/nyoze.css" />`。
 * - 出力パッケージの節を、節ごとの包み（`<section>`）に入れる。包みには、節の役割の class と、節の改行の方式の class
 *   （`commonmark-strict` なら `nyoze-linebreak-strict`）を付ける。扉・目次の包みは「前付け」の包みの中、章の包みは
 *   「本文」の包みの中に置く（紙面の CSS が、名前付きページとページ番号をこの 2 つの包みで決める）。
 * - 本文の文字は変えない。出力パッケージのひな形を、順につなぐだけ。画像の穴は `images/<SHA-256>.<拡張子>` の
 *   相対 URL で埋める（XML の属性値として escape する）。
 * - リンク（`<a href>`）だけは、組版のために次のとおり整える（本文の文字・ほかの書式・画像には触れない）。
 *   Vivliostyle Core 2.46.0 は、どのリンクの fragment（`#` の後ろ）も `decodeURIComponent` に掛け、読めない形
 *   （`%` の後ろが 16 進の 2 桁でない、UTF-8 として読めない）があると、組版の全体が例外で止まる。
 *   - 目次の節のリンクは `#id` のまま、fragment を percent-encode する（1 つの文書なので、そのまま行き先になる。
 *     見出しの id は原稿の見出しの文字から作るので、`%` を含み得る）。
 *   - 章の中の利用者のリンクは、EPUB と同じ判定（`epubReference.ts` の `classifyEpubReference`。判定を 2 か所に
 *     書かない）で、行き先を持つもの（文書の中の `#id`、URL として書ける外部のリンク）だけを残す。残す `#id` は
 *     percent-encode し直す。行き先を持たないもの（相対のファイル、無い id、URL として書けない形）は、`<a>` と
 *     `</a>` だけを外して本文の文字を残し、警告に入れる（EPUB の作者の決定と同じ扱い）。
 * - S4c の `pageBoundaries` は使わない（ファイルを分けない。改ページは CSS の印で行う）。
 * - XML 1.0 で使えない文字の検査は、EPUB と同じ `xmlCharacterCheck.ts` の判定を使う（`checkPrintDocumentCharacters`）。
 *   見つけるだけで、消さない・置き換えない。
 * - S6a-2b: 扉・目次があるときは、本文の 1 ページ目を奇数ページ（recto）から始めるための 2 つの形も作る（扉・目次の後ろに
 *   空の要素を 1 つ足した文書と、扉・目次だけの文書。`PrintDocumentFrontVariants`）。本文の文字は変えない。
 */
import { EPUB_UNLINKED_LINK_REPORT_LIMIT, unlinkAnchors, type EpubUnlinkedLink } from './epubPackage'
import { classifyEpubReference, type EpubReferenceLookup, type EpubReferenceVerdict } from './epubReference'
import { escapeXmlAttribute, escapeXmlText, scanXmlStartTags } from './epubXml'
import type { PublicationPackage, PublicationSection } from './publicationPackage'
import type { ExportWritingMode } from './singleDocumentExportRequest'
import { describeXmlText, findFirstInvalidXmlCharacter } from './xmlCharacterCheck'

/** 文書の path（印刷用の protocol の `doc/` の下）。 */
export const PRINT_DOCUMENT_PATH = 'book.xhtml'
/** CSS の path（文書からの相対 URL でもある）。 */
export const PRINT_STYLESHEET_PATH = 'css/nyoze.css'

/** 本文の CSS の scope。`<html>` に付ける（EPUB の章の XHTML と同じ class）。 */
export const PRINT_CONTENT_SCOPE_CLASS = 'nyoze-content'
/** 前付け（扉・目次）の包み。名前付きページにして、ノンブルを出さない。 */
export const PRINT_FRONT_CLASS = 'nyoze-print-front'
/** 本文（全章）の包み。最初のページを 1 にする。 */
export const PRINT_BODY_CLASS = 'nyoze-print-body'
/** 節ごとの包み。 */
export const PRINT_SECTION_CLASS = 'nyoze-print-section'
/** 章の節の包み（2 つ目から、前で改ページする）。 */
export const PRINT_CHAPTER_CLASS = 'nyoze-print-chapter'
/** 扉の節の包み。 */
export const PRINT_FRONT_TITLE_CLASS = 'nyoze-print-front-title'
/** 目次の節の包み。 */
export const PRINT_FRONT_TOC_CLASS = 'nyoze-print-front-toc'
/** `commonmark-strict` の節の包みに付ける class（本文の CSS の規則が当たる）。 */
export const PRINT_STRICT_CLASS = 'nyoze-linebreak-strict'
/**
 * S6a-2b: 扉・目次のページ数が奇数のとき、扉・目次の後ろに足す空の要素（`break-before: verso`。扉・目次の種類の
 * ページになり、ノンブル・柱を出さず、ページ番号を進めない）。本文の 1 ページ目を奇数ページ（recto）から始めるため。
 */
export const PRINT_FRONT_PAD_CLASS = 'nyoze-print-front-pad'

/** `<html>` に付ける、本の書字方向の class。 */
export function printWritingModeClass(writingMode: ExportWritingMode): string {
  return writingMode === 'vertical-rl' ? 'nyoze-vertical-rl' : 'nyoze-horizontal-tb'
}

/** 解決済みの画像（main が検査して読んだもの）。 */
export type PrintImage = {
  /** 中身の SHA-256（16 進の小文字 64 桁）。 */
  sha256: string
  /** 拡張子（`png` `jpg` `gif` `webp`）。 */
  extension: string
}

const IMAGE_SHA256 = /^[0-9a-f]{64}$/
const IMAGE_EXTENSION = /^[a-z0-9]{1,5}$/

/** 画像の path（文書からの相対 URL でもある）。名前は中身のハッシュで、原稿のパス・名前を含まない。 */
export function printImagePath(image: PrintImage): string {
  if (!IMAGE_SHA256.test(image.sha256) || !IMAGE_EXTENSION.test(image.extension)) {
    throw new Error('printImagePath: invalid image name')
  }
  return 'images/' + image.sha256 + '.' + image.extension
}

export type PrintDocumentInput = {
  package: PublicationPackage
  /** 画像の穴（`refId`）→ 解決済みの画像。出力パッケージの `assetRequests` のすべてを含むこと。 */
  imagesByRefId: ReadonlyMap<string, PrintImage>
  /** 文書の言語（BCP 47。呼び出し側が正規化したもの）。 */
  language: string
}

/** 節の包みの class（役割と、改行の方式）。 */
export function printSectionClasses(section: Pick<PublicationSection, 'role' | 'lineBreakPolicy'>): string[] {
  const role = section.role === 'front-title' ? PRINT_FRONT_TITLE_CLASS
    : section.role === 'front-toc' ? PRINT_FRONT_TOC_CLASS
      : PRINT_CHAPTER_CLASS
  return [PRINT_SECTION_CLASS, role, ...(section.lineBreakPolicy === 'commonmark-strict' ? [PRINT_STRICT_CLASS] : [])]
}

/** 節のひな形を、順につないで文字列にする（画像の穴は相対 URL）。 */
export function materializePrintSection(
  section: PublicationSection,
  imagesByRefId: ReadonlyMap<string, PrintImage>,
): string {
  let html = ''
  for (const part of section.template) {
    if (part.kind === 'html') {
      html += part.value
      continue
    }
    const image = imagesByRefId.get(part.refId)
    if (!image) throw new Error('buildPrintDocument: unresolved asset ref "' + part.refId + '"')
    html += escapeXmlAttribute(printImagePath(image))
  }
  return html
}

function wrapSection(section: PublicationSection, body: string): string {
  return '<section class="' + printSectionClasses(section).join(' ') + '">' + body + '</section>'
}

/** 節の XHTML の中の id（現れた順。重複もそのまま）。 */
export function collectPrintSectionIds(xhtml: string): string[] {
  const ids: string[] = []
  for (const tag of scanXmlStartTags(xhtml).tags) {
    const id = tag.attributes.get('id')
    if (id !== undefined) ids.push(id)
  }
  return ids
}

/** fragment を percent-encode する。対になっていないサロゲートは encode できないので、そのまま返す。 */
function encodeFragment(id: string): string {
  try {
    return encodeURIComponent(id)
  } catch {
    return id
  }
}

/** fragment（最初の `#` の後ろ）を `decodeURIComponent` で読めるか。Vivliostyle は読めないと例外で止まる。 */
function isFragmentDecodable(href: string): boolean {
  const hash = href.indexOf('#')
  if (hash === -1) return true
  try {
    decodeURIComponent(href.slice(hash + 1))
    return true
  } catch {
    return false
  }
}

const ANCHOR_START_TAG = /<a(?=[\s>])[^>]*>/g

/** `<a href="…">` の `href` を、`rewrite` が返した値に書き換える（`undefined` ならそのまま）。 */
function rewriteAnchorHrefs(xhtml: string, rewrite: (href: string) => string | undefined): string {
  return xhtml.replace(ANCHOR_START_TAG, (tag) => {
    const href = scanXmlStartTags(tag).tags[0]?.attributes.get('href')
    if (href === undefined) return tag
    const next = rewrite(href)
    if (next === undefined || next === href) return tag
    return tag.replace(/(\shref=")[^"]*"/, (_, prefix: string) => prefix + escapeXmlAttribute(next) + '"')
  })
}

/** 文書の中の `#fragment` を、行き先の id の percent-encode した形にする。行き先が無ければ `undefined`。 */
function canonicalFragmentHref(href: string, ids: ReadonlySet<string>): string | undefined {
  if (!href.startsWith('#') || href.length === 1) return undefined
  const raw = href.slice(1)
  if (ids.has(raw)) return '#' + encodeFragment(raw)
  try {
    const decoded = decodeURIComponent(raw)
    return ids.has(decoded) ? '#' + encodeFragment(decoded) : undefined
  } catch {
    return undefined
  }
}

/** 警告に載せる `href` の長さの上限（EPUB と同じ）。 */
const UNLINKED_HREF_DISPLAY_LENGTH = 200

export type PrintDocumentWarning =
  /**
   * 章の中の、PDF の中で行き先を持たないリンクを外して、本文の文字だけを出した。`count` は外した数の全体、
   * `links` は最初の `EPUB_UNLINKED_LINK_REPORT_LIMIT` 件（EPUB の同じ警告と同じ形）。
   */
  { code: 'unresolved-links-unlinked'; count: number; links: readonly EpubUnlinkedLink[] }

/**
 * S6a-2b: 扉・目次があるときの 2 つの形。`padded` は、扉・目次の後ろに空の要素（`PRINT_FRONT_PAD_CLASS`）を 1 つ足した
 * 文書（扉・目次のページ数が奇数のときに使う）。`frontOnly` は、扉・目次だけの文書（ページ数を先に数えるため）。
 */
export type PrintDocumentFrontVariants = {
  padded: string
  frontOnly: string
}

export type PrintDocumentResult = {
  xhtml: string
  warnings: readonly PrintDocumentWarning[]
  /** 扉・目次が無ければ `null`。 */
  frontVariants: PrintDocumentFrontVariants | null
}

/** 1 つの XHTML を作る。画像の穴に対応する画像が無いときは例外（呼び出し側が先に解決しておく）。 */
export function buildPrintDocument(input: PrintDocumentInput): PrintDocumentResult {
  const { metadata, sections } = input.package
  const bodies = sections.map((section) => materializePrintSection(section, input.imagesByRefId))
  const ids = new Set(bodies.flatMap(collectPrintSectionIds))
  // 文書は 1 つ。文書の中の行き先は、この文書の id だけ（ほかのファイルへは解決しない）。
  const lookup: EpubReferenceLookup = {
    hasResource: (path) => path === PRINT_DOCUMENT_PATH,
    idsOf: (path) => (path === PRINT_DOCUMENT_PATH ? ids : null),
  }
  const unlinked: EpubUnlinkedLink[] = []
  let unlinkedCount = 0
  const linked = sections.map((section, index): string => {
    const body = bodies[index]
    if (section.role !== 'chapter') {
      // 扉・目次のリンクは Nyoze 自身が作るもので、外さない。fragment を、必ず読める形にする。
      return rewriteAnchorHrefs(body, (href) =>
        canonicalFragmentHref(href, ids) ?? (href.startsWith('#') ? '#' + encodeFragment(href.slice(1)) : undefined))
    }
    const verdicts = new Map<string, EpubReferenceVerdict>()
    const result = unlinkAnchors(body, (href) => {
      let verdict = classifyEpubReference(href, PRINT_DOCUMENT_PATH, lookup)
      // 文書の中の行き先は `#id` だけ（`book.xhtml#id` のような、文書の名前を書いた参照は受けない）。
      if (verdict === 'resolved' && !href.startsWith('#')) verdict = 'missing-target'
      // 外部のリンクでも、fragment を読めないと Vivliostyle が止まる。
      if (verdict === 'external' && !isFragmentDecodable(href)) verdict = 'invalid-url'
      verdicts.set(href, verdict)
      return verdict === 'resolved' || verdict === 'external'
    })
    for (const href of result.removed) {
      unlinkedCount += 1
      if (unlinked.length >= EPUB_UNLINKED_LINK_REPORT_LIMIT) continue
      const display = describeXmlText(href)
      unlinked.push({
        chapterNumber: section.chapterNumber ?? 1,
        chapterTitle: describeXmlText(section.title),
        href: display.length > UNLINKED_HREF_DISPLAY_LENGTH
          ? display.slice(0, UNLINKED_HREF_DISPLAY_LENGTH) + '…'
          : display,
        reason: verdicts.get(href) as EpubUnlinkedLink['reason'],
      })
    }
    return rewriteAnchorHrefs(result.xhtml, (href) => canonicalFragmentHref(href, ids))
  })
  const front = sections.flatMap((section, index) => (section.role === 'chapter' ? [] : [wrapSection(section, linked[index])]))
  const chapters = sections.flatMap((section, index) => (section.role === 'chapter' ? [wrapSection(section, linked[index])] : []))
  const language = escapeXmlAttribute(input.language)
  const assemble = (frontPad: boolean, includeBody: boolean): string => [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE html>',
    '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="' + language + '" lang="' + language + '" class="' +
      PRINT_CONTENT_SCOPE_CLASS + ' ' + printWritingModeClass(metadata.writingMode) + '">',
    '<head>',
    '<meta charset="UTF-8" />',
    '<title>' + escapeXmlText(metadata.title) + '</title>',
    '<link rel="stylesheet" href="' + PRINT_STYLESHEET_PATH + '" />',
    '</head>',
    '<body>',
    ...(front.length > 0
      ? ['<div class="' + PRINT_FRONT_CLASS + '">', ...front, ...(frontPad ? ['<div class="' + PRINT_FRONT_PAD_CLASS + '"></div>'] : []), '</div>']
      : []),
    ...(includeBody ? ['<div class="' + PRINT_BODY_CLASS + '">', ...chapters, '</div>'] : []),
    '</body>',
    '</html>',
    '',
  ].join('\n')
  return {
    xhtml: assemble(false, true),
    warnings: unlinkedCount > 0 ? [{ code: 'unresolved-links-unlinked', count: unlinkedCount, links: unlinked }] : [],
    frontVariants: front.length > 0 ? { padded: assemble(true, true), frontOnly: assemble(false, false) } : null,
  }
}

/** XML 1.0 で使えない文字が見つかった場所（EPUB の自己検査の `xml-character` と同じ中身）。 */
export type PrintInvalidCharacter = {
  /** 扉・目次・章。題名・言語（本の情報から来た文字）は `'metadata'`。 */
  place: PublicationSection['role'] | 'metadata'
  chapterNumber?: number
  /** 節の題名（表示できる形）。`'metadata'` は `null`。 */
  sectionTitle: string | null
  codePoint: number
  /** `U+0001` の形。 */
  label: string
  /** 前後の数文字（表示できる形）。 */
  context: string
}

/**
 * 文書へ入れる文字列に、XML 1.0 で使えない文字が無いかを検査する（節ごとに最初の 1 件）。節を先に、本の情報を後に並べる
 * （本文の文字が題名にも出ているとき、利用者に本文の場所を先に見せる。EPUB と同じ順）。問題が無ければ空の配列。
 */
export function checkPrintDocumentCharacters(input: PrintDocumentInput): PrintInvalidCharacter[] {
  const reports: PrintInvalidCharacter[] = []
  for (const section of input.package.sections) {
    const invalid = findFirstInvalidXmlCharacter(materializePrintSection(section, input.imagesByRefId))
    if (!invalid) continue
    reports.push({
      place: section.role,
      ...(section.chapterNumber !== undefined ? { chapterNumber: section.chapterNumber } : {}),
      sectionTitle: describeXmlText(section.title),
      codePoint: invalid.codePoint,
      label: invalid.label,
      context: invalid.context,
    })
  }
  for (const text of [input.package.metadata.title, input.language]) {
    const invalid = findFirstInvalidXmlCharacter(text)
    if (!invalid) continue
    reports.push({
      place: 'metadata', sectionTitle: null, codePoint: invalid.codePoint, label: invalid.label, context: invalid.context,
    })
  }
  return reports
}
