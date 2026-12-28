import { isMarkdownDifferentFromClean } from '../hooks/dirtyTracking'
import { matchesDocumentIdentity, type DocumentIdentity, type SourceModeSession } from '../utils/saveTargetIdentity'
import { omittedEdit, limitText, type OmittedEdit, type RecoveryClear, type RecoveryError, type RecoveryResult, type RecoveryWrite } from './recoverySnapshot'

export type RecoveryTab = {
  id: string
  documentInstanceId: string
  internalDocId?: string
  dirty?: boolean
  markdownSnapshot: string
  cleanMarkdownSnapshot: string
  filePath: string | null
  title: string
  eol: RecoveryWrite['eol']
  savedStat: RecoveryWrite['baseStat']
}

type Done = (result: RecoveryResult) => void
export type RecoveryPorts = {
  now(): number
  schedule(run: () => void, delay: number): () => void
  readTabs(): readonly RecoveryTab[]
  readActiveTabId(): string
  readEditor(): DocumentIdentity | null
  readSource(): SourceModeSession | null
  readDraft(): string | null
  // Stable for the same serialized document (including frontmatter and options).
  version(): object | number
  peekMarkdown(): string
  isComposing(): boolean
  enabled(): boolean
  paragraphPlainPending(): string | null
  retainedText(): string | null
  write(request: RecoveryWrite, done: Done): void
  clear(request: RecoveryClear, done: Done): void
  notice(code: RecoveryError): void
}

type Cause = RecoveryWrite['cause']
type Immediate = Exclude<Cause, 'idle' | 'continuous' | 'save'>
type Target = { row: RecoveryTab; active: boolean; draft: boolean }
type Candidate = { markdown: string; version?: object | number; readMs: number }
type State = {
  id: string
  tabId: string
  rev: number
  lastClear: number
  writing?: number
  written?: string
  /** The omitted edits written with `written`, and the ones last observed (`omissionsKey`). */
  writtenOmissions?: string
  omissions?: string
  known?: Candidate
  since?: number
  idleAt?: number
  force?: Immediate
  /** Omitted edits changed. The body may never have been read, so the idle delivery may read it once. */
  uncommitted?: true
  cancel?: () => void
  nextWrite: number
  retryAt: number
  mayExist: boolean
}

const IDLE = 2_000, CONTINUOUS = 15_000, MIN_RETRY = 60_000
const automaticGap = (elapsed: number) => Math.min(60_000, 20 * elapsed)

