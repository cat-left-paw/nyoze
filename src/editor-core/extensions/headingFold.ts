import { readEditorMarkText } from '../editorMarkText'
import { indexDocumentHeadings } from '../features/documentNodeIndex'
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { TextSelection } from '@tiptap/pm/state'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

// ---------------------------------------------------------------------------
// Plugin key & types
// ---------------------------------------------------------------------------

export type HeadingFoldPluginState = {
  folded: number[] // sorted positions of folded headings
}

type FoldMeta =
  | { type: 'toggle'; pos: number }
  /** LINE-END-SPACES1: 文書全体の置き換えの後の、折りたたんだ見出し（`keepFoldedHeadings`）。 */
  | { type: 'keep'; folded: number[] }
  /** RELEASE-FIX1-C: 指定した見出しだけを開く（開いているものは変えない）。 */
  | { type: 'unfold'; positions: number[] }
  | { type: 'unfoldAll' }

export const headingFoldPluginKey = new PluginKey<HeadingFoldPluginState>(
  'headingFold',
)

// ---------------------------------------------------------------------------
// Fold range calculation (exported for tests)
// ---------------------------------------------------------------------------

/**
 * Given a heading's document position, compute the range of content that would
 * be hidden when folding that heading. Returns null if the heading is at the
 * end of the document (nothing to fold).
 *
 * The fold range starts immediately after the heading node and ends just
 * before the next sibling heading of the same or higher level, or at the
 * end of the document.
 */
const topHeadingCache = new WeakMap<PMNode, { node: PMNode; pos: number }[]>()
function topLevelHeadings(doc: PMNode) {
  let headings = topHeadingCache.get(doc)
  if (!headings) {
    headings = []
    doc.forEach((node, pos) => {
      if (node.type.name === 'heading') headings!.push({ node, pos })
    })
    topHeadingCache.set(doc, headings)
  }
  return headings
}

export function resolveFoldRange(
  doc: PMNode,
  headingPos: number,
): { from: number; to: number } | null {
  if (headingPos < 0 || headingPos >= doc.content.size) return null
  let headingNode: ReturnType<PMNode['nodeAt']>
  try {
    headingNode = doc.nodeAt(headingPos)
  } catch {
    return null
  }
  if (!headingNode || headingNode.type.name !== 'heading') return null

  const headingLevel = (headingNode.attrs.level as number) ?? 1
  const foldFrom = headingPos + headingNode.nodeSize

  if (foldFrom >= doc.content.size) return null

  const foldTo = topLevelHeadings(doc).find(({ node, pos }) =>
    pos > headingPos && ((node.attrs.level as number) ?? 1) <= headingLevel,
  )?.pos ?? doc.content.size

  return foldTo > foldFrom ? { from: foldFrom, to: foldTo } : null
}

/**
 * Given a document position, find the folded heading whose fold range
 * contains that position. Returns the heading position or -1.
 */
export function findFoldedAncestor(
  doc: PMNode,
  folded: number[],
  pos: number,
): number {
  for (const headingPos of folded) {
    const range = resolveFoldRange(doc, headingPos)
    if (range && pos >= range.from && pos < range.to) {
      return headingPos
    }
  }
  return -1
}

/** `pos` の所を隠している、折りたたんだ見出しの一覧（入れ子なら複数）。 */
export function findFoldsHiding(doc: PMNode, folded: readonly number[], pos: number): number[] {
  return folded.filter((headingPos) => {
    const range = resolveFoldRange(doc, headingPos)
    return range !== null && pos >= range.from && pos < range.to
  })
}

/** 指定した見出しだけを開く transaction（本文・選択・履歴は変えない）。 */
export function buildUnfoldTransaction(state: EditorState, positions: readonly number[]): Transaction {
  return state.tr
    .setMeta(headingFoldPluginKey, { type: 'unfold', positions: [...positions] } satisfies FoldMeta)
    .setMeta('addToHistory', false)
}

/**
 * LINE-END-SPACES1: 見出しの並びが変わらない文書全体の置き換えで、折りたたみをそのまま引き継ぐ（何番目の見出しかで対応づける）。
 * 下の「隠れた所へ新しい中身が入ったら開く」の対象にしない。見出しの数が変わったときは何もしない。
 */
