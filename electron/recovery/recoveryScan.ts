/**
 * RECOVERY-RESTORE1 (R3): 前に残った控えを一覧にする・開く時に読み直す。
 *
 * 判断（どれを消す・どう分類する）は純粋な関数（`parseRecoveryInfo`・`resolveFileState`・`decidePair`・
 * `toOpened`）に置き、ファイルの操作は差し込める口（`RecoveryScanIo`）を通す。
 * 消すのは、(a) 元のファイルの今の中身が控えの本文と同じ組、(c) `.json` だけの組・作りかけの一時ファイル・
 * 空のフォルダーだけ。symbolic link はたどらず、知らない名前には触らない。
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { MAX_CONTENT_LENGTH, validatePathArg } from '../ipcSecurity'
import { RUN_ID_PATTERN } from '../diagnostics/diagnosticsFs'
import { splitLeadingFrontmatter } from '../../src/editor-core/io/frontmatter'
import { detectEol } from '../../src/editor-core/io/eolHelper'
import { limitText, omittedEdit, type OmittedEdit } from '../../src/ui/recovery/recoverySnapshot'
import type { RecoveryItemState, RecoveryOpened } from '../../src/ui/recovery/recoveryRestore'
import type { SavedFileStatValue } from '../../src/ui/utils/externalEditConflict'

/** `<userData>` の下の、控えのフォルダの名前。 */
export const RECOVERY_DIR_NAME = 'recovery'
const FOLDER_PATTERN = new RegExp(RUN_ID_PATTERN.source.replace(/\$$/, '') + '-[1-9]\\d{0,14}$')
const PAIR_PATTERN = /^([0-9a-f]{16})\.(md|json)$/
const TEMP_PATTERN = /^\.~nyoze-.*\.tmp$/
/** `.json` は題名（255）と含まれていない字（10 万 × 2）だけなので、これを超えるものは情報として読まない。 */
const MAX_INFO_BYTES = 4 * 1024 * 1024
const BYTE_SLICE = 2 * 1024 * 1024
const TEXT_SLICE = 1 << 20

/** `<runId>-<読み込みの番号>` の形か。 */
export function isRecoveryFolderName(name: string): boolean {
  return FOLDER_PATTERN.test(name)
}

/** `<鍵>.md`・`<鍵>.json` の形なら、鍵と種類。違えば null。 */
export function parseRecoveryPairFileName(name: string): { key: string; kind: 'md' | 'json' } | null {
  const match = PAIR_PATTERN.exec(name)
  return match ? { key: match[1], kind: match[2] as 'md' | 'json' } : null
}

// ---- 純粋な判断 ----

export type RecoveryInfo = {
  kind: 'file' | 'untitled'
  /** 絶対パスだけ。確かめられなかった（`pathVerified` が真でない）ものは null。 */
  filePath: string | null
  title: string
  eol: 'lf' | 'crlf'
  baseStat: SavedFileStatValue | null
  notIncluded: OmittedEdit[]
  savedAt: string
}

function plain(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** 情報（`.json`）を読む。JSON でない・`formatVersion !== 1`・項目の型が違うものは null（情報の分からない控え）。 */
export function parseRecoveryInfo(text: string): RecoveryInfo | null {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return null }
  if (!plain(raw) || raw.formatVersion !== 1) return null
  if (raw.kind !== 'file' && raw.kind !== 'untitled') return null
  if (raw.filePath !== null && typeof raw.filePath !== 'string') return null
  if (typeof raw.pathVerified !== 'boolean' || typeof raw.title !== 'string') return null
  if (raw.eol !== 'lf' && raw.eol !== 'crlf') return null
  if (typeof raw.savedAt !== 'string' || !Number.isFinite(Date.parse(raw.savedAt))) return null

  let baseStat: SavedFileStatValue | null = null
  if (raw.baseStat !== null) {
    const stat = raw.baseStat
    if (!plain(stat) || typeof stat.mtimeMs !== 'number' || !Number.isFinite(stat.mtimeMs)
      || typeof stat.size !== 'number' || !Number.isSafeInteger(stat.size) || stat.size < 0) return null
    baseStat = { mtimeMs: stat.mtimeMs, size: stat.size }
  }
  if (!Array.isArray(raw.notIncluded) || raw.notIncluded.length > 2) return null
  const notIncluded: OmittedEdit[] = []
  for (const edit of raw.notIncluded as unknown[]) {
    if (!plain(edit) || typeof edit.text !== 'string'
      || (edit.kind !== 'paragraph-plain' && edit.kind !== 'input-surface-retained')
      || (edit.truncated !== undefined && edit.truncated !== true)) return null
    notIncluded.push(omittedEdit(edit.kind, edit.text, edit.truncated === true))
  }
  // Never infer the original file from a path the writer could not verify (R2 §5).
  const candidate = raw.kind === 'file' && raw.pathVerified ? validatePathArg(raw.filePath) : null
  return {
    kind: raw.kind,
    filePath: candidate && path.isAbsolute(candidate) ? candidate : null,
    title: limitText(raw.title.replace(/\p{Cc}/gu, ''), 255),
    eol: raw.eol, baseStat, notIncluded,
    savedAt: new Date(Date.parse(raw.savedAt)).toISOString(),
  }
}

