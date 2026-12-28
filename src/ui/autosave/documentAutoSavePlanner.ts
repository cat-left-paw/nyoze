/**
 * DOCUMENT-AUTOSAVE1: 元のファイルへの自動保存の係（pure。外とは ports でつなぐ）。
 *
 * 持つもの: 文書（`documentInstanceId`）ごとの時機、書けるかの判定、1 度に 1 つの書き込み、止めた文書の記録。
 * 持たないもの: 保存・離脱・未保存・終了の判定。timer は書く時機のためだけに使う。
 * render の時点の値を持たず、行・今のタブ・エディタの文書・設定・入力の状態は毎回 ports から読む。
 *
 * 書かない場面（設計 §3.2）では書かず、条件が外れた後に書く。入口で知らされない条件（入力欄に残った字が
 * 消えた、など）のために、止められている間は `RECHECK_MS` ごとに条件だけを見直す（本文は読まない）。
 */
import { isMarkdownDifferentFromClean } from '../hooks/dirtyTracking'
import type { DocumentAutoSaveMode } from '../../settings/documentAutoSave'
import { matchesDocumentIdentity, type DocumentIdentity, type SourceModeSession } from '../utils/saveTargetIdentity'

export type DocumentAutoSaveTab = {
  id: string
  documentInstanceId: string
  internalDocId?: string
  dirty?: boolean
  filePath: string | null
  /** 離れたタブの正本（離れた時に確定した本文）。 */
  markdownSnapshot: string
  cleanMarkdownSnapshot: string
}

export type DocumentAutoSaveCause = 'idle' | 'continuous' | 'interval' | 'leave' | 'blur' | 'hidden'
export type DocumentAutoSaveWrite = {
  tabId: string
  documentInstanceId: string
  /** `active`: 今のタブ（本文は書くと決めた時の `peekMarkdown()`）。`background`: 離れたタブ（行の `markdownSnapshot`）。 */
  target: 'active' | 'background'
  /** 改行コードを当てる前の本文。 */
  markdown: string
  /** その文書の最初の自動保存（成功するまで）だけ `'always'`。 */
  backup: 'always' | 'spaced'
  cause: DocumentAutoSaveCause
}
/** `skipped`: 書く直前に条件が外れた（書いていない）。 */
export type DocumentAutoSaveResult = 'ok' | 'conflict' | 'failed' | 'skipped'
export type DocumentAutoSavePauseReason = 'conflict' | 'failed'

export type DocumentAutoSavePorts = {
  now(): number
  schedule(run: () => void, delay: number): () => void
  readTabs(): readonly DocumentAutoSaveTab[]
  readActiveTabId(): string
  readEditor(): DocumentIdentity | null
  readSource(): SourceModeSession | null
  mode(): DocumentAutoSaveMode
  /** 今のタブの本文（全文の同期の後）。書くと決めた時にだけ呼ぶ。 */
  peekMarkdown(): string
  /** 本文・Source Mode の変換中。 */
  isComposing(): boolean
  /** 段落プレーン編集の入力欄が開いている。 */
  paragraphPlainActive(): boolean
  /** 入力面に残った字・確定の途中（barrier の読み取りの口。知らせを出さない）。 */
  inputPayload(): boolean
  /** 手動の保存・名前を付けて保存・閉じる前の保存・タブを閉じる時の保存の途中。 */
  otherSaveInFlight(): boolean
  /** 窓を閉じる・終了の流れの途中。 */
  closing(): boolean
  write(request: DocumentAutoSaveWrite, done: (result: DocumentAutoSaveResult) => void): void
  /** 止めた時に 1 回だけ（D6）。 */
  paused(document: DocumentIdentity, reason: DocumentAutoSavePauseReason): void
}

export const AUTOSAVE_IDLE_MS = 2_000
export const AUTOSAVE_CONTINUOUS_MS = 30_000
export const AUTOSAVE_RECHECK_MS = 2_000
export const AUTOSAVE_SKIP_RETRY_MS = 60_000
export const AUTOSAVE_INTERVAL_MS: Record<Exclude<DocumentAutoSaveMode, 'off' | 'after-change'>, number> = {
  'every-1m': 60_000,
  'every-5m': 300_000,
  'every-10m': 600_000,
}
/** 前回の所要時間の 20 倍（上限 60 秒）を、次の自動の書き込みまで空ける（R2 と同じ）。 */
export const automaticSaveGap = (elapsed: number) => Math.min(60_000, 20 * Math.max(0, elapsed))

