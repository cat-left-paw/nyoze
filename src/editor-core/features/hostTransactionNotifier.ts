/**
 * host PM transaction を、host transaction の集計（性能の計測の共有基盤）へ渡す薄い adapter。
 *
 * TipTap の同期的な `onTransaction` 通知だけを入口にし、root と appended を同じ dispatch の
 * batch として記録する。LOCAL-WINDOW-RETIRE1（2026-11）で、Local Window の AUTOARM へ渡していた
 * 入力の cycle・content change・selection の stable point の分類を撤去した（このファイルは
 * 「数えるだけ」になった）。PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeHostTransactionNotice.ts`）。
 */

type HostTransactionLike = {
  docChanged: boolean
  selectionSet?: boolean
  getMeta: (key: string) => unknown
}

export type HostTransactionBatchNotice<T extends HostTransactionLike> = {
  readonly rootTransaction: T
  readonly appendedTransactions: readonly T[]
}

export type HostTransactionSink<T extends HostTransactionLike> = {
  /** 既存のhost transaction counter。全root transactionへ届ける。 */
  noteTransaction: (transaction: T) => void
  /** rootとappendedを同一dispatch batchとして記録する。 */
  noteTransactionBatch?: (notice: HostTransactionBatchNotice<T>) => void
}

export type HostTransactionNotifier<T extends HostTransactionLike> = {
  /** `onTransaction` payload。 */
  noteTransaction: (payload: { transaction: T; appendedTransactions?: readonly T[] }) => void
}

export function createHostTransactionNotifier<T extends HostTransactionLike>(
  sink: HostTransactionSink<T>,
): HostTransactionNotifier<T> {
  return {
    noteTransaction: ({ transaction, appendedTransactions }) => {
      sink.noteTransaction(transaction)
      sink.noteTransactionBatch?.({
        rootTransaction: transaction,
        appendedTransactions: appendedTransactions ?? [],
      })
    },
  }
}
