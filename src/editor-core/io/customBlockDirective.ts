/**
 * Nyoze 独自ブロック装飾 (custom block directive) の純粋ヘルパー。
 *
 * 記法は fenced directive block:
 *
 *   :::align-center
 *   第一章
 *   :::
 *
 * 対応 directive:
 *   - align-center / align-end          → kind 'align'
 *   - indent-1 .. indent-20             → kind 'indent'（上限は `INDENT_MAX_LEVEL`）
 *   - style-<id> (semantic style block) → kind 'style'
 *
 * `style-<id>` は汎用 semantic style block。`<id>` は保存上の semantic id で、
 * 組み込み (letter / muted / heading) 以外の未知 id も壊さず保持する。
 *
 * このモジュールは Node.js 依存を持たない pure helper のみとし、
 * parseMarkdown / serializeMarkdown / schema 層から共有する。
 *
 * `:::page-break` (改ページ marker) は上記 wrapper directive とは別の独立した
 * fenced empty directive。中身を持たず、専用 block atom (`nyozePageBreak`) に
 * 変換される。body を持つ `:::page-break ... :::` は安全側で通常の
 * unknown directive fallback (plain text 温存) として扱う。
 */

import MarkdownIt from 'markdown-it'

/**
 * directive 検出のための fence 範囲の正本となる markdown-it。
 * fence token の有無・範囲は preset に依らないため最小構成でよい。
 */
const directiveFenceMd = MarkdownIt('commonmark', { html: true })

export const NYOZE_DIRECTIVE_NODE_NAME = 'nyozeDirectiveBlock'

/** 改ページ block atom node 名。`nyozeDirectiveBlock` とは別の独立 node。 */
export const NYOZE_PAGE_BREAK_NODE_NAME = 'nyozePageBreak'

/** `:::page-break` directive token。align/indent/style とは別枠で扱う。 */
export const PAGE_BREAK_TOKEN = 'page-break'

/** 空白ページ block atom node 名。`nyozePageBreak` / `nyozeDirectiveBlock` とは別の独立 node。 */
export const NYOZE_BLANK_PAGE_NODE_NAME = 'nyozeBlankPage'

/** `:::blank-page` / `:::blank-page-N` directive の token prefix。 */
export const BLANK_PAGE_TOKEN_PREFIX = 'blank-page'

/** `:::blank-page-N` の有効な N の範囲。 */
export const BLANK_PAGE_MIN_COUNT = 1
export const BLANK_PAGE_MAX_COUNT = 20

/**
 * `:::indent-N` の N の範囲（BLOCK-INDENT-LEVELS1）。上限は白紙のページの枚数の上限と同じ 20。
 * 記法 1 つごとの上限で、入れ子の合計は制限しない（padding は足し算になる）。
 * `indent-0`・`indent-21` 以上・先頭 0 の `indent-01` などは記法として認識せず、通常の
 * unknown directive fallback（文字のまま温存）になる。書き出し・コマンド・メニューも、
 * 上限の数をここ 1 か所から読む。
 */
export const INDENT_MIN_LEVEL = 1
export const INDENT_MAX_LEVEL = 20

/** D5: 字下げ 1 段の幅（em）。エディタ・ページビューアの静的 CSS は unit で照合し、Web Book・LeME・でんでんはこの値を使う。 */
export const INDENT_STEP_EM = 1

/** 組み込み semantic style id。CSS で軽く表示する最低限のセット。 */
export const BUILTIN_STYLE_IDS = ['letter', 'muted', 'heading'] as const

export type DirectiveKind = 'align' | 'indent' | 'style'

export interface DirectiveDescriptor {
  kind: DirectiveKind
  /** align: 'center' | 'end' / indent: level digit string / style: style id */
  name: string
  /** indent のみ 1..`INDENT_MAX_LEVEL`。それ以外は null。 */
  level: number | null
}

export interface DirectiveAttrs {
  kind: DirectiveKind
  name: string
  level: number | null
}

/**
 * directive open 行:  `:::token`
 * token は `[A-Za-z0-9][A-Za-z0-9_-]*`。妥当性 (indent 範囲 / style id) は
 * classifyDirectiveToken が最終判定する。
 */
const DIRECTIVE_OPEN_REGEX = /^:::([A-Za-z0-9][A-Za-z0-9_-]*)[ \t]*$/

/** directive close 行:  `:::` (token なし) */
const DIRECTIVE_CLOSE_REGEX = /^:::[ \t]*$/

/** style id: `style-[a-z0-9][a-z0-9_-]{0,31}` の id 部分。 */
const STYLE_ID_REGEX = /^[a-z0-9][a-z0-9_-]{0,31}$/

export function isValidStyleId(id: string): boolean {
  return STYLE_ID_REGEX.test(id)
}