type Immediate = 'leave' | 'blur' | 'hidden'
type State = {
  id: string
  /** 最初の未保存の変更（時機の計算のためだけ。未保存かどうかは行の `dirty` と本文で決める）。 */
  since?: number
  lastChange?: number
  force?: Immediate
  cancel?: () => void
  nextWrite: number
  retryAt: number
  recheckAt: number
  backedUp: boolean
}

export function createDocumentAutoSavePlanner(p: DocumentAutoSavePorts) {
  const states = new Map<string, State>()
  const pausedDocuments = new Map<string, DocumentAutoSavePauseReason>()
  // D5: 控えから戻した文書。手動の保存が成功するまで書かない。
  const held = new Set<string>()
  let writing: { rev: number; id: string } | undefined
  let waiters: Array<() => void> = []
  let rev = 0
  let disposed = false

  function mode(): DocumentAutoSaveMode {
    try { return p.mode() } catch { return 'off' }
  }

  function stateOf(id: string): State {
    let s = states.get(id)
    if (!s) {
      s = { id, nextWrite: 0, retryAt: 0, recheckAt: 0, backedUp: false }
      states.set(id, s)
    }
    return s
  }

  function cancel(s: State) {
    s.cancel?.()
    s.cancel = undefined
  }

  function forget(s: State) {
    cancel(s)
    s.since = s.lastChange = s.force = undefined
    s.recheckAt = 0
  }

  function arm(s: State, delay: number) {
    cancel(s)
    s.cancel = p.schedule(() => {
      s.cancel = undefined
      deliver(s)
    }, Math.max(0, Math.ceil(delay)))
  }

  /** 書けない間（一時）。読み取りの例外は「書けない」へ倒す。 */
  function blocked(row: DocumentAutoSaveTab, active: boolean): boolean {
    try {
      if (p.isComposing() || p.paragraphPlainActive() || p.inputPayload() || p.otherSaveInFlight() || p.closing()) return true
      const source = p.readSource()
      // Source Mode の間のその文書（下書きを本文へ適用しない）。持ち主が食い違う間も書かない。
      if (active) return !!source || !matchesDocumentIdentity(p.readEditor(), row)
      return source?.ownerTabId === row.id
    } catch {
      return true
    }
  }

  function due(s: State, current: DocumentAutoSaveMode): number {
    const since = s.since ?? 0
    let base: number
    if (current === 'after-change') {
      base = s.force ? -Infinity : Math.max(Math.min((s.lastChange ?? since) + AUTOSAVE_IDLE_MS, since + AUTOSAVE_CONTINUOUS_MS), s.nextWrite)
    } else if (current === 'off') {
      base = Infinity
    } else {
      base = Math.max(since + AUTOSAVE_INTERVAL_MS[current], s.nextWrite)
    }
    return Math.max(base, s.retryAt, s.recheckAt)
  }

  function pause(s: State, row: DocumentAutoSaveTab, reason: DocumentAutoSavePauseReason) {
    forget(s)
    pausedDocuments.set(s.id, reason)
    try { p.paused({ tabId: row.id, documentInstanceId: s.id }, reason) } catch { /* 知らせの失敗で係を止めない */ }
  }

  function deliver(s: State) {
    if (disposed || writing || s.since === undefined) return
    const current = mode()
    if (current === 'off') return forget(s)
    let row: DocumentAutoSaveTab | undefined
    let activeId: string
    try {
      row = p.readTabs().find(tab => tab.documentInstanceId === s.id)
      activeId = p.readActiveTabId()
    } catch {
      s.recheckAt = p.now() + AUTOSAVE_RECHECK_MS
      return arm(s, AUTOSAVE_RECHECK_MS)
    }
    if (!row) {
      cancel(s)
      states.delete(s.id)
      return
    }
    // 無題・組み込みの文書は書かない（D8）。保存先が付いたら、手動の保存の成功で時機を作り直す。
    if (row.internalDocId || row.filePath === null) return forget(s)
    // 止めた文書（D6）・控えから戻した文書（D5）は、手動の保存の成功まで予約もしない。
    if (pausedDocuments.has(s.id) || held.has(s.id)) return cancel(s)
    if (row.dirty !== true) return forget(s)
    const now = p.now()
    const at = due(s, current)
    if (now < at) return arm(s, at - now)
    const active = row.id === activeId
    if (blocked(row, active)) {
      s.recheckAt = now + AUTOSAVE_RECHECK_MS
      return arm(s, AUTOSAVE_RECHECK_MS)
    }
    const cause: DocumentAutoSaveCause = current !== 'after-change' ? 'interval'
      : s.force ?? (now >= s.since + AUTOSAVE_CONTINUOUS_MS ? 'continuous' : 'idle')
    let markdown: string
    try {
      // 書くと決めた時の本文。今のタブは peek、離れたタブは離れた時に確定した snapshot。
      markdown = active ? p.peekMarkdown() : row.markdownSnapshot
    } catch {
      return pause(s, row, 'failed')
    }
    // 軽い同期の `dirty` は「未保存あり」の側へ倒れている。本文が保存時と同じなら書かない。
    if (!isMarkdownDifferentFromClean(row.cleanMarkdownSnapshot, markdown)) return forget(s)
    send(s, row, active, markdown, cause, now)
  }

  function send(s: State, row: DocumentAutoSaveTab, active: boolean, markdown: string, cause: DocumentAutoSaveCause, started: number) {
    const before = { since: s.since, lastChange: s.lastChange }
    forget(s)
    const mine = ++rev
    writing = { rev: mine, id: s.id }
    const done = (result: DocumentAutoSaveResult) => {
      if (writing?.rev !== mine) return
      writing = undefined
      if (!disposed) {
        const now = p.now()
        if (result === 'ok') {
          s.backedUp = true
          s.nextWrite = now + automaticSaveGap(now - started)
          // 完了の処理が入った（行の clean が書いた本文になった）のに、まだ未保存: 書いている間に、
          // 係が数えていない形で本文が変わった。ここから時機を数える。clean が違う間は数えない
          // （完了が入らなかった書き込みを、同じ本文で繰り返さない）。
          const row = dirtyRow(tab => tab.documentInstanceId === s.id)
          if (row && row.cleanMarkdownSnapshot === markdown && mode() !== 'off') adopt(row, now)
        } else if (result === 'skipped') {
          // 書いていない。まだ未保存なら、間を空けてもう一度見る（書いている間の変更の時機は残す）。
          s.retryAt = now + AUTOSAVE_SKIP_RETRY_MS
          s.lastChange ??= before.lastChange
          s.since = before.since
        } else {
          // 外で変更された・書けなかった（知らない値も同じ側へ倒す）: 手動の保存の成功まで止める。
          pause(s, row, result === 'conflict' ? 'conflict' : 'failed')
        }
      }
      const resolve = waiters
      waiters = []
      for (const run of resolve) run()
      if (!disposed) deliverAll()
    }
    try {
      p.write({
        tabId: row.id, documentInstanceId: s.id, target: active ? 'active' : 'background',
        markdown, backup: s.backedUp ? 'spaced' : 'always', cause,
      }, done)
    } catch { done('failed') }
  }

  function deliverAll(wake = false) {
    for (const s of [...states.values()]) {
      if (wake) s.recheckAt = 0
      cancel(s)
      deliver(s)
    }
  }

  function dirtyRow(find: (tab: DocumentAutoSaveTab) => boolean): DocumentAutoSaveTab | undefined {
    try {
      const row = p.readTabs().find(find)
      return row && row.dirty === true && !row.internalDocId && row.filePath !== null ? row : undefined
    } catch { return undefined }
  }

  /**
   * 行の `dirty` が立っているのに、係がまだ時機を数えていない文書（`changed` を通らない変更: Source Mode の適用、
   * 段落プレーン編集の確定、設定を入れた時にすでに未保存、など）を、ここから数える。
   * いま書いている本文より後の変更が無い文書は数えない（行の `dirty` は書き終わるまで立ったまま。
   * ここで数えると、書き終わった後の変更が、前の時機や「すぐ書く」を引き継いでしまう）。
   */
  function adopt(row: DocumentAutoSaveTab, now: number): State | undefined {
    const s = stateOf(row.documentInstanceId)
    if (s.since !== undefined) return s
    if (writing?.id === s.id) return
    s.since = s.lastChange = now
    return s
  }

  function adoptAll() {
    if (mode() === 'off') return
    let rows: readonly DocumentAutoSaveTab[] = []
    try { rows = p.readTabs() } catch { /* 行が読めない間は、次のきっかけを待つ */ }
    const now = p.now()
    for (const row of rows) {
      if (row.dirty === true && !row.internalDocId && row.filePath !== null) adopt(row, now)
    }
  }

  function wake() {
    if (disposed) return
    adoptAll()
    deliverAll(true)
  }

  function immediate(row: DocumentAutoSaveTab | undefined, cause: Immediate): State | undefined {
    if (disposed || !row || mode() !== 'after-change') return
    const s = adopt(row, p.now())
    if (!s) return
    s.force = cause
    s.recheckAt = 0
    return s
  }

  function activeImmediate(cause: 'blur' | 'hidden') {
    let activeId: string
    try { activeId = p.readActiveTabId() } catch { return }
    const s = immediate(dirtyRow(tab => tab.id === activeId), cause)
    if (!s) return
    cancel(s)
    deliver(s)
  }

  return {
    /** 今のタブの本文が変わった（打鍵ごと。軽い処理だけ）。 */
    changed() {
      if (disposed) return
      const current = mode()
      if (current === 'off') return
      let row: DocumentAutoSaveTab | undefined
      try {
        const activeId = p.readActiveTabId()
        row = p.readTabs().find(tab => tab.id === activeId)
      } catch { return }
      // 無題・組み込みの文書は予約もしない（保存先が付いたら、手動の保存の成功で時機を作る）。
      if (!row || row.internalDocId || row.filePath === null) return
      const s = stateOf(row.documentInstanceId)
      const now = p.now()
      s.lastChange = now
      if (s.since === undefined) {
        s.since = now
        // ここでは行の `dirty` を見ない（軽い同期との順に頼らない）。未保存かどうかは時機が来た時に読む。
        if (!writing) arm(s, due(s, current) - now)
      }
    },
    /** 「変更のあと」: タブを離れた（行の `markdownSnapshot` が確定した後に呼ぶ）。離れた後の次の時機に書く。 */
    leaving(expected: DocumentIdentity) {
      const row = dirtyRow(tab => tab.documentInstanceId === expected.documentInstanceId)
      if (!row || row.id !== expected.tabId) return
      const s = immediate(row, 'leave')
      // 離れる処理の途中で本文を読まない。今のタブでなくなった後に、行の snapshot を書く。
      if (s && !writing) arm(s, 0)
    },
    /** 「変更のあと」: 窓が後ろへ回った・隠れた（今のタブ）。 */
    blurred: () => activeImmediate('blur'),
    hidden: () => activeImmediate('hidden'),
    /**
     * 書けない条件が外れた（変換の終わり、段落プレーン編集・Source Mode を出た、ほかの保存の終わり、
     * 閉じる流れの取り消し、エディタの準備）。条件を見直し、`changed` を通らずに未保存になった行を
     * 数え始めるだけで、書いてよいとは決めない。
     */
    conditionsChanged: wake,
    compositionEnded: wake,
    paragraphPlainExited: wake,
    sourceExited: wake,
    /** 控えから戻した行（D5）。手動の保存が成功するまで書かない。 */
    restoredRow(expected: DocumentIdentity) {
      if (disposed) return
      held.add(expected.documentInstanceId)
      const s = states.get(expected.documentInstanceId)
      if (s) cancel(s)
    },
    /**
     * 手動の保存（確認の画面を通る保存）が成功した。止めた文書（D6）と控えから戻した文書（D5）を再開する。
     * 保存の後も未保存（保存の間に打った）なら、ここから時機を数え直す。
     */
    manualSaveSucceeded(expected: DocumentIdentity) {
      if (disposed) return
      const id = expected.documentInstanceId
      pausedDocuments.delete(id)
      held.delete(id)
      const row = dirtyRow(tab => tab.documentInstanceId === id)
      const s = row && mode() !== 'off' ? stateOf(id) : states.get(id)
      if (s) {
        forget(s)
        s.retryAt = 0
        if (row && mode() !== 'off') s.since = s.lastChange = p.now()
      }
      wake()
    },
    /** 設定が変わった。「しない」なら予約をすべて取り消す（書き込みの途中のものは終わらせる）。 */
    settingChanged() {
      if (disposed) return
      const current = mode()
      if (current === 'off') {
        for (const s of states.values()) forget(s)
        return
      }
      for (const s of states.values()) if (current !== 'after-change') s.force = undefined
      wake()
    },
    /** 進行中の自動保存の終わりを待つ（無ければすぐ）。手動の保存は、これを待ってから stat と本文を読む。 */
    settled(): Promise<void> {
      return writing ? new Promise<void>(resolve => { waiters.push(resolve) }) : Promise.resolve()
    },
    isWriting: () => writing !== undefined,
    pausedReason: (documentInstanceId: string): DocumentAutoSavePauseReason | null => pausedDocuments.get(documentInstanceId) ?? null,
    dispose() {
      disposed = true
      for (const s of states.values()) cancel(s)
      states.clear()
    },
  }
}

export type DocumentAutoSavePlanner = ReturnType<typeof createDocumentAutoSavePlanner>