/** 一覧と開いたタブに出す名前。空は「名前の分からない控え」。 */
export function recoveryTitle(info: RecoveryInfo | null): string {
  if (!info) return ''
  return info.kind === 'file' && info.filePath ? path.basename(info.filePath) : info.title
}

/** 元のファイルを調べた結果。`readable` は、実パスが普通のファイルで、上限の中で、読む前後の stat が同じ。 */
export type OriginalProbe =
  | { readable: false }
  | { readable: true; stat: SavedFileStatValue; same: boolean }

/** design §3.3: 情報が読めて `kind: "file"` の時の、元のファイルの状態。 */
export function resolveFileState(info: RecoveryInfo, original: OriginalProbe | null): 'unchanged' | 'changed' | 'no-base' | 'missing' {
  if (!info.filePath || !original?.readable) return 'missing'
  // The same text, whatever the stat says (listed only for the text that is not in the body).
  if (original.same) return 'unchanged'
  if (!info.baseStat) return 'no-base'
  return info.baseStat.mtimeMs === original.stat.mtimeMs && info.baseStat.size === original.stat.size ? 'unchanged' : 'changed'
}

export type PairFacts = {
  /** `absent`: `.md` の名前が無い。`unreadable`: あるが読めない・UTF-8 でない・上限を超える・普通のファイルでない。 */
  body: 'absent' | 'unreadable' | 'text'
  /** `.json` が普通のファイルとしてある。 */
  infoFile: boolean
  info: RecoveryInfo | null
  original: OriginalProbe | null
}
export type PairDecision =
  | { action: 'none' }
  | { action: 'remove-info' }
  | { action: 'remove-pair' }
  | { action: 'list'; state: RecoveryItemState }

/** design §3.2・§3.3・§2 の 3: 控え 1 つの扱い。 */
export function decidePair(facts: PairFacts): PairDecision {
  if (facts.body === 'absent') return facts.infoFile ? { action: 'remove-info' } : { action: 'none' }
  if (facts.body === 'unreadable') return { action: 'list', state: 'unreadable' }
  const { info, original } = facts
  if (!info) return { action: 'list', state: 'unknown' }
  if (info.kind === 'untitled') return { action: 'list', state: 'untitled' }
  // (a) Nothing is lost: the original already holds the same text, whatever its stat says. Text left in an
  // input field is nowhere else, so such a pair stays and is shown.
  if (info.filePath && original?.readable && original.same && info.notIncluded.length === 0) return { action: 'remove-pair' }
  return { action: 'list', state: resolveFileState(info, original) }
}

// ---- ファイルの口 ----

type EntryType = 'file' | 'dir' | 'other'
export type RecoveryScanIo = {
  /** symbolic link をたどらない種類を返す。 */
  list(dir: string): Promise<Array<{ name: string; type: EntryType }>>
  /** たどらない。無ければ null。 */
  lstat(file: string): Promise<{ type: EntryType; size: number; mtimeMs: number } | null>
  read(file: string): Promise<Uint8Array>
  realpath(file: string): Promise<string>
  stat(file: string): Promise<{ isFile: boolean; size: number; mtimeMs: number }>
  /** ファイルだけを消す（フォルダーは消さない）。無くても成功。 */
  remove(file: string): Promise<void>
  /** 空の時だけ消す。空でない・無いは成功。 */
  removeEmpty(dir: string): Promise<void>
  /** 大きな本文の処理の合間に、main のほかの処理へ順番を渡す。 */
  pause(): Promise<void>
}

const entryType = (entry: { isFile(): boolean; isDirectory(): boolean }): EntryType =>
  entry.isFile() ? 'file' : entry.isDirectory() ? 'dir' : 'other'

