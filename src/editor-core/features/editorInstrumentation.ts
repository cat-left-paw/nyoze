/**
 * EditorCore の host transaction の集計と性能の計測の port。
 *
 * LOCAL-WINDOW-RETIRE1（2026-11）で Local Window を撤去した。ここに残るのは、Local Window と
 * 無関係に共有されていた部分だけである:
 * - host transaction の数え方（`noteTransaction` / `noteTransactionBatch`）と、navigation の
 *   benchmark が読む snapshot（`getNavigationPerformanceSnapshotForE2e`）。
 * - 性能の計測の span・post flush frame の no-op port（既存の呼び出し元を保つ）。
 * - Edit menu の core port（`routeEditMenuCommand`）。常に `not-active` を返す。dispatch は
 *   「core がない（port の結果が null）なら fail-closed」をこの port で判定し続ける。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeIntegration.ts`）。
 */

import type { Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import type {
  EditMenuCommandResult,
  EditMenuOperation,
} from './editMenuCommandState'
import type { EditorPerfSpan } from './editorPerformanceSpan'
import type { PostFlushFrameConsumer } from './postFlushFrameState'
import {
  noteHostTransaction,
  type HostTransactionCounts,
} from './hostTransactionCounts'
import {
  readNavigationPerformanceSelectionSnapshot,
  type NavigationPerformanceSelectionSnapshot,
} from './navigationPerformanceSnapshot'

export type EditorInstrumentationAttachOptions = {
  view: EditorView
}

type HostTransactionBatch = {
  readonly sequence: number
  readonly rootTransaction: Transaction
  readonly appendedTransactions: readonly Transaction[]
}

export type EditorInstrumentationHandle = {
  routeEditMenuCommand: (operation: EditMenuOperation) => EditMenuCommandResult
  noteTransaction: (transaction: Transaction) => void
  noteTransactionBatch: (notice: {
    rootTransaction: Transaction
    appendedTransactions: readonly Transaction[]
  }) => void
  beginFlushPerfSpan: (span: EditorPerfSpan) => (() => void) | null
  runWithFlushPerfSpan: <T>(span: EditorPerfSpan, run: () => T) => T
  joinPostFlushFrame: (consumer: PostFlushFrameConsumer) => (() => void) | null
  attach: (options: EditorInstrumentationAttachOptions) => void
  /** 文書の置き換え（読み込み・復元・reset）。navigation の snapshot の世代を進める。 */
  notifyDocumentChange: () => void
  getNavigationPerformanceSnapshotForE2e: () => {
    selection: NavigationPerformanceSelectionSnapshot
    hostTransactions: HostTransactionCounts
    recentHostBatches: readonly {
      sequence: number
      root: { docChanged: boolean; selectionSet: boolean }
      appended: readonly { docChanged: boolean; selectionSet: boolean }[]
    }[]
    localTransactions: null
  } | null
  destroy: () => void
}

export function createEditorInstrumentation(): EditorInstrumentationHandle {
  let hostView: EditorView | null = null
  let documentLoadSeq = 0
  let transactionCount = 0
  const hostTransactionBatches: HostTransactionBatch[] = []
  const hostTransactionCounts: HostTransactionCounts = {
    total: 0,
    docChanged: 0,
    blurMeta: 0,
    focusMeta: 0,
    selectionOnly: 0,
    otherNonContent: 0,
  }

  return {
    routeEditMenuCommand: () => ({ status: 'not-active' }),
    noteTransaction: (transaction) => {
      transactionCount += 1
      noteHostTransaction(hostTransactionCounts, transaction)
    },
    noteTransactionBatch: ({ rootTransaction, appendedTransactions }) => {
      hostTransactionBatches.push({
        sequence: transactionCount,
        rootTransaction,
        appendedTransactions,
      })
      if (hostTransactionBatches.length > 16) hostTransactionBatches.shift()
    },
    // Retired strategy diagnostics no longer own editor dispatch spans. Keeping
    // this no-op port preserves existing editor instrumentation call sites.
    runWithFlushPerfSpan: (_span, run) => run(),
    beginFlushPerfSpan: () => null,
    joinPostFlushFrame: () => null,
    attach(options) {
      if (hostView) return
      hostView = options.view
    },
    notifyDocumentChange() {
      documentLoadSeq += 1
      hostTransactionBatches.length = 0
    },
    getNavigationPerformanceSnapshotForE2e: () => {
      if (!hostView) return null
      return {
        selection: readNavigationPerformanceSelectionSnapshot({
          view: hostView,
          owner: 'host-pm',
          ownerIdentity: `doc-${documentLoadSeq}`,
          generation: documentLoadSeq,
        }),
        hostTransactions: { ...hostTransactionCounts },
        recentHostBatches: hostTransactionBatches.map((batch) => ({
          sequence: batch.sequence,
          root: {
            docChanged: batch.rootTransaction.docChanged,
            selectionSet: batch.rootTransaction.selectionSet,
          },
          appended: batch.appendedTransactions.map((transaction) => ({
            docChanged: transaction.docChanged,
            selectionSet: transaction.selectionSet,
          })),
        })),
        localTransactions: null,
      }
    },
    destroy() {
      hostView = null
    },
  }
}
