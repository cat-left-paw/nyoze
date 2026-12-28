/**
 * LOCAL-WINDOW-FOLD-HANDOFF1 — 見出し fold の既存 document-action barrier 入口。
 *
 * `prepareParticipantsForDocumentAction` を 1 回だけ再利用する。
 * continuation / 第二 barrier / fold 専用 controller は持たない。
 * compositionend 後の fold replay もしない。
 */

import type { Node as PMNode } from '@tiptap/pm/model'
import { prepareParticipantsForDocumentAction } from './documentActionBarrier'
import type { DocumentActionPreparation } from './documentActionPreparation'
import {
  captureHeadingFoldTarget,
  resolveHeadingFoldTarget,
} from './headingFoldTarget'

export const HEADING_FOLD_HANDOFF_REASON = 'outline-fold-toggle' as const

export type HeadingFoldHandoffOptions = {
  /** host PM の実 IME composition。local session active とは区別する。 */
  readonly hostImeComposing?: boolean
}

export type HeadingFoldHandoffResult = {
  readonly preparation: DocumentActionPreparation
  readonly resolvedPos: number | null
}

export function runHeadingFoldHandoff(
  getDoc: () => PMNode,
  headingPos: number,
  options?: HeadingFoldHandoffOptions,
): HeadingFoldHandoffResult {
  if (options?.hostImeComposing === true) {
    return { preparation: { status: 'wait-for-composition' }, resolvedPos: null }
  }
  const captured = captureHeadingFoldTarget(getDoc(), headingPos)
  if (!captured) {
    return { preparation: { status: 'ready' }, resolvedPos: null }
  }
  const preparation = prepareParticipantsForDocumentAction(
    HEADING_FOLD_HANDOFF_REASON,
  )
  if (preparation.status !== 'ready') {
    return { preparation, resolvedPos: null }
  }
  return {
    preparation,
    resolvedPos: resolveHeadingFoldTarget(getDoc(), captured),
  }
}
