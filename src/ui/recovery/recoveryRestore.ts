import type { SavedFileStat } from '../utils/externalEditConflict'
import type { OmittedEdit } from './recoverySnapshot'

/**
 * RECOVERY-RESTORE1: 控えから戻す IPC の型（main と renderer で共有する）。
 * renderer から main へ渡すのは、main がその一覧のために作った `id` と、新しい文書の
 * `documentInstanceId` だけ。パス・フォルダー名・ファイル名は渡さない。
 */
export const RECOVERY_ITEM_STATES = ['unchanged', 'changed', 'no-base', 'missing', 'untitled', 'unknown', 'unreadable'] as const
export type RecoveryItemState = typeof RECOVERY_ITEM_STATES[number]

/**
 * 失敗の語。
 * - `invalid`: 送り手・引数の形が違う
 * - `closed`: 今の読み込みに対応する記録がない（読み込み直しの後に届いた答えを含む）
 * - `unknown-id`: 最後の一覧にない・使った後・その操作に使えない `id`
 * - `scan-failed`: 控えのフォルダーを読めない
 * - `unreadable`: 開けない控え（本文が読めない・UTF-8 でない・上限を超える）
 * - `changed`: 一覧の後に控えの本文が変わった・無くなった
 * - `adopt-failed`: 引き継ぎで移せなかった（控えは元の場所に残る）
 * - `trash-failed`: ごみ箱へ送れなかった（控えはそのまま残る）
 * - `folder-failed`: 控えのフォルダーを開けなかった
 */
export const RECOVERY_RESTORE_ERRORS = [
  'invalid', 'closed', 'unknown-id', 'scan-failed', 'unreadable', 'changed', 'adopt-failed', 'trash-failed', 'folder-failed',
] as const
export type RecoveryRestoreError = typeof RECOVERY_RESTORE_ERRORS[number]
type Failure<Code extends RecoveryRestoreError> = { ok: false; code: Code }

/** 一覧の 1 行。本文と元のパスは入れない。 */
export type RecoveryListItem = {
  /** その窓の最後の一覧の間だけ有効な番号（UUID）。 */
  id: string
  /** 空なら、renderer が「名前の分からない控え」と出す。 */
  title: string
  state: RecoveryItemState
  /** ISO 8601。分からなければ null。 */
  savedAt: string | null
  /** 開けない控えは null。 */
  characterCount: number | null
  notIncluded: OmittedEdit[]
}
export type RecoveryListResult = { ok: true; items: RecoveryListItem[] } | Failure<'invalid' | 'closed' | 'scan-failed'>

export type RecoveryOpenRequest = { id: string }
export type RecoveryOpened = {
  ok: true
  /** 控えの本文（LF）。 */
  markdown: string
  /** `file` は `unchanged`・`changed` の時だけ。ほかは無題として開く。 */
  kind: 'file' | 'untitled'
  state: Exclude<RecoveryItemState, 'unreadable'>
  /** `kind: 'file'` の時だけ。main が実パスを確かめ、許可を与えたもの。 */
  filePath?: string
  /** `kind: 'file'` の時だけ。元のファイルの今の中身（読んだまま）。 */
  diskContent?: string
  /** `unchanged` は今の stat、`changed` は控えの時の stat、無題は null。 */
  savedStat: SavedFileStat
  eol: 'lf' | 'crlf'
  title: string
  /** `missing` の時だけ。「名前を付けて保存」の最初の候補（表示だけに使う）。 */
  saveAsHint?: string
}
export type RecoveryOpenResult = RecoveryOpened | Failure<'invalid' | 'closed' | 'unknown-id' | 'unreadable' | 'changed'>

export type RecoveryAdoptRequest = { id: string; documentInstanceId: string }
/** `skipped`: その鍵ですでに書き込み・消去を受けていたので、何も移さなかった。 */
export type RecoveryAdoptResult = { ok: true; skipped?: true } | Failure<'invalid' | 'closed' | 'unknown-id' | 'adopt-failed'>

export type RecoveryTrashRequest = { id: string }
export type RecoveryTrashResult = { ok: true } | Failure<'invalid' | 'closed' | 'unknown-id' | 'trash-failed'>

export type RecoveryOpenFolderResult = { ok: true } | Failure<'invalid' | 'folder-failed'>
