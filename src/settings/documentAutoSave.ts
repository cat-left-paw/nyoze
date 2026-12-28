/**
 * DOCUMENT-AUTOSAVE1: 元のファイルへの自動保存の設定値（既定はオフ）。
 * 値の一覧はここが正本で、main の `settingsSanitizer` もこの一覧を import する（第二の一覧を書かない）。
 * 一覧にない値・型の違い・欠損は `'off'`（気づかないうちに原稿を上書きしない側）。
 */
export const DOCUMENT_AUTOSAVE_VALUES = ['off', 'after-change', 'every-1m', 'every-5m', 'every-10m'] as const

export type DocumentAutoSaveMode = (typeof DOCUMENT_AUTOSAVE_VALUES)[number]

export const DEFAULT_DOCUMENT_AUTOSAVE: DocumentAutoSaveMode = 'off'

export function normalizeDocumentAutoSave(value: unknown): DocumentAutoSaveMode {
  return typeof value === 'string' && (DOCUMENT_AUTOSAVE_VALUES as readonly string[]).includes(value)
    ? (value as DocumentAutoSaveMode)
    : DEFAULT_DOCUMENT_AUTOSAVE
}
