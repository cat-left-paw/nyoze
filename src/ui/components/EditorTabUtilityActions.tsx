import {
  IconEye,
  IconEyeOff,
  IconFileCode,
  IconFileExport,
  IconPilcrow,
  IconPresentation,
  IconSearch,
  IconSettings,
  IconSwitchHorizontal,
  IconSwitchVertical,
} from '@tabler/icons-react'
import type { UiLanguageMode, WritingMode } from '../../settings/types'
import { createUiTextGetter } from '../i18n/uiText'
import type { BookPageViewerToolbarAvailability } from '../hooks/useBookExportMenuAvailability'
import { ToolbarDocumentBookButton } from './ToolbarDocumentBookButton'
import { TypewriterVisualFocusMenu } from './TypewriterVisualFocusMenu'

const ICON_SIZE = 18
const ICON_STROKE = 1.1

/**
 * 中央エディタのタブ列右端に固定表示する、非装飾系のエディタアクション群
 * （書字方向 / 検索 / ルビ表示 / Paragraph Plain / Source Mode /
 * Typewriter・Visual Focus / Display Settings / Page Viewer / 書き出しのプレビュー）。
 *
 * 装飾・本文挿入・ファイル操作は `UnifiedHeader` 側に残り、ここには重複させない。
 * `UnifiedHeader` と同じ callback / disabled / active / aria を再利用するだけで、
 * 各機能自体のロジックは複製しない（Typewriter portal は既存 `TypewriterVisualFocusMenu`
 * を再利用、Page Viewer launcher は呼び出し側 App.tsx の既存経路を再利用）。
 */
export type EditorTabUtilityActionsProps = {
  uiLanguageMode: UiLanguageMode
  writingMode: WritingMode
  onToggleWritingMode: () => void
  /** Built-in read-only internal doc (shortcut reference): 書字方向 / Page Viewer / 書き出しのプレビューを無効化。 */
  internalDocActive?: boolean
  searchOpen: boolean
  onOpenSearch: () => void
  fullPlainEditActive: boolean
  rubyVisible: boolean
  onToggleRubyVisible: () => void
  paragraphPlainModeActive: boolean
  onToggleParagraphPlainMode: () => void
  /** `CommandAvailability.canParagraphPlain` のうち、この button の disabled 判定にだけ使う値。 */
  canParagraphPlain: boolean
  onToggleFullPlainEdit: () => void
  displaySettingsOpen: boolean
  onOpenDisplaySettings: () => void
  onOpenDisplaySettingsForTypewriter: () => void
  typewriterModeEnabled: boolean
  onTypewriterModeEnabledChange: (enabled: boolean) => void
  visualFocusBlockHighlightEnabled: boolean
  onVisualFocusBlockHighlightEnabledChange: (enabled: boolean) => void
  visualFocusDimNonFocusedBlocksEnabled: boolean
  onVisualFocusDimNonFocusedBlocksEnabledChange: (enabled: boolean) => void
  visualFocusCurrentLineHighlightEnabled: boolean
  onVisualFocusCurrentLineHighlightEnabledChange: (enabled: boolean) => void
  /** active document を軽量ページビューアで開く (File menu と同じ `openPageViewer` 経路)。 */
  onOpenPageViewer: () => void
  /** Book 全体をページビューアで開く (File menu と同じ `openBookPageViewer` 経路)。 */
  onOpenBookPageViewer: () => void
  /** この文書の書き出しのプレビューを開く（File menu と同じ経路）。 */
  onOpenExportPreview: () => void
  /** Book 全体の書き出しのプレビューを開く（File menu と同じ経路）。 */
  onOpenBookExportPreview: () => void
  /** Book body 章のときだけ、対象を選ぶメニューを出す availability（checking/unavailable では押すとすぐに開く）。 */
  bookPageViewerToolbarAvailability: BookPageViewerToolbarAvailability
}

