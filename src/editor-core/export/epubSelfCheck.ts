/**
 * PUBLICATION-EXPORT-S4a: EPUB のファイルの一覧の自己検査（純粋）。設計 §6.5。書き出しのたびに、zip へ入れる前に行う。
 *
 * 1. `mimetype` が先頭で、圧縮なし、中身が `application/epub+zip`。
 * 2. OPF の manifest にあるファイルが、すべて一覧にある。逆も（`mimetype`・`container.xml`・OPF を除く）。
 * 3. spine の項目が manifest にある。
 * 4. XHTML の中のリンク・画像の参照が、すべて一覧（manifest）の中で解決する。外部の URL（scheme つき）は解決の
 *    対象外。fragment は、その id が参照先のファイルにあること。URL として書けない形の参照（外部を含む）も落とす。
 *    判定は `epubReference.ts` の `classifyEpubReference`（章のリンクを外す処理と同じ関数）。
 * 5. id の重複が無い（ファイルごと）。
 * 6. XML 1.0 で使えない文字が、どの文字のファイルにも無い（`xmlCharacterCheck.ts`）。
 *
 * 1 つでも落ちたら、呼び出し側は EPUB を作らずに失敗にする。直さない・消さない・置き換えない。
 */
import {
  EPUB_CONTAINER_PATH,
  EPUB_MIMETYPE,
  EPUB_MIMETYPE_PATH,
  EPUB_PACKAGE_PATH,
  type EpubFile,
  type EpubFileOrigin,
} from './epubPackage'
import {
  EPUB_REFERENCE_ATTRIBUTES,
  classifyEpubReference,
  decodeEpubUrlPart,
  epubDirName,
  resolveEpubRelativePath,
  type EpubReferenceLookup,
} from './epubReference'
import { scanXmlStartTags, type XmlStartTag } from './epubXml'
import { describeXmlText, findFirstInvalidXmlCharacter } from './xmlCharacterCheck'

export type EpubSelfCheckFailure =
  /** (1) */
  | { check: 'mimetype'; reason: 'not-first' | 'compressed' | 'wrong-content' }
  /** 同じ path のファイルが 2 つある。 */
  | { check: 'file-list'; reason: 'duplicate-path'; path: string }
  /** container.xml・OPF が無い、container.xml が OPF を指していない、XML として読めない。 */
  | { check: 'structure'; reason: 'missing-container' | 'missing-package' | 'container-rootfile' | 'malformed-markup'; path: string }
  /** (2) */
  | { check: 'manifest'; reason: 'missing-file' | 'unlisted-file' | 'duplicate-href'; path: string }
  /** (3) */
  | { check: 'spine'; reason: 'unknown-idref' | 'empty'; idref: string }
  /** (4) */
  | {
      check: 'reference'
      reason: 'missing-target' | 'missing-fragment' | 'invalid-url'
      path: string
      origin: EpubFileOrigin
      /** 属性の値（表示できる形）。 */
      reference: string
    }
  /** (5) */
  | { check: 'duplicate-id'; path: string; origin: EpubFileOrigin; id: string }
  /** (6) */
  | {
      check: 'xml-character'
      path: string
      origin: EpubFileOrigin
      /** 節の題名（表示できる形。`origin` が節のときだけ）。 */
      sectionTitle: string | null
      codePoint: number
      /** `U+0001` の形。 */
      label: string
      /** 前後の数文字（表示できる形）。 */
      context: string
    }

const XHTML_MEDIA_TYPE = 'application/xhtml+xml'

function fileText(file: EpubFile): string | null {
  return typeof file.data === 'string' ? file.data : null
}