export const recoveryScanFs: RecoveryScanIo = {
  async list(dir) {
    return (await fs.readdir(dir, { withFileTypes: true })).map(entry => ({ name: entry.name, type: entryType(entry) }))
  },
  async lstat(file) {
    try {
      const stat = await fs.lstat(file)
      return { type: entryType(stat), size: stat.size, mtimeMs: stat.mtimeMs }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  },
  read: file => fs.readFile(file),
  realpath: file => fs.realpath(file),
  async stat(file) {
    const stat = await fs.stat(file)
    return { isFile: stat.isFile(), size: stat.size, mtimeMs: stat.mtimeMs }
  },
  remove: file => fs.rm(file, { force: true }),
  async removeEmpty(dir) {
    try { await fs.rmdir(dir) }
    catch (error) {
      if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
    }
  },
  pause: () => new Promise<void>(resolve => { setImmediate(resolve) }),
}

// ---- 大きな本文を、main を長く止めずに扱う ----

type Pause = () => Promise<void>

async function hashBytes(bytes: Uint8Array, pause: Pause): Promise<string> {
  const hash = createHash('sha256')
  for (let i = 0; i < bytes.byteLength; i += BYTE_SLICE) {
    hash.update(bytes.subarray(i, i + BYTE_SLICE))
    if (i + BYTE_SLICE < bytes.byteLength) await pause()
  }
  return hash.digest('hex')
}

/** UTF-8 として正しくなければ null。`keepBom` が偽なら、アプリのファイルの読み方と同じく先頭の BOM を除く。 */
async function decodeUtf8(bytes: Uint8Array, keepBom: boolean, pause: Pause): Promise<string | null> {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: keepBom })
  const parts: string[] = []
  try {
    for (let i = 0; i < bytes.byteLength; i += BYTE_SLICE) {
      parts.push(decoder.decode(bytes.subarray(i, i + BYTE_SLICE), { stream: true }))
      if (i + BYTE_SLICE < bytes.byteLength) await pause()
    }
    parts.push(decoder.decode())
  } catch { return null }
  return parts.length === 2 ? parts[0] + parts[1] : parts.join('')
}

/**
 * `countBodyCharacters`（`src/ui/utils/countBodyCharacters.ts`）と同じ数を、区切りながら数える。
 * 規則は同じ（frontmatter を除く、コードポイントで数える、CRLF は 1 字）。`tests/recovery-restore1-scan.test.ts` が一致を固定する。
 */
export async function countBodyCharactersInSlices(markdown: string, pause: Pause, slice = TEXT_SLICE): Promise<number> {
  const { body } = splitLeadingFrontmatter(markdown)
  let count = 0
  let previous = 0
  for (let i = 0; i < body.length;) {
    const end = Math.min(body.length, i + slice)
    for (; i < end; i++) {
      const unit = body.charCodeAt(i)
      const closesPair = unit >= 0xdc00 && unit <= 0xdfff && previous >= 0xd800 && previous <= 0xdbff
      if (!closesPair && !(unit === 10 && previous === 13)) count++
      // A low surrogate that closed a pair cannot be mistaken for a high one, so `previous` stays exact.
      previous = unit
    }
    if (i < body.length) await pause()
  }
  return count
}

/** `disk` の改行を LF にそろえたもの（`\r\n?` → `\n`）が `markdown` と同じか。 */
export async function sameAfterLfNormalization(disk: string, markdown: string, pause: Pause, slice = TEXT_SLICE): Promise<boolean> {
  if (!disk.includes('\r')) return disk === markdown
  let j = 0
  for (let i = 0; i < disk.length;) {
    const end = Math.min(disk.length, i + slice)
    for (; i < end; i++) {
      let unit = disk.charCodeAt(i)
      if (unit === 13) {
        unit = 10
        if (disk.charCodeAt(i + 1) === 10) i++
      }
      if (markdown.charCodeAt(j++) !== unit) return false
    }
    if (i < disk.length) await pause()
  }
  return j === markdown.length
}

// ---- 読む ----

type Body =
  | { kind: 'unreadable'; mtimeMs: number | null }
  | { kind: 'text'; markdown: string; sha256: string; mtimeMs: number }

async function readBody(io: RecoveryScanIo, file: string, maxBytes: number): Promise<Body> {
  let mtimeMs: number | null = null
  try {
    const stat = await io.lstat(file)
    if (!stat) return { kind: 'unreadable', mtimeMs }
    mtimeMs = stat.mtimeMs
    if (stat.type !== 'file' || stat.size > maxBytes) return { kind: 'unreadable', mtimeMs }
    const bytes = await io.read(file)
    if (bytes.byteLength > maxBytes) return { kind: 'unreadable', mtimeMs }
    const sha256 = await hashBytes(bytes, io.pause)
    const markdown = await decodeUtf8(bytes, true, io.pause)
    return markdown === null ? { kind: 'unreadable', mtimeMs } : { kind: 'text', markdown, sha256, mtimeMs }
  } catch { return { kind: 'unreadable', mtimeMs } }
}

