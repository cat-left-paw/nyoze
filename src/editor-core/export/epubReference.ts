/**
 * PUBLICATION-EXPORT-S4b: EPUB の XHTML の中の参照（`href`・`src` など）の判定（純粋）。
 *
 * 判定はここの 1 つだけで、次の 2 つが同じ関数を呼ぶ（判定を 2 か所に書かない）:
 * - 自己検査（`epubSelfCheck.ts` の (4)）: 行き先を持たない参照があれば、書き出しを止める。
 * - リンクを外す処理（`epubPackage.ts`）: 章の中の、利用者が書いたリンクのうち行き先を持たないものを、
 *   `<a>` で包まずに本文の文字だけにする（作者の決定、2026-11-17）。
 *
 * 「行き先を持つ」のは、EPUB の中のファイル（manifest の資源）へ解決し、fragment があればその id が参照先の
 * XHTML にある参照と、URL として書ける外部の参照（scheme つき）だけ。
 */

export type EpubReferenceVerdict =
  /** EPUB の中で解決する。 */
  | 'resolved'
  /** URL として書ける外部の参照（scheme つき）。解決の対象外。 */
  | 'external'
  /** 参照先のファイルが EPUB の中に無い（相対のファイル、外へ出る path、`//host/…`）。 */
  | 'missing-target'
  /** 参照先の XHTML に、その id が無い。 */
  | 'missing-fragment'
  /** URL として書けない形（EPUBCheck の RSC-020・RSC-033 と同じ向き）。外部の参照も対象。 */
  | 'invalid-url'

export type EpubReferenceLookup = {
  /** EPUB の中の資源（manifest にあるファイル）か。path は zip の中の path。 */
  hasResource: (path: string) => boolean
  /** その XHTML の id の集合。XHTML でない資源・無い資源は `null`。 */
  idsOf: (path: string) => ReadonlySet<string> | null
}

/** リンク・参照を持つ属性。 */
export const EPUB_REFERENCE_ATTRIBUTES = ['href', 'src', 'poster', 'data'] as const

export function epubDirName(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash === -1 ? '' : path.slice(0, slash)
}

/** `baseDir` から見た相対の path を、zip の中の path にする。外へ出る path は `null`。 */
export function resolveEpubRelativePath(baseDir: string, relative: string): string | null {
  const segments = baseDir.length > 0 ? baseDir.split('/') : []
  for (const segment of relative.split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      if (segments.length === 0) return null
      segments.pop()
      continue
    }
    segments.push(segment)
  }
  return segments.join('/')
}

export function decodeEpubUrlPart(value: string): string | null {
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

function hasScheme(reference: string): boolean {
  return /^[A-Za-z][A-Za-z0-9+.-]*:/.test(reference)
}

/**
 * URL として書けない形か（文字だけを見る検査）。
 * - `%` の後ろが 16 進の 2 桁でない。
 * - URL に書けない ASCII の文字（空白・制御文字・`"` `<` `>` `\` `^` `` ` `` `{` `|` `}`、host の IPv6 の外の `[` `]`）。
 * - `#` が 2 つ以上ある。
 * - 相対の参照に query（`?`）がある（EPUB の中の相対の URL は query を持てない）。
 */
export function isInvalidEpubUrlSyntax(reference: string): boolean {
  if (/%(?![0-9A-Fa-f]{2})/.test(reference)) return true
  const withoutIpv6Host = reference.replace(/^([A-Za-z][A-Za-z0-9+.-]*:\/\/)\[[0-9A-Fa-f:.]+\]/, '$1')
  // eslint-disable-next-line no-control-regex
  if (/[\u0000- "<>\\^`{|}[\]\u007f]/.test(withoutIpv6Host)) return true
  if (reference.indexOf('#') !== reference.lastIndexOf('#')) return true
  const beforeFragment = reference.split('#')[0]
  return !hasScheme(reference) && beforeFragment.includes('?')
}

/** 参照（属性の値。文字参照を戻した後）を判定する。`fromPath` は、その参照を持つ XHTML の zip の中の path。 */
export function classifyEpubReference(
  reference: string,
  fromPath: string,
  lookup: EpubReferenceLookup,
): EpubReferenceVerdict {
  if (isInvalidEpubUrlSyntax(reference)) return 'invalid-url'
  if (hasScheme(reference)) return 'external'
  // scheme の無い外部の参照（`//host/…`）は、EPUB の中では解決できない。
  if (reference.startsWith('//')) return 'missing-target'

  const hash = reference.indexOf('#')
  const rawPath = hash === -1 ? reference : reference.slice(0, hash)
  const rawFragment = hash === -1 ? null : reference.slice(hash + 1)
  const decodedPath = decodeEpubUrlPart(rawPath)
  if (decodedPath === null) return 'invalid-url'
  const targetPath = decodedPath.length === 0
    ? fromPath
    : decodedPath.startsWith('/') ? null : resolveEpubRelativePath(epubDirName(fromPath), decodedPath)
  if (targetPath === null || !lookup.hasResource(targetPath)) return 'missing-target'
  if (rawFragment === null || rawFragment.length === 0) return 'resolved'

  const ids = lookup.idsOf(targetPath)
  // XHTML 以外（画像・CSS）への fragment は検査しない。
  if (ids === null) return 'resolved'
  // HTML と同じ順: そのままの文字で探し、無ければ percent-decode して探す。
  const decodedFragment = decodeEpubUrlPart(rawFragment)
  if (ids.has(rawFragment) || (decodedFragment !== null && ids.has(decodedFragment))) return 'resolved'
  return decodedFragment === null ? 'invalid-url' : 'missing-fragment'
}

/** 行き先を持つ参照か（そのまま出してよいか）。 */
export function isEpubReferenceUsable(verdict: EpubReferenceVerdict): boolean {
  return verdict === 'resolved' || verdict === 'external'
}
