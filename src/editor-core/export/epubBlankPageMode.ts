export type EpubBlankPageMode = 'page-break' | 'include'

export const DEFAULT_EPUB_BLANK_PAGE_MODE: EpubBlankPageMode = 'page-break'

export function isEpubBlankPageMode(value: unknown): value is EpubBlankPageMode {
  return value === 'page-break' || value === 'include'
}
