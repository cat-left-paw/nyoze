/** Existing editor dispatch spans retained after legacy strategy retirement. */
export const EDITOR_PERFORMANCE_SPANS = [
  'markdown-serialize',
  'app-derived-ui',
  'auto-tcy',
] as const

export type EditorPerfSpan = (typeof EDITOR_PERFORMANCE_SPANS)[number]
