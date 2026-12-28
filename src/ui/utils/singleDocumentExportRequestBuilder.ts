/**
 * PUBLICATION-EXPORT-S1: 単体の文書の外部出力の要求を、renderer で組み立てる（S4・S5 の入口から使う。今はどこからも呼ばない）。
 *
 * 順は次のとおりで、入れ替えない:
 *   1. 出力の gate（組み込みの文書・Source Mode・Paragraph Plain・document-action barrier。段階 C の判定）。止まったら何も読まない。
 *   2. `flushDeferredUiSync`（後回しの全文の同期を済ませる）。
 *   3. エディタに入っている文書が対象のタブであることを、`documentIdentity`（`saveTargetIdentity.ts`）の記録で確かめる。
 *      tab id と `documentInstanceId` の両方を照合する（`SAVE-TARGET-IDENTITY1`。render の時点の closure の値を使わない）。
 *   4. `peekMarkdown()`（保存で書かれる文字列。frontmatter を含む）と、読み方（実効の改行の方式・Markdown options・ルビ）を読む。
 *
 * 対象のタブ（`target.tab`）は、呼び出し側がその場の同期の記録（`readTabs()`・`readActiveTabId()`）から渡す。
 * 題名・著者・訳者は、今の書き出しと同じく `frontmatterFields` から取る（題名が無ければタブの題名から拡張子を除く）。
 *
 * PUBLICATION-EXPORT-S7b: 題名・著者・訳者の上限（main の検査と同じ `MAX_EXPORT_REQUEST_TEXT_LENGTH`）は、書き出しの設定の対話を
 * 開く前・プレビューの窓を開く前に `findExportMetadataOverLimit` で確かめる。値は要求と同じ関数（`resolveExportRequestCredits`）で
 * 作り、上限の判定を 2 か所に書かない。main の検査は安全網として残す。
 */
import type { FrontmatterFields } from '../../editor-core/io/frontmatter'
import {
  DEFAULT_EXPORT_LANGUAGE,
  MAX_EXPORT_REQUEST_TEXT_LENGTH,
  type ExportWritingMode,
  type SingleDocumentExportRequest,
} from '../../editor-core/export/singleDocumentExportRequest'
import type { LineBreakPolicy, MarkdownDocumentOptions } from '../../editor-core/types'
import { matchesDocumentIdentity, type DocumentIdentity } from './saveTargetIdentity'

/** 出力の gate の結果。止める理由の文字列は呼び出し側の gate が決める。 */
export type SingleDocumentExportGateResult = { kind: 'ready' } | { kind: 'blocked'; reason: string }

/** 要求を組み立てるときに読む、エディタの値。 */
export type SingleDocumentExportCoreReader = {
  peekMarkdown(): string
  getLineBreakPolicy(): LineBreakPolicy
  getDocumentMarkdownOptions(): MarkdownDocumentOptions
  isRubyEnabled(): boolean
}

export type SingleDocumentExportTarget = {
  tab: {
    id: string
    documentInstanceId: string
    title: string
    frontmatterFields: Pick<FrontmatterFields, 'title' | 'author' | 'translator'>
  }
  writingMode: ExportWritingMode
  /** BCP 47。無ければ `'ja'`。 */
  language?: string
}

export type SingleDocumentExportRequestPorts = {
  gate: () => SingleDocumentExportGateResult
  flushDeferredUiSync: (reason: string) => void
  readEditorDocument: () => DocumentIdentity | null
  readCore: () => SingleDocumentExportCoreReader | null
}

export type SingleDocumentExportRequestBuild =
  | { ok: true; request: SingleDocumentExportRequest }
  | { ok: false; reason: 'gate-blocked'; gateReason: string }
  | { ok: false; reason: 'editor-document-mismatch' | 'core-unavailable' }

/** `flushDeferredUiSync` へ渡す理由。 */
export const SINGLE_DOCUMENT_EXPORT_FLUSH_REASON = 'single-document-export-request'

/** タブの題名（ファイル名）から拡張子を除く（Web Book の書き出しと同じ）。 */
export function deriveExportTitleFromTabTitle(tabTitle: string): string {
  const dot = tabTitle.lastIndexOf('.')
  return dot > 0 ? tabTitle.slice(0, dot) : tabTitle
}

function credit(value: string | undefined): string[] {
  return value ? [value] : []
}

/** 題名・著者・訳者を作る元の値（タブの題名と frontmatter）。 */
export type ExportCreditSource = {
  title: string
  frontmatterFields: Pick<FrontmatterFields, 'title' | 'author' | 'translator'>
}

/** 要求の題名・著者・訳者（要求を作る関数と、上限の事前の確かめが共有する）。 */
export function resolveExportRequestCredits(source: ExportCreditSource): Pick<SingleDocumentExportRequest, 'title'> & {
  authors: string[]
  translators: string[]
} {
  const fields = source.frontmatterFields
  return {
    title: fields.title ? fields.title : deriveExportTitleFromTabTitle(source.title),
    authors: credit(fields.author),
    translators: credit(fields.translator),
  }
}

export type ExportMetadataField = 'title' | 'author' | 'translator'

/** 上限を超えた項目と、その長さ（main の検査と同じく、文字列の `length`）。 */
export type ExportMetadataOverLimit = { field: ExportMetadataField; length: number }

/**
 * 題名・著者・訳者のうち、main の検査の上限（`MAX_EXPORT_REQUEST_TEXT_LENGTH`）を超えるもの（題名・著者・訳者の順）。空なら
 * 上限の中。テキストの書き出しの `documentInfoTitle`（frontmatter の `title` か空）は、題名が上限の中なら必ず上限の中になる
 * （frontmatter の `title` があれば題名はそれ自身）ので、別に確かめない（試験が main の検査との一致を総当たりで固定する）。
 */
export function findExportMetadataOverLimit(source: ExportCreditSource): ExportMetadataOverLimit[] {
  const credits = resolveExportRequestCredits(source)
  const found: ExportMetadataOverLimit[] = []
  const check = (field: ExportMetadataField, value: string) => {
    if (value.length > MAX_EXPORT_REQUEST_TEXT_LENGTH) found.push({ field, length: value.length })
  }
  check('title', credits.title)
  for (const author of credits.authors) check('author', author)
  for (const translator of credits.translators) check('translator', translator)
  return found
}

export function buildSingleDocumentExportRequest(
  target: SingleDocumentExportTarget,
  ports: SingleDocumentExportRequestPorts,
): SingleDocumentExportRequestBuild {
  const gate = ports.gate()
  if (gate.kind !== 'ready') return { ok: false, reason: 'gate-blocked', gateReason: gate.reason }

  ports.flushDeferredUiSync(SINGLE_DOCUMENT_EXPORT_FLUSH_REASON)

  if (!matchesDocumentIdentity(ports.readEditorDocument(), target.tab)) {
    return { ok: false, reason: 'editor-document-mismatch' }
  }
  const core = ports.readCore()
  if (!core) return { ok: false, reason: 'core-unavailable' }

  const markdown = core.peekMarkdown()
  const options = core.getDocumentMarkdownOptions()
  const credits = resolveExportRequestCredits(target.tab)
  return {
    ok: true,
    request: {
      markdown,
      lineBreakPolicy: core.getLineBreakPolicy(),
      markdownOptions: { preserveEmptyParagraphs: options.preserveEmptyParagraphs === true },
      enableRuby: core.isRubyEnabled(),
      writingMode: target.writingMode,
      title: credits.title,
      authors: credits.authors,
      translators: credits.translators,
      language: target.language ? target.language : DEFAULT_EXPORT_LANGUAGE,
    },
  }
}
