/**
 * 文書の操作（保存・離脱・構造command・UIの切り替えなど）の前のdocument-action barrier。
 * 非`ready`のparticipantがaction ownershipを持ち、fail-closedに停止する。
 * participantはPersistent Input Surfaceの入力面（`input-surface`）だけ。
 * LOCAL-WINDOW-RETIRE1（2026-11）でLocal Windowのparticipantを撤去した。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeDocumentActionBarrier.ts`）。
 */

import type { DocumentActionPreparation } from './documentActionPreparation'

export type DocumentActionParticipant = {
  readonly id: 'input-surface'
  prepareForDocumentAction: (reason?: string) => DocumentActionPreparation
  /** 例外時にも本文を失う可能性をplain booleanで判定する。 */
  hasPayloadBearingState: () => boolean
  /** 保留の登録後にownerの表示を同期更新する（入力面の保存notice用）。 */
  onContinuationRegistered?: () => void
}

const participants: DocumentActionParticipant[] = []
const participantTokens = new Map<DocumentActionParticipant, number>()
let nextParticipantToken = 1
let nextContinuationToken = 1
let pendingContinuation: {
  readonly reason: string
  readonly owner: DocumentActionParticipant
  readonly ownerToken: number
  readonly continuationToken: number
  readonly run: () => void | Promise<void>
} | null = null

function registerParticipant(next: DocumentActionParticipant): void {
  const existing = participants.indexOf(next)
  if (existing >= 0) return
  participants.push(next)
  participantTokens.set(next, nextParticipantToken)
  nextParticipantToken += 1
}

function unregisterParticipant(next: DocumentActionParticipant): void {
  const index = participants.indexOf(next)
  if (index >= 0) participants.splice(index, 1)
  participantTokens.delete(next)
  if (pendingContinuation?.owner === next) pendingContinuation = null
}

/** PIS-S6: 入力面だけが使うtyped登録。flag OFFでは呼ばれない。 */
export function registerInputSurfaceDocumentActionParticipant(
  participant: DocumentActionParticipant & { readonly id: 'input-surface' },
): void {
  registerParticipant(participant)
}

export function unregisterInputSurfaceDocumentActionParticipant(
  participant: DocumentActionParticipant & { readonly id: 'input-surface' },
): void {
  unregisterParticipant(participant)
}

type DocumentActionEvaluation = {
  result: DocumentActionPreparation
  owner: DocumentActionParticipant | null
  ownerToken: number | null
}

function evaluateDocumentAction(
  reason?: string,
): DocumentActionEvaluation {
  if (participants.length === 0) {
    return { result: { status: 'ready' }, owner: null, ownerToken: null }
  }

  for (const participant of [...participants]) {
    const ownerToken = participantTokens.get(participant) ?? null
    let payloadBearing = true
    try {
      payloadBearing = participant.hasPayloadBearingState()
    } catch {
      // payload probe 自体が壊れた場合は「あり得る」として止める。
      return {
        result: { status: 'recovery-required' },
        owner: participant,
        ownerToken,
      }
    }
    try {
      const result = participant.prepareForDocumentAction(reason)
      if (result.status !== 'ready') return { result, owner: participant, ownerToken }
    } catch {
      if (payloadBearing) {
        return {
          result: { status: 'recovery-required' },
          owner: participant,
          ownerToken,
        }
      }
      // inactive participant の例外だけは次の participant へ進める。
    }
  }
  return { result: { status: 'ready' }, owner: null, ownerToken: null }
}

export function prepareParticipantsForDocumentAction(
  reason?: string,
): DocumentActionPreparation {
  return evaluateDocumentAction(reason).result
}

/**
 * 既存 barrier を **1 回だけ**評価し、結果 status をそのまま返す入口。
 *
 * `isDocumentActionAllowed()` はこれの boolean 版で、両者は同じ評価を共有する
 * （barrier を二重に走らせない / 第二の barrier を作らない）。status が必要なのは、
 * P3-EXP1 の Preview OFF 切替が `wait-for-composition` / `busy-flushing` /
 * `recovery-required` を製品向け表示で区別し、`ready` 以外では preference を
 * 先行保存しないためである。
 */