/** EPUB のファイルの一覧を検査する。問題が無ければ空の配列。 */
export function checkEpubFiles(files: readonly EpubFile[]): EpubSelfCheckFailure[] {
  const failures: EpubSelfCheckFailure[] = []

  // (1) mimetype
  const first = files[0]
  if (!first || first.path !== EPUB_MIMETYPE_PATH) {
    failures.push({ check: 'mimetype', reason: 'not-first' })
  } else {
    if (first.compression !== 'STORE') failures.push({ check: 'mimetype', reason: 'compressed' })
    if (first.data !== EPUB_MIMETYPE) failures.push({ check: 'mimetype', reason: 'wrong-content' })
  }

  const fileByPath = new Map<string, EpubFile>()
  for (const file of files) {
    if (fileByPath.has(file.path)) failures.push({ check: 'file-list', reason: 'duplicate-path', path: file.path })
    else fileByPath.set(file.path, file)
  }

  // (6) XML 1.0 で使えない文字。節（扉・目次・章）を先に見て、どの節かを示せるようにする。
  const textFiles = files.filter((file) => typeof file.data === 'string' && file.path !== EPUB_MIMETYPE_PATH)
  const sectionsFirst = [
    ...textFiles.filter((file) => file.origin.kind === 'section'),
    ...textFiles.filter((file) => file.origin.kind !== 'section'),
  ]
  for (const file of sectionsFirst) {
    const invalid = findFirstInvalidXmlCharacter(file.data as string)
    if (!invalid) continue
    failures.push({
      check: 'xml-character',
      path: file.path,
      origin: file.origin,
      sectionTitle: file.origin.kind === 'section' ? describeXmlText(file.origin.title) : null,
      codePoint: invalid.codePoint,
      label: invalid.label,
      context: invalid.context,
    })
  }

  // container.xml → OPF
  const container = fileByPath.get(EPUB_CONTAINER_PATH)
  const containerText = container ? fileText(container) : null
  if (containerText === null) {
    failures.push({ check: 'structure', reason: 'missing-container', path: EPUB_CONTAINER_PATH })
  } else {
    const scan = scanXmlStartTags(containerText)
    if (scan.malformed) failures.push({ check: 'structure', reason: 'malformed-markup', path: EPUB_CONTAINER_PATH })
    const rootfiles = scan.tags.filter((tag) => tag.name === 'rootfile')
    if (rootfiles.length !== 1 || rootfiles[0].attributes.get('full-path') !== EPUB_PACKAGE_PATH) {
      failures.push({ check: 'structure', reason: 'container-rootfile', path: EPUB_CONTAINER_PATH })
    }
  }

  const opf = fileByPath.get(EPUB_PACKAGE_PATH)
  const opfText = opf ? fileText(opf) : null
  if (opfText === null) {
    failures.push({ check: 'structure', reason: 'missing-package', path: EPUB_PACKAGE_PATH })
    return failures
  }
  const opfScan = scanXmlStartTags(opfText)
  if (opfScan.malformed) failures.push({ check: 'structure', reason: 'malformed-markup', path: EPUB_PACKAGE_PATH })
  collectDuplicateIds(opfScan.tags, EPUB_PACKAGE_PATH, opf!.origin, failures)

  // (2) manifest ⇔ 一覧
  const opfDir = epubDirName(EPUB_PACKAGE_PATH)
  const manifestIds = new Set<string>()
  const manifestPaths = new Set<string>()
  const xhtmlPaths = new Set<string>()
  for (const item of opfScan.tags.filter((tag) => tag.name === 'item')) {
    const id = item.attributes.get('id')
    if (id !== undefined) manifestIds.add(id)
    const href = item.attributes.get('href') ?? ''
    const decoded = decodeEpubUrlPart(href)
    const path = decoded === null ? null : resolveEpubRelativePath(opfDir, decoded)
    if (path === null || !fileByPath.has(path)) {
      failures.push({ check: 'manifest', reason: 'missing-file', path: describeXmlText(href) })
      continue
    }
    if (manifestPaths.has(path)) failures.push({ check: 'manifest', reason: 'duplicate-href', path })
    manifestPaths.add(path)
    if (item.attributes.get('media-type') === XHTML_MEDIA_TYPE) xhtmlPaths.add(path)
  }
  const outsideManifest = new Set([EPUB_MIMETYPE_PATH, EPUB_CONTAINER_PATH, EPUB_PACKAGE_PATH])
  for (const path of fileByPath.keys()) {
    if (!outsideManifest.has(path) && !manifestPaths.has(path)) {
      failures.push({ check: 'manifest', reason: 'unlisted-file', path })
    }
  }

  // (3) spine ⊂ manifest
  const itemrefs = opfScan.tags.filter((tag) => tag.name === 'itemref')
  if (itemrefs.length === 0) failures.push({ check: 'spine', reason: 'empty', idref: '' })
  for (const itemref of itemrefs) {
    const idref = itemref.attributes.get('idref') ?? ''
    if (!manifestIds.has(idref)) failures.push({ check: 'spine', reason: 'unknown-idref', idref: describeXmlText(idref) })
  }

  // (4)(5) XHTML の参照と id
  const scans = new Map<string, { tags: readonly XmlStartTag[]; ids: Set<string> }>()
  for (const path of xhtmlPaths) {
    const file = fileByPath.get(path)!
    const text = fileText(file)
    if (text === null) {
      failures.push({ check: 'structure', reason: 'malformed-markup', path })
      continue
    }
    const scan = scanXmlStartTags(text)
    if (scan.malformed) failures.push({ check: 'structure', reason: 'malformed-markup', path })
    scans.set(path, { tags: scan.tags, ids: collectDuplicateIds(scan.tags, path, file.origin, failures) })
  }

  // 参照の判定は `epubReference.ts` の 1 つ（章のリンクを外す処理と同じ関数）。
  const lookup: EpubReferenceLookup = {
    hasResource: (path) => manifestPaths.has(path),
    idsOf: (path) => scans.get(path)?.ids ?? null,
  }
  for (const [path, { tags }] of scans) {
    const origin = fileByPath.get(path)!.origin
    for (const tag of tags) {
      for (const attribute of EPUB_REFERENCE_ATTRIBUTES) {
        const reference = tag.attributes.get(attribute)
        if (reference === undefined) continue
        const verdict = classifyEpubReference(reference, path, lookup)
        if (verdict === 'resolved' || verdict === 'external') continue
        failures.push({ check: 'reference', reason: verdict, path, origin, reference: describeXmlText(reference) })
      }
    }
  }

  return failures
}

function collectDuplicateIds(
  tags: readonly XmlStartTag[],
  path: string,
  origin: EpubFileOrigin,
  failures: EpubSelfCheckFailure[],
): Set<string> {
  const ids = new Set<string>()
  const reported = new Set<string>()
  for (const tag of tags) {
    const id = tag.attributes.get('id')
    if (id === undefined) continue
    if (ids.has(id) && !reported.has(id)) {
      reported.add(id)
      failures.push({ check: 'duplicate-id', path, origin, id: describeXmlText(id) })
    }
    ids.add(id)
  }
  return ids
}
