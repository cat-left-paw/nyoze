/**
 * PUBLICATION-EXPORT-PV-2b-2: 編集の窓の側の、PDF の自分のプリセット（`settings.json` の `pdfPresets`）。設計 §16 の 5〜6。
 *
 * - 書き手は編集の窓だけ（この hook）。プレビューの窓の「今の設定を保存」・消すは、main が開いた編集の窓へ頼み
 *   （`useExportPreviewEditorPort.ts`）、ここで次の一覧を作って書く。
 * - 読み込みは起動時に 1 回（`useExternalExportOptionsDefaults` と同じ形。正規化は `normalizePdfPresets`）。
 * - 次の一覧は純粋な関数（`planPdfPresetChange`。追加・削除・理由つきの拒否）で、今の一覧（ref）から作る。ref は頼みの
 *   はじめに設定の記憶から読み直す（起動時に読めなかった後で読めるようになっても、既にある一覧を空の一覧で上書きしない）。
 *   設定を読めないときは書かずに「書けなかった」と答える。書き込みは React の state の updater の中に置かず、頼み 1 つに
 *   つき 1 回だけ `patchSettingsJson` を呼ぶ。頼みは 1 本の鎖で順に処理する（読み込みの後・前の頼みの後）。timer・polling は
 *   使わない。
 * - 書いた後に設定の記憶を読み直し、一覧が書いたとおりでなければ「書けなかった」と答える。disk への書き込みの失敗は
 *   `patchSettingsJson` が握りつぶすので分からない（既定として保存と同じ）。
 */
import { useEffect, useMemo, useRef } from 'react'
import type { ExternalExportOptionsSelection } from '../../settings/externalExportOptionsDefaults'
import {
  addPdfPreset,
  deletePdfPreset,
  normalizePdfPresets,
  samePdfPresets,
  type PdfPreset,
} from '../../settings/pdfPresets'
import { loadSettingsJson, loadSettingsJsonWithStatus, patchSettingsJson } from '../../settings/storage'
import type { ExportPreviewPresetAnswer } from '../export-preview/exportPreviewProtocol'

export type PdfPresetChangeRequest =
  | { kind: 'save-preset'; name: string; selection: ExternalExportOptionsSelection }
  | { kind: 'delete-preset'; id: string }

/**
 * 頼みから次の一覧を作る（純粋）。書く必要があれば `next`、書かずに答えるなら `answer`（保存の拒否、無い id の削除は
 * 今の一覧のまま）。
 */
export function planPdfPresetChange(
  presets: readonly PdfPreset[],
  request: PdfPresetChangeRequest,
  newId: string,
): { next: PdfPreset[] } | { answer: ExportPreviewPresetAnswer } {
  if (request.kind === 'save-preset') {
    const added = addPdfPreset(presets, { id: newId, name: request.name, selection: request.selection })
    return added.ok ? { next: added.presets } : { answer: { kind: 'rejected', reason: added.reason } }
  }
  const removed = deletePdfPreset(presets, request.id)
  return removed.deleted ? { next: removed.presets } : { answer: { kind: 'presets', presets: removed.presets } }
}

/** 頼み 1 つの処理が使う設定の読み書き（hook は `storage.ts` の関数を渡す。試験は偽物を渡す）。 */
export type PdfPresetChangeDeps = {
  /** 設定を読み、読めたか（`ok`）も返す。 */
  loadWithStatus: () => Promise<{ settings: { pdfPresets?: unknown }; ok: boolean }>
  /** 一覧を書く（頼み 1 つにつき 1 回だけ呼ぶ）。 */
  patch: (presets: PdfPreset[]) => Promise<void>
  /** 書いた後に設定の記憶を読み直す。 */
  load: () => Promise<{ pdfPresets?: unknown }>
  newId: () => string
}

/**
 * 頼みを 1 つ処理する（レビュー担当が hook から切り出した。動きは同じ）。設定を読めなければ書かずに `failed`。次の一覧は
 * `planPdfPresetChange`。書くなら `patch` を 1 回呼び、読み直した一覧が書いたとおりでなければ `failed`。`current` は、この後の
 * 今の一覧（読めなかった・読む前に失敗したときは `null`。呼び出し側は前の一覧のままにする）。
 */
export async function runPdfPresetChange(
  deps: PdfPresetChangeDeps,
  request: PdfPresetChangeRequest,
): Promise<{ answer: ExportPreviewPresetAnswer; current: readonly PdfPreset[] | null }> {
  let current: readonly PdfPreset[] | null = null
  try {
    const loaded = await deps.loadWithStatus()
    if (!loaded.ok) return { answer: { kind: 'failed' }, current }
    current = normalizePdfPresets(loaded.settings.pdfPresets)
    const plan = planPdfPresetChange(current, request, deps.newId())
    if ('answer' in plan) return { answer: plan.answer, current }
    await deps.patch(plan.next)
    const written = normalizePdfPresets((await deps.load()).pdfPresets)
    if (!samePdfPresets(written, plan.next)) return { answer: { kind: 'failed' }, current }
    current = plan.next
    return { answer: { kind: 'presets', presets: plan.next }, current }
  } catch {
    return { answer: { kind: 'failed' }, current }
  }
}

/** 新しいプリセットの id（UUID。`crypto.randomUUID` が無い文脈では乱数から同じ形を作る）。 */
export function newPdfPresetId(): string {
  const source = globalThis.crypto
  if (typeof source?.randomUUID === 'function') return source.randomUUID()
  const bytes = new Uint8Array(16)
  source.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export type PdfPresetsStore = {
  /** 今の一覧（読み込みと、それより前に届いた頼みが済んでから）。 */
  readPresets: () => Promise<readonly PdfPreset[]>
  /** 頼みを処理して答える（鎖の順に 1 つずつ）。 */
  change: (request: PdfPresetChangeRequest) => Promise<ExportPreviewPresetAnswer>
}

export function usePdfPresets(): PdfPresetsStore {
  const presetsRef = useRef<readonly PdfPreset[]>([])
  const chainRef = useRef<Promise<void>>(Promise.resolve())

  const store = useMemo<PdfPresetsStore & { enqueue: <T>(task: () => Promise<T>) => Promise<T> }>(() => {
    const enqueue = <T,>(task: () => Promise<T>): Promise<T> => {
      const result = chainRef.current.then(task)
      chainRef.current = result.then(() => undefined, () => undefined)
      return result
    }
    return {
      enqueue,
      readPresets: () => enqueue(async () => presetsRef.current),
      change: (request) => enqueue(async (): Promise<ExportPreviewPresetAnswer> => {
        const result = await runPdfPresetChange({
          loadWithStatus: loadSettingsJsonWithStatus,
          patch: (presets) => patchSettingsJson({ pdfPresets: presets }),
          load: loadSettingsJson,
          newId: newPdfPresetId,
        }, request)
        if (result.current !== null) presetsRef.current = result.current
        return result.answer
      }),
    }
  }, [])

  // 起動時に 1 回読む（鎖の最初の仕事。読めなければ空の一覧）。
  useEffect(() => {
    void store.enqueue(async () => {
      try {
        const current = await loadSettingsJsonWithStatus()
        presetsRef.current = current.ok ? normalizePdfPresets(current.settings.pdfPresets) : []
      } catch {
        presetsRef.current = []
      }
    })
  }, [store])

  return useMemo(() => ({ readPresets: store.readPresets, change: store.change }), [store])
}