async function readInfo(io: RecoveryScanIo, file: string): Promise<{ file: boolean; info: RecoveryInfo | null }> {
  try {
    const stat = await io.lstat(file)
    if (stat?.type !== 'file') return { file: false, info: null }
    if (stat.size > MAX_INFO_BYTES) return { file: true, info: null }
    const bytes = await io.read(file)
    if (bytes.byteLength > MAX_INFO_BYTES) return { file: true, info: null }
    return { file: true, info: parseRecoveryInfo(new TextDecoder('utf-8').decode(bytes)) }
  } catch { return { file: true, info: null } }
}

type Original = { real: string; stat: SavedFileStatValue; content: string; same: boolean }

/** `restoreEditorSession()` と同じ確かめ: 実パス、普通のファイル、上限、読む前後の stat の一致。 */
async function probeOriginal(io: RecoveryScanIo, filePath: string, markdown: string, maxBytes: number): Promise<Original | null> {
  try {
    const real = await io.realpath(filePath)
    const before = await io.stat(real)
    if (!before.isFile || before.size > maxBytes) return null
    const bytes = await io.read(real)
    if (bytes.byteLength > maxBytes) return null
    const content = await decodeUtf8(bytes, false, io.pause)
    if (content === null) return null
    const after = await io.stat(real)
    if (!after.isFile || after.mtimeMs !== before.mtimeMs || after.size !== before.size) return null
    const same = await sameAfterLfNormalization(content, markdown, io.pause)
    return { real, stat: { mtimeMs: after.mtimeMs, size: after.size }, content, same }
  } catch { return null }
}

const toProbe = (original: Original | null): OriginalProbe =>
  original ? { readable: true, stat: original.stat, same: original.same } : { readable: false }

// ---- 一覧 ----

export type ScannedPair = {
  folder: string
  key: string
  state: RecoveryItemState
  /** 一覧の時の本文の SHA-256。開けない控えは null。 */
  sha256: string | null
  title: string
  savedAt: string | null
  characterCount: number | null
  notIncluded: OmittedEdit[]
}
export type RecoveryScan =
  | { ok: true; pairs: ScannedPair[]; removed: number; unreadable: number }
  | { ok: false }

type ScanOptions = {
  /** `<userData>/recovery` */
  root: string
  /** 今動いている読み込み・前の読み込みの処理が終わっていないフォルダーか。調べる直前に聞く。 */
  isExcluded(name: string): boolean
  io?: RecoveryScanIo
  maxBytes?: number
}

const pairPaths = (root: string, folder: string, key: string) => {
  const dir = path.join(root, folder)
  return { dir, body: path.join(dir, key + '.md'), info: path.join(dir, key + '.json') }
}
export { pairPaths as recoveryPairPaths }

const isoTime = (ms: number | null) => ms !== null && Number.isFinite(ms) ? new Date(ms).toISOString() : null