export function keepFoldedHeadings(state: EditorState, tr: Transaction): Transaction {
  const folded = headingFoldPluginKey.getState(state)?.folded ?? []
  if (folded.length === 0) return tr
  const before = headingPositions(state.doc)
  const after = headingPositions(tr.doc)
  if (before.length !== after.length) return tr
  const kept = before.flatMap((pos, i) => (folded.includes(pos) ? [after[i]] : []))
  return tr.setMeta(headingFoldPluginKey, { type: 'keep', folded: kept } satisfies FoldMeta)
}

function headingPositions(doc: PMNode): number[] {
  const positions: number[] = []
  indexDocumentHeadings(doc).forEach(({ node, pos }) => {
    if (node.type.name === 'heading') positions.push(pos)
  })
  return positions
}

// ---------------------------------------------------------------------------
// Position mapping
// ---------------------------------------------------------------------------

/** 変更の後の、折りたたんだ見出しと、それが隠す範囲（範囲は 1 打に 1 回だけ求める）。 */
type MappedFold = { pos: number; range: { from: number; to: number } }

function mapFolded(folded: readonly number[], tr: Transaction): MappedFold[] {
  const mapped: MappedFold[] = []
  for (const pos of folded) {
    const newPos = tr.mapping.map(pos, 1)
    // RELEASE-FIX1-C C4: 隠すものが無くなった見出し（途中で Enter を押して章が次の見出しへ移った等）は開いた扱いにする。
    // 折りたたみの印だけが残ると、次に直後へ作った段落が見えなくなる。
    const range = resolveFoldRange(tr.doc, newPos)
    if (range) mapped.push({ pos: newPos, range })
  }
  return mapped
}

/** これより手順の多い変更（すべて置換など）は、章の中の字を変えるだけなので調べない（手順の数の 2 乗を避ける）。 */
const FOLD_EDGE_MAX_STEPS = 16

/**
 * 変更が、折りたたみの境（見出しの直後・章の終わり）にかかる範囲へ新しい中身を入れた見出し。
 * 見出しの途中への複数段落の貼り付け・次の見出しの直前の区切り線など。章の中だけの変更（検索の置換など）は含まない。
 */
function findFoldsReceivingContent(tr: Transaction, folds: readonly MappedFold[]): MappedFold[] {
  const { maps } = tr.mapping
  if (folds.length === 0 || maps.length > FOLD_EDGE_MAX_STEPS) return []
  const inserted: Array<{ from: number; to: number }> = []
  maps.forEach((map, index) => {
    const rest = tr.mapping.slice(index + 1)
    map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      if (newEnd > newStart) inserted.push({ from: rest.map(newStart, -1), to: rest.map(newEnd, 1) })
    })
  })
  return folds.filter(({ range }) =>
    inserted.some(({ from, to }) => (from < range.from && to > range.from) || (from < range.to && to >= range.to)))
}

// ---------------------------------------------------------------------------
// Preview text extraction
// ---------------------------------------------------------------------------

const PREVIEW_MAX_LINES = 3
const PREVIEW_MAX_CHARS = 50

/**
 * Extract a short text preview from the fold range for tooltip display.
 */
