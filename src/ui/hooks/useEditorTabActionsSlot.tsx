import type { ReactNode } from "react";
import type { CommandAvailability } from "../../editor-core/types";
import { EditorTabUtilityActions } from "../components/EditorTabUtilityActions";
import type { useAppUiState } from "./useAppUiState";
import type { useSearchUiState } from "./useSearchUiState";
import type { BookPageViewerToolbarAvailability } from "./useBookExportMenuAvailability";
import { EXPORT_PREVIEW_MENU_COMMANDS } from "./useExportPreviewLauncher";
import { isDocumentActionAllowed } from "../../editor-core/features/documentActionBarrier";

type UiState = ReturnType<typeof useAppUiState>;
type SearchUiState = ReturnType<typeof useSearchUiState>;

export type UseEditorTabActionsSlotOptions = {
  ui: UiState;
  search: SearchUiState;
  flushCoreUiSync: (reason: string) => number | undefined;
  toggleParagraphPlainMode: () => void;
  toggleFullPlainEdit: () => void;
  handleToggleWritingMode: () => void;
  headerCommandAvailability: CommandAvailability;
  openPageViewer: () => Promise<void> | void;
  openBookPageViewer: () => Promise<void> | void;
  /** File menu の「PDF・EPUB・Web Book に書き出す…」と同じ入口（`useExportPreviewLauncher`）。 */
  openExportPreviewByCommand: (command: string) => boolean;
  bookPageViewerToolbarAvailability: BookPageViewerToolbarAvailability;
};

/**
 * タブ列右端の非装飾系エディタアクション。「ツールバーを隠す」に追従して
 * 表示/非表示を切り替える（トグル時に unmount することで、開いていた
 * Typewriter / Page Viewer の portal menu も一緒に閉じる）。
 */
export function useEditorTabActionsSlot({
  ui,
  search,
  flushCoreUiSync,
  toggleParagraphPlainMode,
  toggleFullPlainEdit,
  handleToggleWritingMode,
  headerCommandAvailability,
  openPageViewer,
  openBookPageViewer,
  openExportPreviewByCommand,
  bookPageViewerToolbarAvailability,
}: UseEditorTabActionsSlotOptions): ReactNode {
  if (!ui.toolbarVisible) return null;
  return (
    <EditorTabUtilityActions
      uiLanguageMode={ui.uiLanguageMode}
      writingMode={ui.writingMode}
      onToggleWritingMode={handleToggleWritingMode}
      internalDocActive={Boolean(ui.activeTab.internalDocId)}
      searchOpen={search.state.open}
      onOpenSearch={search.openSearch}
      fullPlainEditActive={ui.fullPlainEditActive}
      rubyVisible={ui.rubyVisible}
      onToggleRubyVisible={() => {
        // 局所 IME slot session barrier は `setRubyVisible()` より前に置く。
        // ここで UI state を先に反転させると、中断された切替を 1 回の再操作で
        // 実行できなくなる（UI state だけ反転 → 確定後の再クリックで元へ戻り、
        // core と一致して何も起きない）。effect 側の barrier は防御として残す。
        if (!isDocumentActionAllowed("ruby-visibility-toggle")) return;
        // 全文の同期と変換中の処理の後始末を済ませてから切り替える。
        // EDITOR-LARGE-DOC-GUARD-REMOVE1: 大きな文書の「数秒かかる」確認は撤去済み。
        flushCoreUiSync("ruby-visibility-toggle");
        ui.setRubyVisible((v) => !v);
      }}
      paragraphPlainModeActive={ui.paragraphPlainModeActive}
      onToggleParagraphPlainMode={toggleParagraphPlainMode}
      canParagraphPlain={headerCommandAvailability.canParagraphPlain}
      onToggleFullPlainEdit={toggleFullPlainEdit}
      displaySettingsOpen={ui.displaySettingsOpen}
      onOpenDisplaySettings={() => ui.setDisplaySettingsOpen(true)}
      onOpenDisplaySettingsForTypewriter={() =>
        ui.setDisplaySettingsOpen(true, { expandSection: "typewriter" })
      }
      typewriterModeEnabled={ui.typewriterModeEnabled}
      onTypewriterModeEnabledChange={ui.setTypewriterModeEnabled}
      visualFocusBlockHighlightEnabled={ui.visualFocusBlockHighlightEnabled}
      onVisualFocusBlockHighlightEnabledChange={
        ui.setVisualFocusBlockHighlightEnabled
      }
      visualFocusDimNonFocusedBlocksEnabled={
        ui.visualFocusDimNonFocusedBlocksEnabled
      }
      onVisualFocusDimNonFocusedBlocksEnabledChange={
        ui.setVisualFocusDimNonFocusedBlocksEnabled
      }
      visualFocusCurrentLineHighlightEnabled={
        ui.visualFocusCurrentLineHighlightEnabled
      }
      onVisualFocusCurrentLineHighlightEnabledChange={
        ui.setVisualFocusCurrentLineHighlightEnabled
      }
      onOpenPageViewer={() => void openPageViewer()}
      onOpenBookPageViewer={() => void openBookPageViewer()}
      onOpenExportPreview={() => void openExportPreviewByCommand(EXPORT_PREVIEW_MENU_COMMANDS.document)}
      onOpenBookExportPreview={() => void openExportPreviewByCommand(EXPORT_PREVIEW_MENU_COMMANDS.book)}
      bookPageViewerToolbarAvailability={bookPageViewerToolbarAvailability}
    />
  );
}
