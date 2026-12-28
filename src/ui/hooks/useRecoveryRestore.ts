import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RecoveryListItem, RecoveryOpened } from '../recovery/recoveryRestore'
import { checkBeforeRecoveryOpen, holdsOnlyUncommittedText } from '../recovery/recoveryRestoreTab'
import type { DocumentIdentity } from '../utils/saveTargetIdentity'
import type { useAppUiState } from './useAppUiState'
import type { RecoveryPlanner } from './useRecoverySnapshots'
import { MAX_OPEN_TABS, type RecoveredTabResult } from './useTabManager'

/**
 * RECOVERY-RESTORE1 (R3): 起動した時（編集の窓を読み込んだ時）に、前に残った控えの一覧を main に頼み、
 * 復元の画面の状態を持つ。
 *
 * - 分類・消す・移す・許可は main の判断。ここでは main が返した状態と結果を使うだけにする。
 * - main へ渡すのは、main がその一覧のために作った `id` と、新しい文書の `documentInstanceId` だけ。
 * - 一覧を頼むのは、読み込みごとに 1 回（もう一度頼むと、main は前の `id` を使えなくする）。
 * - 一覧・開く・ごみ箱の成否で、保存・離脱・未保存の判定を変えない。
 */
export type RecoveryRowNotice = 'tab-limit' | 'same-file-dirty' | 'open-failed' | 'trash-failed'
export type RecoveryRestoreRow = RecoveryListItem & { notice: RecoveryRowNotice | null }
export type RecoveryRestoreView = { rows: RecoveryRestoreRow[]; busy: boolean }

type Ui = ReturnType<typeof useAppUiState>
type Options = {
  ui: Pick<Ui, 'readTabs' | 'readActiveTabId' | 'tabs' | 'activeTabId'>
  planner: Pick<RecoveryPlanner, 'adopting' | 'adopted'>
  /** `useEditorSession` の `status.hydrated`。前回のタブを戻し終えてから一覧を頼む。 */
  hydrated: boolean
  openRecoveredInTab(opened: RecoveryOpened, onInstalled: (identity: DocumentIdentity) => void): Promise<RecoveredTabResult>
}

export function useRecoveryRestore({ ui, planner, hydrated, openRecoveredInTab }: Options) {
  const [view, setView] = useState<RecoveryRestoreView | null>(null)
  const viewRef = useRef(view)
  const busyRef = useRef(false)
  const requested = useRef(false)
  const runtime = useRef({ ui, planner, openRecoveredInTab })
  runtime.current = { ui, planner, openRecoveredInTab }

  const publish = useCallback((next: RecoveryRestoreView | null) => {
    viewRef.current = next && next.rows.length > 0 ? next : null
    setView(viewRef.current)
  }, [])
  const patchRows = useCallback((change: (rows: RecoveryRestoreRow[]) => RecoveryRestoreRow[]) => {
    const current = viewRef.current
    if (current) publish({ rows: change(current.rows), busy: busyRef.current })
  }, [publish])
  const setNotice = useCallback((id: string, notice: RecoveryRowNotice | null) => {
    patchRows(rows => rows.map(row => row.id === id ? { ...row, notice } : row))
  }, [patchRows])
  const removeRow = useCallback((id: string) => patchRows(rows => rows.filter(row => row.id !== id)), [patchRows])

  // The tab manager reads the active tab of the last render. Between two opens, wait for the render
  // that published the tab just installed. Resolved by an effect, never by a timer.
  const waiters = useRef<(() => void)[]>([])
  const rendered = useCallback(() => {
    const { ui } = runtime.current
    return ui.activeTabId === ui.readActiveTabId() && ui.tabs === ui.readTabs()
  }, [])
  useEffect(() => {
    if (waiters.current.length === 0 || !rendered()) return
    for (const resolve of waiters.current.splice(0)) resolve()
  })
  const untilRendered = useCallback(
    () => rendered() ? Promise.resolve() : new Promise<void>(resolve => { waiters.current.push(resolve) }),
    [rendered],
  )

  useEffect(() => {
    // StrictMode replays effects without ending this load. Ask once per load.
    if (!hydrated || requested.current) return
    requested.current = true
    const bridge = window.nyozeBridge?.recovery
    if (!bridge?.list) return
    performance.mark('nyoze-recovery-list-requested')
    void bridge.list().then(result => {
      if (result.ok) publish({ rows: result.items.map(item => ({ ...item, notice: null })), busy: false })
    }, () => undefined)
  }, [hydrated, publish])

  const run = useCallback(async (task: () => Promise<void>) => {
    if (busyRef.current || !viewRef.current) return
    busyRef.current = true
    publish({ rows: viewRef.current.rows, busy: true })
    try { await task() }
    finally {
      busyRef.current = false
      if (viewRef.current) publish({ rows: viewRef.current.rows, busy: false })
    }
  }, [publish])

  /** 1 行を開く。開けたら真（行は消える）。開けなければ、行を残して知らせを付ける。 */
  const openRow = useCallback(async (id: string): Promise<boolean> => {
    const bridge = window.nyozeBridge?.recovery
    const row = viewRef.current?.rows.find(item => item.id === id)
    if (!bridge || !row || row.state === 'unreadable') return false
    await untilRendered()
    // The path is unknown until main answers. Only the tab count can be checked before asking.
    const before = checkBeforeRecoveryOpen({
      tabCount: runtime.current.ui.readTabs().length, maxTabs: MAX_OPEN_TABS, busy: false,
    })
    if (before === 'tab-limit') {
      setNotice(id, 'tab-limit')
      return false
    }
    const opened = await bridge.open({ id }).catch(() => null)
    if (!opened?.ok) {
      setNotice(id, 'open-failed')
      return false
    }
    await untilRendered()
    const { planner, openRecoveredInTab } = runtime.current
    const result = await openRecoveredInTab(opened, identity => {
      if (holdsOnlyUncommittedText(row, opened)) return
      // Same synchronous turn as the install: no timer, no render in between. The planner must know
      // before any reply, and the tab stays whatever main answers.
      planner.adopting(identity)
      const settle = (moved: boolean) => planner.adopted(identity, moved)
      void bridge.adopt({ id, documentInstanceId: identity.documentInstanceId })
        .then(answer => settle(answer.ok && answer.skipped !== true), () => settle(false))
    })
    if (result.status !== 'opened') {
      setNotice(id, result.status === 'cancelled' ? 'open-failed' : result.status)
      return false
    }
    removeRow(id)
    return true
  }, [removeRow, setNotice, untilRendered])

  const actions = useMemo(() => ({
    open: (id: string) => run(async () => { await openRow(id) }),
    /** 1 つずつ順に開く。途中で開けない行は、知らせを付けて残し、次へ進む。 */
    openAll: () => run(async () => {
      for (const row of [...(viewRef.current?.rows ?? [])]) {
        if (row.state !== 'unreadable') await openRow(row.id)
      }
    }),
    trash: (id: string) => run(async () => {
      const answer = await window.nyozeBridge?.recovery?.trash({ id }).catch(() => null)
      if (answer?.ok) removeRow(id)
      else setNotice(id, 'trash-failed')
    }),
    openFolder: () => { void window.nyozeBridge?.recovery?.openFolder().catch(() => undefined) },
    /** 何もしない。残った控えは、次の読み込みでまた出る。 */
    later: () => { if (!busyRef.current) publish(null) },
  }), [openRow, publish, removeRow, run, setNotice])

  return { view, actions }
}

export type RecoveryRestoreState = ReturnType<typeof useRecoveryRestore>