export function extractFoldPreview(
  doc: PMNode,
  from: number,
  to: number,
): string {
  const lines: string[] = []
  doc.nodesBetween(from, Math.min(to, doc.content.size), (node) => {
    if (lines.length >= PREVIEW_MAX_LINES) return false
    if (node.isBlock && node.textContent) {
      const text = node.textContent
      lines.push(
        text.length > PREVIEW_MAX_CHARS
          ? text.slice(0, PREVIEW_MAX_CHARS) + '\u2026'
          : text,
      )
    }
    return true
  })
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Widget DOM factories
// ---------------------------------------------------------------------------

/** CSS class names used by event delegation in EditorCore */
export const FOLD_TOGGLE_CLASS = 'heading-fold-toggle'
export const FOLD_ELLIPSIS_CLASS = 'heading-fold-ellipsis'

function createToggleWidget(headingPos: number, isFolded: boolean): HTMLSpanElement {
  const span = document.createElement('span')
  span.className = FOLD_TOGGLE_CLASS
  span.dataset.headingPos = String(headingPos)
  span.dataset.folded = isFolded ? '1' : '0'
  span.setAttribute('role', 'button')
  span.setAttribute('aria-label', isFolded ? readEditorMarkText().expandHeading : readEditorMarkText().collapseHeading)
  span.setAttribute('contenteditable', 'false')

  // 4 chevron icons for different writing modes and fold states
  // CSS will show/hide based on [data-folded] and parent writing-mode
  span.innerHTML =
    // horizontal + folded: chevron-right
    `<svg class="chevron-h-folded" xmlns="http://www.w3.org/2000/svg" width="18" height="18"` +
    ` viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"` +
    ` stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6l-6 6"/></svg>` +
    // horizontal + expanded: chevron-down
    `<svg class="chevron-h-expanded" xmlns="http://www.w3.org/2000/svg" width="18" height="18"` +
    ` viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"` +
    ` stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6l6 -6"/></svg>` +
    // vertical + folded: chevron-down
    `<svg class="chevron-v-folded" xmlns="http://www.w3.org/2000/svg" width="18" height="18"` +
    ` viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"` +
    ` stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6l6 -6"/></svg>` +
    // vertical + expanded: chevron-left
    `<svg class="chevron-v-expanded" xmlns="http://www.w3.org/2000/svg" width="18" height="18"` +
    ` viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"` +
    ` stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6l6 6"/></svg>`
  return span
}

function createEllipsisWidget(headingPos: number, preview: string): HTMLSpanElement {
  const span = document.createElement('span')
  span.className = FOLD_ELLIPSIS_CLASS
  span.dataset.headingPos = String(headingPos)
  span.dataset.preview = preview
  span.setAttribute('contenteditable', 'false')
  span.setAttribute('aria-label', readEditorMarkText().foldedContent)
  // Tabler Icons: message
  span.innerHTML =
    `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"` +
    ` fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"` +
    ` stroke-linejoin="round"><path d="M8 9h8"/><path d="M8 13h6"/>` +
    `<path d="M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12"/></svg>`
  return span
}

// ---------------------------------------------------------------------------
// Decoration builder
// ---------------------------------------------------------------------------

const decorationCache = new WeakMap<PMNode, WeakMap<number[], DecorationSet>>()
function buildDecorations(state: EditorState, folded: number[]): DecorationSet {
  let byFold = decorationCache.get(state.doc)
  if (!byFold) {
    byFold = new WeakMap()
    decorationCache.set(state.doc, byFold)
  }
  const cached = byFold.get(folded)
  if (cached) return cached
  const result = computeDecorations(state, folded)
  byFold.set(folded, result)
  return result
}

function computeDecorations(state: EditorState, folded: number[]): DecorationSet {
  const doc = state.doc
  const decorations: Decoration[] = []
  const foldedSet = new Set(folded)

  // Collect fold ranges for hiding content
  const foldRanges: { from: number; to: number }[] = []

  // Iterate all headings for toggle widgets + fold decorations
  indexDocumentHeadings(doc).forEach(({ node, pos }) => {
    if (node.type.name !== 'heading') return true

    const range = resolveFoldRange(doc, pos)
    if (!range) return false // no foldable content, skip

    const isFolded = foldedSet.has(pos)

    // Toggle widget: inside heading, before text content
    decorations.push(
      Decoration.widget(pos + 1, () => createToggleWidget(pos, isFolded), {
        side: -1,
        key: `fold-toggle-${pos}-${isFolded ? 'f' : 'e'}`,
      }),
    )

    if (isFolded) {
      // Node decoration on the heading
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, {
          class: 'heading-is-folded',
        }),
      )

      // Ellipsis widget: at end of heading content
      const preview = extractFoldPreview(doc, range.from, range.to)
      decorations.push(
        Decoration.widget(
          pos + node.nodeSize - 1,
          () => createEllipsisWidget(pos, preview),
          { side: 1, key: `fold-ellipsis-${pos}` },
        ),
      )

      foldRanges.push(range)
    }

    return false // don't descend into heading
  })

  // Hide folded content via node decorations
  if (foldRanges.length > 0) {
    let offset = 0
    for (let i = 0; i < doc.childCount; i++) {
      const child = doc.child(i)
      const childEnd = offset + child.nodeSize

      for (const range of foldRanges) {
        if (offset >= range.from && offset < range.to) {
          decorations.push(
            Decoration.node(offset, childEnd, {
              class: 'heading-folded-content',
            }),
          )
          break
        }
      }

      offset = childEnd
    }
  }

  return decorations.length > 0
    ? DecorationSet.create(doc, decorations)
    : DecorationSet.empty
}