/** 先頭 0 を受け付けない `1..20`（`INDENT_MIN_LEVEL..INDENT_MAX_LEVEL`。unit が範囲との一致を固定している）。 */
const INDENT_TOKEN_REGEX = /^indent-([1-9]|1[0-9]|20)$/

/** 行が directive open ならその token を返す。違えば null。 */
export function matchDirectiveOpenLine(line: string): string | null {
  const match = DIRECTIVE_OPEN_REGEX.exec(line)
  return match ? match[1] : null
}

/** 行が directive close (`:::`) かどうか。 */
export function isDirectiveCloseLine(line: string): boolean {
  return DIRECTIVE_CLOSE_REGEX.test(line)
}

/** 組み込み style id かどうか。 */
export function isBuiltinStyleId(id: string): boolean {
  return (BUILTIN_STYLE_IDS as readonly string[]).includes(id)
}

/**
 * directive token を分類する。対応外 / 無効なら null。
 * 無効例: `style-` / `style-手紙` / `indent-0` / `indent-21` / `indent-01` / `foobar`
 */
export function classifyDirectiveToken(token: string): DirectiveDescriptor | null {
  if (token === 'align-center') return { kind: 'align', name: 'center', level: null }
  if (token === 'align-end') return { kind: 'align', name: 'end', level: null }

  const indent = INDENT_TOKEN_REGEX.exec(token)
  if (indent) {
    const level = Number(indent[1])
    return { kind: 'indent', name: indent[1], level }
  }

  if (token.startsWith('style-')) {
    const id = token.slice('style-'.length)
    if (isValidStyleId(id)) {
      return { kind: 'style', name: id, level: null }
    }
    return null
  }

  return null
}

/** indent の段数として有効か（整数で `INDENT_MIN_LEVEL..INDENT_MAX_LEVEL`）。 */
export function isValidIndentLevel(level: unknown): level is number {
  return typeof level === 'number' && Number.isInteger(level) && level >= INDENT_MIN_LEVEL && level <= INDENT_MAX_LEVEL
}

export type IndentStepDirection = 'increase' | 'decrease'

/** 「字下げを 1 段増やす / 減らす」の、いまの状態から決まる使える・使えない（UI へ渡す）。 */
export interface IndentStepAvailability {
  /** 一番内側の装飾が字下げのときの段数。字下げでなければ null。 */
  currentLevel: number | null
  canIncrease: boolean
  canDecrease: boolean
}

/**
 * 一番内側の装飾の canonical token（`availability.blockDirectiveToken`、なければ null）から、
 * 「1 段増やす / 減らす」の使える・使えないを決める。純粋な判定で、command の `planIndentStep` と同じ規則:
 * - 装飾の外・align・style の中: 増やすは使える（装飾の外なら `indent-1` で包み、align・style なら `indent-1` に置き換える）。減らすは使えない。
 * - 字下げ N 段の中: 増やすは N < 20、減らすは常に使える（1 段から減らすと装飾を外して中身を残す）。
 */
export function resolveIndentStepAvailability(token: string | null): IndentStepAvailability {
  const descriptor = token === null ? null : classifyDirectiveToken(token)
  if (descriptor && descriptor.kind === 'indent' && descriptor.level !== null) {
    return {
      currentLevel: descriptor.level,
      canIncrease: descriptor.level < INDENT_MAX_LEVEL,
      canDecrease: true,
    }
  }
  return { currentLevel: null, canIncrease: true, canDecrease: false }
}

/** node attrs から正規 directive token を組み立てる。serialize / renderHTML 共通。 */
export function formatDirectiveToken(attrs: DirectiveAttrs): string {
  switch (attrs.kind) {
    case 'align':
      return `align-${attrs.name}`
    case 'indent':
      return `indent-${attrs.level ?? 1}`
    case 'style':
      return `style-${attrs.name}`
    default:
      return ''
  }
}

/** `blank-page-N` の N 部分（`blank-page` 単体は N なし）。範囲チェックは呼び出し側で行う。 */
const BLANK_PAGE_TOKEN_COUNT_REGEX = /^blank-page-([0-9]+)$/

/**
 * token が `blank-page` / `blank-page-<任意の suffix>` の形をしているかどうか
 * （有効性は問わない）。`findMatchingCloseIndex` の depth 判定や、
 * `splitDirectiveSegments` で「blank-page として扱おうとしている行かどうか」を
 * 判定するために使う。`blank-page4` のように `-` を挟まない形は対象外
 * （そもそも blank-page を意図した記法ではないとみなし、通常の未知 token と
 * 同じ経路で plain text として温存する）。
 */
