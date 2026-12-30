import type { DocumentType } from "../../editor-core/io/frontmatterDocumentSettings";
import type { UiLanguageMode } from "../../settings/types";
import { fillUiText, readCurrentUiLanguageMode } from "../i18n/currentUiText";
import { createUiTextGetter } from "../i18n/uiText";

type DocumentTypeNoticeOptions = {
  changed: boolean;
  dirty: boolean;
};

export function formatDocumentTypeLabel(
  type: DocumentType,
  mode: UiLanguageMode = "mixed",
): string {
  const t = createUiTextGetter(mode);
  if (type === "novel") return t("documentType.label.novel");
  if (type === "article") return t("documentType.label.article");
  return t("documentType.label.unset");
}

/** Document Type は文書の性格・改行スタイルを表す（表示方向ではない）。 */
export function formatDocumentTypeSublabel(
  type: DocumentType,
  mode: UiLanguageMode = "mixed",
): string {
  const t = createUiTextGetter(mode);
  if (type === "novel") return t("documentType.sublabel.novel", "helper");
  if (type === "article") return t("documentType.sublabel.article", "helper");
  return t("documentType.sublabel.unset", "helper");
}

/** Document Settings の文書タイプ help icon tooltip 用。 */
function formatTypeHintForTooltip(line: string): string {
  const separator = " — ";
  const index = line.indexOf(separator);
  if (index === -1) return line;
  return `${line.slice(0, index + separator.length - 1)}\n${line.slice(index + separator.length)}`;
}

export function formatDocumentTypeHelpTooltip(mode: UiLanguageMode): string {
  const t = createUiTextGetter(mode);
  return [
    t("documentSettings.documentType", "helper"),
    formatTypeHintForTooltip(t("documentSettings.typeHint.novel")),
    formatTypeHintForTooltip(t("documentSettings.typeHint.article")),
  ].join("\n\n");
}

export function formatDocumentTypeOverrideHelp(mode: UiLanguageMode = "mixed"): string {
  return createUiTextGetter(mode)("documentType.overrideHelp", "helper");
}

export function formatDocumentTypeHeaderTooltip(
  _type: DocumentType,
  _hasOverride: boolean,
  mode?: UiLanguageMode,
): string {
  if (!mode) return "Open Document Metadata";
  return createUiTextGetter(mode)("documentSettings.openPanel");
}

/** 変更の確認の題。`mode` を省くと、今の UI の言語（SMALL-FIXES3）。 */
export function formatDocumentTypeConfirmTitle(
  type: DocumentType,
  mode: UiLanguageMode = readCurrentUiLanguageMode(),
): string {
  const t = createUiTextGetter(mode);
  if (type === "article") return t("documentTypeChange.titleArticle");
  if (type === "novel") return t("documentTypeChange.titleNovel");
  return t("documentTypeChange.titleUnset");
}

export function formatDocumentTypeConfirmNote(
  type: DocumentType,
  mode: UiLanguageMode = readCurrentUiLanguageMode(),
): string {
  const t = createUiTextGetter(mode);
  if (type === "article") return t("documentTypeChange.noteArticle", "helper");
  if (type === null) return t("documentTypeChange.noteUnset", "helper");
  return t("documentTypeChange.noteOther", "helper");
}

export function formatDocumentTypeNoticeMessage(
  type: DocumentType,
  options: DocumentTypeNoticeOptions,
  mode: UiLanguageMode = readCurrentUiLanguageMode(),
): string {
  const t = createUiTextGetter(mode);
  const subject =
    type === "article"
      ? t("documentTypeNotice.subjectArticle", "helper")
      : type === "novel"
        ? t("documentTypeNotice.subjectNovel", "helper")
        : t("documentTypeNotice.subjectUnset", "helper");
  const template = options.changed
    ? t("documentTypeNotice.changed", "helper")
    : options.dirty
      ? t("documentTypeNotice.dirty", "helper")
      : t("documentTypeNotice.same", "helper");
  return fillUiText(template, { subject });
}
