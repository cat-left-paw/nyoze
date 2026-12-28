export type ParagraphPlainPendingChangesListener = (pending: boolean) => void

const contentListeners = new Set<() => void>()

/**
 * The text of the field may have changed: typing, composition, commit, cancel, undo. Unlike the listener below,
 * this fires every time and carries no text, so a listener must stay cheap (no document serialization, no App state).
 */
export function subscribeParagraphPlainContent(listener: () => void): () => void {
  contentListeners.add(listener)
  return () => { contentListeners.delete(listener) }
}

/** Notification only. Every decision still reads the controller's synchronous probe. */
export function createParagraphPlainPendingChangesNotifier(read: () => boolean) {
  let previous = false
  const listeners = new Set<ParagraphPlainPendingChangesListener>()
  return {
    check() {
      const next = read()
      if (next !== previous) {
        previous = next
        for (const listener of listeners) listener(next)
      }
      for (const listener of contentListeners) listener()
    },
    subscribe(listener: ParagraphPlainPendingChangesListener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    clear() { listeners.clear() },
  }
}