function isBlankPageShapedToken(token: string): boolean {
  return token === BLANK_PAGE_TOKEN_PREFIX || token.startsWith(`${BLANK_PAGE_TOKEN_PREFIX}-`)
}

/**
 * `blank-page` / `blank-page-N` token から有効な空白ページ枚数を取り出す。
 * `blank-page` は `blank-page-1` と同じ意味 (count 1)。
 * 無効 (範囲外 `blank-page-0` / `blank-page-999`、非数値 `blank-page-many`、
 * 二重ハイフン `blank-page--1` など) は `null` を返す。呼び出し側はこの場合、
 * warning + clamp ではなく元のテキストをそのまま温存する。
 */
export function matchBlankPageToken(token: string): number | null {
  if (token === BLANK_PAGE_TOKEN_PREFIX) return 1
  const match = BLANK_PAGE_TOKEN_COUNT_REGEX.exec(token)
  if (!match) return null
  const count = Number(match[1])
  if (count < BLANK_PAGE_MIN_COUNT || count > BLANK_PAGE_MAX_COUNT) return null
  return count
}

/** node attrs (count) から正規 `blank-page` / `blank-page-N` token を組み立てる。 */
export function formatBlankPageToken(count: number): string {
  return count <= BLANK_PAGE_MIN_COUNT
    ? BLANK_PAGE_TOKEN_PREFIX
    : `${BLANK_PAGE_TOKEN_PREFIX}-${count}`
}

/**
 * MD-SOURCE-PRESERVE1: 各 segment が元の行配列のどの範囲（`startLine` から `endLine` の手前まで）かを持つ。
 * segment は行を欠かさず順に並べるので、範囲は先頭から隙間なく並ぶ。plain の範囲は `lines.length` と一致し、
 * directive / page-break / blank-page は開きの行から閉じの行まで（閉じを含む）。
 */
export type DirectiveSegmentRange = { startLine: number; endLine: number }

export type DirectiveSegment = DirectiveSegmentRange &
  (
    | { type: 'plain'; lines: string[] }
    | { type: 'directive'; token: string; descriptor: DirectiveDescriptor; inner: string[] }
    | { type: 'page-break' }
    | { type: 'blank-page'; count: number }
  )

/**
 * top-level の行配列を「通常 chunk」と「directive block」へ分割する。
 *
 * directive と認識する条件:
 *   1. open 行が対応 directive token (classifyDirectiveToken !== null)
 *   2. その行が fenced code block の内側でない
 *   3. 対応する close 行が存在する (depth 一致)
 *
 * 直前が空行かどうかは問わない。行全体が有効な directive open 行で、対応する
 * close 行があれば、本文直後・連続 directive でも directive として扱う。
 * 上記を満たさない `:::...` 行は通常テキストとして温存する (既存 fallback)。
 * fenced code block 内の `:::...` は directive 化しない。
 * inner はネスト対応のため呼び出し側で再帰的に分割する。
 *
 * `:::page-break` は wrapper directive とは別枠。open 直後 (inner 0 行) に
 * close が来る canonical 形のときだけ `page-break` segment にする。
 * body を持つ場合は安全側で directive 化せず、open/inner/close の行を
 * そのまま plain として温存する (既存の unknown directive fallback と同じ扱い)。
 *
 * `:::blank-page` / `:::blank-page-N` も同様に別枠。open 直後 (inner 0 行) に
 * close が来て、かつ N が有効範囲 (`blank-page` 単体または `blank-page-1`〜
 * `blank-page-20`) のときだけ `blank-page` segment にする。範囲外・非数値の N
 * や body を持つ場合は、page-break の body fallback と同じ方針で directive 化
 * せず元の行をそのまま plain として温存する (warning + clamp はしない)。
 */