export async function scanRecovery(options: ScanOptions): Promise<RecoveryScan> {
  const { root, io = recoveryScanFs, maxBytes = MAX_CONTENT_LENGTH } = options
  let folders: string[]
  try {
    const stat = await io.lstat(root)
    if (!stat) return { ok: true, pairs: [], removed: 0, unreadable: 0 }
    if (stat.type !== 'dir') return { ok: false }
    folders = (await io.list(root)).filter(entry => entry.type === 'dir' && isRecoveryFolderName(entry.name)).map(entry => entry.name)
  } catch { return { ok: false } }

  const pairs: ScannedPair[] = []
  let removed = 0
  for (const folder of folders.sort()) {
    if (options.isExcluded(folder)) continue
    const dir = path.join(root, folder)
    let entries: Array<{ name: string; type: EntryType }>
    try { entries = await io.list(dir) } catch { continue }

    const keys = new Map<string, { md: boolean; json: boolean }>()
    for (const entry of entries) {
      const match = PAIR_PATTERN.exec(entry.name)
      if (match) {
        const seen = keys.get(match[1]) ?? { md: false, json: false }
        seen[match[2] as 'md' | 'json'] = true
        keys.set(match[1], seen)
      } else if (entry.type === 'file' && TEMP_PATTERN.test(entry.name)) {
        // (c) A leftover of an interrupted atomic write. Its store is no longer running.
        try { await io.remove(path.join(dir, entry.name)); removed++ } catch { /* stays for the next scan */ }
      }
    }

    for (const [key, seen] of [...keys].sort(([a], [b]) => a < b ? -1 : 1)) {
      if (options.isExcluded(folder)) break
      const paths = pairPaths(root, folder, key)
      const { file: infoFile, info } = seen.json ? await readInfo(io, paths.info) : { file: false, info: null }
      const body: Body | null = seen.md ? await readBody(io, paths.body, maxBytes) : null
      const original = body?.kind === 'text' && info?.kind === 'file' && info.filePath
        ? await probeOriginal(io, info.filePath, body.markdown, maxBytes) : null
      const decision = decidePair({
        body: body ? body.kind : 'absent', infoFile, info,
        original: body?.kind === 'text' && info?.kind === 'file' ? toProbe(original) : null,
      })
      try {
        if (decision.action === 'remove-info') {
          await io.remove(paths.info)
          removed++
        } else if (decision.action === 'remove-pair') {
          // Same order as R2: body, then metadata. A stop in between leaves a `.json` alone.
          await io.remove(paths.body)
          await io.remove(paths.info)
          removed++
        }
      } catch { /* stays for the next scan */ }
      if (decision.action === 'list' && body) {
        pairs.push({
          folder, key, state: decision.state,
          sha256: body.kind === 'text' ? body.sha256 : null,
          title: recoveryTitle(info),
          savedAt: info?.savedAt ?? isoTime(body.mtimeMs),
          characterCount: body.kind === 'text' ? await countBodyCharactersInSlices(body.markdown, io.pause) : null,
          notIncluded: info?.notIncluded ?? [],
        })
      }
      await io.pause()
    }
    // (c) An empty folder holds nothing. A non-empty one is left alone.
    if (!options.isExcluded(folder)) await io.removeEmpty(dir).catch(() => undefined)
  }

  // Newest first; unknown times last. The sort is stable, so ties keep folder and key order.
  pairs.sort((a, b) => (b.savedAt ? Date.parse(b.savedAt) : -Infinity) - (a.savedAt ? Date.parse(a.savedAt) : -Infinity) || 0)
  return { ok: true, pairs, removed, unreadable: pairs.filter(pair => pair.state === 'unreadable').length }
}

// ---- 開く ----

export type OpenRead =
  | { ok: false; code: 'unreadable' | 'changed' }
  | { ok: true; markdown: string; info: RecoveryInfo | null; original: Original | null }

/** 本文を読み直し、一覧の時と同じ SHA-256 かを確かめ、元のファイルの状態を調べ直す。何も消さない。 */
export async function readPairForOpen(options: {
  root: string; folder: string; key: string; sha256: string | null; io?: RecoveryScanIo; maxBytes?: number
}): Promise<OpenRead> {
  const { io = recoveryScanFs, maxBytes = MAX_CONTENT_LENGTH } = options
  if (options.sha256 === null) return { ok: false, code: 'unreadable' }
  const paths = pairPaths(options.root, options.folder, options.key)
  const body = await readBody(io, paths.body, maxBytes)
  // Someone rewrote or removed the body after the list was made.
  if (body.kind !== 'text' || body.sha256 !== options.sha256) return { ok: false, code: 'changed' }
  const { info } = await readInfo(io, paths.info)
  const original = info?.kind === 'file' && info.filePath
    ? await probeOriginal(io, info.filePath, body.markdown, maxBytes) : null
  return { ok: true, markdown: body.markdown, info, original }
}

/** design §3.5: renderer へ返すもの。`filePath` は確かめた実パスで、ファイルとして開く時だけ入る。 */
export function toOpened(read: Extract<OpenRead, { ok: true }>): RecoveryOpened {
  const { markdown, info, original } = read
  const title = recoveryTitle(info)
  if (!info) return { ok: true, markdown, kind: 'untitled', state: 'unknown', savedStat: null, eol: 'lf', title }
  if (info.kind === 'untitled') return { ok: true, markdown, kind: 'untitled', state: 'untitled', savedStat: null, eol: info.eol, title }
  const state = resolveFileState(info, toProbe(original))
  if (original && (state === 'unchanged' || state === 'changed')) {
    return {
      ok: true, markdown, kind: 'file', state, filePath: original.real, diskContent: original.content,
      // `changed` keeps the stat the snapshot was based on, so saving asks before overwriting.
      savedStat: state === 'unchanged' ? original.stat : info.baseStat,
      eol: detectEol(original.content), title,
    }
  }
  const untitled = { ok: true, markdown, kind: 'untitled', state, savedStat: null, eol: info.eol, title } as const
  return state === 'missing' && info.filePath ? { ...untitled, saveAsHint: info.filePath } : untitled
}
