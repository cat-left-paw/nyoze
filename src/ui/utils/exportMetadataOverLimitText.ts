/**
 * PUBLICATION-EXPORT-S7b: 題名・著者・訳者が上限を超えたときの知らせの文（純粋）。書き出しの設定の対話の中の文と、プレビューの窓を
 * 開く前の知らせが使う。上限の数は main の検査と同じ定数（`MAX_EXPORT_REQUEST_TEXT_LENGTH`）から入れ、文に数を直接書かない。
 */
import { MAX_EXPORT_REQUEST_TEXT_LENGTH } from '../../editor-core/export/singleDocumentExportRequest'
import type { UiLanguageMode } from '../../settings/types'
import { getUiText } from '../i18n/uiText'
import type { ExportMetadataField, ExportMetadataOverLimit } from './singleDocumentExportRequestBuilder'

const FIELD_KEYS = {
  title: 'export.metadataFieldTitle',
  author: 'export.metadataFieldAuthor',
  translator: 'export.metadataFieldTranslator',
} as const satisfies Record<ExportMetadataField, string>

export type ExportMetadataOverLimitMessageKey = 'export.metadataOverLimitDialog' | 'export.metadataOverLimitPreview'

export function formatExportMetadataOverLimit(
  mode: UiLanguageMode,
  key: ExportMetadataOverLimitMessageKey,
  items: readonly ExportMetadataOverLimit[],
): string {
  const counts = items
    .map((item) => getUiText(mode, 'export.metadataOverLimitCount')
      .replace('{field}', getUiText(mode, FIELD_KEYS[item.field]))
      .replace('{length}', String(item.length)))
    .join(getUiText(mode, 'export.metadataOverLimitSeparator'))
  return getUiText(mode, key).replace('{max}', String(MAX_EXPORT_REQUEST_TEXT_LENGTH)).replace('{counts}', counts)
}
