/**
 * LOCAL-WINDOW-HOSTCOMMAND1 — Local Window / host PM の active session 中に
 * toolbar / shortcut から起動する caret-based 構造 command 向け session preflight。
 *
 * UI 遷移（`uiTransitionPreflight`）、Outline / fold
 * （`outlineCommandPreflight`）、list-move
 * （`localImeListMoveCommandPreflight`）とはドメインを分け、構造 command 専用の
 * reason だけを持つ薄い wrapper をここに置く。中身は同じ既存 document-action
 * barrier（`documentActionBarrier`）を再利用するだけで、新しい
 * controller / commit builder / generic input-intent framework は作らない。
 *
 * 対象は collapsed caret から実行できる host の block 変換・挿入だけ。
 * marks / Copy / Cut / Ruby / TCY / clear-format / delete page break /
 * Image / 付箋 prompt は載せない（後者は UI-transition）。
 *
 * armed は payload を持たないため、barrier が同期的に teardown してから
 * `ready` を返す。composing / awaiting-end / flushing / handoff /
 * recovery-required は `ready` 以外を返し、呼び出し側はコールバックを実行しない
 * （どの経路へも fallback しない）。
 *
 * production（coordinator 未登録）では barrier が常に `ready` を返すため、
 * この wrapper は既存挙動を一切変えない。
 */

import { prepareParticipantsForDocumentAction } from '../../editor-core/features/documentActionBarrier'
import type { DocumentActionPreparation } from '../../editor-core/features/documentActionPreparation'
import { isProseMirrorFocused } from './selectAllShortcutRouting'
import { isInputSurfaceFocusOwner } from '../../editor-core/features/inputSurface/focusOwner'

export type HostCommandReason =
  | 'host-command-heading'
  | 'host-command-list'
  | 'host-command-blockquote'
  | 'host-command-code-block'
  | 'host-command-horizontal-rule'
  | 'host-command-block-directive'
  /**
   * EDITOR-SURFACE-DOCUMENT-END-CARET1: 本文末尾以降の編集面余白 click から文書末尾へ
   * collapsed caret を置く selection-only 操作。block 変換ではないが、`caret を持つ
   * host 文書へ触れる` 点は同じなので同じ barrier を使い、独自の pointer ownership /
   * commit builder を作らない。
   */
  | 'host-command-document-end-caret'

/**
 * heading / paragraph shortcut を HOSTCOMMAND1 barrier へ通してよい focus owner か。
 *
 * host ProseMirrorとLocal Windowだけを対象にする。
 * 検索欄など native input は barrier も command も走らせない。
 */
export function isHostBlockStructureShortcutFocusOwner(
  target: Element | null,
): boolean {
  if (!target) return false
  return isProseMirrorFocused(target) || isInputSurfaceFocusOwner(target)
}

/**
 * `reason` で barrier を通し、`ready` のときだけ `run`（既存 host 構造 command）を
 * 1 回呼ぶ。
 *
 * - armed / Local Window active: barrier が同期的に session を off へ teardown
 *   してから `run` を呼ぶ。`run` が読む PM selection は close 後の最新 host state。
 * - composing / awaiting-end / flushing / handoff / recovery-required: `run` を
 *   呼ばず、preparation をそのまま返す。
 * - coordinator 未登録 / off / suspended: 通常経路。`run` を 1 回呼ぶ。
 * - continuation は登録しない。command 引数を queue しない。
 */
export function runHostCommand(
  reason: HostCommandReason,
  run: () => void,
): DocumentActionPreparation {
  const preparation = prepareParticipantsForDocumentAction(reason)
  if (preparation.status === 'ready') {
    run()
  }
  return preparation
}