export function splitDirectiveSegments(lines: string[]): DirectiveSegment[] {
  const segments: DirectiveSegment[] = []
  const codeMask = computeFencedCodeLineMask(lines)
  let plain: string[] = []
  // plain は常に連続した行の並び（directive の判定で必ず flush してから別の segment を足す）。
  let plainStart = 0

  const flushPlain = (): void => {
    if (plain.length > 0) {
      segments.push({ type: 'plain', lines: plain, startLine: plainStart, endLine: plainStart + plain.length })
      plain = []
    }
  }

  let i = 0
  while (i < lines.length) {
    const token = codeMask[i] ? null : matchDirectiveOpenLine(lines[i])
    const descriptor = token ? classifyDirectiveToken(token) : null
    const isPageBreakToken = token === PAGE_BREAK_TOKEN
    const isBlankPageToken = token !== null && isBlankPageShapedToken(token)

    if (token && (descriptor || isPageBreakToken || isBlankPageToken)) {
      const closeIndex = findMatchingCloseIndex(lines, i, codeMask)
      if (closeIndex !== -1) {
        const inner = lines.slice(i + 1, closeIndex)

        if (isPageBreakToken) {
          if (inner.length === 0) {
            flushPlain()
            segments.push({ type: 'page-break', startLine: i, endLine: closeIndex + 1 })
            i = closeIndex + 1
            continue
          }
          // body あり → 安全側: directive 化せず元の行をそのまま plain として温存する。
          if (plain.length === 0) plainStart = i
          for (let line = i; line <= closeIndex; line += 1) plain.push(lines[line])
          i = closeIndex + 1
          continue
        }

        if (isBlankPageToken) {
          const count = inner.length === 0 ? matchBlankPageToken(token) : null
          if (count !== null) {
            flushPlain()
            segments.push({ type: 'blank-page', count, startLine: i, endLine: closeIndex + 1 })
            i = closeIndex + 1
            continue
          }
          // 範囲外・非数値の N、または body あり → 安全側: directive 化せず
          // 元の行をそのまま plain として温存する (page-break の body fallback と同じ方針)。
          if (plain.length === 0) plainStart = i
          for (let line = i; line <= closeIndex; line += 1) plain.push(lines[line])
          i = closeIndex + 1
          continue
        }

        flushPlain()
        segments.push({
          type: 'directive',
          token,
          descriptor: descriptor!,
          inner,
          startLine: i,
          endLine: closeIndex + 1,
        })
        i = closeIndex + 1
        continue
      }
    }

    if (plain.length === 0) plainStart = i
    plain.push(lines[i])
    i++
  }

  flushPlain()
  return segments
}

/**
 * open 行に対応する close 行 index を返す。見つからなければ -1。
 * ネストした有効 directive open を depth として数える。
 * `:::page-break` / `:::blank-page*` token も (安全側 fallback かどうかに
 * 関わらず) depth として数える。数えないと、外側 directive の close 判定が
 * nested page-break / blank-page の close 行を誤って外側の close と解釈して
 * しまう。fenced code block 内の `:::` 行は open / close いずれにも数えない。
 */
function findMatchingCloseIndex(lines: string[], openIndex: number, codeMask: boolean[]): number {
  let depth = 1
  for (let k = openIndex + 1; k < lines.length; k++) {
    if (codeMask[k]) continue
    const line = lines[k]
    if (isDirectiveCloseLine(line)) {
      depth--
      if (depth === 0) return k
      continue
    }
    const token = matchDirectiveOpenLine(line)
    if (
      token &&
      (classifyDirectiveToken(token) || token === PAGE_BREAK_TOKEN || isBlankPageShapedToken(token))
    ) {
      depth++
    }
  }
  return -1
}

/**
 * CommonMark の fenced code 開始行かを判定する唯一の正本。
 * `` ``` `` / `~~~` (0-3 space indent) に一致し、backtick fence の info string に
 * backtick を含む行は開始とみなさない (CommonMark 仕様)。
 * parseMarkdown の isFencedCodeStart / readFencedCodeChunk で共有し、定義を2つ持たない。
 * directive 検出のマスク (computeFencedCodeLineMask) は container 内の fence を
 * 正しく扱うため markdown-it の fence token を正本にし、この helper は使わない。
 */
export function matchFencedCodeOpen(line: string): { fenceChar: '`' | '~'; fenceLength: number } | null {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(line)
  if (!match) return null
  const run = match[1]
  const fenceChar = run[0] === '`' ? ('`' as const) : ('~' as const)
  if (fenceChar === '`' && line.slice(match[0].length).includes('`')) return null
  return { fenceChar, fenceLength: run.length }
}

/**
 * 各行が fenced code block の内側 (fence 区切り行を含む) かどうかを返す。
 * 範囲の正本は markdown-it の fence token の map で、リスト項目内・引用内など
 * container の内側の fence も正しく扱う。行単位の正規表現では、項目の close
 * fence (`  ``` ` など) を open と誤認して後続の directive を殺すため使わない。
 * `:::` を含まない文書では parse を省き全 false を返す (directive が無いため厳密)。
 */
function computeFencedCodeLineMask(lines: string[]): boolean[] {
  const mask = new Array<boolean>(lines.length).fill(false)
  let maybeDirective = false
  for (const line of lines) {
    if (line.includes(':::')) {
      maybeDirective = true
      break
    }
  }
  if (!maybeDirective) return mask
  let tokens: { type: string; map: [number, number] | null }[]
  try {
    tokens = directiveFenceMd.parse(lines.join('\n'), {})
  } catch {
    return mask
  }
  for (const tok of tokens) {
    if (tok.type !== 'fence' || !tok.map) continue
    for (let n = tok.map[0]; n < tok.map[1] && n < mask.length; n++) {
      mask[n] = true
    }
  }
  return mask
}