export function EditorTabUtilityActions({
  uiLanguageMode,
  writingMode,
  onToggleWritingMode,
  internalDocActive = false,
  searchOpen,
  onOpenSearch,
  fullPlainEditActive,
  rubyVisible,
  onToggleRubyVisible,
  paragraphPlainModeActive,
  onToggleParagraphPlainMode,
  canParagraphPlain,
  onToggleFullPlainEdit,
  displaySettingsOpen,
  onOpenDisplaySettings,
  onOpenDisplaySettingsForTypewriter,
  typewriterModeEnabled,
  onTypewriterModeEnabledChange,
  visualFocusBlockHighlightEnabled,
  onVisualFocusBlockHighlightEnabledChange,
  visualFocusDimNonFocusedBlocksEnabled,
  onVisualFocusDimNonFocusedBlocksEnabledChange,
  visualFocusCurrentLineHighlightEnabled,
  onVisualFocusCurrentLineHighlightEnabledChange,
  onOpenPageViewer,
  onOpenBookPageViewer,
  onOpenExportPreview,
  onOpenBookExportPreview,
  bookPageViewerToolbarAvailability,
}: EditorTabUtilityActionsProps) {
  const t = createUiTextGetter(uiLanguageMode)
  const isVertical = writingMode === 'vertical-rl'
  const bookAvailable = bookPageViewerToolbarAvailability.kind === 'available'

  return (
    <>
      <button
        className='toolbar-btn-icon-only'
        onClick={onToggleWritingMode}
        disabled={internalDocActive}
        type='button'
        data-tooltip={isVertical ? t('editor.switchHorizontal') : t('editor.switchVertical')}
        aria-label={isVertical ? t('editor.switchHorizontal') : t('editor.switchVertical')}
      >
        {isVertical ? (
          <IconSwitchVertical size={ICON_SIZE} stroke={ICON_STROKE} />
        ) : (
          <IconSwitchHorizontal size={ICON_SIZE} stroke={ICON_STROKE} />
        )}
      </button>
      <span className='toolbar-sep'>|</span>
      <button
        className={`toolbar-btn-icon-only${searchOpen ? ' toggle-active' : ''}`}
        onClick={onOpenSearch}
        type='button'
        disabled={fullPlainEditActive}
        data-tooltip={t('common.search')}
        aria-label={t('common.search')}
        aria-pressed={searchOpen}
      >
        <IconSearch size={ICON_SIZE} stroke={ICON_STROKE} />
      </button>
      <button
        className={`toolbar-btn-icon-only${rubyVisible ? ' toggle-active' : ''}`}
        onClick={onToggleRubyVisible}
        type='button'
        data-tooltip={t('editor.rubyView')}
        aria-label={t('editor.rubyView')}
        aria-pressed={rubyVisible}
      >
        {rubyVisible ? (
          <IconEye size={ICON_SIZE} stroke={ICON_STROKE} />
        ) : (
          <IconEyeOff size={ICON_SIZE} stroke={ICON_STROKE} />
        )}
      </button>
      <button
        className={`toolbar-btn-icon-only${paragraphPlainModeActive ? ' toggle-active' : ''}`}
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onToggleParagraphPlainMode}
        disabled={
          fullPlainEditActive || (!canParagraphPlain && !paragraphPlainModeActive) || internalDocActive
        }
        type='button'
        data-tooltip={t('editor.paragraphPlain')}
        aria-label={t('editor.paragraphPlain')}
        aria-pressed={paragraphPlainModeActive}
      >
        <IconPilcrow size={ICON_SIZE} stroke={ICON_STROKE} />
      </button>
      <button
        className={`toolbar-btn-icon-only${fullPlainEditActive ? ' toggle-active' : ''}`}
        onClick={onToggleFullPlainEdit}
        disabled={paragraphPlainModeActive || internalDocActive}
        type='button'
        data-tooltip={t('editor.sourceMode')}
        aria-label={t('editor.sourceMode')}
        aria-pressed={fullPlainEditActive}
      >
        <IconFileCode size={ICON_SIZE} stroke={ICON_STROKE} />
      </button>
      <span className='toolbar-sep'>|</span>
      <TypewriterVisualFocusMenu
        uiLanguageMode={uiLanguageMode}
        typewriterModeEnabled={typewriterModeEnabled}
        onTypewriterModeEnabledChange={onTypewriterModeEnabledChange}
        visualFocusBlockHighlightEnabled={visualFocusBlockHighlightEnabled}
        onVisualFocusBlockHighlightEnabledChange={onVisualFocusBlockHighlightEnabledChange}
        visualFocusDimNonFocusedBlocksEnabled={visualFocusDimNonFocusedBlocksEnabled}
        onVisualFocusDimNonFocusedBlocksEnabledChange={onVisualFocusDimNonFocusedBlocksEnabledChange}
        visualFocusCurrentLineHighlightEnabled={visualFocusCurrentLineHighlightEnabled}
        onVisualFocusCurrentLineHighlightEnabledChange={
          onVisualFocusCurrentLineHighlightEnabledChange
        }
        onOpenDisplaySettingsForTypewriter={onOpenDisplaySettingsForTypewriter}
      />
      <button
        className={`toolbar-btn-icon-only${displaySettingsOpen ? ' toggle-active' : ''}`}
        onClick={onOpenDisplaySettings}
        onMouseDown={(e) => e.preventDefault()}
        type='button'
        // P3-EXP1: 表示設定は局所IME Preview の停止 / 復旧導線を含む。開く操作自体が
        // active session を終了させないよう制御面として marking し、mousedown の
        // 既定 focus 移動も止めて閉じたあと編集面へ focus が戻るようにする。
        data-local-ime-control-surface='true'
        data-tooltip={t('editor.viewSettings')}
        aria-label={t('editor.viewSettings')}
        aria-pressed={displaySettingsOpen}
      >
        <IconSettings size={ICON_SIZE} stroke={ICON_STROKE} />
      </button>
      <ToolbarDocumentBookButton
        action='open-page-viewer'
        icon={<IconPresentation size={ICON_SIZE} stroke={ICON_STROKE} />}
        label={t('menu.pageViewer')}
        disabled={internalDocActive}
        bookAvailable={bookAvailable}
        menuLabel={t('toolbar.pageViewerTargetMenu.menuAriaLabel')}
        documentLabel={t('toolbar.pageViewerTargetMenu.openDocument')}
        bookLabel={t('toolbar.pageViewerTargetMenu.openBook')}
        onOpenDocument={onOpenPageViewer}
        onOpenBook={onOpenBookPageViewer}
      />
      <ToolbarDocumentBookButton
        action='open-export-preview'
        icon={<IconFileExport size={ICON_SIZE} stroke={ICON_STROKE} />}
        label={t('menu.exportToPublication')}
        disabled={internalDocActive}
        bookAvailable={bookAvailable}
        menuLabel={t('toolbar.exportPreviewTargetMenu.menuAriaLabel')}
        documentLabel={t('toolbar.exportPreviewTargetMenu.openDocument')}
        bookLabel={t('toolbar.exportPreviewTargetMenu.openBook')}
        onOpenDocument={onOpenExportPreview}
        onOpenBook={onOpenBookExportPreview}
      />
    </>
  )
}