/** The only asynchronous work here is timing and delivery. Neither grants leave or save permission. */
export function createRecoverySnapshotPlanner(p: RecoveryPorts) {
  const states = new Map<string, State>()
  // RECOVERY-RESTORE1: documents whose restored pair is being moved under their key. The value is the
  // clear that was decided while the pair was not known to exist yet (null: none).
  const adopting = new Map<string, RecoveryClear['cause'] | null>()
  let failed = false
  let disposed = false

  function report(code: RecoveryError) {
    if (failed || disposed) return
    failed = true
    p.notice(code)
  }

  // Never derive ownership from a render-time row, even for an already serialized body.
  function resolve(id?: string): Target | undefined {
    if (disposed) return
    const activeId = p.readActiveTabId()
    const row = p.readTabs().find(tab => id === undefined ? tab.id === activeId : tab.documentInstanceId === id)
    if (!row || row.internalDocId) return
    const active = row.id === activeId
    const source = p.readSource()
    if (active && !matchesDocumentIdentity(p.readEditor(), row)) return
    if (source && (source.ownerTabId === row.id) !== active) return
    return { row, active, draft: active && !!source }
  }

  function stateOf(id: string, tabId: string): State {
    let s = states.get(id)
    if (!s) {
      s = { id, tabId, rev: 0, lastClear: 0, nextWrite: 0, retryAt: 0, mayExist: false }
      states.set(id, s)
    }
    return s
  }
  const state = (row: RecoveryTab) => stateOf(row.documentInstanceId, row.id)

  function stop(s: State) {
    s.cancel?.()
    s.cancel = undefined
    s.since = s.idleAt = s.force = s.uncommitted = undefined
  }

  function clear(s: State, cause: RecoveryClear['cause']) {
    stop(s)
    s.known = s.written = undefined
    s.nextWrite = 0
    if (!s.mayExist) {
      // The adopted pair may land after this decision. Remember it for `adopted`.
      if (adopting.has(s.id)) adopting.set(s.id, cause)
      return
    }
    s.mayExist = false
    const rev = ++s.rev
    s.lastClear = rev
    const done: Done = result => {
      if (disposed || s.rev !== rev || result.ok) return
      s.mayExist = true
      report(result.code)
    }
    try { p.clear({ documentInstanceId: s.id, rev, cause }, done) }
    catch { done({ ok: false, code: 'clear-failed' }) }
  }

  function schedule(s: State) {
    s.cancel?.()
    s.cancel = undefined
    if (disposed || s.since === undefined || s.writing !== undefined || !p.enabled()) return
    const normal = Math.min(s.idleAt ?? Infinity, s.since + CONTINUOUS)
    const due = Math.max(s.retryAt, s.force ? 0 : Math.max(normal, s.nextWrite))
    const delay = due - p.now()
    if (delay <= 0) return deliver(s)
    s.cancel = p.schedule(() => {
      s.cancel = undefined
      deliver(s)
    }, Math.ceil(delay))
  }

  function omissions(active: boolean) {
    const result: OmittedEdit[] = []
    if (active) {
      const plain = p.paragraphPlainPending()
      const retained = p.retainedText()
      if (plain !== null) result.push(omittedEdit('paragraph-plain', plain))
      if (retained !== null) result.push(omittedEdit('input-surface-retained', retained))
    }
    return result
  }
  const omissionsKey = (edits: readonly OmittedEdit[]) => edits.map(edit => `${edit.kind}\0${edit.text}`).join('\0')

  function send(s: State, target: Target, candidate: Candidate, cause: Cause) {
    const { row, draft, active } = target
    const { markdown, readMs } = candidate
    const notIncluded = omissions(active)
    const key = s.omissions = omissionsKey(notIncluded)
    stop(s)
    const rev = ++s.rev
    s.writing = rev
    s.mayExist = true
    // This write supersedes a clear decided before it. Main replaces the pair, or skips the adoption.
    if (adopting.has(s.id)) adopting.set(s.id, null)
    const started = p.now()
    const done: Done = result => {
      if (disposed || s.writing !== rev) return
      s.writing = undefined
      if (rev > s.lastClear) {
        if (result.ok) {
          failed = false
          s.written = markdown
          s.writtenOmissions = key
          s.nextWrite = p.now() + automaticGap(p.now() - started + readMs)
        } else {
          s.written = undefined
          s.retryAt = p.now() + MIN_RETRY
          s.since ??= p.now()
          report(result.code)
        }
      }
      schedule(s)
    }
    try {
      p.write({
        documentInstanceId: s.id, rev, cause, markdown,
        kind: row.filePath === null ? 'untitled' : 'file', filePath: row.filePath,
        title: limitText(row.title, 255), eol: row.eol, baseStat: row.savedStat,
        source: draft ? 'source-mode' : 'document', notIncluded,
      }, done)
    } catch { done({ ok: false, code: 'write-failed' }) }
  }

  function read(target: Target, s: State, supplied?: string, allowPeek = false): Candidate | undefined {
    const { row, active, draft } = target
    if (!active) return { markdown: row.markdownSnapshot, readMs: 0 }
    if (draft) {
      const start = p.now()
      const markdown = p.readDraft()
      return markdown === null ? undefined : { markdown, readMs: p.now() - start }
    }
    const version = p.version()
    if (supplied !== undefined) return { markdown: supplied, version, readMs: 0 }
    if (s.known?.version === version) return s.known
    if (!allowPeek) return
    const start = p.now()
    const markdown = p.peekMarkdown()
    return { markdown, version, readMs: p.now() - start }
  }

  function needed(s: State, target: Target, candidate: Candidate) {
    s.known = candidate
    const uncommitted = omissionsKey(omissions(target.active))
    // Text that never reached the body is unsaved even when the body itself equals the file.
    if (!uncommitted && !isMarkdownDifferentFromClean(target.row.cleanMarkdownSnapshot, candidate.markdown)) {
      clear(s, 'clean')
      return false
    }
    // A pending write can replace the last successful body, even after Undo.
    if (!p.enabled() || (s.writing === undefined && s.written === candidate.markdown && s.writtenOmissions === uncommitted)) {
      stop(s)
      return false
    }
    return true
  }

  function deliver(s: State) {
    if (s.since === undefined || s.writing !== undefined || !p.enabled()) return
    const target = resolve(s.id)
    if (!target || (target.active && p.isComposing())) return
    const continuous = p.now() >= s.since + CONTINUOUS
    try {
      const candidate = read(target, s, undefined, continuous || !!s.force || !!s.uncommitted)
      if (!candidate) {
        // Never send a stale idle candidate if typing resumed. Wait for full sync or the 15s limit.
        s.idleAt = undefined
        if (!continuous && !s.force) schedule(s)
        return
      }
      if (needed(s, target, candidate)) send(s, target, candidate, s.force ?? (continuous ? 'continuous' : 'idle'))
    } catch {
      s.retryAt = p.now() + MIN_RETRY
      report('read-failed')
      schedule(s)
    }
  }

  function observe(target: Target, supplied?: string, force?: Immediate, readMs = 0) {
    const s = state(target.row)
    if (target.active && p.isComposing()) {
      s.since ??= p.now()
      s.force = force ?? s.force
      return
    }
    let candidate: Candidate | undefined
    try {
      // Closing a draft may reveal a clean editor even while new writes are
      // disabled. At immediate boundaries we may still need to prove a clear.
      // A write in flight must not delay this decision either.
      const checkClear = s.mayExist && !!(force ?? s.force)
      candidate = read(target, s, supplied, checkClear)
      if (candidate && supplied !== undefined && !target.draft) candidate.readMs = readMs
    } catch {
      s.retryAt = p.now() + MIN_RETRY
      s.since ??= p.now()
      report('read-failed')
      schedule(s)
      return
    }
    if (candidate && !needed(s, target, candidate)) return
    if (!p.enabled()) return
    s.since ??= p.now()
    s.idleAt = candidate || s.uncommitted ? p.now() + IDLE : undefined
    s.force = force ?? s.force
    schedule(s)
  }

  function active(force?: Immediate, markdown?: string, readMs = 0) {
    const target = resolve()
    if (target) observe(target, markdown, force, readMs)
  }

  // The save and leave paths already publish the current body synchronously to the live row.
  function published(expected: DocumentIdentity, cause: 'save' | 'leave') {
    const target = resolve(expected.documentInstanceId)
    if (!target || !matchesDocumentIdentity(expected, target.row)) return
    observe(target, target.row.markdownSnapshot, cause === 'leave' ? cause : undefined)
  }

  return {
    fullSync(markdown: string, renderRow?: RecoveryTab, readMs = 0) {
      void renderRow
      active(undefined, markdown, readMs)
    },
    changed() {
      const target = resolve()
      if (!target || !p.enabled()) return
      const s = state(target.row)
      if (s.since === undefined) {
        s.since = p.now()
        schedule(s)
      }
    },
    /**
     * The text that is not in the body changed: the Paragraph Plain field, or the text the input surface
     * retains. Called on every keystroke there, so it never serializes the document. Equal text returns early.
     */
    uncommittedChanged() {
      const target = resolve()
      if (!target) return
      const key = omissionsKey(omissions(target.active))
      if (key === (states.get(target.row.documentInstanceId)?.omissions ?? '')) return
      const s = state(target.row)
      s.omissions = key
      s.uncommitted = true
      observe(target)
    },
    saved: (expected: DocumentIdentity) => published(expected, 'save'),
    leaving: (expected: DocumentIdentity) => published(expected, 'leave'),
    discarded(expected: DocumentIdentity) {
      if (disposed || p.readTabs().some(row => row.documentInstanceId === expected.documentInstanceId)) return
      const s = states.get(expected.documentInstanceId)
      if (s?.tabId === expected.tabId) clear(s, 'discard')
    },
    /**
     * RECOVERY-RESTORE1: a restored tab was installed and main was asked to move the older pair under
     * this document's key. Call synchronously with the request, before any reply.
     */
    adopting(expected: DocumentIdentity) {
      if (disposed) return
      adopting.set(expected.documentInstanceId, null)
      // Fix the owner now: the row may already be gone when the reply arrives.
      stateOf(expected.documentInstanceId, expected.tabId)
    },
    /**
     * The reply to that request. `moved`: main put the pair under this key (not skipped, not failed).
     * From here on a pair exists that this planner never wrote, so "saved" and "discard" must send
     * a clear. One decided while the reply was on its way is sent now. No write is started here.
     */
    adopted(expected: DocumentIdentity, moved: boolean) {
      const pending = adopting.get(expected.documentInstanceId)
      adopting.delete(expected.documentInstanceId)
      const s = states.get(expected.documentInstanceId)
      if (disposed || !moved || !s || s.tabId !== expected.tabId) return
      s.mayExist = true
      if (pending) clear(s, pending)
    },
    blurred: () => active('blur'),
    hidden: () => active('hidden'),
    openingSettings: () => active('settings'),
    startingOutput: (kind: 'export' | 'viewer' | 'preview') => active(kind),
    sourceEntered: () => active('source-enter'),
    draftChanged: () => { if (p.readSource()) active() },
    sourceExited: () => active('source-exit'),
    compositionEnded() {
      const target = resolve()
      if (target && states.get(target.row.documentInstanceId)?.since !== undefined) observe(target)
    },
    editorReady() {
      // A vanished row is not permission to remove the disk copy. Release the
      // potentially large in-memory strings, retaining revisions for late replies.
      const rows = p.readTabs()
      for (const [id, s] of states) {
        if (!rows.some(row => row.documentInstanceId === id)) {
          stop(s)
          s.known = s.written = undefined
        }
      }
      const target = resolve()
      if (target && states.get(target.row.documentInstanceId)?.since !== undefined) observe(target)
    },
    settingChanged() {
      if (!p.enabled()) {
        for (const s of states.values()) stop(s)
        return
      }
      for (const row of p.readTabs()) {
        const target = resolve(row.documentInstanceId)
        // The light-sync dirty hint can avoid a watchdog for an untouched tab.
        // Never clear a snapshot on the strength of that hint.
        if (target && (target.draft || row.dirty !== false || omissions(target.active).length > 0 || states.get(row.documentInstanceId)?.mayExist)) observe(target)
      }
    },
    dispose() {
      disposed = true
      for (const s of states.values()) stop(s)
      states.clear()
      adopting.clear()
    },
  }
}