export function requestDocumentActionWithOwner(
  reason?: string,
  continuation?: () => void | Promise<void>,
): { result: DocumentActionPreparation; ownerId: DocumentActionParticipant['id'] | null } {
  const evaluation = evaluateDocumentAction(reason)
  if (evaluation.result.status === 'ready') return { result: evaluation.result, ownerId: null }
  if (
    evaluation.result.status === 'wait-for-composition' &&
    evaluation.owner !== null &&
    evaluation.ownerToken !== null &&
    reason !== undefined &&
    continuation !== undefined &&
    reason === 'save-document' &&
    pendingContinuation === null
  ) {
    // 元actionの引数を含むclosureはrenderer内だけに保持し、診断bridgeへ公開しない。
    // 後続actionで置換せず、最初にownershipを得たboundaryだけを継続する。
    pendingContinuation = {
      reason,
      owner: evaluation.owner,
      ownerToken: evaluation.ownerToken,
      continuationToken: nextContinuationToken,
      run: continuation,
    }
    nextContinuationToken += 1
    evaluation.owner.onContinuationRegistered?.()
  }
  return { result: evaluation.result, ownerId: evaluation.owner?.id ?? null }
}

export function requestDocumentAction(
  reason?: string,
  continuation?: () => void | Promise<void>,
): DocumentActionPreparation {
  return requestDocumentActionWithOwner(reason, continuation).result
}

export function isDocumentActionAllowed(
  reason?: string,
  continuation?: () => void | Promise<void>,
): boolean {
  return requestDocumentAction(reason, continuation).status === 'ready'
}

/**
 * compositionend後（入力面の確定の後）に、保留した元action（`save-document`）を再開する。
 * 再開直前にもregistry全体を再評価し、まだreadyでなければfail-closedで保持する。
 */
export function continuePendingDocumentAction(
  owner: DocumentActionParticipant,
  reason: string,
): boolean {
  const pending = pendingContinuation
  if (
    !pending ||
    pending.owner !== owner ||
    pending.reason !== reason ||
    participantTokens.get(owner) !== pending.ownerToken
  ) {
    return false
  }
  const evaluation = evaluateDocumentAction(pending.reason)
  if (evaluation.result.status !== 'ready') return false
  pendingContinuation = null
  try {
    void pending.run()
    return true
  } catch {
    // 本文は既に確定済み。action自体の同期例外だけを失敗として閉じる。
    return false
  }
}

/** compositionend後に元の先着reasonだけを再開するための読み取り。 */
export function getPendingDocumentActionReason(owner: DocumentActionParticipant): string | null {
  const pending = pendingContinuation
  return pending?.owner === owner && participantTokens.get(owner) === pending.ownerToken ? pending.reason : null
}

/**
 * ownerの明示discard等で古いactionを再開しない場合だけ、
 * exact owner一致を確認して保留ownershipを解除する。
 */
export function cancelPendingDocumentAction(
  owner: DocumentActionParticipant,
): boolean {
  if (pendingContinuation?.owner !== owner) return false
  pendingContinuation = null
  return true
}

/**
 * DOCUMENT-AUTOSAVE1: 参加者に、本文へ入っていない入力（変換中・確定の途中・入力欄に残った字）が
 * あるかを読むだけの口。`prepareForDocumentAction` を呼ばないので、知らせ（`awaiting-composition`・
 * `retained`）を出さず、continuation も登録しない。自動保存のように数秒ごとに見る所はこれを使い、
 * barrier（`isDocumentActionAllowed`・`requestDocumentAction`）を呼ばない。
 * 読み取りが例外を投げたら「ある」へ倒す。文書の操作の許可の根拠にはしない（許可は barrier だけ）。
 */
export function hasPayloadBearingDocumentActionState(): boolean {
  for (const participant of [...participants]) {
    try {
      if (participant.hasPayloadBearingState()) return true
    } catch {
      return true
    }
  }
  return false
}

/** P3-A1b1: pending continuation 中は初回 auto-arm を fail-closed にする。 */
export function isDocumentActionPending(): boolean {
  return pendingContinuation !== null
}

/** 試験専用: 登録されている参加者のid（製品のport・bridgeへは載せない）。 */
export function listDocumentActionParticipantIdsForE2e(): string[] {
  return participants.map((participant) => participant.id)
}

/** test only: module registry を未登録状態へ戻す。 */
export function resetDocumentActionParticipantsForTest(): void {
  participants.splice(0, participants.length)
  pendingContinuation = null
  participantTokens.clear()
  nextParticipantToken = 1
  nextContinuationToken = 1
}
