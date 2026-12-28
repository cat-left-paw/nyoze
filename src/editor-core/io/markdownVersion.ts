import type { LineBreakPolicy } from '../types'

/** Identity of the serialized input. No traversal of the Doc or its frontmatter. */
export function createMarkdownVersion() {
  let previous: { doc: object; policy: LineBreakPolicy; preserve: boolean; ruby: boolean } | undefined
  let token = {}
  return {
    invalidate() { previous = undefined },
    read(doc: object, policy: LineBreakPolicy, preserve: boolean, ruby: boolean) {
      if (!previous || previous.doc !== doc || previous.policy !== policy ||
          previous.preserve !== preserve || previous.ruby !== ruby) {
        previous = { doc, policy, preserve, ruby }
        token = {}
      }
      return token
    },
  }
}
