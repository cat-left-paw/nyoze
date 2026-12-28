import type { FrontmatterFields } from '../../editor-core/io/frontmatter'
import { parseFrontmatterFields, splitLeadingFrontmatter } from '../../editor-core/io/frontmatter'
import { countBodyCharacters } from '../utils/countBodyCharacters'
import type { SavedFileStat } from '../utils/externalEditConflict'
import type { EditorTab } from '../hooks/useAppUiState'
import type { RecoveryListItem, RecoveryOpened } from './recoveryRestore'

/**
 * RECOVERY-RESTORE1 (R3): 控えを未保存のタブとして入れる時の、行の中身と、入れてよいかの判断（純粋）。
 *
 * - 分類・元のファイルの状態・許可は main が決めた。ここでは `open` の答えを行へ写すだけで、作り直さない。
 * - `savedStat` は main の返した値のまま（`changed` は控えの時の stat。保存の時に、今ある衝突の確認が出る）。
 * - `cleanMarkdownSnapshot`（アプリが「ディスクにある」と知っている本文）は、`unchanged` の時だけ元のファイルの今の中身。
 *   `changed` は空にする。今の中身を入れると、保存の時の「stat は古いが、ディスクは知っている本文と同じ」
 *   （`resolveStaleSaveBaselineAfterConflict`）に当たって、外で変わったファイルを確認なしに上書きしてしまう。
 * - `filePath` は `kind: 'file'` の時だけ。`no-base`・`missing`・`untitled`・`unknown` は無題（黙って上書きできる形にしない）。
 * - `dirty` は常に真。
 */
export type RecoveredTabFields = {
  title: string
  dirty: true
  filePath: string | null
  markdownSnapshot: string
  cleanMarkdownSnapshot: string
  frontmatterFields: FrontmatterFields
  documentMarkdownOptions: { preserveEmptyParagraphs: boolean }
  characterCount: number
  savedStat: SavedFileStat
  eol: 'lf' | 'crlf'
  /** `missing` の時だけ。「名前を付けて保存」の最初の候補（表示だけ）。 */
  saveAsHint: string | undefined
}

export function buildRecoveredTabFields(opened: RecoveryOpened, untitledName: string): RecoveredTabFields {
  const markdown = opened.markdown
  const asFile = opened.kind === 'file' && typeof opened.filePath === 'string' && typeof opened.diskContent === 'string'
  return {
    title: opened.title || untitledName,
    dirty: true,
    filePath: asFile ? opened.filePath! : null,
    markdownSnapshot: markdown,
    cleanMarkdownSnapshot: asFile && opened.state === 'unchanged' ? opened.diskContent! : '',
    frontmatterFields: parseFrontmatterFields(splitLeadingFrontmatter(markdown).frontmatterPrefix),
    documentMarkdownOptions: { preserveEmptyParagraphs: false },
    characterCount: countBodyCharacters(markdown),
    savedStat: asFile ? opened.savedStat : null,
    eol: opened.eol,
    saveAsHint: opened.state === 'missing' ? opened.saveAsHint : undefined,
  }
}

/**
 * 本文は元のファイルと同じで、本文に入っていない文字（入力欄に残っていた字）だけが残っている控えか。
 * 開いても引き継がない: 引き継ぐと「きれいな文書の控え」としてすぐ消え、その文字がどこにも残らない。
 * 控えは元の場所に残り、次の起動でまた一覧に出る（要らなければ、一覧の「ごみ箱へ」）。
 */
export function holdsOnlyUncommittedText(row: Pick<RecoveryListItem, 'notIncluded'>, opened: RecoveryOpened): boolean {
  return row.notIncluded.length > 0 && opened.kind === 'file' && opened.diskContent !== undefined
    && opened.diskContent.replace(/\r\n?/g, '\n') === opened.markdown
}

/**
 * 入れる行の全体。`existing`（同じファイルのきれいなタブ）がある時は、その tab id・書字方向・改行の方式を保ち、
 * 文書は新しい `documentInstanceId` にする。無い時は新しい tab id と、既定の書字方向・改行の方式。
 */
export function buildRecoveredTab(opened: RecoveryOpened, input: {
  existing?: EditorTab
  tabId: string
  documentInstanceId: string
  untitledName: string
  writingMode: EditorTab['writingMode']
  lineBreakPolicy: EditorTab['lineBreakPolicy']
}): EditorTab {
  const { existing } = input
  return {
    id: existing?.id ?? input.tabId,
    documentInstanceId: input.documentInstanceId,
    ...buildRecoveredTabFields(opened, input.untitledName),
    writingMode: existing?.writingMode ?? input.writingMode,
    writingModeFollowsTypeRecommendation: existing?.writingModeFollowsTypeRecommendation ?? true,
    lineBreakPolicy: existing?.lineBreakPolicy ?? input.lineBreakPolicy,
    scrollTop: 0,
    scrollLeft: 0,
    viewportAnchorPmPos: null,
    viewportAnchorTextOffset: null,
    viewportAnchorTextTotal: null,
    sourceModeTopOffset: null,
  }
}

export type RecoveryPlacementRow = { id: string; filePath: string | null; dirty: boolean }
export type RecoveryPlacement =
  | { kind: 'new' }
  /** 同じファイルのきれいなタブ。同じ位置で置き換える。 */
  | { kind: 'replace'; tabId: string }
  | { kind: 'refused'; reason: RecoveryOpenRefusal }
export type RecoveryOpenRefusal = 'tab-limit' | 'same-file-dirty' | 'busy'

/** `open` を頼む前の確認（元のパスは、答えを見るまで分からない）。 */
export function checkBeforeRecoveryOpen(input: { tabCount: number; maxTabs: number; busy: boolean }): RecoveryOpenRefusal | null {
  if (input.busy) return 'busy'
  return input.tabCount >= input.maxTabs ? 'tab-limit' : null
}

/** `open` の答えを見た後の、入れる場所。 */
export function decideRecoveryPlacement(input: {
  tabs: readonly RecoveryPlacementRow[]
  filePath: string | null
  maxTabs: number
  busy: boolean
}): RecoveryPlacement {
  if (input.busy) return { kind: 'refused', reason: 'busy' }
  const same = input.filePath === null ? undefined : input.tabs.find(tab => tab.filePath !== null && tab.filePath === input.filePath)
  if (same) return same.dirty ? { kind: 'refused', reason: 'same-file-dirty' } : { kind: 'replace', tabId: same.id }
  return input.tabs.length >= input.maxTabs ? { kind: 'refused', reason: 'tab-limit' } : { kind: 'new' }
}
