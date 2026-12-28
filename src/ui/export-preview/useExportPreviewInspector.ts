/**
 * PUBLICATION-EXPORT-PV-1c: 右の欄（設定の欄）の開閉の状態。
 *
 * - 開いたとき（`sessionId` が変わったら）は、6 つの分類をすべて畳み、右の欄を出し、ⓘ の説明を閉じる。
 * - 分類は 1 つだけ開く（開くと、ほかは閉じる）。もう一度押すと閉じる。
 * - ページの場所を押した（状態の `pageClick` の版が変わった）ら、その分類を開き、右の欄を隠していたら出す。
 * - 版面が収まらなくなったら（収まる → 収まらない）、その原因の分類（本文、または柱・ノンブル）を開く。
 * - 開いている分類のページの場所（紙面・本文・柱・ノンブル。右の欄を隠している間は無し）を `page-target` の要求で main へ
 *   知らせる（main がページの上で目立たせる）。
 * - PV-1c 追記 1: ページの外を押した・Esc を押した（main の `highlightDismissRevision` が増えた、または窓の UI の Esc）ら、
 *   目立たせる枠を消す（分類は開いたまま）。枠は、分類を開いたとき（行・図・ページの場所を押した。同じ所をもう一度
 *   押した場合も）と、版面が収まらなくなって原因の分類が開いたときに戻る。設定を変えた・作り直した・ページを移ったなどでは
 *   戻らない。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PagedLayoutResult } from '../../editor-core/export/pagedLayout'
import {
  freshInspectorSession,
  inspectorPageTarget,
  reduceInspector,
  SAVED_PRESETS_POPUP_ID,
  sectionOfLayoutFailure,
  sectionOfPageTarget,
  type InspectorEvent,
  type InspectorSection,
  type InspectorSession,
} from './exportPreviewInspectorModel'
import { isExportPreviewDismissKey } from './exportPreviewKeys'
import type { ExportPreviewCommand, ExportPreviewState, ExportPreviewViewMode } from './exportPreviewProtocol'

export type ExportPreviewInspectorState = {
  openSection: InspectorSection | null
  /** 分類を開く（`null` で閉じる）。 */
  openOnly: (section: InspectorSection | null) => void
  /** 分類の行を押した（開いていれば閉じ、閉じていれば開く）。 */
  toggle: (section: InspectorSection) => void
  visible: boolean
  setVisible: (visible: boolean) => void
  /** 開いている ⓘ の説明（`null` は閉じている）。 */
  info: string | null
  setInfo: (id: string | null) => void
  /** PV-1c 追記 1: 目立たせる枠を消している（分類は開いたまま）。 */
  dismissed: boolean
  /** PV-1c 追記 1: 目立たせる枠だけを消す（窓の UI の Esc）。 */
  dismissHighlight: () => void
  /** PV-2b-1: 表示（1 ページ・見開き）を切り替える（上の帯のボタンと同じ `view-mode` の要求。原稿の形へ切り替えたとき）。 */
  setViewMode: (mode: ExportPreviewViewMode) => void
}


export function useExportPreviewInspector(
  state: ExportPreviewState | null,
  preview: PagedLayoutResult | null,
  send: (command: ExportPreviewCommand) => void,
): ExportPreviewInspectorState {
  const sessionId = state?.sessionId ?? 0
  const [session, setSession] = useState<InspectorSession>(() => freshInspectorSession(0))
  // 開き直したら、すべて畳む（描画の中で 1 回だけ置き直す）。
  const current: InspectorSession = session.id === sessionId ? session : freshInspectorSession(sessionId)
  if (current !== session) setSession(current)

  const dispatch = useCallback((event: InspectorEvent) => {
    setSession((previous) => reduceInspector(previous.id === sessionId ? previous : freshInspectorSession(sessionId), event))
  }, [sessionId])

  // 分類を開くときは、消していた目立たせる枠を戻す（同じ分類をもう一度開いた場合も。`reduceInspector`）。
  const openOnly = useCallback((section: InspectorSection | null) => dispatch({ kind: 'open', section }), [dispatch])
  const toggle = useCallback((section: InspectorSection) => dispatch({ kind: 'toggle', section }), [dispatch])
  const setVisible = useCallback((visible: boolean) => dispatch({ kind: 'visible', visible }), [dispatch])
  const setInfo = useCallback((id: string | null) => dispatch({ kind: 'info', id }), [dispatch])
  const dismissHighlight = useCallback(() => dispatch({ kind: 'dismiss' }), [dispatch])
  const setViewMode = useCallback((mode: ExportPreviewViewMode) => send({ kind: 'view-mode', mode }), [send])

  // ページの外を押した・中身の view で Esc（main が版を増やす）: 枠だけを消す。開いたときの版は見ない（開き直しても版は続く）。
  const dismissRevision = state?.highlightDismissRevision ?? null
  const seenDismiss = useRef<number | null>(null)
  useEffect(() => {
    if (dismissRevision === null) return
    const seen = seenDismiss.current
    seenDismiss.current = dismissRevision
    if (seen !== null && dismissRevision > seen) {
      dismissHighlight()
      if (current.info === 'summary' || current.info === SAVED_PRESETS_POPUP_ID) setInfo(null)
    }
  }, [dismissRevision, dismissHighlight, current.info, setInfo])

  // 窓の UI の Esc: 枠だけを消す（ⓘ の吹き出しが開いていれば、右の欄がまず吹き出しを閉じて伝わりを止める。文字の欄の Esc は
  // その欄に任せる）。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isExportPreviewDismissKey({
        type: 'keyDown', key: event.key, shift: event.shiftKey, control: event.ctrlKey, alt: event.altKey, meta: event.metaKey,
      })) return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
      dismissHighlight()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dismissHighlight])

  // ページの場所を押した: その分類を開く（版が変わったときだけ。開いたときの版は見ない）。
  const seenClick = useRef<number | null>(null)
  const click = state?.pageClick ?? null
  useEffect(() => {
    if (!click) return
    if (seenClick.current === click.revision) return
    seenClick.current = click.revision
    openOnly(sectionOfPageTarget(click.target))
  }, [click, openOnly])

  // 版面が収まらなくなったら、原因の分類を開く（収まる → 収まらない のときだけ）。
  const failureSection = sectionOfLayoutFailure(preview)
  const failed = failureSection !== null
  const wasFailed = useRef(false)
  useEffect(() => {
    if (failed && !wasFailed.current && failureSection) openOnly(failureSection)
    wasFailed.current = failed
  }, [failed, failureSection, openOnly])

  // 開いている分類のページの場所を main へ知らせる（変わったときだけ。右の欄が見えていて、枠を消していない間だけ）。
  const target = inspectorPageTarget(current)
  const sentTarget = useRef<{ session: number; target: string | null } | null>(null)
  const ready = state !== null && state.page !== null
  useEffect(() => {
    if (!ready) return
    const sent = sentTarget.current
    if (sent && sent.session === sessionId && sent.target === target) return
    sentTarget.current = { session: sessionId, target }
    send({ kind: 'page-target', target })
  }, [ready, sessionId, target, send])

  return {
    openSection: current.openSection, openOnly, toggle, visible: current.visible, setVisible, info: current.info, setInfo,
    dismissed: current.dismissed, dismissHighlight, setViewMode,
  }
}
