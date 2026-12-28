/**
 * DOCUMENT-AUTOSAVE1: 試験の口（`__NYOZE_E2E__` からだけ触る。`useE2eBridge` の `nyozeBridge.e2e` の条件の内側）。
 * 製品は、時計を速めず、完了を止めない（どちらも既定のまま）。
 *
 * 1. 時計: 「N 分ごと」を短い時間で確かめるため、係の時計と timer を同じ倍率で速める。
 * 2. 完了の止め: ディスクへ書けた後、完了の処理（付箋・clean・stat）の前で止める。
 * 3. 読み取り: 書き込みの数と結果、閉じる流れの印。
 */
import type { DocumentAutoSaveResult } from './documentAutoSavePlanner'

let scale = 1
let origin = 0
let offset = 0

export const documentAutoSaveClockForE2e = {
  now: () => offset + (performance.now() - origin) * scale,
  delay: (milliseconds: number) => milliseconds / scale,
}

/**
 * 倍率を変えた時点から速める（時刻は飛ばさない）。1 未満・数でない値は 1。
 * すでに作られた予約（timer）は作り直さないので、係が予約を作る前（打つ前・設定を変える前）に入れる。
 */
export function setDocumentAutoSaveClockScaleForE2e(next: number): number {
  offset = documentAutoSaveClockForE2e.now()
  origin = performance.now()
  scale = Number.isFinite(next) && next >= 1 ? next : 1
  return scale
}

let holdPromise: Promise<void> | null = null
let holdResolve: (() => void) | null = null
let holdWaiting = false

export function armDocumentAutoSaveCompletionHoldForE2e(): boolean {
  if (holdPromise) return false
  holdPromise = new Promise<void>(resolve => { holdResolve = resolve })
  return true
}
export async function awaitDocumentAutoSaveCompletionHoldForE2e(): Promise<void> {
  if (!holdPromise) return
  holdWaiting = true
  await holdPromise
}
export function releaseDocumentAutoSaveCompletionHoldForE2e(): boolean {
  if (!holdPromise) return false
  holdResolve?.()
  holdResolve = null
  holdPromise = null
  holdWaiting = false
  return true
}

export type DocumentAutoSaveSnapshotForE2e = {
  mode: string
  started: number
  results: DocumentAutoSaveResult[]
  /** 直近の書き込み（始めと終わりの時刻は `performance.now()`）。 */
  runs: Array<{ startMs: number; endMs: number; target: string; result: DocumentAutoSaveResult }>
  writing: boolean
  closing: boolean
  otherSaveInFlight: boolean
  hold: { armed: boolean; waiting: boolean }
}

let reader: (() => Omit<DocumentAutoSaveSnapshotForE2e, 'hold'>) | null = null
export function registerDocumentAutoSaveReaderForE2e(next: typeof reader): void { reader = next }
export function snapshotDocumentAutoSaveForE2e(): DocumentAutoSaveSnapshotForE2e | null {
  return reader ? { ...reader(), hold: { armed: holdPromise !== null, waiting: holdWaiting } } : null
}
