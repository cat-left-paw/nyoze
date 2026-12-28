import type { EditorCoreHandle } from '../../editor-core/types'

/**
 * RELEASE-FIX1-C C2・C3: 検索欄の「置換」「すべて置換」が何をするかの規則（React なし）。
 *
 * - 段落プレーン編集・Source Mode の間（`blocked`）は、何もしない（本文の PM を直接書き換えると、編集中の下書きと食い違う）。
 * - 検索欄が、最後に検索した文字と違うとき（`queryDirty`）は、今の文字で検索し直す。「置換」はそこで止まり（一致へ移るだけ。
 *   次に押すと置き換える）、「すべて置換」は続けて置き換える。前の検索の一致を置き換えない。
 */
export type SearchReplaceInput = {
  core: Pick<EditorCoreHandle, 'setSearchQuery' | 'replaceCurrentMatch' | 'replaceAllMatches'> | null
  query: string
  caseSensitive: boolean
  replacement: string
  queryDirty: boolean
  blocked: boolean
}

/** `searched` は、検索し直したか（呼び出し側が「最後に検索した文字」を更新する）。 */
export type SearchReplaceOutcome = { searched: boolean; replaced: boolean }

const NOTHING: SearchReplaceOutcome = { searched: false, replaced: false }

export function runReplaceOne({ core, query, caseSensitive, replacement, queryDirty, blocked }: SearchReplaceInput): SearchReplaceOutcome {
  if (!core || blocked) return NOTHING
  if (queryDirty) {
    core.setSearchQuery(query, caseSensitive)
    return { searched: true, replaced: false }
  }
  core.replaceCurrentMatch(replacement)
  return { searched: false, replaced: true }
}

export function runReplaceAll({ core, query, caseSensitive, replacement, queryDirty, blocked }: SearchReplaceInput): SearchReplaceOutcome {
  if (!core || blocked) return NOTHING
  if (queryDirty) core.setSearchQuery(query, caseSensitive)
  core.replaceAllMatches(replacement)
  return { searched: queryDirty, replaced: true }
}

/** 置換のボタンを押せるか。検索し直す前は、前の件数でなく、検索欄に文字があるかで決める。 */
export function canPressReplace(input: { query: string; matchCount: number; queryDirty: boolean; blocked: boolean }): boolean {
  if (input.blocked) return false
  return input.queryDirty ? input.query !== '' : input.matchCount > 0
}
