/** Local Window と renderer Edit menu routing が共有する typed command result。 */
export type EditMenuOperation = 'undo' | 'redo' | 'select-all'

const EDIT_MENU_OPERATIONS: readonly EditMenuOperation[] = [
  'undo',
  'redo',
  'select-all',
]

export function isEditMenuOperation(
  value: unknown,
): value is EditMenuOperation {
  return (
    typeof value === 'string' &&
    (EDIT_MENU_OPERATIONS as readonly string[]).includes(value)
  )
}

export type EditMenuBlockedReason =
  | 'composing'
  | 'busy'
  | 'recovery-required'
  | 'state-mismatch'

export type EditMenuCommandResult =
  | {
      status: 'handled'
      operation: EditMenuOperation
      transactionCount: number
      noop: boolean
    }
  | { status: 'not-active' }
  | { status: 'blocked'; reason: EditMenuBlockedReason }
  | {
      status: 'failed'
      retainedOperation: EditMenuOperation
      reason: 'guard-rejected' | 'command-rejected' | 'dispatch-failed'
    }

export function shouldFallBackToNormalEditingForEditMenuCommand(
  result: EditMenuCommandResult,
): boolean {
  return result.status === 'not-active'
}