// ---------------------------------------------------------------------------
// TipTap command declarations
// ---------------------------------------------------------------------------

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    headingFold: {
      toggleHeadingFold: (pos: number) => ReturnType
      unfoldAll: () => ReturnType
    }
  }
}

// ---------------------------------------------------------------------------
// Extension
// ---------------------------------------------------------------------------

export const HeadingFold = Extension.create({
  name: 'headingFold',

  addCommands() {
    return {
      toggleHeadingFold:
        (pos: number) =>
        ({ tr, state, dispatch }) => {
          const pluginState = headingFoldPluginKey.getState(state)
          if (!pluginState) return false

          const isFolded = pluginState.folded.includes(pos)

          // When folding: if cursor is inside the fold range, move it to the heading
          if (!isFolded) {
            const foldRange = resolveFoldRange(state.doc, pos)
            if (foldRange) {
              const { from: cursorFrom } = state.selection
              if (cursorFrom >= foldRange.from && cursorFrom < foldRange.to) {
                const headingNode = state.doc.nodeAt(pos)
                if (headingNode) {
                  const safePos = Math.min(
                    pos + 1,
                    pos + headingNode.nodeSize - 1,
                  )
                  tr.setSelection(TextSelection.create(state.doc, safePos))
                }
              }
            }
          }

          if (dispatch) {
            tr.setMeta(headingFoldPluginKey, {
              type: 'toggle',
              pos,
            } satisfies FoldMeta)
            dispatch(tr)
          }
          return true
        },

      unfoldAll:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            tr.setMeta(headingFoldPluginKey, {
              type: 'unfoldAll',
            } satisfies FoldMeta)
            dispatch(tr)
          }
          return true
        },
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<HeadingFoldPluginState>({
        key: headingFoldPluginKey,

        state: {
          init(): HeadingFoldPluginState {
            return { folded: [] }
          },

          apply(tr, value): HeadingFoldPluginState {
            const meta = tr.getMeta(headingFoldPluginKey) as
              | FoldMeta
              | undefined

            if (meta) {
              switch (meta.type) {
                case 'keep':
                  return { folded: meta.folded }
                case 'toggle': {
                  const existing = value.folded.includes(meta.pos)
                  const folded = existing
                    ? value.folded.filter((p) => p !== meta.pos)
                    : [...value.folded, meta.pos].sort((a, b) => a - b)
                  return { folded }
                }
                case 'unfold':
                  return { folded: value.folded.filter((p) => !meta.positions.includes(p)) }
                case 'unfoldAll':
                  return { folded: [] }
              }
            }

            // Map positions through document changes
            if (tr.docChanged) {
              const kept = mapFolded(value.folded, tr)
              // RELEASE-FIX1-C C4: 本文を変えた後に caret が隠れた所にあるか、章の境から隠れた所へ新しい中身が入ったら、その章を開く
              // （見えない所へ打たせない）。複数段落の貼り付け・区切り線・Undo など、キーの前の判定
              // （`headingFoldKeyGuard.ts`）を通らない道の安全網。
              const caret = tr.selection.head
              const receiving = findFoldsReceivingContent(tr, kept)
              const mapped = kept
                .filter((fold) => !(caret >= fold.range.from && caret < fold.range.to) && !receiving.includes(fold))
                .map((fold) => fold.pos)
              if (
                mapped.length !== value.folded.length ||
                mapped.some((p, i) => p !== value.folded[i])
              ) {
                return { folded: mapped }
              }
            }

            return value
          },
        },

        props: {
          decorations(state) {
            const pluginState = headingFoldPluginKey.getState(state)
            return buildDecorations(state, pluginState?.folded ?? [])
          },
        },
      }),
    ]
  },
})
