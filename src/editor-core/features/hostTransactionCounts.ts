import type { Transaction } from '@tiptap/pm/state'

export type HostTransactionKind =
  | 'content'
  | 'blur-meta'
  | 'focus-meta'
  | 'selection-only'
  | 'other-noncontent'

export type HostTransactionCounts = {
  total: number
  docChanged: number
  blurMeta: number
  focusMeta: number
  selectionOnly: number
  otherNonContent: number
}

export function classifyHostTransaction(
  transaction: Transaction,
): HostTransactionKind {
  if (transaction.docChanged) return 'content'
  if (transaction.getMeta('blur') != null) return 'blur-meta'
  if (transaction.getMeta('focus') != null) return 'focus-meta'
  if (transaction.selectionSet) return 'selection-only'
  return 'other-noncontent'
}

export function noteHostTransaction(
  counts: HostTransactionCounts,
  transaction: Transaction,
): void {
  counts.total += 1
  switch (classifyHostTransaction(transaction)) {
    case 'content':
      counts.docChanged += 1
      break
    case 'blur-meta':
      counts.blurMeta += 1
      break
    case 'focus-meta':
      counts.focusMeta += 1
      break
    case 'selection-only':
      counts.selectionOnly += 1
      break
    case 'other-noncontent':
      counts.otherNonContent += 1
      break
  }
}

export function diffHostTransactionKinds(
  before: HostTransactionCounts,
  after: HostTransactionCounts,
): HostTransactionKind[] {
  const result: HostTransactionKind[] = []
  const append = (kind: HostTransactionKind, count: number) => {
    for (let index = 0; index < count; index += 1) result.push(kind)
  }
  append('content', after.docChanged - before.docChanged)
  append('blur-meta', after.blurMeta - before.blurMeta)
  append('focus-meta', after.focusMeta - before.focusMeta)
  append('selection-only', after.selectionOnly - before.selectionOnly)
  append('other-noncontent', after.otherNonContent - before.otherNonContent)
  return result
}
