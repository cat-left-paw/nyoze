import { UI_TEXT_MESSAGES } from './uiTextRegistryMessages'

export type UiTextLocale = 'ja' | 'en'
export type UiTextVariant = 'label' | 'tooltip' | 'helper' | 'body'

export type UiTextLocalizedValue = Record<UiTextLocale, string>

export type UiTextEntry = {
  label: UiTextLocalizedValue
  tooltip?: UiTextLocalizedValue
  helper?: UiTextLocalizedValue
  /**
   * 本文側の表示文字列。mixed モードでも日本語ラベルを使いたい箇所（役割ラベルなど）で
   * `t(key, 'body')` として参照する。エントリ側は定義不要（label にフォールバック）。
   * {@link resolveUiTextLocale} で mixed → 'ja' に解決される。
   */
  body?: UiTextLocalizedValue
}

export const UI_TEXT_REGISTRY = {
  ...UI_TEXT_MESSAGES,
  'common.menu': {
    label: { ja: 'メニュー', en: 'Menu' },
  },
  'common.open': {
    label: { ja: '開く', en: 'Open' },
  },
  'common.close': {
    label: { ja: '閉じる', en: 'Close' },
  },
  'common.minimize': {
    label: { ja: '最小化', en: 'Minimize' },
  },
  'common.search': {
    label: { ja: '検索', en: 'Search' },
  },
  'common.load': {
    label: { ja: '読み込む', en: 'Load' },
  },
  'common.openFile': {
    // 書庫管理が主導線になったため、toolbar / File メニューの通常 open は
    // 「単独ファイルを開く」寄りにする。フォルダを書庫として使う導線は
    // 書庫管理 (library.menuOpen) 側に寄せ、ここでは folder open を主役にしない。
    label: { ja: 'ファイルを開く', en: 'Open File' },
    tooltip: {
      ja: 'ファイルを開く',
      en: 'Open File',
    },
  },
  'common.newDocument': {
    label: { ja: '新しい文書', en: 'New Document' },
  },
  'common.save': {
    label: { ja: '保存', en: 'Save' },
    tooltip: {
      ja: '現在の内容を保存します',
      en: 'Save the current content',
    },
  },
  'common.saveAs': {
    label: { ja: '名前を付けて保存', en: 'Save As' },
  },
  'common.unsaved': {
    label: { ja: '未保存', en: 'Unsaved' },
  },
  'common.undo': {
    label: { ja: '元に戻す', en: 'Undo' },
  },
  'common.redo': {
    label: { ja: 'やり直す', en: 'Redo' },
  },
  'common.cut': {
    label: { ja: '切り取り', en: 'Cut' },
  },
  'common.copy': {
    label: { ja: 'コピー', en: 'Copy' },
  },
  'common.paste': {
    label: { ja: '貼り付け', en: 'Paste' },
  },
  'common.selectAll': {
    label: { ja: 'すべて選択', en: 'Select All' },
  },
  'common.openInNewTab': {
    label: { ja: '新しいタブで開く', en: 'Open in New Tab' },
  },
  'common.rename': {
    label: { ja: '名前を変更', en: 'Rename' },
  },
  'common.delete': {
    label: { ja: '削除', en: 'Delete' },
  },
  'common.cancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'common.quit': {
    label: { ja: '終了', en: 'Quit' },
  },
  'common.about': {
    label: { ja: 'About', en: 'About' },
  },
  'common.hide': {
    label: { ja: '隠す', en: 'Hide' },
  },
  'common.hideOthers': {
    label: { ja: 'ほかを隠す', en: 'Hide Others' },
  },
  'common.showAll': {
    label: { ja: 'すべて表示', en: 'Show All' },
  },
  'common.services': {
    label: { ja: 'サービス', en: 'Services' },
  },
  'common.zoom': {
    label: { ja: 'ズーム', en: 'Zoom' },
  },
  'common.reset': {
    label: { ja: 'リセット', en: 'Reset' },
  },
  'common.resetToDefault': {
    label: { ja: '標準に戻す', en: 'Reset to default' },
  },
  'common.resetToThemeDefault': {
    label: { ja: 'テーマ指定に戻す', en: 'Reset to theme default' },
  },
  'common.resetToThemeColor': {
    label: { ja: 'テーマ指定色に戻す', en: 'Reset to theme color' },
  },
  'common.register': {
    label: { ja: '登録', en: 'Register' },
  },
  'common.remove': {
    label: { ja: '削除', en: 'Remove' },
  },
  'common.standard': {
    label: { ja: '標準', en: 'Standard' },
  },
  'common.custom': {
    label: { ja: 'カスタム', en: 'Custom' },
  },
  'common.show': {
    label: { ja: '表示する', en: 'Show' },
  },
  'common.enable': {
    label: { ja: '有効', en: 'Enable' },
  },
  'common.check': {
    label: { ja: '確認', en: 'Check' },
  },
  'common.builtin': {
    label: { ja: '標準', en: 'Built-in' },
  },
  'font.mincho': {
    label: { ja: '明朝体', en: 'Mincho' },
  },
  'font.gothic': {
    label: { ja: 'ゴシック体', en: 'Gothic' },
  },
  'font.sameAsBody': {
    label: { ja: '本文と同じ', en: 'Same as body' },
  },
  'pane.outline': {
    label: { ja: 'アウトライン', en: 'Outline' },
  },
  'pane.document': {
    label: { ja: '文書メタデータ', en: 'Document Metadata' },
    helper: {
      ja: 'frontmatter のメタデータと文書単位の表示設定を編集します',
      en: 'Edit frontmatter metadata and document-specific display settings',
    },
  },
  'pane.notes': {
    label: { ja: '付箋', en: 'Notes' },
  },
  'pane.project': {
    label: { ja: '作品', en: 'Project' },
    helper: {
      ja: '同じ作品内のブックと資料を参照します',
      en: 'Browse books and materials in the same project',
    },
  },
  'pane.theme': {
    label: { ja: '表示', en: 'Theme' },
  },
  'projectPanel.heading': {
    label: { ja: '作品', en: 'Project' },
  },
  'projectPanel.refresh': {
    label: { ja: '更新', en: 'Refresh' },
  },
  'projectPanel.switcherToggle': {
    label: { ja: '作品を切り替える', en: 'Switch project' },
  },
  'projectPanel.switcherTitle': {
    label: { ja: '作品一覧', en: 'Projects' },
  },
  'projectPanel.switcherRefresh': {
    label: { ja: '一覧を更新', en: 'Refresh list' },
  },
  'projectPanel.switcherLoading': {
    label: { ja: '読み込み中…', en: 'Loading…' },
  },
  'projectPanel.switcherEmpty': {
    label: { ja: '作品が見つかりません', en: 'No projects found' },
  },
  'projectPanel.switcherUnavailable': {
    label: { ja: '作品一覧を表示できません', en: 'Project list is unavailable' },
  },
  'projectPanel.switcherError': {
    label: { ja: '作品一覧を取得できませんでした', en: 'Failed to load the project list' },
  },
  'projectPanel.switcherCurrent': {
    label: { ja: '現在', en: 'Current' },
  },
  'projectPanel.switcherManifestYes': {
    label: { ja: 'Book 構成あり', en: 'Has Book registry' },
  },
  'projectPanel.switcherManifestNo': {
    label: { ja: 'Book 構成なし', en: 'No Book registry' },
  },
  'projectPanel.loading': {
    label: { ja: '読み込み中…', en: 'Loading…' },
  },
  'projectPanel.unavailable': {
    label: {
      ja: 'この文書では作品情報を表示できません',
      en: 'Project info is unavailable for this document',
    },
  },
  'projectPanel.notInProject': {
    label: {
      ja: 'この文書は作品に属していません',
      en: 'This document is not in a project',
    },
  },
  'projectPanel.error': {
    label: {
      ja: '作品情報を読み込めませんでした',
      en: 'Could not load project info',
    },
  },
  'projectPanel.books': {
    label: { ja: 'ブック', en: 'Books' },
  },
  'projectPanel.booksEmpty': {
    label: {
      ja: 'この作品にはブックがありません',
      en: 'No books in this project',
    },
  },
  'projectPanel.bookBodyEmpty': {
    label: {
      ja: 'このBookには本文ファイルが登録されていません',
      en: 'No body files are registered in this book.',
    },
  },
  'projectPanel.currentBookMissing': {
    label: {
      ja: '現在のファイルはブックに属していません',
      en: 'The current file does not belong to a book',
    },
  },
  'registry.fileNotFound': {
    label: { ja: 'ファイルが見つかりません', en: 'File not found' },
    tooltip: {
      ja: '登録情報は残っていますが、ファイルが見つかりません',
      en: 'Registry entry remains but the file was not found',
    },
  },
  'projectPanel.missingBodyItemHint': {
    label: {
      ja: '登録は残っていますが、ファイルが見つかりません',
      en: 'Registered but file not found',
    },
    tooltip: {
      ja: '登録は残っていますが、ファイルが見つかりません。通常タブでは開けず、Outline / 前後章ナビの対象にもなりません。整理するには登録解除を使ってください。',
      en: 'Registered but file not found. Cannot open or use in outline/navigation. Use Unregister to remove the entry.',
    },
    helper: {
      ja: '登録は残っていますが、ファイルが見つかりません。通常タブでは開けず、Outline / 前後章ナビの対象にもなりません。整理するには登録解除を使ってください。',
      en: 'Registered but file not found. Cannot open or use in outline/navigation. Use Unregister to remove the entry.',
    },
  },
  'projectPanel.missingMaterialHint': {
    label: {
      ja: '登録は残っていますが、ファイルが見つかりません',
      en: 'Registered but file not found',
    },
    tooltip: {
      ja: '登録は残っていますが、ファイルが見つかりません。preview / 簡易編集は使えません。整理するには登録解除を使ってください。',
      en: 'Registered but file not found. Preview and editing are unavailable. Use Unregister to clean up.',
    },
    helper: {
      ja: '登録は残っていますが、ファイルが見つかりません。preview / 簡易編集は使えません。整理するには登録解除を使ってください。',
      en: 'Registered but file not found. Preview and editing are unavailable. Use Unregister to clean up.',
    },
  },
  'projectPanel.materialsHeading': {
    label: { ja: '資料', en: 'Materials' },
  },
  'projectPanel.materialsEmpty': {
    label: {
      ja: 'この作品には資料がありません',
      en: 'No materials in this project',
    },
  },
  'projectPanel.materialsFilterLabel': {
    label: { ja: '資料の絞り込み', en: 'Filter materials' },
  },
  'projectPanel.materialsFilterEmpty': {
    label: {
      ja: 'この条件に合う資料はありません',
      en: 'No materials match this filter',
    },
  },
  'projectPanel.filterAll': {
    label: { ja: '全て', en: 'All' },
  },
  'projectPanel.sectionEmpty': {
    label: { ja: '（なし）', en: '(none)' },
  },
  'projectPanel.role.synopsis': {
    label: { ja: '梗概', en: 'Synopsis' },
  },
  'projectPanel.role.character': {
    label: { ja: '人物', en: 'Characters' },
  },
  'projectPanel.role.setting': {
    label: { ja: '設定', en: 'Settings' },
  },
  'projectPanel.role.material': {
    label: { ja: '資料', en: 'Materials' },
  },
  'projectPanel.role.unsorted': {
    label: { ja: '未整理', en: 'Unsorted' },
  },
  'projectPanel.preview': {
    label: { ja: 'プレビュー', en: 'Preview' },
  },
  'projectPanel.resize': {
    label: {
      ja: 'ドラッグで一覧とプレビューの高さを調整',
      en: 'Drag to resize list and preview',
    },
  },
  'projectPanel.modePreview': {
    label: { ja: 'プレビュー', en: 'Preview' },
  },
  'projectPanel.modeEdit': {
    label: { ja: '編集', en: 'Edit' },
  },
  'projectPanel.save': {
    label: { ja: '保存', en: 'Save' },
  },
  'projectPanel.cancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'projectPanel.editSaving': {
    label: { ja: '保存中…', en: 'Saving…' },
  },
  'projectPanel.editDirty': {
    label: { ja: '未保存', en: 'Unsaved' },
  },
  'projectPanel.editTextareaLabel': {
    label: { ja: '資料の Markdown 編集', en: 'Edit material Markdown' },
  },
  'projectPanel.editLeaveBlocked': {
    label: {
      ja: '未保存の変更があります。保存またはキャンセルしてください。',
      en: 'You have unsaved changes. Save or cancel first.',
    },
  },
  // RELEASE-FIX1 A5: 右ペインに保存していない下書きがあって、窓を閉じる・終了するのを止めた時の知らせ。
  'projectPanel.closeBlocked.asset': {
    label: {
      ja: '作品タブの資料に、保存していない変更があります。保存するか取り消してから、閉じてください。',
      en: 'There are unsaved changes to a material in the Project tab. Save or cancel them before closing.',
    },
  },
  'projectPanel.closeBlocked.metadata': {
    label: {
      ja: '作品タブに、保存していない変更があります。保存するか取り消してから、閉じてください。',
      en: 'There are unsaved changes in the Project tab. Save or cancel them before closing.',
    },
  },
  'documentNotes.closeBlocked': {
    label: {
      ja: '編集中の付箋に、保存していない変更があります。保存するか取り消してから、閉じてください。',
      en: 'There are unsaved changes to a sticky note you are editing. Save or cancel them before closing.',
    },
  },
  'projectPanel.editDisabledOpenInCenter': {
    label: {
      ja: '中央で開いているため簡易編集できません',
      en: 'Open in the center editor — simple edit disabled',
    },
    tooltip: {
      ja: 'この資料は中央エディタで開いています。二重編集を避けるため、ここでは編集できません。中央で編集してください。',
      en: 'This material is open in the center editor. To avoid editing it in two places, edit it there instead.',
    },
  },
  'projectPanel.editCenterLocked': {
    label: {
      ja: 'この資料は中央エディタで開かれました。二重編集を避けるため、ここでは編集できません。未保存の変更は保持しています。',
      en: 'This material is now open in the center editor. Editing here is disabled to avoid two edit surfaces. Your unsaved changes are kept.',
    },
  },
  'projectPanel.editLoadError': {
    label: {
      ja: '資料ファイルを読み込めませんでした。',
      en: 'Could not load the material file.',
    },
  },
  'projectPanel.editSaveError': {
    label: {
      ja: '保存に失敗しました。編集内容は保持されています。',
      en: 'Save failed. Your edits are kept.',
    },
  },
  'projectPanel.editConflict': {
    label: {
      ja: 'ファイルが外部で変更されています。上書きすると外部の変更が失われます。',
      en: 'The file changed outside the app. Overwriting will discard those changes.',
    },
  },
  'projectPanel.editReload': {
    label: { ja: '再読み込み', en: 'Reload' },
  },
  'projectPanel.editOverwrite': {
    label: { ja: '現在の編集で上書き保存', en: 'Overwrite with my edits' },
  },
  'projectPanel.previewEmpty': {
    label: {
      ja: '資料を選択するとプレビューを表示します',
      en: 'Select a material to preview it',
    },
  },
  'projectPanel.previewLoading': {
    label: { ja: 'プレビューを読み込み中…', en: 'Loading preview…' },
  },
  'projectPanel.previewError': {
    label: {
      ja: 'プレビューを読み込めませんでした',
      en: 'Could not load preview',
    },
  },
  'projectPanel.previewEmptyBody': {
    label: { ja: '（本文がありません）', en: '(no body text)' },
  },
  'projectPanel.openInCenter': {
    label: { ja: '中央で開く', en: 'Open' },
  },
  'projectPanel.untitledProject': {
    label: { ja: '無題の作品', en: 'Untitled project' },
  },
  'projectPanel.titleEditButton': {
    label: { ja: '編集', en: 'Edit' },
  },
  'projectPanel.titleEditInputLabel': {
    label: { ja: '作品タイトル', en: 'Project title' },
  },
  'projectPanel.titleEditSaving': {
    label: { ja: '保存中…', en: 'Saving…' },
  },
  'projectPanel.titleEditErrorEmpty': {
    label: {
      ja: 'タイトルを入力してください',
      en: 'Enter a project title',
    },
  },
  'projectPanel.titleEditErrorTooLong': {
    label: {
      ja: 'タイトルが長すぎます',
      en: 'Title is too long',
    },
  },
  'projectPanel.titleEditErrorSave': {
    label: {
      ja: 'タイトルを保存できませんでした',
      en: 'Could not save the project title',
    },
  },
  'projectPanel.titleEditLeaveBlocked': {
    label: {
      ja: '未保存のタイトル変更があります',
      en: 'Unsaved title changes',
    },
  },
  // Book 編集の共有文言。
  'projectPanel.bookEditButton': {
    label: { ja: '編集', en: 'Edit' },
  },
  'projectPanel.bookEditLeaveBlocked': {
    label: {
      ja: '未保存の Book 編集があります。保存またはキャンセルしてください。',
      en: 'You have unsaved book changes. Save or cancel first.',
    },
  },
  'projectPanel.bookEditErrorInvalidManifest': {
    label: {
      ja: 'books.json が壊れているため編集できません。手動で確認してください。',
      en: 'books.json is corrupted; editing is unavailable. Please check it manually.',
    },
  },
  'projectPanel.bookEditErrorReadError': {
    label: {
      ja: 'books.json を読み取れないため編集できません。',
      en: 'Cannot read books.json; editing is unavailable.',
    },
  },
  'projectPanel.bookEditErrorWrite': {
    label: {
      ja: '保存に失敗しました。編集内容は保持されています。',
      en: 'Save failed. Your edits are kept.',
    },
  },
  'projectPanel.bookEditErrorInvalidInput': {
    label: { ja: '入力が不正です。', en: 'Invalid input.' },
  },
  'projectPanel.bookEditErrorSave': {
    label: { ja: 'Book 情報を保存できませんでした。', en: 'Could not save the book.' },
  },
  'projectPanel.bookBookNameLabel': {
    label: { ja: 'Book 名', en: 'Book name' },
  },
  'projectPanel.bookLabelEdit': {
    label: { ja: 'ラベル編集', en: 'Edit label' },
  },
  'projectPanel.bookLabelPlaceholder': {
    label: { ja: 'ラベル（空でファイル名）', en: 'Label (blank = file name)' },
  },
  'projectPanel.bookUnregister': {
    label: { ja: '登録解除', en: 'Unregister' },
  },
  'projectPanel.bookUnregisterHint': {
    label: {
      ja: '登録情報だけを外します（ファイルは削除しません）',
      en: 'Remove from registry (file is not deleted)',
    },
    tooltip: {
      ja: '登録情報だけを外します（ファイルは削除しません）',
      en: 'Remove from registry (file is not deleted)',
    },
  },
  'projectPanel.bookUnregisterItemConfirm': {
    label: {
      ja: 'この章を Book から外しますか？',
      en: 'Remove this chapter from the book registry?',
    },
    helper: {
      ja: 'この章を Book から外します。Markdown ファイルは削除されません。作品内に残っている場合は、未登録ファイル一覧から再登録できます。',
      en: 'Remove this chapter from the book registry. The Markdown file will not be deleted. If it still exists in the project folder, re-register it from Unregistered files.',
    },
  },
  'projectPanel.bookUnregisterItemMissingConfirm': {
    label: {
      ja: '見つからないファイルの登録を外しますか？',
      en: 'Remove the registry entry for this missing file?',
    },
    helper: {
      ja: '見つからないファイルの登録だけを外します。ファイルそのものは削除しません。',
      en: 'Remove the registry entry for this missing file only. No file will be deleted.',
    },
  },
  'projectPanel.bookUnregisterMaterialConfirm': {
    label: {
      ja: 'この資料を Materials から外しますか？',
      en: 'Remove this material from the registry?',
    },
    helper: {
      ja: 'この資料を Materials から外します。Markdown ファイルは削除されません。作品内に残っている場合は、未登録ファイル一覧から再登録できます。',
      en: 'Remove this material from the registry. The Markdown file will not be deleted. If it still exists in the project folder, re-register it from Unregistered files.',
    },
  },
  'projectPanel.bookUnregisterMaterialMissingConfirm': {
    label: {
      ja: '見つからないファイルの登録を外しますか？',
      en: 'Remove the registry entry for this missing file?',
    },
    helper: {
      ja: '見つからないファイルの登録だけを外します。ファイルそのものは削除しません。',
      en: 'Remove the registry entry for this missing file only. No file will be deleted.',
    },
  },
  'projectPanel.bookUnregisterBook': {
    label: { ja: 'Bookを登録解除', en: 'Unregister book' },
  },
  'projectPanel.bookUnregisterBookHint': {
    label: {
      ja: 'Book を registry から外します（Markdown ファイルは削除しません）',
      en: 'Remove book from registry (Markdown files are not deleted)',
    },
    tooltip: {
      ja: 'Book を registry から外します（Markdown ファイルは削除しません）',
      en: 'Remove book from registry (Markdown files are not deleted)',
    },
  },
  'projectPanel.bookUnregisterBookConfirm': {
    label: {
      ja: 'この Book を registry から外しますか？',
      en: 'Remove this book from the registry?',
    },
    helper: {
      ja: 'この Book を registry から外します。`.nyoze/books.json` だけを更新し、Markdown ファイルは削除しません。外れた本文ファイルは未登録ファイルとして扱われます。',
      en: 'Remove this book from the registry. Only `.nyoze/books.json` is updated; Markdown files are not deleted. Body files will appear as unregistered files.',
    },
  },
  'projectPanel.bookEditErrorNotInProject': {
    label: {
      ja: '作品が見つからないため保存できません。',
      en: 'Cannot save because the project was not found.',
    },
  },
  'projectPanel.bookEditErrorInvalidPath': {
    label: {
      ja: 'ファイルの場所が不正なため保存できません。',
      en: 'Cannot save because the file location is invalid.',
    },
  },
  'projectPanel.bookMoveUp': {
    label: { ja: '上へ', en: 'Move up' },
  },
  'projectPanel.bookMoveDown': {
    label: { ja: '下へ', en: 'Move down' },
  },
  'projectPanel.bookMoveFilteredDisabled': {
    label: {
      ja: 'フィルター中は並べ替えできません（すべて表示に切り替えてください）',
      en: 'Reordering is unavailable while filtering (switch to Show all)',
    },
  },
  'projectPanel.bookAddBook': {
    label: { ja: 'Bookを追加', en: 'Add book' },
  },
  'projectPanel.bookManifestInitHeading': {
    label: {
      ja: 'Book 管理が未初期化です',
      en: 'Book management is not initialized',
    },
  },
  'projectPanel.bookManifestInitDescription': {
    label: {
      ja: '最初の Book を作成すると、この作品の Book 構成を .nyoze/books.json で管理します。Markdown frontmatter は変更しません。',
      en: 'Creating the first book will manage this project’s book structure in .nyoze/books.json. Markdown frontmatter is not changed.',
    },
    helper: {
      ja: '初期化後、まだ Book / 資料に登録されていない `.md` / `.markdown` / `.txt` は未登録ファイル一覧に表示されます。',
      en: 'After initialization, unregistered `.md` / `.markdown` / `.txt` files in the project will appear in the Unregistered files section.',
    },
  },
  'projectPanel.bookManifestInitBookNameLabel': {
    label: { ja: '最初の Book 名', en: 'First book name' },
  },
  'projectPanel.bookManifestInitSubmit': {
    label: { ja: 'Book 管理を開始', en: 'Start book management' },
  },
  'projectPanel.bookManifestBrokenInvalid': {
    label: {
      ja: 'books.json が壊れているため Book 管理を開始できません。手動で確認してください。',
      en: 'Cannot start book management because books.json is corrupted. Please check it manually.',
    },
  },
  'projectPanel.bookManifestBrokenReadError': {
    label: {
      ja: 'books.json を読み取れないため Book 管理を開始できません。',
      en: 'Cannot start book management because books.json cannot be read.',
    },
  },
  'projectPanel.bookAddBodyItem': {
    label: { ja: '本文ファイルを追加', en: 'Add chapter file' },
  },
  'projectPanel.bookAddMaterial': {
    label: { ja: '資料を追加', en: 'Add material' },
  },
  'projectPanel.bookPathLabel': {
    label: { ja: 'ファイルパス', en: 'File path' },
  },
  'projectPanel.bookPathPlaceholder': {
    label: {
      ja: 'honpen/001.md（作品フォルダからの相対パス）',
      en: 'honpen/001.md (relative to project folder)',
    },
  },
  'projectPanel.bookRoleLabel': {
    label: { ja: '種類', en: 'Role' },
  },
  // Book manifest v3 metadata 編集（BookManifestV3Controls）。label 概念は使わない。
  'projectPanel.v3BookTitleLabel': {
    label: { ja: 'Book タイトル', en: 'Book title' },
  },
  'projectPanel.v3TitleLabel': {
    label: { ja: 'タイトル', en: 'Title' },
  },
  'projectPanel.v3AuthorsLabel': {
    label: { ja: '著者', en: 'Authors' },
  },
  'projectPanel.v3TranslatorsLabel': {
    label: { ja: '訳者', en: 'Translators' },
  },
  'projectPanel.v3AddAuthor': {
    label: { ja: '著者を追加', en: 'Add author' },
  },
  'projectPanel.v3AddTranslator': {
    label: { ja: '訳者を追加', en: 'Add translator' },
  },
  'projectPanel.v3CreditMoveUp': {
    label: { ja: '上へ', en: 'Move up' },
  },
  'projectPanel.v3CreditMoveDown': {
    label: { ja: '下へ', en: 'Move down' },
  },
  'projectPanel.v3CreditRemove': {
    label: { ja: '削除', en: 'Remove' },
  },
  'projectPanel.v3EditBookButton': {
    label: { ja: 'Book 情報を編集', en: 'Edit book details' },
  },
  'projectPanel.v3EditItemButton': {
    label: { ja: '本文情報を編集', en: 'Edit chapter details' },
  },
  'projectPanel.v3EditMaterialButton': {
    label: { ja: '資料情報を編集', en: 'Edit material details' },
  },
  'projectPanel.v3TitleRequired': {
    label: { ja: 'タイトルを入力してください', en: 'Enter a title' },
  },
  'projectPanel.v3CreditInvalid': {
    label: {
      ja: '著者・訳者に空の項目があるか、入力が不正です。',
      en: 'Authors/translators contain empty or invalid entries.',
    },
  },
  'projectPanel.v3BookNotEmpty': {
    label: {
      ja: 'Book に本文が残っているため削除できません。先に本文を登録解除してください。',
      en: 'Cannot remove a book that still has chapters. Unregister its chapters first.',
    },
  },
  'projectPanel.unregisteredHeading': {
    label: { ja: '未登録ファイル', en: 'Unregistered files' },
    tooltip: {
      ja: 'まだ Book / 資料に登録されていない `.md` / `.markdown` / `.txt`',
      en: '`.md` / `.markdown` / `.txt` not yet registered to a book or material',
    },
  },
  'projectPanel.unregisteredEmpty': {
    label: {
      ja: '未登録のファイルはありません',
      en: 'No unregistered files',
    },
    helper: {
      ja: '作品内の `.md` / `.markdown` / `.txt` のうち、まだ Book / 資料に登録されていないファイルがここに表示されます。',
      en: 'Files with `.md`, `.markdown`, or `.txt` extensions in the project that are not yet registered to a book or material appear here.',
    },
  },
  'projectPanel.unregisteredSectionHint': {
    label: {
      ja: '一覧から Book または資料へ登録します。',
      en: 'Register from the list to a book or material.',
    },
    helper: {
      ja: '一覧から Book または資料へ登録します。',
      en: 'Register from the list to a book or material.',
    },
  },
  'projectPanel.expandSection': {
    label: { ja: '展開', en: 'Expand' },
  },
  'projectPanel.collapseSection': {
    label: { ja: '折りたたみ', en: 'Collapse' },
  },
  'projectPanel.unregisteredAddToBook': {
    label: { ja: 'Bookに追加', en: 'Add to book' },
    tooltip: {
      ja: 'Book の本文（章）として登録します。アウトラインや前後章ナビに使われます。',
      en: 'Register as a book chapter (body file). Used for outline and prev/next navigation.',
    },
  },
  'projectPanel.unregisteredAddAsMaterial': {
    label: { ja: '資料にする', en: 'Add as material' },
    tooltip: {
      ja: '資料として登録します（人物・設定など）。Book の本文（章）ではありません。',
      en: 'Register as reference material (character, setting, etc.). Not a book chapter.',
    },
  },
  'projectPanel.unregisteredNoBooksHint': {
    label: { ja: '先に Book を作成', en: 'Create a book first' },
    tooltip: {
      ja: 'Book がないため、本文として追加できません。上の Books セクションで Book を作成してください。',
      en: 'No books yet. Create a book in the Books section above before adding chapters.',
    },
    helper: {
      ja: 'Book がないため、本文として追加できません。上の Books セクションで Book を作成してください。',
      en: 'No books yet. Create a book in the Books section above before adding chapters.',
    },
  },
  'projectPanel.createButton': {
    label: { ja: 'このフォルダを作品として設定', en: 'Set this folder as a project' },
  },
  'projectPanel.createModalTitle': {
    label: { ja: '作品を作成', en: 'Create project' },
  },
  'projectPanel.createSubmit': {
    label: { ja: '作成', en: 'Create' },
  },
  'projectPanel.createProjectTitleLabel': {
    label: { ja: '作品名', en: 'Project title' },
  },
  'projectPanel.createBookNameLabel': {
    label: { ja: '最初のBook名', en: 'First book name' },
  },
  'projectPanel.creating': {
    label: { ja: '作成中…', en: 'Creating…' },
  },
  'projectPanel.createTarget': {
    label: { ja: '対象フォルダ', en: 'Target folder' },
  },
  'projectPanel.createNoTarget': {
    label: {
      ja: '作品として設定できるフォルダがありません',
      en: 'No folder is available to set as a project',
    },
  },
  'projectPanel.createErrorOutsideWorkspace': {
    label: {
      ja: 'このフォルダは書庫の外にあるため作品にできません',
      en: 'This folder is outside the workspace and cannot become a project',
    },
  },
  'projectPanel.createErrorExists': {
    label: {
      ja: 'このフォルダはすでに作品です',
      en: 'This folder is already a project',
    },
  },
  'projectPanel.createErrorInsideProject': {
    label: {
      ja: 'このフォルダは既存の作品内にあるため、作品として設定できません。',
      en: 'This folder is inside an existing project and cannot be set as a new project.',
    },
  },
  'projectPanel.createErrorWorkspaceRoot': {
    label: {
      ja: '書庫ルートは作品フォルダにできません',
      en: 'The workspace root cannot be used as a project folder',
    },
  },
  'projectPanel.createErrorContainsProject': {
    label: {
      ja: 'このフォルダの中に既存の作品があります',
      en: 'This folder contains an existing project',
    },
  },
  'projectPanel.createErrorGeneric': {
    label: {
      ja: '作品の作成に失敗しました',
      en: 'Could not create the project',
    },
  },
  'projectPanel.unregisterProject': {
    label: {
      ja: '作品登録を解除',
      en: 'Unregister project',
    },
    tooltip: {
      ja: '作品の登録情報だけを外します（本文と付箋データは削除しません）',
      en: 'Remove project registration (manuscripts and notes data are not deleted)',
    },
  },
  'projectPanel.unregisterConfirm': {
    label: {
      ja: 'この操作は元に戻せません。作品登録を解除しますか？',
      en: 'This cannot be undone. Unregister this project?',
    },
    helper: {
      ja: '`.nyoze/project.json` と `.nyoze/books.json` の登録情報だけを外します。Markdown 本文と `notes.json` は削除しません。未削除の付箋がある場合は解除できません。',
      en: 'Removes only the registration in `.nyoze/project.json` and `.nyoze/books.json`. Markdown files and `notes.json` are not deleted. Unregister is blocked while non-deleted sticky notes exist.',
    },
  },
  'projectPanel.unregisterSubmit': {
    label: {
      ja: '解除する',
      en: 'Unregister',
    },
  },
  'projectPanel.unregisterErrorNotesExist': {
    label: {
      ja: '未削除の付箋があるため、作品登録を解除できません。先に付箋を整理してください。',
      en: 'Cannot unregister this project while non-deleted sticky notes exist. Resolve or remove notes first.',
    },
  },
  'projectPanel.unregisterErrorGeneric': {
    label: {
      ja: '作品登録の解除に失敗しました',
      en: 'Could not unregister the project',
    },
  },
  'documentNotes.panelTitle': {
    label: { ja: '付箋', en: 'Notes' },
  },
  'documentNotes.empty': {
    label: { ja: 'この文書には付箋がありません', en: 'This document has no notes' },
  },
  'documentNotes.loading': {
    label: { ja: '読み込み中…', en: 'Loading…' },
  },
  'documentNotes.jumpToText': {
    label: { ja: '本文へ', en: 'Go to text' },
  },
  'documentNotes.missingAnchor': {
    label: { ja: '本文中のマーカーが見つかりません', en: 'No marker found in the document' },
  },
  'documentNotes.orphanSectionTitle': {
    label: { ja: '本文中のマーカーが見つからない付箋', en: 'Notes without a document marker' },
  },
  'documentNotes.orphanHint': {
    label: {
      ja: '付箋データは残っていますが、本文に対応するマーカーがありません。自動削除は行いません。',
      en: 'The note data is kept, but no matching marker exists in the document. Nothing is deleted automatically.',
    },
  },
  'documentNotes.deleteOrphan': {
    label: { ja: '削除', en: 'Delete' },
  },
  'documentNotes.orphanDeleteConfirm': {
    label: {
      ja: '本文中にマーカーがない付箋を削除しますか？付箋データは一覧から非表示になります。',
      en: 'Delete this note without a document marker? The note data will be hidden from the list.',
    },
  },
  'documentNotes.missingFileSectionTitle': {
    label: { ja: '参照先ファイルがない付箋', en: 'Notes with missing files' },
  },
  'documentNotes.missingFileHint': {
    label: {
      ja: '付箋データは残っていますが、参照先の文書ファイルが見つかりません。自動削除はされません。',
      en: 'The note data remains, but the referenced document file was not found. Nothing is deleted automatically.',
    },
  },
  'documentNotes.deleteMissingFile': {
    label: { ja: '削除', en: 'Delete' },
  },
  'documentNotes.deleteAllMissingFile': {
    label: { ja: 'すべて削除', en: 'Delete all' },
  },
  'documentNotes.missingFileDeleteConfirm': {
    label: {
      ja: '参照先ファイルがない付箋を削除しますか？付箋データは一覧から非表示になります。',
      en: 'Delete this note with a missing file? The note data will be hidden from the list.',
    },
  },
  'documentNotes.missingFileDeleteAllConfirm': {
    label: {
      ja: '参照先ファイルがない付箋をすべて削除しますか？付箋データは一覧から非表示になります。',
      en: 'Delete all notes with missing files? The note data will be hidden from the list.',
    },
  },
  'documentNotes.edit': {
    label: { ja: '編集', en: 'Edit' },
  },
  'documentNotes.editTitleLabel': {
    label: { ja: 'タイトル', en: 'Title' },
  },
  'documentNotes.editTextLabel': {
    label: { ja: 'メモ (Markdown)', en: 'Note (Markdown)' },
  },
  'documentNotes.editSave': {
    label: { ja: '保存', en: 'Save' },
  },
  'documentNotes.editCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'documentNotes.editColorLabel': {
    label: { ja: '色', en: 'Color' },
  },
  'documentNotes.color.yellow': {
    label: { ja: '黄', en: 'Yellow' },
  },
  'documentNotes.color.gray': {
    label: { ja: '灰', en: 'Gray' },
  },
  'documentNotes.color.blue': {
    label: { ja: '青', en: 'Blue' },
  },
  'documentNotes.color.green': {
    label: { ja: '緑', en: 'Green' },
  },
  'documentNotes.color.pink': {
    label: { ja: '桃', en: 'Pink' },
  },
  'documentNotes.color.purple': {
    label: { ja: '紫', en: 'Purple' },
  },
  'documentNotes.resolvedSectionTitle': {
    label: { ja: '解決済み付箋', en: 'Resolved notes' },
  },
  'documentNotes.markResolved': {
    label: { ja: '解決済みにする', en: 'Mark resolved' },
  },
  'documentNotes.reopen': {
    label: { ja: '未解決に戻す', en: 'Reopen' },
  },
  'documentNotes.showMore': {
    label: { ja: '全文表示', en: 'Show more' },
  },
  'documentNotes.showLess': {
    label: { ja: '一部表示', en: 'Show less' },
  },
  'documentNotes.collapseCard': {
    label: { ja: '付箋カードを折りたたむ', en: 'Collapse note card' },
  },
  'documentNotes.expandCard': {
    label: { ja: '付箋カードを展開する', en: 'Expand note card' },
  },
  'documentNotes.tagSlotsTitle': {
    label: { ja: '付箋タグ', en: 'Note tags' },
  },
  'documentNotes.tagSlotsHint': {
    label: {
      ja: '作品内で共有するタグ名を最大6件まで登録できます。未入力のスロットは付箋編集の候補に出ません。',
      en: 'Register up to six shared tag names for this project. Empty slots are omitted from note edit choices.',
    },
  },
  'documentNotes.tagSlotsSave': {
    label: { ja: 'タグを保存', en: 'Save tags' },
  },
  'documentNotes.tagAdd': {
    label: { ja: 'タグを追加', en: 'Add tag' },
  },
  'documentNotes.tagAddLabel': {
    label: { ja: '新しいタグ名', en: 'New tag name' },
  },
  'documentNotes.tagEdit': {
    label: { ja: 'タグ名を編集', en: 'Edit tag name' },
  },
  'documentNotes.tagEditLabel': {
    label: { ja: 'タグ名', en: 'Tag name' },
  },
  'documentNotes.tagDelete': {
    label: { ja: 'タグを削除', en: 'Delete tag' },
  },
  'documentNotes.tagSave': {
    label: { ja: '保存', en: 'Save' },
  },
  'documentNotes.tagDeleteConfirm': {
    label: {
      ja: 'このタグは {count} 件の付箋から外れます。付箋自体は削除されません。続行しますか？',
      en: 'This tag will be removed from {count} note(s). The notes themselves will not be deleted. Continue?',
    },
  },
  'documentNotes.tagOpsHint': {
    label: {
      ja: '登録済みタグ名を変更すると、そのタグを付けた付箋カードの表示も更新されます。タグを削除しても付箋自体は削除されません。削除したタグは、そのタグを付けていた付箋から外れます。',
      en: 'Renaming a registered tag updates chips on notes that use it. Deleting a tag does not delete notes; it only removes that tag from affected notes.',
    },
  },
  'documentNotes.editTagsLabel': {
    label: { ja: 'タグ', en: 'Tags' },
  },
  'documentNotes.noteTagsLabel': {
    label: { ja: '付箋タグ', en: 'Note tags' },
  },
  'documentNotes.tagsUnsetHint': {
    label: { ja: '付箋タグが未設定です', en: 'No note tags are configured yet.' },
  },
  'documentNotes.tagFilterTitle': {
    label: { ja: '表示フィルタ', en: 'Display filter' },
  },
  'documentNotes.tagFilterAll': {
    label: { ja: 'すべて', en: 'All' },
  },
  'documentNotes.tagFilterEmpty': {
    label: { ja: 'このタグの付箋はありません。', en: 'No notes with this tag.' },
  },
  'menu.file': {
    label: { ja: 'ファイル', en: 'File' },
  },
  'menu.edit': {
    label: { ja: '編集', en: 'Edit' },
  },
  'menu.view': {
    label: { ja: '表示', en: 'View' },
  },
  'menu.window': {
    label: { ja: 'ウィンドウ', en: 'Window' },
  },
  'menu.help': {
    label: { ja: 'ヘルプ', en: 'Help' },
  },
  'help.openManual': {
    label: { ja: 'MANUAL を開く', en: 'Open Manual' },
  },
  'help.shortcutsReference': {
    label: { ja: 'ショートカットキー一覧', en: 'Keyboard Shortcuts' },
  },
  /** PUBLICATION-EXPORT-S5b: 配布物のライセンスの本文のフォルダを開く。 */
  'help.licenses': {
    label: { ja: 'ライセンス', en: 'Licenses' },
  },
  'help.openDiagnosticsFolder': {
    // DIAG-LOG1: 診断情報（手元にだけ置く記録）のフォルダーを開く。
    label: { ja: '診断情報のフォルダを開く', en: 'Open Diagnostics Folder' },
  },
  /** 「このアプリについて」のライセンス名の行（Windows・Linux の対話と、macOS の標準の画面）。 */
  'help.aboutLicenseName': {
    label: { ja: 'ライセンス: AGPL-3.0-or-later', en: 'License: AGPL-3.0-or-later' },
  },
  'help.aboutLicenses': {
    label: { ja: 'ライセンスは「ヘルプ」→「ライセンス」から見られます。', en: 'Licenses: Help → Licenses' },
  },
  'menu.bringAllToFront': {
    label: { ja: 'すべてを手前に移動', en: 'Bring All to Front' },
  },
  'menu.openRecoveryFolder': {
    label: { ja: '控えのフォルダを開く', en: 'Open Recovery Folder' },
  },
  'menu.openBackupFolder': {
    label: { ja: 'バックアップフォルダを開く', en: 'Open Backup Folder' },
  },
  'menu.openFileBackupFolder': {
    label: { ja: 'このファイルのバックアップを開く', en: 'Open Backup for This File' },
  },
  // STORE-USERDATA-FOLDER1: フォルダを開けなかった時の警告の画面（`electron/userDataFolderOpen.ts`）。
  'userDataFolder.openFailed.recovery': {
    label: { ja: '控えのフォルダを開けませんでした。', en: 'Could not open the recovery folder.' },
  },
  'userDataFolder.openFailed.diagnostics': {
    label: { ja: '診断情報のフォルダを開けませんでした。', en: 'Could not open the diagnostics folder.' },
  },
  'userDataFolder.openFailed.backups': {
    label: { ja: 'バックアップフォルダを開けませんでした。', en: 'Could not open the backup folder.' },
  },
  'userDataFolder.openFailed.fileBackup': {
    label: { ja: 'このファイルのバックアップフォルダを開けませんでした。', en: 'Could not open the backup folder for this file.' },
  },
  'userDataFolder.openFailed.location': {
    label: { ja: '場所', en: 'Location' },
  },
  'menu.export': {
    label: { ja: '書き出し', en: 'Export' },
  },
  // PUBLICATION-EXPORT-PV-4c: 「書き出し」のサブメニュー（`electron/exportMenuTemplate.ts`）。「…」は main の `withEllipsis` が付ける。
  'menu.exportToPublication': {
    label: { ja: 'PDF・EPUB・Web Book に書き出す', en: 'Export to PDF, EPUB, or Web Book' },
  },
  'menu.exportAsText': {
    label: { ja: 'テキストとして書き出す', en: 'Export as Text' },
  },
  'menu.exportBookToPublication': {
    label: { ja: 'Book を PDF・EPUB・Web Book に書き出す', en: 'Export Book to PDF, EPUB, or Web Book' },
  },
  'menu.exportBookAsText': {
    label: { ja: 'Book をテキストとして書き出す', en: 'Export Book as Text' },
  },
  /** テキストとして書き出す（単体の文書・Book の両方のサブメニューで使う）。 */
  'menu.exportTextAozora': {
    label: { ja: '青空文庫風テキスト', en: 'Aozora-style Text' },
  },
  'menu.exportTextLeme': {
    label: { ja: 'LeME 互換 Markdown', en: 'LeME-compatible Markdown' },
  },
  'menu.exportTextDenden': {
    label: { ja: 'でんでんコンバーター向け Markdown', en: 'Denden-compatible Markdown' },
  },
  'export.textFailureNotReady': {
    label: { ja: '文書の準備ができていないため、書き出せませんでした。もう一度お試しください。', en: 'The document was not ready for export. Please try again.' },
  },
  'export.textFailureValidation': {
    label: { ja: '書き出し情報が不正です。', en: 'The export request was invalid.' },
  },
  'export.textFailureMetadata': {
    label: { ja: '文書情報が不正です。題名・著者・訳者は各 500 字までです。', en: 'The document information was invalid. Titles, authors, and translators are limited to 500 characters each.' },
  },
  'export.textFailureMarkdownTooLong': {
    label: { ja: '原稿が書き出せる長さの上限を超えています。', en: 'The document exceeds the length limit for export.' },
  },
  'export.textFailureConversion': {
    label: { ja: '原稿を変換できなかったため、書き出せませんでした。', en: 'The document could not be converted for export.' },
  },
  // PUBLICATION-EXPORT-S7b: 題名・著者・訳者の上限を、書き出しの設定の対話の中（「書き出す」を押せなくする）と、プレビューの窓を
  // 開く前に知らせる（`src/ui/utils/exportMetadataOverLimitText.ts`）。{max} は上限、{counts} は項目ごとの長さ。
  'export.metadataOverLimitDialog': {
    label: {
      ja: '書き出せません。文書情報の題名・著者・訳者は、それぞれ {max} 字までです（いま、{counts}）。',
      en: 'Cannot export. The title, author, and translator in the document information are limited to {max} characters each (now: {counts}).',
    },
  },
  'export.metadataOverLimitPreview': {
    label: {
      ja: 'プレビューを開けません。文書情報の題名・著者・訳者は、それぞれ {max} 字までです（いま、{counts}）。',
      en: 'Cannot open the preview. The title, author, and translator in the document information are limited to {max} characters each (now: {counts}).',
    },
  },
  'export.metadataOverLimitCount': {
    label: { ja: '{field}が {length} 字', en: '{field} {length} characters' },
  },
  'export.metadataOverLimitSeparator': {
    label: { ja: '、', en: ', ' },
  },
  'export.metadataFieldTitle': {
    label: { ja: '題名', en: 'title' },
  },
  'export.metadataFieldAuthor': {
    label: { ja: '著者', en: 'author' },
  },
  'export.metadataFieldTranslator': {
    label: { ja: '訳者', en: 'translator' },
  },
  'export.aozoraSuccess': {
    label: { ja: '青空文庫風テキストを書き出しました。', en: 'Exported Aozora-style text.' },
  },
  'export.aozoraSuccessWithWarnings': {
    label: {
      ja: '青空文庫風テキストを書き出しました。ただし一部の装飾は近似または省略されました。',
      en: 'Exported Aozora-style text with warnings.',
    },
  },
  'export.aozoraPlainModeBlocked': {
    label: {
      ja: '青空文庫風テキストの書き出しは通常表示に戻してから実行してください。',
      en: 'Return to normal view before exporting Aozora-style text.',
    },
  },
  'export.lemeSuccess': {
    label: { ja: 'LeME 互換 Markdown を書き出しました。', en: 'Exported LeME-compatible Markdown.' },
  },
  'export.lemeSuccessWithWarnings': {
    label: {
      ja: 'LeME 互換 Markdown を書き出しました。ただし一部の装飾は近似または省略されました。',
      en: 'Exported LeME-compatible Markdown with warnings.',
    },
  },
  'export.lemePlainModeBlocked': {
    label: {
      ja: 'LeME 互換 Markdown の書き出しは通常表示に戻してから実行してください。',
      en: 'Return to normal view before exporting LeME-compatible Markdown.',
    },
  },
  'export.dendenSuccess': {
    label: {
      ja: 'でんでんコンバーター向け Markdown を書き出しました。',
      en: 'Exported Denden-compatible Markdown.',
    },
  },
  'export.dendenSuccessWithWarnings': {
    label: {
      ja: 'でんでんコンバーター向け Markdown を書き出しました。ただし一部の装飾は近似または省略されました。',
      en: 'Exported Denden-compatible Markdown with warnings.',
    },
  },
  'export.dendenRejectedPlainMode': {
    label: {
      ja: 'でんでんコンバーター向け Markdown の書き出しは通常表示に戻してから実行してください。',
      en: 'Return to normal view before exporting Denden-compatible Markdown.',
    },
  },
  /**
   * PUBLICATION-EXPORT-S4b: EPUB の書き出し（単体の文書と Book）。メニュー、設定の画面、結果・警告・失敗、表紙の選択。
   * EPUB の中に書く文言（目次・表紙など）はここではなく、本の言語で決める（`src/editor-core/export/epubLabels.ts`）。
   */
  'export.epubSuccess': {
    label: { ja: 'EPUB を書き出しました。', en: 'Exported the EPUB.' },
  },
  'export.epubSuccessWithWarnings': {
    label: { ja: 'EPUB を書き出しました。警告があります。詳細を確認してください。', en: 'Exported the EPUB with warnings. Check the details.' },
  },
  'export.epubBookSuccessFromDisk': {
    label: { ja: 'Book 全体をディスク上の保存済みファイルから EPUB で書き出しました。', en: 'Exported the book as EPUB from saved files on disk.' },
  },
  'export.epubBookSuccessFromDiskWithWarnings': {
    label: { ja: 'Book 全体をディスク上の保存済みファイルから EPUB で書き出しました。警告があります。詳細を確認してください。', en: 'Exported the book as EPUB from saved files on disk with warnings. Check the details.' },
  },
  'export.epubFailureValidation': {
    label: { ja: 'EPUB の書き出し情報が不正です。', en: 'The EPUB export request was invalid.' },
  },
  'export.epubFailureSourceUnavailable': {
    label: { ja: '画像を含む文書は、ファイルとして保存してから EPUB を書き出してください。', en: 'Save the document as a file before exporting an EPUB that contains images.' },
  },
  'export.epubFailureAssetError': {
    label: { ja: '一部の画像を取り込めなかったため、EPUB の書き出しを中止しました。詳細を確認してください。', en: 'Some images could not be included, so the EPUB export was canceled. Check the details.' },
  },
  'export.epubFailureCoverInvalid': {
    label: { ja: '表紙の画像を使えないため、EPUB の書き出しを中止しました。表紙を選び直してください。', en: 'The cover image cannot be used, so the EPUB export was canceled. Choose the cover again.' },
  },
  'export.epubFailureCoverUnavailable': {
    label: { ja: '表紙の画像を確認できなかったため、EPUB の書き出しを中止しました。表紙を選び直してください。', en: 'The cover image could not be confirmed, so the EPUB export was canceled. Choose the cover again.' },
  },
  'export.epubFailureInvalidCharacter': {
    label: { ja: 'EPUB に書けない文字があるため、書き出しを中止しました。詳細を確認してください。', en: 'The EPUB export was canceled because the text contains characters that EPUB cannot carry. Check the details.' },
  },
  'export.epubFailureInternal': {
    label: { ja: 'EPUB を作れませんでした（内部の不整合）。', en: 'Could not create the EPUB (internal inconsistency).' },
  },
  'export.epubResultDetailsTitleWarnings': {
    label: { ja: 'EPUB の書き出しの警告', en: 'EPUB export warnings' },
  },
  'export.epubResultDetailsTitleInvalidCharacter': {
    label: { ja: 'EPUB を書き出せませんでした', en: 'The EPUB could not be exported' },
  },
  'export.epubResultDetailsTitleAssetError': {
    label: { ja: 'EPUB の画像の取り込みエラー', en: 'EPUB image errors' },
  },
  'export.epubWarningBlankPage': {
    label: { ja: 'EPUB では白紙ページを改ページにしました。', en: 'Blank pages were exported as page breaks in the EPUB.' },
  },
  'export.epubWarningNestedBlankPages': {
    label: {
      ja: '装飾などの中の白紙のページ（{count} 件）は、EPUB では改ページにしました。',
      en: 'Blank pages inside formatted blocks were exported as page breaks in the EPUB ({count}).',
    },
  },
  'export.epubWarningUndefinedStyle': {
    label: { ja: '定義の無いスタイルを、装飾なしで出しました: {ids}', en: 'Styles without a definition were exported without decoration: {ids}' },
  },
  'export.epubWarningUnlinked': {
    label: { ja: 'EPUB の中で行き先を持たないリンクを {count} 件外し、本文の文字だけを出しました。', en: 'Removed {count} link(s) that have no destination inside the EPUB and kept their text.' },
  },
  'export.epubWarningUnlinkedItem': {
    label: { ja: '第{chapter}章「{title}」: {href}', en: 'Chapter {chapter} "{title}": {href}' },
  },
  'export.epubWarningUnlinkedMore': {
    label: { ja: 'ほか {count} 件', en: 'and {count} more' },
  },
  'export.epubWarningInvalidLanguage': {
    label: { ja: '言語の指定を読めなかったため、{language} として出しました。', en: 'The language could not be read, so the EPUB uses {language}.' },
  },
  'export.epubWarningLargeImage': {
    label: { ja: '大きな画像があります（{size} MB）: {src}', en: 'Large image ({size} MB): {src}' },
  },
  'export.epubInvalidCharacterChapter': {
    label: { ja: '第{chapter}章「{title}」に、EPUB に書けない文字（{label}）があります。前後の文字: {context}', en: 'Chapter {chapter} "{title}" contains a character EPUB cannot carry ({label}). Nearby text: {context}' },
  },
  'export.epubInvalidCharacterTitlePage': {
    label: { ja: '扉に、EPUB に書けない文字（{label}）があります。前後の文字: {context}', en: 'The title page contains a character EPUB cannot carry ({label}). Nearby text: {context}' },
  },
  'export.epubInvalidCharacterToc': {
    label: { ja: '目次に、EPUB に書けない文字（{label}）があります。前後の文字: {context}', en: 'The table of contents contains a character EPUB cannot carry ({label}). Nearby text: {context}' },
  },
  'export.epubInvalidCharacterMetadata': {
    label: { ja: '題名・著者などの本の情報に、EPUB に書けない文字（{label}）があります。前後の文字: {context}', en: 'The book information (title, authors) contains a character EPUB cannot carry ({label}). Nearby text: {context}' },
  },
  'export.epubOptionsNote': {
    label: { ja: 'EPUB はリフロー型です。文字の大きさやページの切れ目は、読むアプリで変わります。', en: 'EPUB is reflowable. Font size and page breaks depend on the reading app.' },
  },
  'export.epubOptionsBlankPages': {
    label: { ja: '白紙のページ', en: 'Blank pages' },
    helper: {
      ja: '白紙のページを入れると、Kindle で白紙を残すために見えない「・」が 1 文字入ります。検索で「・」を探すと見つかります。',
      en: 'Each included blank page contains one invisible “・” so Kindle keeps the page. You can find it by searching for “・”.',
    },
  },
  'export.epubOptionsBlankPagesAsBreak': {
    label: { ja: '改ページにまとめる', en: 'Combine into a page break' },
  },
  'export.epubOptionsBlankPagesInclude': {
    label: { ja: '白紙のページを入れる', en: 'Include blank pages' },
  },
  'export.epubOptionsCover': {
    label: { ja: '表紙の画像', en: 'Cover image' },
    helper: {
      ja: 'PNG・JPEG の画像を選べます。選んだ画像は設定に保存されず、このウインドウを閉じるまでの間だけ使います。',
      en: 'Choose a PNG or JPEG image. The choice is not saved in settings and is used only until you close this window.',
    },
  },
  'export.epubOptionsCoverNone': {
    label: { ja: '表紙: なし', en: 'Cover: none' },
  },
  'export.epubOptionsCoverSelected': {
    label: { ja: '表紙: {name}', en: 'Cover: {name}' },
  },
  'export.epubOptionsCoverChoose': {
    label: { ja: '選ぶ…', en: 'Choose…' },
  },
  'export.epubOptionsCoverChange': {
    label: { ja: '選び直す…', en: 'Change…' },
  },
  'export.epubOptionsCoverClear': {
    label: { ja: 'なし', en: 'None' },
  },
  'export.epubOptionsCoverInvalidFormat': {
    label: { ja: 'PNG・JPEG の画像を選んでください。', en: 'Choose a PNG or JPEG image.' },
  },
  'export.epubOptionsCoverTooLarge': {
    label: { ja: '画像が大きすぎます（上限 25MB）。', en: 'The image is too large (limit: 25 MB).' },
  },
  'export.epubOptionsCoverPixelLimit': {
    label: { ja: '画像の画素数が上限を超えています。', en: 'The image exceeds the pixel limit.' },
  },
  'export.epubOptionsCoverUnreadable': {
    label: { ja: '画像を読めませんでした。', en: 'The image could not be read.' },
  },
  /**
   * PUBLICATION-EXPORT-S5b: PDF の書き出し（単体の文書と Book）。メニュー、設定の画面（PDF の項目と、PDF・EPUB の組版の
   * 設定）、進み具合、結果・警告・失敗、書体の検査（情報）。
   */
  'export.pdfSuccess': {
    label: { ja: 'PDF を書き出しました（{pages} ページ）。', en: 'Exported the PDF ({pages} pages).' },
  },
  'export.pdfSuccessWithWarnings': {
    label: { ja: 'PDF を書き出しました（{pages} ページ）。警告があります。', en: 'Exported the PDF ({pages} pages) with warnings.' },
  },
  'export.pdfBookSuccessFromDisk': {
    label: { ja: 'Book 全体をディスク上の保存済みファイルから PDF で書き出しました（{pages} ページ）。', en: 'Exported the book as PDF from saved files on disk ({pages} pages).' },
  },
  'export.pdfBookSuccessFromDiskWithWarnings': {
    label: { ja: 'Book 全体をディスク上の保存済みファイルから PDF で書き出しました（{pages} ページ）。警告があります。', en: 'Exported the book as PDF from saved files on disk ({pages} pages) with warnings.' },
  },
  // PUBLICATION-EXPORT-PV-1a: PDF のプレビュー（文言の一覧は `.local-notes/publication-export-pv1a/strings.md`）。
  'export.previewFailed': {
    label: { ja: 'プレビューを開けませんでした。', en: 'Could not open the preview.' },
  },
  'exportPreview.windowTitle': {
    label: { ja: '書き出しのプレビュー', en: 'Export Preview' },
  },
  'exportPreview.chapterUnavailableMark': {
    label: { ja: '（読めません）', en: ' (unreadable)' },
  },
  'exportPreview.settings': {
    label: { ja: '設定', en: 'Settings' },
  },
  'exportPreview.firstPage': {
    label: { ja: '最初のページ', en: 'First page' },
  },
  'exportPreview.previousPage': {
    label: { ja: '前のページ', en: 'Previous page' },
  },
  'exportPreview.nextPage': {
    label: { ja: '次のページ', en: 'Next page' },
  },
  'exportPreview.lastPage': {
    label: { ja: '最後のページ', en: 'Last page' },
  },
  'exportPreview.singlePage': {
    label: { ja: '1 ページ', en: 'Single' },
  },
  'exportPreview.spread': {
    label: { ja: '見開き', en: 'Spread' },
  },
  'exportPreview.zoomFit': {
    label: { ja: '画面に合わせる', en: 'Fit' },
  },
  'exportPreview.zoomIn': {
    label: { ja: '拡大', en: 'Zoom in' },
  },
  'exportPreview.zoomOut': {
    label: { ja: '縮小', en: 'Zoom out' },
  },
  'exportPreview.zoomPercent': {
    label: { ja: '{percent}%', en: '{percent}%' },
  },
  'exportPreview.preparing': {
    label: { ja: '準備しています…', en: 'Preparing…' },
  },
  'exportPreview.rendering': {
    label: { ja: '組んでいます…', en: 'Laying out…' },
  },
  'exportPreview.renderingPages': {
    label: { ja: '組んでいます…（{pages} ページ）', en: 'Laying out… ({pages} pages)' },
  },
  'exportPreview.pagePosition': {
    label: { ja: '{page} ページ目', en: 'Page {page}' },
  },
  'exportPreview.pagePositionSpread': {
    label: { ja: '{from}〜{to} ページ目', en: 'Pages {from}–{to}' },
  },
  'exportPreview.pageTotal': {
    label: { ja: '（全 {total} ページ）', en: ' (of {total})' },
  },
  // PUBLICATION-EXPORT-PV-1d: Book の上の帯の位置（ノンブルと同じ番号。目安なら「約」。一覧は `.local-notes/publication-export-pv1d/strings.md`）。
  'exportPreview.bookPagePosition': {
    label: { ja: '{page} ページ', en: 'Page {page}' },
  },
  'exportPreview.bookPagePositionSpread': {
    label: { ja: '{from}〜{to} ページ', en: 'Pages {from}–{to}' },
  },
  'exportPreview.errorInternal': {
    label: { ja: 'プレビューを組めませんでした。', en: 'Could not lay out the preview.' },
  },
  'exportPreview.errorChapterUnavailable': {
    label: { ja: 'この章のファイルを読めませんでした。', en: 'Could not read this chapter file.' },
  },
  'exportPreview.errorMissingChapters': {
    label: { ja: '読めない章があるため、全体を組めません。', en: 'Some chapters could not be read, so the whole book cannot be laid out.' },
  },
  'exportPreview.errorAsset': {
    label: { ja: '読み込めない画像があります。', en: 'Some images could not be loaded.' },
  },
  'exportPreview.errorSourceDocument': {
    label: { ja: '画像を含む文書は、保存してからプレビューしてください。', en: 'Save the document before previewing it with images.' },
  },
  'exportPreview.errorInvalidCharacters': {
    label: { ja: 'PDF に使えない文字が含まれています。', en: 'The text contains characters that cannot be used in a PDF.' },
  },
  'exportPreview.errorLayoutDoesNotFit': {
    label: { ja: '版面が紙に収まりません。書き出しの設定を見直してください。', en: 'The text block does not fit on the paper. Review the export settings.' },
  },
  'exportPreview.errorRender': {
    label: { ja: 'ページを組めませんでした。', en: 'Could not lay out the pages.' },
  },
  // PUBLICATION-EXPORT-PV-1b: 設定の欄・作り直し・読み直し・書き出す・既定として保存（一覧は `.local-notes/publication-export-pv1b/strings.md`）。
  'exportPreview.reload': {
    label: { ja: '原稿を読み直す', en: 'Reload manuscript' },
  },
  'exportPreview.reloading': {
    label: { ja: '原稿を読み直しています…', en: 'Reloading the manuscript…' },
  },
  'exportPreview.sourceClosed': {
    label: { ja: '元の文書が閉じられました（今の内容で書き出せます）', en: 'The source document was closed (you can still export this content)' },
  },
  'exportPreview.noticeReloadDone': {
    label: { ja: '原稿を読み直しました。', en: 'Reloaded the manuscript.' },
  },
  'exportPreview.noticeReloadSourceClosed': {
    label: { ja: '元の文書が閉じられたため、読み直せません。', en: 'The source document was closed, so it cannot be reloaded.' },
  },
  'exportPreview.noticeReloadNotActive': {
    label: { ja: '編集の窓で元の文書のタブを選んでから、読み直してください。', en: 'Select the source document tab in the editor, then reload.' },
  },
  'exportPreview.noticeReloadBlocked': {
    label: {
      ja: '編集の窓を通常表示に戻し、入力中の文字を確定してから読み直してください。',
      en: 'Return the editor to normal view and finish the text you are typing, then reload.',
    },
  },
  'exportPreview.noticeReloadFailed': {
    label: { ja: '原稿を読み直せませんでした。', en: 'Could not reload the manuscript.' },
  },
  'exportPreview.noticeReloadBookDirty': {
    label: {
      ja: '保存してある章を読み直しました。保存していない変更は入りません。',
      en: 'Reloaded the saved chapters. Unsaved changes are not included.',
    },
  },
  'exportPreview.noticeSaveDefaultDone': {
    label: { ja: '既定として保存しました。', en: 'Saved as the default.' },
  },
  'exportPreview.noticeSaveDefaultFailed': {
    label: { ja: '既定として保存できませんでした。', en: 'Could not save as the default.' },
  },
  'exportPreview.saveDefault': {
    label: { ja: '今の設定を既定として保存', en: 'Save current settings as default' },
  },
  // PV-1d 追記 5: 上の帯のアイコンだけのボタンの名前とチップ。
  'exportPreview.export': {
    label: { ja: 'PDFを出力する', en: 'Export PDF' },
  },
  // PV-1d 追記 9: 下の帯の出力のボタンの見える字（名前とチップは `exportPreview.export`）。
  'exportPreview.exportButton': {
    label: { ja: '出力', en: 'Export' },
  },
  'exportPreview.exportInputDocument': {
    label: {
      ja: 'プレビューの内容（開いた時点・読み直した時点の原稿）を書き出します。',
      en: 'Exports the previewed content (the manuscript as of opening or the last reload).',
    },
  },
  'exportPreview.exportInputBook': {
    label: { ja: '保存してある章を書き出します。', en: 'Exports the saved chapters.' },
  },
  'exportPreview.exportUnavailable': {
    label: { ja: '書き出せませんでした（プレビューの対象がありません）。', en: 'Could not export (nothing is being previewed).' },
  },
  // PUBLICATION-EXPORT-PV-1c: 窓の UI の作り直し（押したところを右の欄で設定する。一覧は `.local-notes/publication-export-pv1c/strings.md`）。
  'exportPreview.toggleInspector': {
    label: { ja: '設定の欄を隠す・出す', en: 'Show or hide the settings pane' },
  },
  'exportPreview.pageClickHint': {
    label: { ja: '柱・本文・ノンブル・余白を押すと、右にその設定が開きます', en: 'Click the running head, text, page number, or margin to open its settings on the right' },
  },
  'exportPreview.headingsEmpty': {
    label: { ja: '見出しはありません。', en: 'No headings.' },
  },
  'exportPreview.sectionPaper': {
    label: { ja: '紙面', en: 'Paper' },
  },
  'exportPreview.sectionBody': {
    label: { ja: '本文', en: 'Text' },
  },
  'exportPreview.sectionRunningHead': {
    label: { ja: '柱', en: 'Running head' },
  },
  'exportPreview.sectionPageNumber': {
    label: { ja: 'ノンブル', en: 'Page numbers' },
  },
  'exportPreview.sectionFront': {
    label: { ja: '扉・目次', en: 'Title & contents' },
  },
  'exportPreview.sectionBreaks': {
    label: { ja: '改ページ', en: 'Page breaks' },
  },
  'exportPreview.openSection': {
    label: { ja: '{section}を設定する', en: 'Set {section}' },
  },
  'exportPreview.summarySeparator': {
    label: { ja: '・', en: ', ' },
  },
  'exportPreview.summaryNone': {
    label: { ja: 'なし', en: 'None' },
  },
  'exportPreview.summaryPageNumbersOff': {
    label: { ja: '出さない', en: 'Off' },
  },
  'exportPreview.summaryTitlePage': {
    label: { ja: '簡易表紙', en: 'Simple cover' },
  },
  'exportPreview.summaryBookInfo': {
    label: { ja: '作品情報', en: 'Book info' },
  },
  'exportPreview.summaryDocumentInfo': {
    label: { ja: '文書情報', en: 'Document info' },
  },
  'exportPreview.summaryToc': {
    label: { ja: '目次', en: 'Contents' },
  },
  'exportPreview.summaryPageBreak': {
    label: { ja: '原稿の改ページ', en: 'Manuscript breaks' },
  },
  'exportPreview.summaryBreakBeforeHeading': {
    label: { ja: '見出しの前', en: 'Before headings' },
  },
  'exportPreview.summaryChapterBreak': {
    label: { ja: '章の間', en: 'Between chapters' },
  },
  'exportPreview.summaryOddPageStart': {
    label: { ja: '奇数ページ起こし', en: 'Odd-page start' },
  },
  // PUBLICATION-EXPORT-LAYOUT1: 2 段組で既定と違う値のときだけ要約に出す。
  'exportPreview.summaryTitleFirstColumnVertical': {
    label: { ja: '題は上段だけ', en: 'Titles in top column' },
  },
  'exportPreview.summaryTitleFirstColumnHorizontal': {
    label: { ja: '題は左段だけ', en: 'Titles in left column' },
  },
  'exportPreview.summaryHeadingBreakColumn': {
    label: { ja: '見出しの前は改段', en: 'New column before headings' },
  },
  'exportPreview.summaryBody': {
    label: { ja: '{columns}\u00a0段・{chars}\u00a0字\u00a0×\u00a0{lines}\u00a0行・{size}\u00a0pt', en: '{columns}\u00a0col, {chars}\u00a0×\u00a0{lines}, {size}\u00a0pt' },
  },
  'exportPreview.summaryBook': {
    label: { ja: '本', en: 'Book' },
  },
  'exportPreview.summaryGrid': {
    label: { ja: '{chars}\u00a0字\u00a0×\u00a0{lines}\u00a0行', en: '{chars}\u00a0×\u00a0{lines}' },
  },
  'exportPreview.summaryTwoColumnGrid': {
    label: { ja: '2\u00a0段・{chars}\u00a0字\u00a0×\u00a0{lines}\u00a0行', en: '2\u00a0col, {chars}\u00a0×\u00a0{lines}' },
  },
  'exportPreview.paperA6': {
    label: { ja: 'A6', en: 'A6' },
  },
  'exportPreview.paperShinsho': {
    label: { ja: '新書判', en: 'Shinsho' },
  },
  'exportPreview.paperB6': {
    label: { ja: 'B6', en: 'B6' },
  },
  'exportPreview.paperShiroku': {
    label: { ja: '四六判', en: 'Shiroku' },
  },
  'exportPreview.paperA5': {
    label: { ja: 'A5', en: 'A5' },
  },
  'exportPreview.paperB5': {
    label: { ja: 'B5', en: 'B5' },
  },
  'exportPreview.paperA4': {
    label: { ja: 'A4', en: 'A4' },
  },
  'exportPreview.itemPaperSize': {
    label: { ja: '判型', en: 'Paper size' },
  },
  'exportPreview.itemOrientation': {
    label: { ja: '用紙の向き', en: 'Orientation' },
  },
  'exportPreview.itemComposition': {
    label: { ja: '組', en: 'Layout' },
  },
  'exportPreview.choiceAuto': {
    label: { ja: '自動', en: 'Auto' },
  },
  'exportPreview.choiceCustom': {
    label: { ja: '指定する', en: 'Custom' },
  },
  'exportPreview.compositionAutoNote': {
    label: { ja: '紙の大きさと向きから決めました：{columns}\u00a0段・{chars}\u00a0字\u00a0×\u00a0{lines}\u00a0行', en: 'From the paper size and orientation: {columns}\u00a0col, {chars}\u00a0×\u00a0{lines}' },
  },
  'exportPreview.columnsOne': {
    label: { ja: '1 段', en: '1 column' },
  },
  'exportPreview.columnsTwo': {
    label: { ja: '2 段', en: '2 columns' },
  },
  'exportPreview.charsPerLine': {
    label: { ja: '1 行の字数', en: 'Characters per line' },
  },
  'exportPreview.linesPerColumn': {
    label: { ja: '1 段の行数', en: 'Lines per column' },
  },
  'exportPreview.charsUnit': {
    label: { ja: '{value} 字', en: '{value} chars' },
  },
  'exportPreview.linesUnit': {
    label: { ja: '{value} 行', en: '{value} lines' },
  },
  'exportPreview.charsFewer': {
    label: { ja: '字数を減らす', en: 'Fewer characters' },
  },
  'exportPreview.charsMore': {
    label: { ja: '字数を増やす', en: 'More characters' },
  },
  'exportPreview.linesFewer': {
    label: { ja: '行数を減らす', en: 'Fewer lines' },
  },
  'exportPreview.linesMore': {
    label: { ja: '行数を増やす', en: 'More lines' },
  },
  'exportPreview.itemFontSize': {
    label: { ja: '文字の大きさ', en: 'Text size' },
  },
  'exportPreview.fontSmaller': {
    label: { ja: '文字を小さくする', en: 'Smaller text' },
  },
  'exportPreview.fontLarger': {
    label: { ja: '文字を大きくする', en: 'Larger text' },
  },
  'exportPreview.fontSizeValue': {
    label: { ja: '{size}\u00a0pt', en: '{size}\u00a0pt' },
  },
  'exportPreview.itemRubySize': {
    label: { ja: 'ルビの大きさ', en: 'Ruby size' },
  },
  'exportPreview.rubySizeRatio': {
    label: { ja: '{tenths} 割', en: '{percent}%' },
  },
  'exportPreview.itemRubyOverhang': {
    label: { ja: 'ルビを前後の字にかける', en: 'Let ruby overhang nearby characters' },
  },
  'exportPreview.itemEpubBodyFont': {
    label: { ja: '本文の書体', en: 'Body font' },
  },
  'exportPreview.itemEpubHeadingFont': {
    label: { ja: '見出しの書体', en: 'Heading font' },
  },
  'exportPreview.epubFontDisplay': {
    label: { ja: '表示設定に合わせる', en: 'Follow Display Settings' },
  },
  'exportPreview.epubFontSameAsBody': {
    label: { ja: '本文と同じ', en: 'Same as body' },
  },
  'exportPreview.epubFontMincho': {
    label: { ja: '明朝', en: 'Mincho' },
  },
  'exportPreview.epubFontGothic': {
    label: { ja: 'ゴシック', en: 'Gothic' },
  },
  'exportPreview.infoEpubFont': {
    label: {
      ja: '「表示設定に合わせる」では、表示設定で登録した書体を使っていると、書体を指定しません（読むアプリの書体になります）。明朝・ゴシックを選ぶと、その種類を指定します。実際の書体は、読むアプリとその設定で決まります。',
      en: 'With “Follow Display Settings”, no font is specified when Display Settings uses a registered font (the reading app decides). Choose Mincho or Gothic to specify the kind. The actual typeface depends on the reading app and its settings.',
    },
  },
  'exportPreview.itemHanging': {
    label: { ja: 'ぶら下げ', en: 'Hanging punctuation' },
  },
  'exportPreview.itemLineBreak': {
    label: { ja: '禁則の強さ', en: 'Line-break rules' },
  },
  'exportPreview.infoButton': {
    label: { ja: '{item}の説明', en: 'About {item}' },
  },
  'exportPreview.infoComposition': {
    label: { ja: '「自動」は、紙の大きさと向きに合った標準の組です。「指定する」で、段の数・1 行の字数・1 段の行数を決められます。', en: '“Auto” uses the standard layout for the paper size and orientation. “Custom” lets you set the columns, characters per line, and lines per column.' },
  },
  'exportPreview.infoFontSize': {
    label: { ja: '「自動」は、決めた組が紙に収まる大きさにします。「指定する」で、大きさを pt で決められます。', en: '“Auto” picks a size that fits the layout on the paper. “Custom” lets you set the size in points.' },
  },
  'exportPreview.infoRubyOverhang': {
    label: { ja: 'ルビが親文字より長いとき、ルビを前後の字の上にも少しはみ出させて、親文字の間を空けないようにします。', en: 'When ruby is longer than its base text, it may extend over neighboring characters so that no gaps open in the base text.' },
  },
  'exportPreview.infoHanging': {
    label: { ja: '句読点が行の末尾に来たとき、行の外へはみ出させて、行頭に句読点が来ないようにします。', en: 'Lets punctuation at the end of a line hang outside the line, so that no line starts with punctuation.' },
  },
  'exportPreview.infoLineBreak': {
    label: { ja: '行頭に来てはいけない字（小さい「っ」や長音など）を、どこまで厳しく避けるかを決めます。', en: 'Sets how strictly characters that should not start a line (such as small kana and the long vowel mark) are kept off line starts.' },
  },
  'exportPreview.itemRunningHeadPosition': {
    label: { ja: '柱の位置', en: 'Position' },
  },
  'exportPreview.itemRunningHeadOdd': {
    label: { ja: '奇数ページの柱', en: 'Odd pages' },
  },
  'exportPreview.itemRunningHeadEven': {
    label: { ja: '偶数ページの柱', en: 'Even pages' },
  },
  // PUBLICATION-EXPORT-PV-2b-5: 章の始まりのページの柱（本の形・原稿の形で同じ名前と説明。値は形ごとに別）。
  'exportPreview.itemRunningHeadOnChapterStart': {
    label: { ja: '章の始まりのページにも柱を出す', en: 'Show running heads on chapter opening pages' },
  },
  'exportPreview.infoRunningHeadOnChapterStart': {
    label: { ja: 'オフのとき、改ページで始まる章の最初のページには柱を出しません（本の作法）。単体の文書では、文書の最初のページと、改ページの後の大見出しのページです。ページの途中で大見出しが始まるページには、その見出しを出します。', en: 'When off, the first page of a chapter that starts on a new page has no running head (the book convention). For a single document, these are the first page and the pages where a level-1 heading follows a page break. A page where a level-1 heading starts partway down shows that heading.' },
  },
  'exportPreview.summaryRunningHeadOnChapterStart': {
    label: { ja: '章の始まりにも', en: 'Also on chapter openings' },
  },
  'exportPreview.summaryRunningHeadOffChapterStart': {
    label: { ja: '章の始まりは出さない', en: 'Not on chapter openings' },
  },
  'exportPreview.itemPageNumbers': {
    label: { ja: 'ノンブルを出す', en: 'Show page numbers' },
  },
  'exportPreview.itemPageNumberPosition': {
    label: { ja: '位置', en: 'Position' },
  },
  'exportPreview.itemDocumentInfo': {
    label: { ja: '文書情報（題名・著者）を出す', en: 'Show document info (title, author)' },
  },
  'exportPreview.itemBookInfo': {
    label: { ja: '作品情報（題名・著者）を出す', en: 'Show book info (title, author)' },
  },
  'exportPreview.itemTitlePage': {
    label: { ja: '簡易表紙にする', en: 'Make a simple cover' },
  },
  'exportPreview.itemTitlePageWritingMode': {
    label: { ja: '書字方向', en: 'Direction' },
  },
  'exportPreview.itemTitlePageLayout': {
    label: { ja: 'レイアウト', en: 'Layout' },
  },
  'exportPreview.itemBreakAfterTitlePage': {
    label: { ja: '表紙の後ろで改ページ', en: 'Page break after the cover' },
  },
  'exportPreview.itemBreakAfterDocumentInfo': {
    label: { ja: '文書情報の後で改ページ', en: 'Page break after the document info' },
  },
  'exportPreview.itemBreakAfterBookInfo': {
    label: { ja: '作品情報の後で改ページ', en: 'Page break after the book info' },
  },
  'exportPreview.itemToc': {
    label: { ja: '目次を出す', en: 'Show contents' },
  },
  'exportPreview.itemTocLevel': {
    label: { ja: '目次に入れる見出し', en: 'Headings in contents' },
  },
  'exportPreview.itemChapterInfo': {
    label: { ja: '章の情報を出す', en: 'Show chapter info' },
  },
  'exportPreview.itemRoleLabels': {
    label: { ja: '「著」「訳」などの役割を出す', en: 'Show roles such as “author” and “translator”' },
  },
  'exportPreview.itemPageBreak': {
    label: { ja: '原稿の改ページを使う', en: 'Use page breaks in the manuscript' },
  },
  'exportPreview.itemPageBreakBeforeHeading': {
    label: { ja: '見出しの前で改ページ', en: 'Page break before headings' },
  },
  'exportPreview.headingBreakOff': {
    label: { ja: 'しない', en: 'Off' },
  },
  'exportPreview.itemChapterBreak': {
    label: { ja: '章と章の間で改ページ', en: 'Page break between chapters' },
  },
  // PUBLICATION-EXPORT-LAYOUT1: 「改ページ」の分類の最後の、2 段組のときだけの項目。
  'exportPreview.groupTwoColumn': {
    label: { ja: '2 段組のとき', en: 'With two columns' },
  },
  'exportPreview.itemTwoColumnChapterTitle': {
    label: { ja: '章の題', en: 'Chapter titles' },
  },
  'exportPreview.infoTwoColumnChapterTitle': {
    label: { ja: '2 段組のとき、章の始まりの題を、両方の段にまたがって置くか、上段（横書きは左段）だけに置くかを選びます。', en: 'With two columns, choose whether a chapter’s opening title spans both columns or sits in the top column only (the left column for horizontal text).' },
  },
  'exportPreview.itemTwoColumnHeadingBreak': {
    label: { ja: '見出しの前', en: 'Before headings' },
  },
  'exportPreview.infoTwoColumnHeadingBreak': {
    label: { ja: '「見出しの前で改ページ」で区切る所を、次のページから始めるか、次の段から始めるかを選びます。原稿の改ページと章の始まりは、いつも改ページです。', en: 'Choose whether the breaks made by “Page break before headings” start a new page or a new column. Page breaks in the manuscript and chapter starts always start a new page.' },
  },
  // PUBLICATION-EXPORT-PV-2: 「柱」「ノンブル」の分類の最後の、柱・ノンブルの体裁の 3 項目（一覧は
  // `.local-notes/publication-export-pv2/strings.md`）。
  'exportPreview.groupFurnitureStyle': {
    label: { ja: '柱とノンブルの体裁', en: 'Running head and page number style' },
  },
  'exportPreview.groupFurnitureStyleShared': {
    label: { ja: '体裁（柱と共通）', en: 'Style (shared with running heads)' },
  },
  'exportPreview.itemFurnitureSize': {
    label: { ja: '大きさ', en: 'Size' },
  },
  'exportPreview.infoFurnitureSize': {
    label: { ja: '柱とノンブルの字の大きさを、本文の字に対して選びます（7 割・8 割・9 割）。6pt より小さくはしません。', en: 'Choose the size of running heads and page numbers relative to the body text (70%, 80%, 90%). They are never smaller than 6 pt.' },
  },
  'exportPreview.furnitureSizeSmall': {
    label: { ja: '小さめ', en: 'Smaller' },
  },
  'exportPreview.furnitureSizeStandard': {
    label: { ja: '標準', en: 'Standard' },
  },
  'exportPreview.furnitureSizeLarge': {
    label: { ja: '大きめ', en: 'Larger' },
  },
  'exportPreview.itemFurnitureGap': {
    label: { ja: '本文との間', en: 'Distance from text' },
  },
  'exportPreview.infoFurnitureGap': {
    label: { ja: '柱・ノンブルと本文の間の広さです（本文の字 1 字・1.5 字・2 字ぶん）。', en: 'The space between running heads or page numbers and the text (1, 1.5 or 2 body characters).' },
  },
  'exportPreview.furnitureGapNarrow': {
    label: { ja: '狭い', en: 'Narrow' },
  },
  'exportPreview.furnitureGapStandard': {
    label: { ja: '標準', en: 'Standard' },
  },
  'exportPreview.furnitureGapWide': {
    label: { ja: '広い', en: 'Wide' },
  },
  'exportPreview.itemRunningHeadAlign': {
    label: { ja: '左右の位置', en: 'Horizontal position' },
  },
  'exportPreview.infoRunningHeadAlign': {
    label: { ja: '天・地の柱を、外側（小口）に寄せるか、中央に置くかを選びます。柱が小口のときと、地の柱でノンブルが地の中央のときは選べません。', en: 'Choose whether a running head at the top or bottom sits toward the outer edge or is centered. Not available for a fore-edge running head, or for a bottom running head when the page number is bottom-centered.' },
  },
  'exportPreview.runningHeadAlignOuter': {
    label: { ja: '小口寄り', en: 'Toward the outer edge' },
  },
  'exportPreview.runningHeadAlignCenter': {
    label: { ja: '中央', en: 'Centered' },
  },
  // 分類の行の要約に足す語（既定と違う値だけ）。
  'exportPreview.summaryFurnitureSizeSmall': {
    label: { ja: '小さめ', en: 'Smaller' },
  },
  'exportPreview.summaryFurnitureSizeLarge': {
    label: { ja: '大きめ', en: 'Larger' },
  },
  'exportPreview.summaryFurnitureGapNarrow': {
    label: { ja: '間 狭い', en: 'Narrow gap' },
  },
  'exportPreview.summaryFurnitureGapWide': {
    label: { ja: '間 広い', en: 'Wide gap' },
  },
  'exportPreview.summaryRunningHeadAlignCenter': {
    label: { ja: '中央', en: 'Centered' },
  },
  // PUBLICATION-EXPORT-PV-2b-1: 原稿の形（印刷の形・余白・行間・原稿の形の柱とノンブル。一覧は
  // `.local-notes/publication-export-pv2b1/strings.md`）。
  'exportPreview.itemPrintForm': {
    label: { ja: '印刷の形', en: 'Print format' },
  },
  'exportPreview.printFormBook': {
    label: { ja: '本（見開き）', en: 'Book (spreads)' },
  },
  'exportPreview.printFormManuscript': {
    label: { ja: '原稿（片面）', en: 'Manuscript (one-sided)' },
  },
  'exportPreview.infoPrintForm': {
    label: { ja: '本は見開きで綴じる形、原稿は片面に印刷して重ねる形です。原稿では左右の余白が同じになり、ノンブルと柱はどのページも同じ位置です。', en: 'A book is bound in two-page spreads; a manuscript is printed on one side of each sheet and stacked. In a manuscript, the left and right margins are equal, and page numbers and running heads are in the same place on every page.' },
  },
  'exportPreview.itemManuscriptMargins': {
    label: { ja: '余白', en: 'Margins' },
  },
  'exportPreview.manuscriptMarginsStandard': {
    label: { ja: '標準', en: 'Standard' },
  },
  'exportPreview.manuscriptMarginsNarrow': {
    label: { ja: '狭め', en: 'Narrow' },
  },
  'exportPreview.infoManuscriptMargins': {
    label: { ja: '狭めは、紙の四方の余白を約 12mm にして、文字を大きくします。文字の大きさを数字で決めたときは使えません。', en: 'Narrow sets the margins on all four sides to about 12 mm and makes the text larger. Not available when you set the font size as a number.' },
  },
  'exportPreview.itemManuscriptLineSpacing': {
    label: { ja: '行間', en: 'Line spacing' },
  },
  'exportPreview.manuscriptLineSpacingStandard': {
    label: { ja: '標準', en: 'Standard' },
  },
  'exportPreview.manuscriptLineSpacingWide': {
    label: { ja: '広め', en: 'Wide' },
  },
  'exportPreview.infoManuscriptLineSpacing': {
    label: { ja: '広めは、書き込みのための空きを取ります（行の間が本文の字 1.25 字ぶん）。', en: 'Wide leaves room for handwritten notes (the space between lines is 1.25 body characters).' },
  },
  'exportPreview.itemManuscriptRunningHeadContent': {
    label: { ja: '柱の中身', en: 'Content' },
  },
  'exportPreview.manuscriptRunningHeadBookTitle': {
    label: { ja: '作品名', en: 'Book title' },
  },
  'exportPreview.manuscriptRunningHeadChapterTitle': {
    label: { ja: '章の題名', en: 'Chapter title' },
  },
  'exportPreview.manuscriptPageNumberBottomCenter': {
    label: { ja: '地の中央', en: 'Bottom center' },
  },
  'exportPreview.manuscriptPageNumberBottomRight': {
    label: { ja: '右下', en: 'Bottom right' },
  },
  'exportPreview.manuscriptPageNumberBottomLeft': {
    label: { ja: '左下', en: 'Bottom left' },
  },
  'exportPreview.manuscriptPageNumberTopLeft': {
    label: { ja: '左上', en: 'Top left' },
  },
  'exportPreview.manuscriptPageNumberTopCenter': {
    label: { ja: '天の中央', en: 'Top center' },
  },
  'exportPreview.manuscriptPageNumberTopRight': {
    label: { ja: '右上', en: 'Top right' },
  },
  // 分類の行の要約に足す語（原稿の形のときだけ）。
  'exportPreview.summaryManuscript': {
    label: { ja: '原稿', en: 'Manuscript' },
  },
  'exportPreview.summaryManuscriptMarginsNarrow': {
    label: { ja: '余白 狭め', en: 'Narrow margins' },
  },
  'exportPreview.summaryManuscriptLineSpacingWide': {
    label: { ja: '行間 広め', en: 'Wide line spacing' },
  },
  'exportPreview.itemOddPageStart': {
    label: { ja: '章を奇数ページから始める', en: 'Start chapters on odd pages' },
  },
  // PUBLICATION-EXPORT-PV-4a: 出力の形のタブと Web Book のタブ（一覧は `.local-notes/publication-export-pv4a/report.md` §7）。
  'exportPreview.formatTabs': {
    label: { ja: '出力の形式', en: 'Output format' },
  },
  'exportPreview.formatPdf': {
    label: { ja: 'PDF', en: 'PDF' },
  },
  'exportPreview.formatEpub': {
    label: { ja: 'EPUB', en: 'EPUB' },
  },
  'exportPreview.formatWebBook': {
    label: { ja: 'Web Book', en: 'Web Book' },
  },
  'exportPreview.formatWebBookUnavailable': {
    label: { ja: 'この文書の Web Book は、プレビューできません。', en: 'This document cannot be previewed as a Web Book.' },
  },
  'exportPreview.webBookBuilding': {
    label: { ja: 'Web Book を組んでいます…', en: 'Building the Web Book…' },
  },
  'exportPreview.webBookErrorHtmlTooLarge': {
    label: {
      ja: '画像を埋め込むと単一 HTML の上限（100 MiB）を超えるため、プレビューできません。出力するときは「Web 公開用パッケージ」を選んでください。',
      en: 'This cannot be previewed because the single HTML would exceed the 100 MiB limit after embedding images. Choose the Web package when exporting.',
    },
  },
  'exportPreview.webBookErrorScript': {
    label: { ja: 'Web Book を安全に表示できないため、表示を止めました。', en: 'The Web Book was not shown because it could not be displayed safely.' },
  },
  'exportPreview.webBookErrorRender': {
    label: { ja: 'Web Book を表示できませんでした。', en: 'Could not show the Web Book.' },
  },
  'exportPreview.webBookSummary': {
    label: { ja: 'Web Book・{direction}・{files}', en: 'Web Book · {direction} · {files}' },
  },
  'exportPreview.webBookSummaryHeading': {
    label: { ja: 'Web Book・{direction}', en: 'Web Book · {direction}' },
  },
  'exportPreview.webBookSummarySingleHtml': {
    label: { ja: '1 ファイル', en: '1 file' },
  },
  'exportPreview.webBookSummaryPackage': {
    label: { ja: 'HTML と assets', en: 'HTML and assets' },
  },
  'exportPreview.sectionFile': {
    label: { ja: 'ファイル', en: 'File' },
  },
  'exportPreview.itemAutoTcy': {
    label: { ja: '縦中横', en: 'Tate-chu-yoko' },
  },
  'exportPreview.autoTcyOn': {
    label: { ja: '自動（{min}〜{max} 桁）', en: 'Automatic ({min}–{max} characters)' },
  },
  'exportPreview.autoTcyOnNumbers': {
    label: { ja: '自動（数字 {min}〜{max} 桁）', en: 'Automatic (digits, {min}–{max})' },
  },
  'exportPreview.autoTcyOff': {
    label: { ja: 'しない', en: 'Off' },
  },
  'exportPreview.autoTcyInfo': {
    label: { ja: '表示設定の縦中横に従います', en: 'Follows the tate-chu-yoko setting in Display Settings.' },
  },
  'exportPreview.itemOutputProfile': {
    label: { ja: '出力の形', en: 'Output' },
  },
  'exportPreview.aboutWebBook': {
    label: { ja: 'この Web Book について', en: 'About this Web Book' },
  },
  'exportPreview.aboutWebBookBody': {
    label: {
      ja: 'このプレビューは、単一 HTML で書き出すときと同じ HTML を表示しています。書体と色は、表示設定から決まります。「Web 公開用パッケージ」では、画像を assets フォルダに書き出します。',
      en: 'This preview shows the same HTML as a single HTML export. Fonts and colors come from Display Settings. The Web package writes images into an assets folder.',
    },
  },
  'exportPreview.webBookFooterNote': {
    label: { ja: '書体と色は、表示設定から決まります', en: 'Fonts and colors come from Display Settings' },
  },
  'exportPreview.exportWebBook': {
    label: { ja: 'Web Book を出力する', en: 'Export Web Book' },
  },
  // PUBLICATION-EXPORT-PV-4b: EPUB のタブ（上の帯の道具・左の欄・右の欄・中央の文・下の帯。一覧は報告 §8）。
  'exportPreview.epubUnavailable': {
    label: { ja: 'この文書の EPUB は、プレビューできません。', en: 'This document cannot be previewed as an EPUB.' },
  },
  'exportPreview.epubBuilding': {
    label: { ja: 'EPUB を組んでいます…', en: 'Building the EPUB…' },
  },
  'exportPreview.epubErrorRender': {
    label: { ja: 'EPUB を表示できませんでした。', en: 'Could not show the EPUB.' },
  },
  'exportPreview.epubErrorInvalidCharacters': {
    label: { ja: 'EPUB に書けない文字が含まれています。', en: 'The text contains characters that cannot be written to an EPUB.' },
  },
  'exportPreview.epubErrorCoverInvalid': {
    label: { ja: '表紙の画像を使えません。表紙を選び直してください。', en: 'The cover image cannot be used. Choose the cover again.' },
  },
  'exportPreview.epubErrorCoverUnavailable': {
    label: { ja: '表紙の画像を確認できませんでした。表紙を選び直してください。', en: 'The cover image could not be confirmed. Choose the cover again.' },
  },
  'exportPreview.epubPrevious': {
    label: { ja: '前へ', en: 'Previous' },
  },
  'exportPreview.epubNext': {
    label: { ja: '次へ', en: 'Next' },
  },
  // PV-4b2 追記（作者の確認の後の直し 2）: ページの表示の位置。上の帯は本全体のページの番号だけ（「{page} / {pages}」）、説明
  // （tooltip）と読み上げは「{page} / {pages} ページ」。見出しの名前は出さない。
  'exportPreview.epubPageNumbers': {
    label: { ja: '{page} / {pages}', en: '{page} / {pages}' },
  },
  'exportPreview.epubPageLocation': {
    label: { ja: '{page} / {pages} ページ', en: 'page {page} of {pages}' },
  },
  'exportPreview.epubDisplayKind': {
    label: { ja: '表示', en: 'View' },
  },
  'exportPreview.epubDisplayPage': {
    label: { ja: 'ページの表示', en: 'Page view' },
  },
  'exportPreview.epubDisplayScroll': {
    label: { ja: 'スクロールの表示', en: 'Scroll view' },
  },
  'exportPreview.epubFontSmaller': {
    label: { ja: '文字を小さく', en: 'Smaller text' },
  },
  'exportPreview.epubFontLarger': {
    label: { ja: '文字を大きく', en: 'Larger text' },
  },
  'exportPreview.epubBackground': {
    label: { ja: '背景', en: 'Background' },
  },
  'exportPreview.epubBackgroundWhite': {
    label: { ja: '白い背景', en: 'White background' },
  },
  'exportPreview.epubBackgroundBlack': {
    label: { ja: '黒い背景', en: 'Black background' },
  },
  'exportPreview.epubChapters': {
    label: { ja: '章の一覧', en: 'Chapters' },
  },
  'exportPreview.epubItemCover': {
    label: { ja: '表紙', en: 'Cover' },
  },
  'exportPreview.epubItemTitle': {
    label: { ja: '扉', en: 'Title page' },
  },
  'exportPreview.epubItemToc': {
    label: { ja: '目次', en: 'Contents' },
  },
  'exportPreview.epubItemChapter': {
    label: { ja: '第 {number} 章', en: 'Chapter {number}' },
  },
  'exportPreview.epubItemBody': {
    label: { ja: '本文', en: 'Text' },
  },
  'exportPreview.epubSummary': {
    label: { ja: 'EPUB・{direction}', en: 'EPUB · {direction}' },
  },
  'exportPreview.sectionCover': {
    label: { ja: '表紙', en: 'Cover' },
  },
  'exportPreview.aboutEpub': {
    label: { ja: 'この EPUB について', en: 'About this EPUB' },
  },
  'exportPreview.epubFooterNote': {
    label: {
      ja: '実際のリーダーでは、書体・文字の大きさ・改ページの見え方が変わります。',
      en: 'In a real reading app, fonts, text size and page breaks look different.',
    },
  },
  'exportPreview.exportEpub': {
    label: { ja: 'EPUB を出力する', en: 'Export EPUB' },
  },
  'exportPreview.aboutPdf': {
    label: { ja: 'この PDF について', en: 'About this PDF' },
  },
  'exportPreview.aboutPdfBody': {
    label: { ja: 'この PDF は RGB です。印刷所向けの PDF/X ではありません。書き出す PDF は、このプレビューと同じ組みになります。', en: 'This PDF is RGB. It is not a PDF/X file for print shops. The exported PDF has the same layout as this preview.' },
  },
  // PUBLICATION-EXPORT-PV-1c 追記 1: 左の欄を「本全体＋章」の一覧 1 本にした（一覧は `.local-notes/publication-export-pv1c/strings.md`）。
  'exportPreview.toc': {
    label: { ja: '目次', en: 'Contents' },
  },
  // PUBLICATION-EXPORT-PV-1d: 左の欄を本全体のアウトライン 1 本にした（「本全体」を無くした）。
  'exportPreview.frontMatter': {
    label: { ja: '扉・目次', en: 'Title & contents' },
  },
  // PUBLICATION-EXPORT-PV-1d 追記 3（作者の判断）: 番号ごとの「約」は付けない（目安か正確かは番号の枠だけで示す）。
  // 追記 5（作者の判断）: 目安の間は「ページ番号は仮の表示です」、数えた後は「✓ 全 N ページ ⓘ」（「ページ番号は正確」は無くした）。
  'exportPreview.numbersEstimate': {
    label: { ja: 'ページ番号は仮の表示です', en: 'Page numbers are provisional' },
  },
  'exportPreview.numbersInfoButton': {
    label: { ja: 'ページ番号の説明', en: 'About page numbers' },
  },
  'exportPreview.numbersExactInfo': {
    label: { ja: '現在は出力されるPDFと同じページ番号が表示されています', en: 'The page numbers shown now are the same as in the exported PDF.' },
  },
  // PUBLICATION-EXPORT-PV-1d 段階 B・追記 5: ⓘ の説明と「ページ番号を確定」（一覧は `.local-notes/publication-export-pv1d/strings.md`）。
  'exportPreview.numbersEstimateInfo': {
    label: {
      ja: '現在のページ番号はおおよその数字です。本全体を組み直すと、ページ番号と目次の番号が、出力されるPDFと同じになります。長い作品では、少し時間がかかります。',
      en: 'The current page numbers are approximate. Laying out the whole book again makes the page numbers and the contents page numbers match the exported PDF. This takes a little time for long works.',
    },
  },
  'exportPreview.countStart': {
    label: { ja: 'ページ番号を確定', en: 'Confirm page numbers' },
  },
  'exportPreview.countRunning': {
    label: { ja: '数えています…', en: 'Counting…' },
  },
  'exportPreview.countTotalPages': {
    label: { ja: '全 {total} ページ', en: '{total} pages' },
  },
  'exportPreview.countBand': {
    label: { ja: 'ページ番号を数えています', en: 'Counting page numbers' },
  },
  'exportPreview.countBandProgress': {
    label: { ja: '{done} / {total} 章', en: '{done} / {total} chapters' },
  },
  'exportPreview.countCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'exportPreview.countBlockedUnreadable': {
    label: { ja: '読めない章があります', en: 'Some chapters cannot be read' },
  },
  'exportPreview.countBlockedUnsupported': {
    label: { ja: 'この表示では数えられません', en: 'Cannot count in this preview' },
  },
  'exportPreview.countBlockedPending': {
    label: { ja: '組み終えるまでお待ちください', en: 'Wait until the pages are laid out' },
  },
  'exportPreview.noticeCountFailed': {
    label: { ja: 'ページ番号を数えられませんでした。表示はそのままです。', en: 'Could not count the page numbers. The preview is unchanged.' },
  },
  'exportPreview.expandChapter': {
    label: { ja: '{title} の見出しを開く', en: 'Show headings in {title}' },
  },
  'exportPreview.collapseChapter': {
    label: { ja: '{title} の見出しを畳む', en: 'Hide headings in {title}' },
  },
  // PUBLICATION-EXPORT-PV-2b-2: 組み込みのプリセット・自分のプリセット・400 字詰めの換算（設計 §16 の 4〜7。依頼文 §5 の文言）。
  'exportPreview.presetsBuiltin': {
    label: { ja: 'プリセット', en: 'Presets' },
  },
  'exportPreview.presetRevision': {
    label: { ja: '推敲用', en: 'Revision' },
  },
  'exportPreview.presetSubmission': {
    label: { ja: '公募用', en: 'Submission' },
  },
  'exportPreview.presetSheet400': {
    label: { ja: '400 字詰め', en: '400-character' },
  },
  'exportPreview.infoBuiltinPresets': {
    label: {
      ja: '押すと、判型・組・行間・余白・ノンブル・柱をまとめて入れます。入れた後も自由に変えられます。推敲用: A4・40 字×30 行・行間 広め・余白 狭め。公募用: A4・40 字×30 行・行間 標準・余白 標準。400 字詰め: A4・20 字×20 行・行間 標準・余白 標準。どれも文字の大きさは自動、ノンブルは地の中央、柱なしです。用紙の向きは、縦書きなら横長、横書きなら縦長です。',
      en: 'Applies the paper size, layout, line spacing, margins, page numbers, and running heads all at once. You can still change them freely afterward. Revision: A4, 40 characters × 30 lines, wide line spacing, narrow margins. Submission: A4, 40 characters × 30 lines, standard line spacing, standard margins. 400-character: A4, 20 characters × 20 lines, standard line spacing, standard margins. In all of them, the font size is automatic, page numbers are at the bottom center, and there are no running heads. The paper is landscape for vertical writing and portrait for horizontal writing.',
    },
  },
  'exportPreview.myPresets': {
    label: { ja: '保存したプリセット', en: 'Saved presets' },
  },
  'exportPreview.savedPresetChoose': {
    label: { ja: '選ぶ', en: 'Choose' },
  },
  'exportPreview.savedPresetEmpty': {
    label: { ja: 'プリセットなし', en: 'No saved presets' },
  },
  'exportPreview.infoMyPresets': {
    label: {
      ja: '今の紙面と体裁（判型・向き・印刷の形・組・文字とルビの大きさ・行間・余白・ぶら下げ・禁則・ルビの掛け方・ノンブル・柱・柱とノンブルの体裁・2 段組の設定）に名前を付けて保存します。保存したプリセットはどの文書・Book でも使えます。目次や文書情報などの「何を入れるか」の設定と、書字方向は保存しません。',
      en: 'Saves the current page and style settings (paper size, orientation, print form, layout, text and ruby size, line spacing, margins, hanging punctuation, line breaking, ruby overhang, page numbers, running heads, their style, and the two-column settings) under a name. You can use saved presets with any document or Book. Settings for what to include, such as the contents and document information, and the writing direction are not saved.',
    },
  },
  'exportPreview.presetSaveCurrent': {
    label: { ja: '今の設定を保存', en: 'Save current settings' },
  },
  'exportPreview.presetName': {
    label: { ja: 'プリセットの名前', en: 'Preset name' },
  },
  'exportPreview.presetNameSave': {
    label: { ja: '保存', en: 'Save' },
  },
  'exportPreview.presetCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'exportPreview.presetDelete': {
    label: { ja: '「{name}」を消す', en: 'Delete "{name}"' },
  },
  'exportPreview.presetDeleteConfirm': {
    label: { ja: '「{name}」を消しますか？', en: 'Delete "{name}"?' },
  },
  'exportPreview.presetDeleteYes': {
    label: { ja: '消す', en: 'Delete' },
  },
  'exportPreview.presetNameEmpty': {
    label: { ja: '名前を入れてください。', en: 'Enter a name.' },
  },
  'exportPreview.presetNameTooLong': {
    label: { ja: '名前は 30 字までです。', en: 'Names can be up to 30 characters.' },
  },
  'exportPreview.presetNameDuplicate': {
    label: { ja: '同じ名前のプリセットがあります。', en: 'A preset with the same name already exists.' },
  },
  'exportPreview.presetLimit': {
    label: { ja: 'プリセットは 20 個までです。どれかを消してから保存してください。', en: 'You can save up to 20 presets. Delete one before saving.' },
  },
  'exportPreview.noticePresetSaved': {
    label: { ja: 'プリセットを保存しました', en: 'Preset saved' },
  },
  'exportPreview.noticePresetSaveFailed': {
    label: { ja: 'プリセットを保存できませんでした', en: 'Could not save the preset' },
  },
  'exportPreview.noticePresetDeleted': {
    label: { ja: 'プリセットを消しました', en: 'Preset deleted' },
  },
  'exportPreview.noticePresetDeleteFailed': {
    label: { ja: 'プリセットを消せませんでした', en: 'Could not delete the preset' },
  },
  'exportPreview.manuscriptSheets': {
    label: { ja: '400 字詰め 約 {sheets} 枚', en: 'About {sheets} sheets of 400-character paper' },
  },
  'exportPreview.manuscriptSheetsInfo': {
    label: {
      ja: '400 字詰め原稿用紙（20 字×20 行）に換算した目安です。段落ごとに 20 字で折り返した行を数え、20 行で 1 枚にします。禁則やぶら下げは考えません。改ページで次の枚に移ります。Book は章ごとに次の枚から数えます。プレビューを開いたとき（読み直したとき）の原稿で数えています。',
      en: 'An estimate for 400-character manuscript paper (20 characters × 20 lines). Each paragraph wraps at 20 characters, and every 20 lines make one sheet. Line-breaking rules and hanging punctuation are ignored. A page break moves to the next sheet. In a Book, each chapter starts on a fresh sheet. Counted from the manuscript as it was when the preview was opened (or reloaded).',
    },
  },
  'export.pdfPlainModeBlocked': {
    label: { ja: '書き出しのプレビューは、通常表示に戻してから開いてください。', en: 'Return to normal view before opening the export preview.' },
  },
  'export.pdfBusy': {
    label: { ja: 'PDF を書き出し中です。終わるまでお待ちください。', en: 'A PDF export is in progress. Please wait until it finishes.' },
  },
  'export.pdfAutoTcyInvalid': {
    label: { ja: '自動縦中横の設定が不正なため、PDF を書き出せません。', en: 'Cannot export PDF because the auto tate-chu-yoko settings are invalid.' },
  },
  'export.pdfFailureValidation': {
    label: { ja: 'PDF の書き出し情報が不正です。', en: 'The PDF export request was invalid.' },
  },
  'export.pdfFailureNotReady': {
    label: { ja: '文書の準備ができていないため、PDF を書き出せませんでした。もう一度お試しください。', en: 'The document was not ready, so the PDF was not exported. Please try again.' },
  },
  'export.pdfFailureSourceUnavailable': {
    label: { ja: '画像を含む文書は、ファイルとして保存してから PDF を書き出してください。', en: 'Save the document as a file before exporting a PDF that contains images.' },
  },
  'export.pdfFailureAssetError': {
    label: { ja: '一部の画像を取り込めなかったため、PDF の書き出しを中止しました。詳細を確認してください。', en: 'Some images could not be included, so the PDF export was canceled. Check the details.' },
  },
  'export.pdfFailureInvalidCharacter': {
    label: { ja: 'PDF に書けない文字があるため、書き出しを中止しました。詳細を確認してください。', en: 'The PDF export was canceled because the text contains characters that cannot be written. Check the details.' },
  },
  'export.pdfFailurePagination': {
    label: { ja: 'ページを組めなかったため、PDF を書き出せませんでした。', en: 'The pages could not be laid out, so the PDF was not exported.' },
  },
  'export.pdfFailureStalled': {
    label: {
      ja: 'ページを組む途中で進まなくなったため、PDF を書き出せませんでした（組めたページ: {pages}、読み込めていない画像: {images}）。',
      en: 'Page layout stopped making progress, so the PDF was not exported (pages laid out: {pages}; images not loaded: {images}).',
    },
  },
  'export.pdfFailureStalledUnknown': {
    label: { ja: '不明', en: 'unknown' },
  },
  'export.pdfFailureTimeout': {
    label: { ja: '時間がかかりすぎたため、PDF の書き出しを止めました（組めたページ: {pages}）。', en: 'The PDF export took too long and was stopped (pages laid out: {pages}).' },
  },
  'export.pdfFailurePrint': {
    label: { ja: 'PDF にできませんでした。', en: 'Could not create the PDF.' },
  },
  'export.pdfFailureWrite': {
    label: { ja: 'PDF を保存できませんでした: {message}', en: 'Could not save the PDF: {message}' },
  },
  'export.pdfFailureInternal': {
    label: { ja: 'PDF を作れませんでした（内部の誤り）。', en: 'Could not create the PDF (internal error).' },
  },
  'export.pdfCanceled': {
    label: { ja: 'PDF の書き出しをキャンセルしました。ファイルは書き出していません。', en: 'The PDF export was canceled. No file was written.' },
  },
  'export.pdfProgressTitle': {
    label: { ja: 'PDF の書き出し', en: 'PDF export' },
  },
  'export.pdfProgressReading': {
    label: { ja: '原稿を読んでいます', en: 'Reading the manuscript' },
  },
  'export.pdfProgressPaginating': {
    label: { ja: 'ページを組んでいます（{pages} ページ）', en: 'Laying out pages ({pages} pages)' },
  },
  'export.pdfProgressPrinting': {
    label: { ja: 'PDF を書いています', en: 'Writing the PDF' },
  },
  'export.pdfProgressCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'export.pdfProgressCanceling': {
    label: { ja: 'キャンセルしています…', en: 'Canceling…' },
  },
  'export.pdfProgressDetails': {
    label: { ja: '詳細', en: 'Details' },
  },
  'export.pdfProgressDismiss': {
    label: { ja: '閉じる', en: 'Close' },
  },
  'export.pdfResultDetailsTitle': {
    label: { ja: 'PDF の書き出しの結果', en: 'PDF export result' },
  },
  'export.pdfResultDetailsTitleWarnings': {
    label: { ja: 'PDF の書き出しの警告', en: 'PDF export warnings' },
  },
  'export.pdfResultDetailsTitleFailed': {
    label: { ja: 'PDF を書き出せませんでした', en: 'The PDF could not be exported' },
  },
  'export.pdfResultDetailsTitleAssetError': {
    label: { ja: 'PDF の画像の取り込みエラー', en: 'PDF image errors' },
  },
  'export.pdfWarningUnlinked': {
    label: { ja: 'PDF の中で行き先を持たないリンクを {count} 件外し、本文の文字だけを出しました。', en: 'Removed {count} link(s) that have no destination inside the PDF and kept their text.' },
  },
  'export.pdfWarningInvalidLanguage': {
    label: { ja: '言語の指定を読めなかったため、{language} として出しました。', en: 'The language could not be read, so the PDF uses {language}.' },
  },
  'export.pdfWarningReadinessTimeout': {
    label: { ja: 'ページを組み終えた後、画像・書体が揃ったかを時間内に確かめられませんでした。PDF の画像と書体を確かめてください。', en: 'After layout, the images and fonts could not be confirmed in time. Check the images and fonts in the PDF.' },
  },
  'export.pdfWarningImageDecodeFailed': {
    label: { ja: '読めなかった画像が {count} 個あります。', en: '{count} image(s) could not be read.' },
  },
  'export.pdfWarningNavigationFailed': {
    label: { ja: 'PDF のしおり・文書の情報を付けられませんでした（付けずに書き出しました）。', en: 'The bookmarks and document information could not be added to the PDF (the PDF was exported without them).' },
  },
  'export.pdfWarningToUnicodeFixFailed': {
    label: { ja: 'コピー・検索の文字を直せませんでした（直さずに PDF を書き出しました）。', en: 'The characters for copy and search could not be corrected (the PDF was exported without the correction).' },
  },
  'export.pdfInvalidCharacterChapter': {
    label: { ja: '第{chapter}章「{title}」に、PDF に書けない文字（{label}）があります。前後の文字: {context}', en: 'Chapter {chapter} "{title}" contains a character that cannot be written ({label}). Nearby text: {context}' },
  },
  'export.pdfInvalidCharacterTitlePage': {
    label: { ja: '扉に、PDF に書けない文字（{label}）があります。前後の文字: {context}', en: 'The title page contains a character that cannot be written ({label}). Nearby text: {context}' },
  },
  'export.pdfInvalidCharacterToc': {
    label: { ja: '目次に、PDF に書けない文字（{label}）があります。前後の文字: {context}', en: 'The table of contents contains a character that cannot be written ({label}). Nearby text: {context}' },
  },
  'export.pdfInvalidCharacterMetadata': {
    label: { ja: '題名・著者などの本の情報に、PDF に書けない文字（{label}）があります。前後の文字: {context}', en: 'The book information (title, authors) contains a character that cannot be written ({label}). Nearby text: {context}' },
  },
  'export.pdfFontSectionTitle': {
    label: { ja: '書体の検査（情報）', en: 'Font check (information)' },
  },
  'export.pdfFontSectionNote': {
    label: { ja: '警告ではありません。PDF に使われた書体の情報です。', en: 'This is not a warning. It describes the fonts used in the PDF.' },
  },
  'export.pdfFontType3': {
    label: { ja: 'Type3 のフォント: {count} 個（字の形を図形として埋め込んだ書体です。拡大すると粗く見えることがあります）', en: 'Type3 fonts: {count} (glyphs embedded as drawings; they may look coarse when magnified)' },
  },
  'export.pdfFontCopyFixed': {
    label: { ja: 'コピー・検索の文字を直した字: {count} 字', en: 'Characters corrected for copy and search: {count}' },
  },
  'export.pdfFontSuspicious': {
    label: { ja: 'コピー・検索で別の文字になる字: {count} 字（例: {examples}）', en: 'Characters that copy or search as a different character: {count} (e.g. {examples})' },
  },
  'export.pdfFontSuspiciousNone': {
    label: { ja: 'コピー・検索で別の文字になる字: なし', en: 'Characters that copy or search as a different character: none' },
  },
  'export.pdfFontListTitle': {
    label: { ja: 'PDF の中の書体', en: 'Fonts in the PDF' },
  },
  'export.pdfFontMatchDifferent': {
    label: { ja: '指定の書体に無い字を、別の書体で出した可能性があります', en: 'May contain characters set in a font other than the one you chose' },
  },
  'export.pdfFontMatchUnknown': {
    label: { ja: '名前を判別できない書体です', en: 'The font name could not be identified' },
  },
  'export.pdfFontAbsentCustom': {
    label: { ja: '登録した書体（{name}）は、この PC に見つかりませんでした。代わりの書体で書き出しました。', en: 'The registered font ({name}) was not found on this computer. A substitute font was used.' },
  },
  'export.pdfFontUnused': {
    label: { ja: '使えない名前のため使わなかった書体: {names}', en: 'Fonts not used because their names are invalid: {names}' },
  },
  'export.pdfFontUnavailable': {
    label: { ja: '書体を検査できませんでした（PDF は書き出しました）。', en: 'The fonts could not be checked (the PDF was exported).' },
  },
  'export.pdfOptionsOrientationPortrait': {
    label: { ja: '縦長', en: 'Portrait' },
  },
  'export.pdfOptionsOrientationLandscape': {
    label: { ja: '横長', en: 'Landscape' },
  },
  'export.pdfOptionsCompositionDefault': {
    label: { ja: '既定（{size}）', en: 'Default ({size})' },
  },
  'export.pdfOptionsCompositionOneColumn': {
    label: { ja: '1 段（{size}）', en: 'One column ({size})' },
  },
  'export.pdfOptionsCompositionTwoColumns': {
    label: { ja: '2 段（{size}）', en: 'Two columns ({size})' },
  },
  'export.pdfOptionsCompositionSize': {
    label: { ja: '{chars}字×{lines}行', en: '{chars} characters × {lines} lines' },
  },
  'export.pdfOptionsCompositionSizeTwoColumns': {
    label: { ja: '{chars}字×{lines}行×2', en: '{chars} characters × {lines} lines × 2' },
  },
  'export.pdfOptionsNumberRange': {
    label: { ja: '{min}〜{max} の整数で入れてください。', en: 'Enter a whole number from {min} to {max}.' },
  },
  'export.pdfOptionsFontSizeRange': {
    label: { ja: '{min}〜{max}pt を、0.25pt 単位で入れてください。', en: 'Enter {min} to {max} pt in 0.25 pt steps.' },
  },
  'export.pdfOptionsLayoutResultFontSize': {
    label: { ja: '文字の大きさ: {size}pt', en: 'Font size: {size} pt' },
  },
  'export.pdfOptionsLayoutResultFontSizeAuto': {
    label: { ja: '文字の大きさ: {size}pt（自動）', en: 'Font size: {size} pt (auto)' },
  },
  'export.pdfOptionsLayoutResultLeading': {
    label: { ja: '行間: {gap}pt（文字の大きさの {ratio}）', en: 'Line gap: {gap} pt ({ratio} of the font size)' },
  },
  'export.pdfOptionsLayoutResultMargins': {
    label: {
      ja: '余白（参考）: 天 {head}mm・地 {foot}mm・ノド {gutter}mm・小口 {fore}mm',
      en: 'Margins (for reference): top {head} mm, bottom {foot} mm, gutter {gutter} mm, fore-edge {fore} mm',
    },
  },
  'export.pdfOptionsLayoutResultMarginsManuscript': {
    label: {
      ja: '余白（参考）: 天 {head}mm・地 {foot}mm・左 {left}mm・右 {right}mm',
      en: 'Margins (for reference): top {head} mm, bottom {foot} mm, left {left} mm, right {right} mm',
    },
  },
  'export.pdfOptionsLayoutNotFitMargin': {
    label: {
      ja: '版面が紙に収まりません。{sides}の余白が {minimum}mm に足りません。字数・行数・文字の大きさを減らしてください。',
      en: 'The text block does not fit on the page. Margins under {minimum} mm: {sides}. Reduce the characters per line, the lines, or the font size.',
    },
  },
  'export.pdfOptionsLayoutNotFitTooLarge': {
    label: {
      ja: '版面が紙より大きくなります。字数・行数・文字の大きさを減らしてください。',
      en: 'The text block is larger than the page. Reduce the characters per line, the lines, or the font size.',
    },
  },
  'export.pdfOptionsLayoutNotFitPageNumber': {
    label: {
      ja: '版面が紙に収まりません。ノンブルを置く{side}の余白が足りません（{side} {margin}mm。ノンブルには {required}mm 要ります）。字数・行数・文字の大きさを減らすか、ノンブルを出さないでください。',
      en: 'The text block does not fit on the page. The {side} margin is too small for page numbers ({side} {margin} mm; {required} mm needed). Reduce the characters per line, the lines, or the font size, or turn off page numbers.',
    },
  },
  'export.pdfOptionsLayoutNotFitRunningHead': {
    label: {
      ja: '版面が紙に収まりません。柱を置く{side}の余白が足りません（{side} {margin}mm。柱には {required}mm 要ります）。字数・行数・文字の大きさを減らすか、柱の位置を変えてください。',
      en: 'The text block does not fit on the page. The {side} margin is too small for running heads ({side} {margin} mm; {required} mm needed). Reduce the characters per line, the lines, or the font size, or change the running head position.',
    },
  },
  'export.pdfOptionsLayoutSide': {
    label: { ja: '{side}（{margin}mm）', en: '{side} ({margin} mm)' },
  },
  'export.pdfOptionsLayoutSideSeparator': {
    label: { ja: '・', en: ', ' },
  },
  'export.pdfOptionsLayoutSideHead': {
    label: { ja: '天', en: 'top' },
  },
  'export.pdfOptionsLayoutSideFoot': {
    label: { ja: '地', en: 'bottom' },
  },
  'export.pdfOptionsLayoutSideGutter': {
    label: { ja: 'ノド', en: 'gutter' },
  },
  'export.pdfOptionsLayoutSideFore': {
    label: { ja: '小口', en: 'fore-edge' },
  },
  'export.pdfOptionsLayoutSideLeft': {
    label: { ja: '左', en: 'left' },
  },
  'export.pdfOptionsLayoutSideRight': {
    label: { ja: '右', en: 'right' },
  },
  'export.pdfOptionsLayoutUnavailable': {
    label: { ja: '書字方向が分からないため、版面を計算できません。', en: 'The layout cannot be calculated because the writing mode is unknown.' },
  },
  'export.pdfOptionsPageNumberPositionBottomCenter': {
    label: { ja: '地の中央', en: 'Bottom center' },
  },
  'export.pdfOptionsPageNumberPositionBottomForeEdge': {
    label: { ja: '地の小口寄り', en: 'Bottom, outer edge' },
  },
  'export.pdfOptionsPageNumberPositionTopForeEdge': {
    label: { ja: '天の小口寄り', en: 'Top, outer edge' },
  },
  'export.pdfOptionsRunningHeadPositionNone': {
    label: { ja: 'なし', en: 'None' },
  },
  'export.pdfOptionsRunningHeadPositionTop': {
    label: { ja: '天', en: 'Top' },
  },
  'export.pdfOptionsRunningHeadPositionBottom': {
    label: { ja: '地', en: 'Bottom' },
  },
  'export.pdfOptionsRunningHeadPositionForeEdge': {
    label: { ja: '小口', en: 'Outer edge' },
  },
  'export.pdfOptionsRunningHeadContentBookTitle': {
    label: { ja: '書名', en: 'Book title' },
  },
  'export.pdfOptionsRunningHeadContentChapterTitle': {
    label: { ja: '章の題名', en: 'Chapter title' },
  },
  'export.pdfOptionsRunningHeadContentNone': {
    label: { ja: 'なし', en: 'None' },
  },
  // PUBLICATION-EXPORT-LAYOUT1: 2 段組のときだけ出す 2 つの設定（一覧は `.local-notes/publication-export-layout1/strings.md`）。
  'export.pdfOptionsTwoColumnChapterTitleSpan': {
    label: { ja: '段抜き', en: 'Across columns' },
  },
  'export.pdfOptionsTwoColumnChapterTitleFirstColumnVertical': {
    label: { ja: '上段だけ', en: 'Top column only' },
  },
  'export.pdfOptionsTwoColumnChapterTitleFirstColumnHorizontal': {
    label: { ja: '左段だけ', en: 'Left column only' },
  },
  'export.pdfOptionsTwoColumnHeadingBreakPage': {
    label: { ja: '改ページ', en: 'New page' },
  },
  'export.pdfOptionsTwoColumnHeadingBreakColumn': {
    label: { ja: '改段', en: 'New column' },
  },
  'export.publicationOptionsHangingNone': {
    label: { ja: 'なし', en: 'None' },
  },
  'export.publicationOptionsHangingAllowEnd': {
    label: { ja: '標準', en: 'Standard' },
  },
  'export.publicationOptionsHangingForceEnd': {
    label: { ja: '強制', en: 'Always' },
  },
  'export.publicationOptionsLineBreakStrict': {
    label: { ja: '強い', en: 'Strict' },
  },
  'export.publicationOptionsLineBreakNormal': {
    label: { ja: '標準', en: 'Normal' },
  },
  'export.publicationOptionsLineBreakLoose': {
    label: { ja: '弱い', en: 'Loose' },
  },
  'export.epubOptionsTypesettingNote': {
    label: { ja: 'ぶら下げと禁則の強さは、読むアプリによっては効きません。', en: 'Hanging punctuation and line-breaking rules may not take effect in some reading apps.' },
  },
  'export.webBookSuccess': {
    label: { ja: 'Web Bookを作成しました。', en: 'Created Web Book.' },
  },
  'export.webBookSuccessWithWarnings': {
    label: { ja: 'Web Bookを作成しました。ただし一部の装飾やリンク・画像は近似または省略されました。', en: 'Created Web Book with warnings.' },
  },
  'export.webBookFailureValidation': {
    label: { ja: 'Web Book の書き出し情報が不正です。題名・著者・訳者は各 500 字までです。', en: 'The Web Book export request was invalid. Titles, authors, and translators are limited to 500 characters each.' },
  },
  'export.webBookFailureSourceUnavailable': {
    label: {
      ja: '画像を含む文書を Web Book として書き出すには、先に文書を保存してください。',
      en: 'Save the document first to create a Web Book containing images.',
    },
  },
  'export.webBookFailureAssetError': {
    label: {
      ja: '一部の画像を埋め込めなかったため、Web Bookの作成を中止しました。詳細を確認してください。',
      en: 'Some images could not be embedded, so Web Book creation was canceled. Check the details.',
    },
  },
  'export.webBookFailureHtmlTooLarge': {
    label: {
      ja: '画像を埋め込んだ結果、単一 HTML のサイズが上限（100 MiB）を超えたため作成を中止しました。右の「出力の形」で「Web 公開用パッケージ」を選んでください。',
      en: 'Web Book creation was canceled because the single HTML file would exceed the 100 MiB limit after embedding images. Under Output on the right, choose the Web-public package.',
    },
  },
  'export.webBookCapacityTitle': {
    label: { ja: 'Web Book の容量確認', en: 'Web Book size confirmation' },
  },
  'export.webBookCapacityCurrentProfile': {
    label: { ja: '現在の出力形式', en: 'Current output profile' },
  },
  'export.webBookCapacityProfileSingleHtml': {
    label: { ja: '単一 HTML', en: 'Single HTML' },
  },
  'export.webBookCapacityProfilePackage': {
    label: { ja: 'Web 公開用パッケージ', en: 'Web package' },
  },
  'export.webBookCapacitySingleHtmlSize': {
    label: { ja: '単一 HTML の最終サイズ', en: 'Final single HTML size' },
  },
  'export.webBookCapacityPackageSummary': {
    label: { ja: '画像の合計（重複除外後）', en: 'Image total (after dedupe)' },
  },
  'export.webBookCapacityImagesUnit': {
    label: { ja: '枚', en: 'images' },
  },
  'export.webBookCapacitySingleHtmlStrongWarn': {
    label: {
      ja: '単一 HTML が 50 MiB を超えています。ブラウザでの扱いが重くなることがあるため、Web 公開用パッケージへの切り替えを推奨します。',
      en: 'The single HTML file exceeds 50 MiB. Switching to a Web package is recommended because browsers may struggle with large files.',
    },
  },
  'export.webBookCapacityPackageSizeWarn': {
    label: {
      ja: 'パッケージの画像合計が 200 MiB を超えています。',
      en: 'Package image total exceeds 200 MiB.',
    },
  },
  'export.webBookCapacityPackageCountWarn': {
    label: {
      ja: 'パッケージの画像数が 1,000 枚を超えています。',
      en: 'Package image count exceeds 1,000.',
    },
  },
  'export.webBookCapacityLargeImagesIntro': {
    label: {
      ja: '次の画像は 10 MiB を超えています（重複除外後）。',
      en: 'These unique images exceed 10 MiB:',
    },
  },
  'export.webBookCapacityCancelNote': {
    label: {
      ja: 'キャンセルするとファイルは書き出されません。設定の出力形式は変わりません。',
      en: 'Cancel leaves no files written. Your saved output profile is unchanged.',
    },
  },
  'export.webBookCapacityCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'export.webBookCapacityProceed': {
    label: { ja: 'このまま書き出す', en: 'Export anyway' },
  },
  'export.webBookCapacityContinueSingleHtml': {
    label: { ja: '単一 HTML として続行', en: 'Continue as single HTML' },
  },
  'export.webBookCapacitySwitchPackage': {
    label: { ja: 'Web 公開用パッケージとして出力', en: 'Export as Web package' },
  },
  'export.webBookAssetResultDetailsTitle': {
    label: { ja: '画像の埋め込みエラー', en: 'Image embedding errors' },
  },
  'export.webBookAssetResultDetailsSummary': {
    label: {
      ja: '{count} 件の画像を埋め込めなかったため、Web Book は作成されませんでした。',
      en: '{count} image(s) could not be embedded, so no Web Book was created.',
    },
  },
  'menu.bookPageViewer': {
    label: { ja: 'Book 全体をページビューアで開く', en: 'Open Book in Page Viewer' },
  },
  'pageViewer.alignStart': {
    label: { ja: '左', en: 'Left' },
  },
  'pageViewer.alignCenter': {
    label: { ja: '中央', en: 'Center' },
  },
  'pageViewer.alignEnd': {
    label: { ja: '右', en: 'Right' },
  },
  'pageViewer.coverWritingModeInherit': {
    label: { ja: '本文に従う', en: 'Same as body' },
  },
  'pageViewer.coverWritingModeVerticalRl': {
    label: { ja: '縦書き', en: 'Vertical' },
  },
  'pageViewer.coverWritingModeHorizontalTb': {
    label: { ja: '横書き', en: 'Horizontal' },
  },
  'pageViewer.coverLayoutNormal': {
    label: { ja: '標準', en: 'Standard' },
  },
  'pageViewer.coverLayoutCenter': {
    label: { ja: '中央', en: 'Centered' },
  },
  'pageViewer.headerContentTitle': {
    label: { ja: 'タイトル', en: 'Title' },
  },
  'pageViewer.headerContentTitleAuthor': {
    label: { ja: 'タイトルと著者', en: 'Title and author' },
  },
  'pageViewer.loading': {
    label: { ja: '読み込み中…', en: 'Loading…' },
  },
  'pageViewer.openFailed': {
    label: { ja: 'ページビューアを開けませんでした。', en: 'Could not open the Page Viewer.' },
  },
  'pageViewer.pageContent': {
    label: { ja: 'ページ内容', en: 'Page content' },
  },
  'pageViewer.readingPosition': {
    label: { ja: '読書位置', en: 'Reading position' },
  },
  'pageViewer.chooseTheme': {
    label: { ja: 'テーマを選ぶ', en: 'Choose a theme' },
  },
  'pageViewer.theme': {
    label: { ja: 'テーマ', en: 'Theme' },
  },
  'pageViewer.pageTurnAnimation': {
    label: { ja: 'ページ遷移アニメーション', en: 'Page turn animation' },
  },
  'pageViewer.outline': {
    label: { ja: 'アウトライン', en: 'Outline' },
  },
  'pageViewer.unpinHeader': {
    label: { ja: 'ヘッダーの固定を解除', en: 'Unpin header' },
  },
  'pageViewer.pinHeader': {
    label: { ja: 'ヘッダーを固定', en: 'Pin header' },
  },
  'pageViewer.switchHorizontal': {
    label: { ja: '横書きに切り替え', en: 'Switch to horizontal writing' },
  },
  'pageViewer.switchVertical': {
    label: { ja: '縦書きに切り替え', en: 'Switch to vertical writing' },
  },
  'pageViewer.closeOutline': {
    label: { ja: 'アウトラインを閉じる', en: 'Close outline' },
  },
  'pageViewer.openOutline': {
    label: { ja: 'アウトラインを開く', en: 'Open outline' },
  },
  'pageViewer.pageTurnSpeed': {
    label: { ja: '速度', en: 'Speed' },
  },
  'pageViewer.sectionBody': {
    label: { ja: '本文・ページ', en: 'Body and page' },
  },
  'pageViewer.sectionHeader': {
    label: { ja: 'ヘッダー', en: 'Header' },
  },
  'pageViewer.sectionFooter': {
    label: { ja: 'フッター', en: 'Footer' },
  },
  'pageViewer.simpleCover': {
    label: { ja: '簡易表紙', en: 'Simple cover' },
  },
  'pageViewer.sectionPages': {
    label: { ja: 'ページ構成', en: 'Page breaks' },
  },
  'pageViewer.marginTop': {
    label: { ja: '上余白', en: 'Top margin' },
  },
  'pageViewer.marginBottom': {
    label: { ja: '下余白', en: 'Bottom margin' },
  },
  'pageViewer.marginInline': {
    label: { ja: '左右余白', en: 'Side margins' },
  },
  'pageViewer.paperFrame': {
    label: { ja: '用紙枠', en: 'Paper frame' },
  },
  'pageViewer.showHeader': {
    label: { ja: 'ヘッダーを表示', en: 'Show header' },
  },
  'pageViewer.position': {
    label: { ja: '位置', en: 'Position' },
  },
  'pageViewer.content': {
    label: { ja: '内容', en: 'Content' },
  },
  'pageViewer.showFooter': {
    label: { ja: 'フッターを表示', en: 'Show footer' },
  },
  'pageViewer.showSimpleCover': {
    label: { ja: '簡易表紙を表示', en: 'Show simple cover' },
  },
  'pageViewer.writingDirection': {
    label: { ja: '書字方向', en: 'Direction' },
  },
  'pageViewer.layout': {
    label: { ja: '配置', en: 'Layout' },
  },
  'pageViewer.breakBeforeHeading': {
    label: { ja: '見出しの前で改ページ', en: 'Page break before headings' },
  },
  'pageViewer.headingLevels': {
    label: { ja: '対象見出し', en: 'Heading levels' },
  },
  'pageViewer.noHeadings': {
    label: { ja: '見出しがありません', en: 'No headings' },
  },
  'pageViewer.authorPrefix': {
    label: { ja: '著　', en: 'By ' },
  },
  'pageViewer.translatorPrefix': {
    label: { ja: '訳　', en: 'Trans. ' },
  },
  'pageViewer.contents': {
    label: { ja: '目次', en: 'Contents' },
  },
  'pageViewer.turnNone': {
    label: { ja: 'なし', en: 'None' },
  },
  'pageViewer.turnFade': {
    label: { ja: 'フェード', en: 'Fade' },
  },
  'pageViewer.turnSlide': {
    label: { ja: 'スライド', en: 'Slide' },
  },
  'pageViewer.turnZoom': {
    label: { ja: 'ズーム', en: 'Zoom' },
  },
  'pageViewer.themeDocument': {
    label: { ja: '文書テーマ追従', en: 'Follow document theme' },
  },
  'pageViewer.themeLight': {
    label: { ja: 'ライト', en: 'Light' },
  },
  'pageViewer.themeDark': {
    label: { ja: 'ダーク', en: 'Dark' },
  },
  'pageViewer.themePaper': {
    label: { ja: 'ペーパー', en: 'Paper' },
  },
  'pageViewer.imageUnavailable': {
    label: { ja: '画像を表示できません', en: 'Image unavailable' },
  },
  'pageViewer.bookDirtyNotice': {
    label: {
      ja: '未保存の編集は反映されません。ディスク上の保存済みファイルから Book 全体をページビューアで開きます。',
      en: 'Unsaved edits are not included. Opening the book from saved files on disk.',
    },
  },
  'pageViewer.bookFailureUnavailable': {
    label: {
      ja: 'Book 全体のページビューアを開けません。ファイルを開いてから再試行してください。',
      en: 'Cannot open the book in Page Viewer. Open a file and try again.',
    },
  },
  'pageViewer.bookFailureNotInProject': {
    label: {
      ja: 'Book 全体のページビューアは、作品内のファイルを開いているときだけ実行できます。',
      en: 'Book Page Viewer is available only when a file inside a project is open.',
    },
  },
  'pageViewer.bookFailureNoBodyChapter': {
    label: {
      ja: 'Book 全体のページビューアは、作品内の Book 本文章を開いているときだけ実行できます。資料や未登録ファイルでは実行できません。',
      en: 'Book Page Viewer requires an open Book body chapter. Materials and unregistered files are not supported.',
    },
  },
  'pageViewer.bookFailureManifestDiagnostics': {
    label: {
      ja: '`.nyoze/books.json` に問題があるため Book 全体のページビューアを開けません。作品タブの警告を確認してから再試行してください。',
      en: 'Cannot open the book in Page Viewer because `.nyoze/books.json` has diagnostics warnings. Check the project pane and try again.',
    },
  },
  'pageViewer.bookFailureManifest': {
    label: {
      ja: '`.nyoze/books.json` を読み取れないため Book 全体のページビューアを開けません。',
      en: 'Cannot open the book in Page Viewer because `.nyoze/books.json` could not be read.',
    },
  },
  'pageViewer.bookFailureBookNotFound': {
    label: {
      ja: '対象の Book が見つかりませんでした。作品タブの登録を確認してください。',
      en: 'The target book was not found. Check the project Books registration.',
    },
  },
  'pageViewer.bookFailureNoBodyItems': {
    label: {
      ja: '対象の Book に本文（body）章が登録されていないためページビューアを開けません。',
      en: 'The target book has no body chapters to open in Page Viewer.',
    },
  },
  'pageViewer.bookFailureMissingChapters': {
    label: {
      ja: '一部の章を読み取れなかったため Book 全体のページビューアを開けませんでした。欠損章や読み取りエラーを確認してください。',
      en: 'Book Page Viewer failed because some chapters could not be read. Check missing chapters or read errors.',
    },
  },
  'pageViewer.bookFailureValidation': {
    label: {
      ja: 'Book 全体のページビューアリクエストが無効です。',
      en: 'The Book Page Viewer request was invalid.',
    },
  },
  'export.bookSuccessFromDisk': {
    label: {
      ja: 'Book 全体をディスク上の保存済みファイルから書き出しました。',
      en: 'Exported the book from saved files on disk.',
    },
  },
  'export.bookSuccessFromDiskWithWarnings': {
    label: {
      ja: 'Book 全体をディスク上の保存済みファイルから書き出しました。ただし一部の章または装飾に警告があります。',
      en: 'Exported the book from saved files on disk with warnings.',
    },
  },
  'export.bookDirtyNotice': {
    label: {
      ja: '未保存の編集は反映されません。ディスク上の保存済みファイルから Book 全体を書き出します。',
      en: 'Unsaved edits are not included. Exporting the book from saved files on disk.',
    },
  },
  'export.bookFailureUnavailable': {
    label: {
      ja: 'Book 全体の書き出しを実行できません。ファイルを開いてから再試行してください。',
      en: 'Cannot export the book. Open a file and try again.',
    },
  },
  'export.bookFailureNotInProject': {
    label: {
      ja: 'Book 全体の書き出しは、作品内のファイルを開いているときだけ実行できます。',
      en: 'Book export is available only when a file inside a project is open.',
    },
  },
  'export.bookFailureNoBodyChapter': {
    label: {
      ja: 'Book 全体の書き出しは、作品内の Book 本文章を開いているときだけ実行できます。資料や未登録ファイルでは実行できません。',
      en: 'Book export requires an open Book body chapter. Materials and unregistered files are not supported.',
    },
  },
  'export.bookFailureManifestDiagnostics': {
    label: {
      ja: '`.nyoze/books.json` に問題があるため Book 全体を書き出せません。作品タブの警告を確認してから再試行してください。',
      en: 'Cannot export the book because `.nyoze/books.json` has diagnostics warnings. Check the project pane and try again.',
    },
  },
  'export.bookFailureManifest': {
    label: {
      ja: '`.nyoze/books.json` を読み取れないため Book 全体を書き出せません。',
      en: 'Cannot export the book because `.nyoze/books.json` could not be read.',
    },
  },
  'export.bookFailureBookNotFound': {
    label: {
      ja: '対象の Book が見つかりませんでした。作品タブの登録を確認してください。',
      en: 'The target book was not found. Check the project Books registration.',
    },
  },
  'export.bookFailureNoBodyItems': {
    label: {
      ja: '対象の Book に本文（body）章が登録されていないため書き出せません。',
      en: 'The target book has no body chapters to export.',
    },
  },
  'export.bookFailureMissingChapters': {
    label: {
      ja: '一部の章を読み取れなかったため Book 全体を書き出せませんでした。欠損章や読み取りエラーを確認してください。',
      en: 'Book export failed because some chapters could not be read. Check missing chapters or read errors.',
    },
  },
  'export.bookFailureValidation': {
    label: {
      ja: 'Book 全体の書き出しリクエストが無効です。',
      en: 'The book export request was invalid.',
    },
  },
  'export.optionsTitleDocument': {
    label: { ja: '書き出しオプション', en: 'Export Options' },
  },
  'export.optionsTitleBook': {
    label: { ja: 'Book 全体 export オプション', en: 'Book Export Options' },
  },
  'export.optionsPageBreak': {
    label: { ja: '改ページを反映する', en: 'Include page breaks' },
    helper: {
      ja: '明示的な `:::page-break` と、見出し前の自動改ページ設定を書き出しに反映します。オフにすると改ページは一切出力されません。',
      en: 'Applies explicit `:::page-break` markers and the auto page-break-before-heading setting. When off, no page breaks are output at all.',
    },
  },
  'export.optionsPageBreakBeforeHeading': {
    label: { ja: '見出しの前で自動改ページ', en: 'Auto page break before headings' },
    helper: {
      ja: '見出しの直前に自動で改ページを挿入します。「改ページを反映する」がオフの場合は無効です。',
      en: 'Inserts an automatic page break right before each heading. Disabled when "Include page breaks" is off.',
    },
  },
  'export.optionsPageBreakBeforeHeadingMaxLevel': {
    label: { ja: '対象見出しレベル', en: 'Heading level range' },
    helper: {
      ja: '「見出しの前で自動改ページ」の対象をどの見出しレベルまでにするか選べます（既定は「H1のみ」）。「H1〜H6」は全ての見出しが対象になります。「見出しの前で自動改ページ」がオフの場合は無効です。',
      en: 'Chooses how deep the auto page-break-before-heading setting reaches (default: "H1 only"). "H1–H6" targets every heading level. Disabled when "Auto page break before headings" is off.',
    },
  },
  'export.optionsHeadingLevelH1Only': {
    label: { ja: 'H1のみ', en: 'H1 only' },
  },
  'export.optionsHeadingLevelUpTo': {
    label: { ja: 'H1〜H{level}', en: 'H1–H{level}' },
  },
  'export.optionsAutoTcy': {
    label: { ja: '自動 TCY を反映する', en: 'Apply auto TCY' },
  },
  'export.optionsAutoTcyLeme': {
    label: { ja: '自動 TCY を反映する', en: 'Apply auto TCY' },
    helper: {
      ja: '短い英数字は書き出し先の縦中横記法（`^...^`）として、!! / !? / ?? は LeME 既定 CSS の `<span class="tcy">...</span>` として出力します（CSS ファイル自体は出力しません）。明示 TCY・ルビ・リンク・コードは対象外です。Display Settings の自動 TCY とは独立で、書字方向でも制限しません。',
      en: 'Exports short alphanumerics as `^...^`, and !! / !? / ?? as LeME’s default `<span class="tcy">...</span>` (no companion CSS file is written). Explicit TCY, ruby, links, and code are excluded. Independent of Display Settings auto TCY, and not gated by writing mode.',
    },
  },
  'export.optionsAutoTcyDenden': {
    label: { ja: '自動 TCY を反映する', en: 'Apply auto TCY' },
    helper: {
      ja: '短い英数字と !! / !? / ?? を、でんでん向けの縦中横記法（`^...^`）として出力します。明示 TCY・ルビ・リンク・コードは対象外です。Display Settings の自動 TCY とは独立で、書字方向でも制限しません。HTML / 青空文庫風 TXT には出ません。',
      en: 'Exports short alphanumerics and !! / !? / ?? as Denden’s TCY syntax (`^...^`). Explicit TCY, ruby, links, and code are excluded. Independent of Display Settings auto TCY, and not gated by writing mode. Not applied to HTML or Aozora-style TXT.',
    },
  },
  'export.optionsTcyNumbersOnly': {
    label: { ja: '数字だけを対象にする', en: 'Numbers only' },
    helper: {
      ja: '自動 TCY の対象を数字と !! / !? / ?? に絞り、英字混じりは除外します。「自動 TCY を反映する」がオフのときは無効です。',
      en: 'Limits auto TCY to digits and !! / !? / ??, excluding letter mixes. Disabled when "Apply auto TCY" is off.',
    },
  },
  'export.optionsTcyMinDigits': {
    label: { ja: '最小桁数', en: 'Minimum digits' },
    helper: {
      ja: '自動 TCY の対象にする最小桁数です（1〜4）。最大桁数より大きい値を選ぶと、書き出し時に大小が入れ替わります。「自動 TCY を反映する」がオフのときは無効です。',
      en: 'Minimum digit count for auto TCY (1–4). If greater than the maximum, values are swapped at export time. Disabled when "Apply auto TCY" is off.',
    },
  },
  'export.optionsTcyMaxDigits': {
    label: { ja: '最大桁数', en: 'Maximum digits' },
    helper: {
      ja: '自動 TCY の対象にする最大桁数です（1〜4）。最小桁数より小さい値を選ぶと、書き出し時に大小が入れ替わります。「自動 TCY を反映する」がオフのときは無効です。',
      en: 'Maximum digit count for auto TCY (1–4). If less than the minimum, values are swapped at export time. Disabled when "Apply auto TCY" is off.',
    },
  },
  'export.htmlOptionsIncludeDocumentInfo': {
    label: { ja: '文書情報を表示', en: 'Show document info' },
    helper: {
      ja: 'frontmatter の title / author / translator を本文冒頭に表示します。空の項目は表示されません。',
      en: 'Shows the frontmatter title / author / translator at the top of the document. Empty fields are omitted.',
    },
  },
  /**
   * Book 全体 export（LeME / でんでん / 青空文庫風 / HTML の 4 形式共通）専用の
   * 「作品情報を表示」option（`includeBookInfo`）。単独文書 export の
   * `export.htmlOptionsIncludeDocumentInfo`（frontmatter 由来）とは別の、
   * 独立した selection field（`ExternalExportOptionsSelection.includeBookInfo`）
   * に紐づく。冒頭情報の出所は `.nyoze/books.json` v3 の Book metadata（作品名 /
   * 著者）で、章ファイルの frontmatter は参照しない。2026-07-08 時点では HTML
   * export だけがこの option を持っていたが、2026-07-09 に LeME / でんでん /
   * 青空文庫風にも拡張した（`docs/book-export-design-2026-07.md` §7.4）。
   */
  'export.htmlOptionsIncludeBookInfo': {
    label: { ja: '作品情報を表示', en: 'Show Book Info' },
    helper: {
      ja: '.nyoze/books.json の作品名 / 著者を本文冒頭に表示します。空の項目は表示されません。',
      en: 'Shows the book title and authors from .nyoze/books.json at the beginning. Empty fields are omitted.',
    },
  },
  'export.htmlOptionsShowRoleLabels': {
    label: { ja: '役割ラベルを表示', en: 'Show role labels' },
    helper: {
      ja: '著者・訳者の行に「著　」「訳　」のラベルを付けます。オフにすると名前だけを表示します。「文書情報を表示」がオフの場合は無効です。',
      en: 'Adds "著　" / "訳　" role labels to the author/translator lines. When off, only the names are shown. Disabled when "Show document info" is off.',
    },
  },
  /**
   * `export.htmlOptionsShowRoleLabels` の Book scope 版。単独文書は
   * 「文書情報を表示」1 つだけが disabled 条件だが、Book 全体 export では
   * 「作品情報を表示」「章ファイル情報を表示」のどちらか一方が ON なら有効になる
   * ため、disabled 条件の説明文だけ別立てする（checked 状態・payload の
   * option 名 `showRoleLabels` 自体は共通）。
   */
  'export.htmlOptionsShowRoleLabelsBook': {
    label: { ja: '役割ラベルを表示', en: 'Show role labels' },
    helper: {
      ja: '著者・訳者の行に「著　」「訳　」のラベルを付けます。オフにすると名前だけを表示します。「作品情報を表示」「章ファイル情報を表示」がどちらもオフの場合は無効です。',
      en: 'Adds "著　" / "訳　" role labels to the author/translator lines. When off, only the names are shown. Disabled when both "Show Book Info" and "Show Chapter Info" are off.',
    },
  },
  // Web Book の出力の形の選択肢（プレビューの窓の Web Book のタブ。PV-4c で、対話の見出しの key は消した）。
  'export.webBookOutputProfileSingleHtml': { label: { ja: '単一 HTML', en: 'Single HTML' } },
  'export.webBookOutputProfilePackage': { label: { ja: 'Web 公開用パッケージ（HTML と assets フォルダ）', en: 'Web-public package (HTML and assets folder)' } },
  /**
   * WB-R9 の簡易表紙の、組み方・書字方向の選択肢（プレビューの窓の右の欄）。簡易表紙が ON の間は
   * 「後ろで改ページ」を必ず ON にする（簡易表紙は常に独立ページ）。PV-4c で、対話の見出しの key は消した。
   */
  'export.webBookOptionsTitlePageLayoutNormal': {
    label: { ja: '通常', en: 'Normal' },
  },
  'export.webBookOptionsTitlePageLayoutCenter': {
    label: { ja: '中央', en: 'Center' },
  },
  'export.webBookOptionsTitlePageWritingModeInherit': {
    label: { ja: '本文に合わせる', en: 'Same as body' },
  },
  'export.webBookOptionsTitlePageWritingModeVertical': {
    label: { ja: '縦書き', en: 'Vertical' },
  },
  'export.webBookOptionsTitlePageWritingModeHorizontal': {
    label: { ja: '横書き', en: 'Horizontal' },
  },
  'export.htmlOptionsIncludeChapterInfo': {
    label: { ja: '章ファイル情報を表示', en: 'Show Chapter Info' },
    helper: {
      ja: '各章ファイルの先頭に、その章の title / 著者 / 訳者（.nyoze/books.json の章メタデータ。章ファイルの frontmatter ではありません）を表示します。空の項目は表示されません。Book 全体 export（LeME / でんでん / 青空文庫風 / HTML）専用です。',
      en: 'Shows the title / authors / translators of each chapter at the start of that chapter (from the chapter metadata in .nyoze/books.json, not the chapter file frontmatter). Empty fields are omitted. Book-wide export (LeME / Denden / Aozora / HTML) only.',
    },
  },
  'export.bookOptionsInsertBetweenChapters': {
    label: { ja: '章の境界に改ページを入れる', en: 'Insert page break between chapters' },
    helper: {
      ja: 'Book の章ファイルが切り替わる箇所に改ページを挿入します。',
      en: 'Inserts a page break where each chapter file boundary occurs.',
    },
  },
  'export.optionsConfirm': {
    label: { ja: '書き出す', en: 'Export' },
  },
  'export.bookResultDetailsTitleWarnings': {
    label: { ja: 'Book 全体 export の警告', en: 'Book export warnings' },
  },
  'export.bookResultDetailsTitleMissingChapters': {
    label: { ja: 'Book 全体 export を中断しました', en: 'Book export could not complete' },
  },
  'export.bookResultDetailsMissingSummary': {
    label: {
      ja: '{count} / {total} 章を読み取れなかったため、部分的な書き出しは行いませんでした。',
      en: '{count} of {total} chapters could not be read, so no partial file was written.',
    },
  },
  'export.bookResultDetailsChapterSectionTitle': {
    label: { ja: '章の問題', en: 'Chapter issues' },
  },
  'export.bookResultDetailsConversionSectionTitle': {
    label: { ja: '変換時の警告', en: 'Conversion warnings' },
  },
  'export.bookResultDetailsChapterMissing': {
    label: { ja: 'ファイルが見つかりません', en: 'File not found' },
  },
  'export.bookResultDetailsChapterReadError': {
    label: { ja: '読み込みエラー', en: 'Read error' },
  },
  'export.bookFailureAssetError': {
    label: {
      ja: '一部の画像を埋め込めなかったため、Web Bookの作成を中止しました。詳細を確認してください。',
      en: 'Some images could not be embedded, so Web Book creation was canceled. Check the details.',
    },
  },
  'export.bookFailureHtmlTooLarge': {
    label: {
      ja: '画像を埋め込んだ結果、単一 HTML のサイズが上限（100 MiB）を超えたため作成を中止しました。右の「出力の形」で「Web 公開用パッケージ」を選んでください。',
      en: 'Web Book creation was canceled because the single HTML file would exceed the 100 MiB limit after embedding images. Under Output on the right, choose the Web-public package.',
    },
  },
  'export.bookResultDetailsTitleAssetError': {
    label: { ja: 'Web Book 画像の埋め込みエラー', en: 'Web Book image embedding errors' },
  },
  'export.bookResultDetailsAssetSectionTitle': {
    label: { ja: '画像の問題', en: 'Image issues' },
  },
  'menu.viewSettings': {
    label: { ja: '表示設定', en: 'View Settings' },
  },
  'menu.manuscriptCount': {
    label: { ja: '原稿用紙換算', en: 'Manuscript Page Count' },
  },
  'manuscriptCount.title': {
    label: { ja: '原稿用紙換算', en: 'Manuscript page count' },
  },
  'manuscriptCount.thisDocument': {
    label: { ja: 'この文書', en: 'This document' },
  },
  'manuscriptCount.documentSheets': {
    label: { ja: '400 字詰め 約 {sheets} 枚（{lines} 行）', en: 'About {sheets} sheets of 400-character paper ({lines} lines)' },
  },
  'manuscriptCount.characters': {
    label: { ja: '字数 {characters} 字', en: '{characters} characters' },
  },
  'manuscriptCount.book': {
    label: { ja: 'Book 全体', en: 'Whole book' },
  },
  'manuscriptCount.bookChapters': {
    label: { ja: 'Book 全体（{chapters} 章）', en: 'Whole book ({chapters} chapters)' },
  },
  'manuscriptCount.bookSheets': {
    label: { ja: '約 {sheets} 枚（{lines} 行）', en: 'About {sheets} sheets ({lines} lines)' },
  },
  'manuscriptCount.savedFiles': {
    label: { ja: '保存した内容で数えています', en: 'Counted from the saved files' },
  },
  'manuscriptCount.counting': {
    label: { ja: '数えています…', en: 'Counting…' },
  },
  'manuscriptCount.info': {
    label: { ja: '数え方', en: 'How pages are counted' },
  },
  'manuscriptCount.explanation': {
    label: {
      ja: '400 字詰め原稿用紙（20 字×20 行）に換算した目安です。段落ごとに 20 字で折り返した行を数え、20 行で 1 枚にします。禁則やぶら下げは考えないので、実際の原稿用紙と少し違うことがあります。空行は 1 行です。文書の末尾の空行は数えません。改ページで次の枚に移り、白紙のページは指定した枚数を足します。ルビの読みと画像は数えず、縦中横は 1 字です。Book 全体は、章ごとに次の枚から数えます。字数は換算に使った字だけを数えるため、左の欄の文字数（改行や記号を含む）とは異なります。',
      en: 'This is an estimate for manuscript paper with 20 characters per line and 20 lines per sheet. Each paragraph wraps at 20 characters. Line-breaking rules and hanging punctuation are ignored. Blank lines count as one line, and trailing blank lines are skipped. A page break moves to the next sheet, and blank pages add the specified number of sheets. Ruby readings and images are skipped, and each tate-chu-yoko group counts as one character. Each chapter of a book starts on a fresh sheet. The character count is for this estimate. The sidebar count includes line breaks and markup.',
    },
  },
  'manuscriptCount.rubyAsText': {
    label: {
      ja: 'ルビ表示がオフのため、この文書はルビの読みと《》も字として数えています。',
      en: 'Ruby display is off, so ruby readings and 《》 are counted as characters in this document.',
    },
  },
  'manuscriptCount.plainModeBlocked': {
    label: {
      ja: '原稿用紙換算は、ソースモードと段落プレーン編集を閉じてから使えます。',
      en: 'Close Source Mode and Paragraph Plain to use Manuscript Page Count.',
    },
  },
  'manuscriptCount.documentFailed': {
    label: { ja: 'この文書の原稿用紙換算ができませんでした。', en: 'Could not count manuscript pages for this document.' },
  },
  'manuscriptCount.bookUnavailable': {
    label: { ja: 'Book 全体の枚数を数えられませんでした。', en: 'Could not count manuscript pages for the whole book.' },
  },
  'manuscriptCount.bookMissingChapters': {
    label: { ja: '読み取れない章があるため、Book 全体の枚数を表示できません。', en: 'Some chapters could not be read. The book count is unavailable.' },
  },
  'menu.pageViewer': {
    label: { ja: 'ページビューア', en: 'Page Viewer' },
  },
  'menu.showEditMarks': {
    label: { ja: '編集記号を表示', en: 'Show Formatting Marks' },
  },
  'menu.addLineEndSpaces': {
    label: { ja: '行末に半角空白2個を追加', en: 'Add Two Spaces at Line Ends' },
  },
  'menu.removeLineEndSpaces': {
    label: { ja: '行末の半角空白を削除', en: 'Remove Spaces at Line Ends' },
  },
  'lineEndSpaces.added': {
    label: { ja: '行末に半角空白を追加しました（{count} 行）。', en: 'Added spaces at the end of {count} line(s).' },
  },
  'lineEndSpaces.removed': {
    label: { ja: '行末の半角空白を削除しました（{count} 行）。', en: 'Removed spaces at the end of {count} line(s).' },
  },
  'lineEndSpaces.nothingToAdd': {
    label: { ja: '半角空白を追加する行はありません。', en: 'There are no lines to add spaces to.' },
  },
  'lineEndSpaces.nothingToRemove': {
    label: { ja: '半角空白を削除する行はありません。', en: 'There are no line-end spaces to remove.' },
  },
  'lineEndSpaces.refused': {
    label: {
      ja: '行末の空白だけを変えられない書き方があるため、文書を変えませんでした。保存して開き直してから、もう一度試してください。',
      en: 'The document was not changed because more than the line-end spaces would change. Save and reopen it, then try again.',
    },
  },
  'lineEndSpaces.plainModeBlocked': {
    label: {
      ja: '行末の空白の追加・削除は、ソースモードと段落プレーン編集を閉じてから使えます。',
      en: 'Close Source Mode and Paragraph Plain to add or remove line-end spaces.',
    },
  },
  'menu.resetZoom': {
    label: { ja: 'ズームをリセット', en: 'Actual Size' },
  },
  'menu.zoomIn': {
    label: { ja: '拡大', en: 'Zoom In' },
  },
  'menu.zoomOut': {
    label: { ja: '縮小', en: 'Zoom Out' },
  },
  'menu.toggleFullscreen': {
    label: { ja: 'フルスクリーン切替', en: 'Toggle Full Screen' },
  },
  'themeStudio.title': {
    label: { ja: 'テーマ管理', en: 'Theme Studio' },
  },
  'themeStudio.tab.ui': {
    label: { ja: 'UIテーマ', en: 'UI Theme' },
  },
  'themeStudio.tab.doc': {
    label: { ja: '文書テーマ', en: 'Document Theme' },
  },
  'header.openLeftPane': {
    label: { ja: '左ペインを開く', en: 'Open Left Pane' },
  },
  'header.closeLeftPane': {
    label: { ja: '左ペインを閉じる', en: 'Close Left Pane' },
  },
  'header.openRightPane': {
    label: { ja: '右ペインを開く', en: 'Open Right Pane' },
  },
  'header.closeRightPane': {
    label: { ja: '右ペインを閉じる', en: 'Close Right Pane' },
  },
  'header.showToolbar': {
    label: { ja: 'ツールバーを表示', en: 'Show Toolbar' },
  },
  'header.hideToolbar': {
    label: { ja: 'ツールバーを隠す', en: 'Hide Toolbar' },
  },
  'header.windowDragGrip': {
    label: { ja: 'ドラッグでウィンドウを移動', en: 'Drag to move window' },
  },
  'header.toolbarPanGrip': {
    label: { ja: 'ドラッグでツールバーを左右に移動', en: 'Drag to move toolbar' },
    tooltip: {
      ja: 'ドラッグでツールバーを左右に移動（ダブルクリックで位置を戻す）',
      en: 'Drag to move toolbar (double-click to reset)',
    },
  },
  'header.toolbarScroll': {
    label: { ja: 'ツールバーを左右に移動', en: 'Scroll toolbar' },
  },
  'editor.bold': {
    label: { ja: '太字', en: 'Bold' },
  },
  'editor.italic': {
    label: { ja: '斜体', en: 'Italic' },
  },
  'editor.strike': {
    label: { ja: '打ち消し線', en: 'Strikethrough' },
  },
  'editor.highlight': {
    label: { ja: 'ハイライト', en: 'Highlight' },
  },
  'editor.underline': {
    label: { ja: '下線', en: 'Underline' },
  },
  'editor.inlineCode': {
    label: { ja: 'インラインコード', en: 'Inline Code' },
  },
  'editor.clearFormat': {
    label: { ja: '書式をクリア', en: 'Clear Format' },
  },
  // EDITOR-PARAGRAPH-REPARSE1: 段落の記法（`**太字**`・ルビ・リンクなど）を、ファイルの読み込みと同じ規則で読み直して表示に反映する。
  'editor.paragraphReparse': {
    label: { ja: 'この段落の記法を反映', en: 'Apply Markdown in This Paragraph' },
  },
  'editor.paragraphReparse.nothing': {
    label: { ja: 'この段落には、反映する記法がありません。', en: 'Nothing to apply in this paragraph.' },
  },
  'editor.heading': {
    label: { ja: '見出し', en: 'Heading' },
  },
  'editor.headingMenu': {
    label: { ja: '見出しメニュー', en: 'Heading Menu' },
  },
  'editor.listMenu': {
    label: { ja: 'リストメニュー', en: 'List Menu' },
  },
  'editor.heading.level1': {
    label: { ja: '見出し1', en: 'Heading 1' },
  },
  'editor.heading.level2': {
    label: { ja: '見出し2', en: 'Heading 2' },
  },
  'editor.heading.level3': {
    label: { ja: '見出し3', en: 'Heading 3' },
  },
  'editor.heading.level4': {
    label: { ja: '見出し4', en: 'Heading 4' },
  },
  'editor.heading.level5': {
    label: { ja: '見出し5', en: 'Heading 5' },
  },
  'editor.heading.level6': {
    label: { ja: '見出し6', en: 'Heading 6' },
  },
  'editor.heading.clear': {
    label: { ja: '見出しを解除', en: 'Clear Heading' },
  },
  'editor.bulletList': {
    label: { ja: '箇条書き', en: 'Bullet List' },
  },
  'editor.orderedList': {
    label: { ja: '番号付きリスト', en: 'Ordered List' },
  },
  'editor.checklist': {
    label: { ja: 'チェックリスト', en: 'Checklist' },
  },
  'editor.blockquote': {
    label: { ja: '引用', en: 'Blockquote' },
  },
  'editor.codeBlock': {
    label: { ja: 'コードブロック', en: 'Code Block' },
  },
  'editor.blockDecoration': {
    label: { ja: 'ブロック装飾', en: 'Block Decoration' },
  },
  'editor.blockDecoration.menu': {
    label: { ja: 'ブロック装飾メニュー', en: 'Block Decoration Menu' },
  },
  'editor.blockDecoration.center': {
    label: { ja: '中央揃え', en: 'Center' },
  },
  'editor.blockDecoration.end': {
    label: { ja: '右寄せ / 地付き', en: 'End (right / bottom)' },
  },
  // BLOCK-INDENT-LEVELS1: 字下げの 1〜6 段の直接指定を、「1 段増やす / 減らす」の 2 項目に置き換えた（上限は 20 段）。
  // `indentCurrent` は、一番内側の装飾が字下げのときだけ項目の後ろに付ける（`{level}` に今の段数）。
  'editor.blockDecoration.indentIncrease': {
    label: { ja: '字下げを 1 段増やす', en: 'Increase Indent by 1 Level' },
  },
  'editor.blockDecoration.indentDecrease': {
    label: { ja: '字下げを 1 段減らす', en: 'Decrease Indent by 1 Level' },
  },
  'editor.blockDecoration.indentCurrent': {
    label: { ja: '（いま {level} 段）', en: ' (now level {level})' },
  },
  'editor.blockDecoration.styleLetter': {
    label: { ja: 'スタイル: 手紙', en: 'Style: Letter' },
  },
  'editor.blockDecoration.styleMuted': {
    label: { ja: 'スタイル: 控えめ', en: 'Style: Muted' },
  },
  'editor.blockDecoration.styleHeading': {
    label: { ja: 'スタイル: 見出し', en: 'Style: Heading' },
  },
  'editor.blockDecoration.clear': {
    label: { ja: '装飾を解除', en: 'Clear Decoration' },
  },
  'editor.blockDecoration.pageBreak': {
    label: { ja: '改ページを挿入', en: 'Insert Page Break' },
  },
  'editor.blockDecoration.deletePageBreak': {
    label: { ja: '改ページを削除', en: 'Delete Page Break' },
  },
  'editor.blockDecoration.blankPage': {
    label: { ja: '空白ページを挿入', en: 'Insert Blank Page' },
  },
  'editor.blockDecoration.blankPage2': {
    label: { ja: '空白ページを挿入 x2', en: 'Insert Blank Page x2' },
  },
  'editor.blockDecoration.blankPage3': {
    label: { ja: '空白ページを挿入 x3', en: 'Insert Blank Page x3' },
  },
  'editor.blockDecoration.blankPage4': {
    label: { ja: '空白ページを挿入 x4', en: 'Insert Blank Page x4' },
  },
  'editor.blockDecoration.blankPage5': {
    label: { ja: '空白ページを挿入 x5', en: 'Insert Blank Page x5' },
  },
  'editor.blockDecoration.blankPage10': {
    label: { ja: '空白ページを挿入 x10', en: 'Insert Blank Page x10' },
  },
  'editor.blockDecoration.blankPage20': {
    label: { ja: '空白ページを挿入 x20', en: 'Insert Blank Page x20' },
  },
  'editor.link': {
    label: { ja: 'リンク', en: 'Link' },
  },
  'editor.image': {
    label: { ja: '画像', en: 'Image' },
  },
  'editor.insertRuby': {
    label: { ja: 'ルビ', en: 'Ruby' },
  },
  'editor.tcy': {
    label: { ja: '縦中横', en: 'TCY' },
  },
  'editor.noteAnchor': {
    label: { ja: '付箋を追加', en: 'Add Sticky Note' },
  },
  'editor.noteAnchor.showInPanel': {
    label: { ja: '付箋を表示', en: 'Show note' },
  },
  'editor.noteAnchor.delete': {
    label: { ja: '付箋を削除', en: 'Delete note' },
  },
  'editor.noteAnchor.deleteConfirm': {
    label: {
      ja: 'この付箋を削除しますか？\n本文のマーカーと付箋データの紐付けが解除されます。',
      en: 'Delete this note?\nThe marker in the document and the note entry will be unlinked.',
    },
  },
  'editor.noteAnchor.protectedRangeHint': {
    label: {
      ja: '付箋のマーカーを含む範囲は削除・切り取りできません。付箋を削除するには、マーカーを右クリックしてください。',
      en: 'A range containing a sticky-note marker cannot be deleted or cut. To delete the note, right-click its marker.',
    },
  },
  // RELEASE-FIX1-C: 検索の置換が、ルビ・縦中横の一部だけに当たる一致を置き換えなかった件数。
  'editor.searchReplace.skippedPartialHint': {
    label: {
      ja: '{count} 件は、ルビや縦中横の一部だけに当たるため、置き換えませんでした。',
      en: '{count} match(es) were skipped because they cover only part of a ruby or tate-chu-yoko.',
    },
  },
  // RELEASE-FIX1-C: 段落プレーン編集・Source Mode の間、「置換」「すべて置換」を押せない理由（title）。
  'editor.searchReplace.unavailableInPlainModes': {
    label: {
      ja: '段落プレーン編集・ソースモードの間は、置換できません',
      en: 'Replace is not available in Paragraph Plain or Source Mode',
    },
  },
  // RELEASE-FIX1-C: 付箋のマーカーを含む段落は、コードブロックにしない（マーカーが失われるため）。
  'editor.codeBlock.noteAnchorHint': {
    label: {
      ja: '付箋のマーカーを含む段落は、コードブロックにできません。',
      en: 'A paragraph containing a sticky-note marker cannot be turned into a code block.',
    },
  },
  // EDITOR-INPUT-RULE-INLINE-NODE1: code の入力規則（`` ` ``）が、中身の inline node で変換しなかった理由。
  'editor.inlineMarkInputRule.codeInlineNodeHint': {
    label: {
      ja: 'ルビ・縦中横・画像・付箋などを含む範囲は、インラインコードにできません。',
      en: "Inline code can't contain ruby, tate-chu-yoko, images, sticky-note markers, or similar.",
    },
  },
  // PIS-INPUT-BLOCK-WARN1: 長文編集モードで、確定先の位置だけで入力が拒否されると打つ前に分かった場面の警告。
  // 直接入力は止めた（文字は入らない）。変換は止めず、確定した文字は入力欄に残る。文言は作者が承認したもの。
  // blockのatomの直後（B15の`no-paragraph-after-block-atom`）は、本番のschemaでは到達できないので、文を持たない
  // （`tests/pis-input-block-warn1.test.ts`の列挙が、到達できるようになったら落ちる）。
  'editor.inputRestriction.tcy.direct': {
    label: {
      ja: '縦中横の中には入力できません。縦中横の外で入力してください。',
      en: "You can't type inside tate-chu-yoko. Type outside it.",
    },
  },
  'editor.inputRestriction.tcy.composition': {
    label: {
      ja: '縦中横の中には入力できません。確定した文字は入力欄に残ります。',
      en: "You can't type inside tate-chu-yoko. The committed text stays in the input box.",
    },
  },
  'editor.inputRestriction.noteAnchor.direct': {
    label: {
      ja: '付箋のマーカーを含む範囲を選んだまま入力することはできません。',
      en: "You can't type while a range containing a sticky-note marker is selected.",
    },
  },
  'editor.inputRestriction.noteAnchor.composition': {
    label: {
      ja: '付箋のマーカーを含む範囲を選んだまま入力することはできません。確定した文字は入力欄に残ります。',
      en: "You can't type while a range containing a sticky-note marker is selected. The committed text stays in the input box.",
    },
  },
  'editor.noteAnchor.removeMarkerOnly': {
    label: { ja: 'マーカーのみ削除', en: 'Remove marker only' },
  },
  'editor.noteAnchor.removeMarkerOnlyConfirm': {
    label: {
      ja: '対応する付箋データが見つかりません。この本文中のマーカーだけを削除しますか？',
      en: 'No matching note data was found. Remove only this marker from the document?',
    },
  },
  'editor.horizontalRule': {
    label: { ja: '区切り線', en: 'Horizontal Rule' },
  },
  'editor.previousChapter': {
    label: { ja: '前章', en: 'Previous chapter' },
  },
  'editor.nextChapter': {
    label: { ja: '次章', en: 'Next chapter' },
  },
  'editor.chapterBoundary.previous': {
    label: { ja: '前章へ', en: 'Previous chapter' },
  },
  'editor.chapterBoundary.previousEnd': {
    label: { ja: '前章の末尾へ', en: 'Previous chapter end' },
  },
  'editor.chapterBoundary.start': {
    label: { ja: '章の先頭へ', en: 'Go to Chapter Start' },
  },
  'editor.chapterBoundary.end': {
    label: { ja: '章の末尾へ', en: 'Go to Chapter End' },
  },
  'editor.chapterBoundary.next': {
    label: { ja: '次章へ', en: 'Next chapter' },
  },
  'editor.chapterBoundary.wheelHint': {
    label: { ja: 'Option/Alt + スクロールでも移動', en: 'Also: Option/Alt + scroll' },
  },
  'editor.rubyView': {
    label: { ja: 'ルビ表示', en: 'Ruby View' },
  },
  'editor.switchVertical': {
    label: { ja: '縦書きに切り替え', en: 'Switch Vertical' },
  },
  'editor.switchHorizontal': {
    label: { ja: '横書きに切り替え', en: 'Switch Horizontal' },
  },
  'editor.paragraphPlain': {
    label: { ja: '段落プレーン編集', en: 'Paragraph Plain' },
  },
  'editor.sourceMode': {
    label: { ja: 'ソースモード', en: 'Source Mode' },
  },
  'editor.viewSettings': {
    label: { ja: '表示設定', en: 'View Settings' },
  },
  'editor.pastePlain': {
    label: { ja: 'プレーンテキストとして貼り付け', en: 'Paste as Plain Text' },
  },
  'editor.moveListItemUp': {
    label: { ja: 'リスト項目を上へ移動', en: 'Move List Item Up' },
  },
  'editor.moveListItemDown': {
    label: { ja: 'リスト項目を下へ移動', en: 'Move List Item Down' },
  },
  'explorer.newDocument': {
    label: { ja: '新しい文書', en: 'New Document' },
  },
  'explorer.backToLibrary': {
    label: { ja: '書庫に戻る', en: 'Back to library' },
  },
  'explorer.leftPaneTabs': {
    label: { ja: '左ペインの表示切り替え', en: 'Left pane view' },
  },
  'explorer.tabLibrary': {
    label: { ja: '書庫', en: 'Library' },
  },
  'explorer.tabProjects': {
    label: { ja: '作品', en: 'Projects' },
  },
  'explorer.breadcrumbBackToList': {
    label: { ja: '一覧', en: 'List' },
  },
  'explorer.backToProjectList': {
    label: { ja: '作品一覧に戻る', en: 'Back to projects' },
  },
  'explorer.projectListEmpty': {
    label: { ja: '作品がまだありません', en: 'No projects yet' },
  },
  'explorer.projectsHeading': {
    label: { ja: '作品', en: 'Projects' },
  },
  'explorer.projectListLoading': {
    label: { ja: '作品一覧を読み込み中…', en: 'Loading projects…' },
  },
  'explorer.projectListError': {
    label: { ja: '作品一覧を取得できませんでした', en: 'Could not load projects' },
  },
  'explorer.projectNoBooks': {
    label: { ja: 'booksなし', en: 'no books' },
  },
  'explorer.newFolder': {
    label: { ja: '新しいフォルダ', en: 'New Folder' },
  },
  'explorer.fileExplorerMenu': {
    label: { ja: 'ファイルエクスプローラーメニュー', en: 'File Explorer Menu' },
  },
  'explorer.revealInFinder': {
    label: { ja: 'Finderで表示', en: 'Reveal in Finder' },
  },
  'explorer.revealInExplorer': {
    label: { ja: 'Explorerで表示', en: 'Reveal in Explorer' },
  },
  'explorer.revealInFileManager': {
    label: { ja: 'ファイルマネージャーで表示', en: 'Reveal in File Manager' },
  },
  'explorer.empty': {
    label: { ja: 'ファイルがありません', en: 'No files yet' },
  },
  'explorer.projectRoot': {
    label: { ja: '作品', en: 'Project root' },
  },
  'explorer.createProject': {
    label: { ja: 'このフォルダを作品にする', en: 'Make this folder a project' },
  },
  'explorer.createProjectAlreadyExists': {
    label: { ja: 'このフォルダはすでに作品です', en: 'This folder is already a project' },
  },
  'explorer.createProjectInsideExisting': {
    label: { ja: 'このフォルダは既存の作品内です', en: 'This folder is inside an existing project' },
  },
  'explorer.registerToBook': {
    label: { ja: 'Bookに追加', en: 'Add to book' },
  },
  'explorer.registerAsMaterial': {
    label: { ja: '資料として登録', en: 'Add as material' },
  },
  'explorer.registerNoBooks': {
    label: { ja: 'Bookがありません', en: 'No books yet' },
  },
  'explorer.registerFailed': {
    label: {
      ja: '登録に失敗しました。作品の books.json を確認してください。',
      en: 'Failed to register. Check the project books.json.',
    },
  },
  'explorer.fileRole.body': {
    label: { ja: '役割: 本文', en: 'Role: Body' },
  },
  'explorer.fileRole.synopsis': {
    label: { ja: '役割: 梗概', en: 'Role: Synopsis' },
  },
  'explorer.fileRole.character': {
    label: { ja: '役割: 人物', en: 'Role: Characters' },
  },
  'explorer.fileRole.setting': {
    label: { ja: '役割: 設定', en: 'Role: Settings' },
  },
  'explorer.fileRole.material': {
    label: { ja: '役割: 資料', en: 'Role: Materials' },
  },
  'explorer.fileRole.unsorted': {
    label: { ja: '役割: 未整理', en: 'Role: Unsorted' },
  },
  'explorer.loading': {
    label: { ja: '読み込み中…', en: 'Loading…' },
  },
  'explorer.loadFolder': {
    label: { ja: 'フォルダ未選択', en: 'No Folder Selected' },
    helper: {
      ja: 'ツールバーの「Load」でフォルダを開いてください',
      en: 'Use Load in the toolbar to open a folder.',
    },
  },
  'explorer.libraryOnboarding': {
    // 書庫未登録のときの空状態オンボーディング。
    // 「ツールバー経由でフォルダを開くと書庫になる」と読める文言は使わない。
    // 主導線は書庫管理画面からの作成 / 登録。
    label: { ja: '書庫がまだ登録されていません', en: 'No library registered yet' },
    helper: {
      ja: 'Nyoze では、原稿を置く場所を「書庫」として登録して使います。通常は 1 つの書庫で十分です。',
      en: 'Nyoze keeps your manuscripts in a registered “library”. One library is usually enough.',
    },
  },
  'explorer.openLibraryManager': {
    label: { ja: '書庫を作成 / 登録', en: 'Create / register library' },
  },
  'explorer.externalFile': {
    // 書庫外の保存済み単独ファイルを開いているときの空状態表示（read-only）。
    // 自動登録 / workspace root 化はせず、書庫管理への誘導だけを示す。
    label: { ja: '書庫外のファイル', en: 'File outside libraries' },
    helper: {
      ja: 'このファイルは登録済みの書庫には含まれていません。フォルダを書庫として使う場合は「書庫を管理」から登録してください。',
      en: 'This file is not part of a registered library. To use a folder as a library, register it from “Manage Libraries”.',
    },
  },
  'explorer.docContext.library': {
    label: { ja: '書庫', en: 'Library' },
  },
  'explorer.docContext.libraryExternal': {
    // active 書庫の外にある保存済みファイル。
    label: { ja: '書庫外', en: 'Outside library' },
  },
  'explorer.docContext.project': {
    // アプリ内の他 UI（左ペインタブ）と同じ「作品」表記に合わせる。
    label: { ja: '作品', en: 'Project' },
  },
  'explorer.docContext.projectNone': {
    label: { ja: '作品外', en: 'Outside Project' },
  },
  'explorer.docContext.role': {
    label: { ja: '役割', en: 'Role' },
  },
  'explorer.docContext.roleBody': {
    label: { ja: '本文', en: 'Body' },
  },
  'explorer.docContext.roleUnregistered': {
    // Project 内だが `.nyoze/books.json` に未登録のファイル。
    label: { ja: '未登録', en: 'Unregistered' },
  },
  // frontmatter / Book 冒頭表示の役割ラベル（`showRoleLabels` ON 時に表示）。
  // 本文側の短い credit label なので、Workspace から `body` variant で参照し、
  // mixed でも日本語ラベルを使う。
  'frontmatterCredit.author': {
    label: { ja: '著', en: 'By' },
  },
  'frontmatterCredit.coAuthor': {
    label: { ja: '共著', en: 'Co-authors' },
  },
  'frontmatterCredit.translator': {
    label: { ja: '訳', en: 'Trans.' },
  },
  'frontmatterCredit.coTranslator': {
    label: { ja: '共訳', en: 'Co-trans.' },
  },
  'explorer.docInfo.title': {
    label: { ja: 'タイトル', en: 'Title' },
  },
  'explorer.docInfo.author': {
    label: { ja: '著者', en: 'Author' },
  },
  'explorer.docInfo.translator': {
    label: { ja: '訳者', en: 'Translator' },
  },
  'explorer.docInfo.documentType': {
    label: { ja: '種別', en: 'Type' },
  },
  'explorer.docInfo.writingMode': {
    label: { ja: '書字方向', en: 'Direction' },
  },
  'explorer.docInfo.type': {
    label: { ja: 'Type', en: 'Type' },
  },
  'explorer.docInfo.eol': {
    label: { ja: 'EOL', en: 'EOL' },
  },
  'explorer.docInfo.characters': {
    label: { ja: '文字数', en: 'Characters' },
  },
  // EDITOR-SELECTION-CHARCOUNT1: 選択が空でないときの文字数の表示（{selected} は選択の数、{total} は全体の数）。
  'explorer.docInfo.selectionCount': {
    label: { ja: '選択 {selected} ／ {total}', en: 'Selected {selected} / {total}' },
  },
  // 同じ表示の読み上げ用の名前。
  'explorer.docInfo.selectionCountLabel': {
    label: { ja: '選択 {selected} 字、全体 {total} 字', en: '{selected} of {total} characters selected' },
  },
  'explorer.docInfo.created': {
    label: { ja: '作成', en: 'Created' },
  },
  'explorer.docInfo.updated': {
    label: { ja: '更新', en: 'Updated' },
  },
  'explorer.docInfo.path': {
    label: { ja: 'パス', en: 'Path' },
  },
  'explorer.docInfo.panel': {
    label: { ja: '文書情報', en: 'Document info' },
  },
  'explorer.eol.lf': {
    label: { ja: 'LF', en: 'LF' },
  },
  'explorer.eol.crlf': {
    label: { ja: 'CRLF', en: 'CRLF' },
  },
  'explorer.transferConflict.title': {
    label: {
      ja: '同じ名前のファイルがあります',
      en: 'An item with that name already exists',
    },
  },
  'explorer.transferConflict.bodyLine1Copy': {
    label: {
      ja: 'コピー先には「{name}」がすでにあります。',
      en: 'The destination already has an item named “{name}”.',
    },
  },
  'explorer.transferConflict.bodyLine1Move': {
    label: {
      ja: '移動先には「{name}」がすでにあります。',
      en: 'The destination already has an item named “{name}”.',
    },
  },
  'explorer.transferConflict.bodyLine2': {
    label: {
      ja: 'このファイルを置き換えますか？',
      en: 'Do you want to replace it?',
    },
  },
  'explorer.transferConflict.helperKeepBothCopy': {
    label: {
      ja: '「両方とも残す」を選ぶと、新しい名前でコピーします。',
      en: 'If you choose Keep Both, the copy is saved with a new name.',
    },
  },
  'explorer.transferConflict.helperKeepBothMove': {
    label: {
      ja: '「両方とも残す」を選ぶと、移動中のファイルを新しい名前で移動先に置きます。移動先にあった同名ファイルはそのまま残り、元の場所からはこのファイルがなくなります。',
      en: 'If you choose Keep Both, the item you are moving is placed at the destination under a new name. The file that was already there stays unchanged, and the item is removed from its original location.',
    },
  },
  'explorer.deleteBlockedDirty': {
    label: {
      ja: '開いている文書に未保存の変更があります。保存するかタブを閉じてから削除してください。',
      en: 'An open document has unsaved changes. Save it or close its tab before deleting.',
    },
  },
  'explorer.deleteBlockedPending': {
    label: {
      ja: '文書の切り替え処理が完了していないため削除できません。少し待ってからもう一度お試しください。',
      en: 'Cannot delete while the document is still being switched. Wait a moment and try again.',
    },
  },
  'explorer.transferBlockedDirty': {
    label: {
      ja: '編集中（未保存）のファイルは移動 / 改名できません。先に保存してください。',
      en: 'Files with unsaved changes cannot be moved or renamed. Save them first.',
    },
  },
  'explorer.deleteConfirm': {
    label: { ja: '「{name}」をゴミ箱に移動しますか？', en: 'Move “{name}” to the Trash?' },
  },
  'explorer.createdTabLimit': {
    label: {
      ja: '文書を作成しました。開いているタブが上限のため、新しいタブでは開けませんでした。不要なタブを閉じてから開いてください。',
      en: 'The document was created, but it could not be opened in a new tab because the tab limit was reached. Close a tab you do not need, then open it.',
    },
  },
  'explorer.createdCancelled': {
    label: {
      ja: '文書を作成しました。編集中の文書から移動できなかったため、新しいタブでは開けませんでした。保存または未保存の変更を解決してから開いてください。',
      en: 'The document was created, but it could not be opened in a new tab because the current document could not be left. Save or resolve the unsaved changes, then open it.',
    },
  },
  'explorer.createdFailed': {
    label: {
      ja: '文書を作成しました。新しいタブで開けませんでした。ファイル一覧から開いてください。',
      en: 'The document was created, but it could not be opened in a new tab. Open it from the file list.',
    },
  },
  'explorer.renameTitle': {
    label: { ja: '名前を変更', en: 'Rename' },
  },
  'explorer.renameTitleWithExtension': {
    label: { ja: '名前を変更（{extension}）', en: 'Rename ({extension})' },
  },
  'explorer.deleteDetachedTab': {
    label: {
      ja: '削除しました。編集中だったタブはファイルとの関連付けを解除しました。内容は残っているので、必要なら別名で保存してください。',
      en: 'Deleted. The tab you were editing is no longer linked to the file. Its content is still there; use Save As if you need it.',
    },
  },
  'explorer.transferManifestInvalid': {
    label: {
      ja: '作品登録 (books.json) に問題があるため、ファイルを移動しませんでした。作品タブで内容を確認してください。',
      en: 'The file was not moved because the project registration (books.json) has a problem. Check it in the Project tab.',
    },
  },
  'explorer.transferPathConflict': {
    label: {
      ja: '移動先の path が作品登録内で衝突するため、ファイルを移動しませんでした。',
      en: 'The file was not moved because the destination path conflicts with another entry in the project registration.',
    },
  },
  'explorer.transferCrossProject': {
    label: {
      ja: '登録済みファイルや付箋付きファイルを別の作品へ移動することはできません。',
      en: 'Registered files and files with sticky notes cannot be moved to another project.',
    },
  },
  'explorer.transferOverwrite': {
    label: {
      ja: '作品登録 / 付箋データを伴うファイルを既存ファイルへ上書き移動することはできません。別名で移動してください。',
      en: 'A file with project registration or sticky note data cannot replace an existing file. Move it under a different name.',
    },
  },
  'explorer.transferNotesInvalid': {
    label: {
      ja: '付箋データ (notes.json) に問題があるため、ファイルを移動しませんでした。',
      en: 'The file was not moved because the sticky note data (notes.json) has a problem.',
    },
  },
  'explorer.transferRolledBack': {
    label: {
      ja: 'ファイルを元に戻しました。作品登録 / 付箋データの更新に失敗したため、移動を中止しました。',
      en: 'The file was put back. The move was stopped because the project registration or sticky note data could not be updated.',
    },
  },
  'explorer.transferRollbackFailed': {
    label: {
      ja: '移動に失敗し、元に戻すこともできませんでした。Finder / Explorer でファイルの状態を確認してください。',
      en: 'The move failed and the file could not be put back. Check the file in Finder / Explorer.',
    },
  },
  'explorer.transferInvalidPath': {
    label: { ja: '移動元 / 移動先のパスが不正です。', en: 'The source or destination path is not valid.' },
  },
  'explorer.operationFailed': {
    label: {
      ja: 'ファイル操作に失敗しました。パスと権限を確認してください。',
      en: 'The file operation failed. Check the path and permissions.',
    },
  },
  'explorer.reopenFailed': {
    label: {
      ja: '前回のフォルダを開けませんでした。ツールバーの「Load」で開き直してください。',
      en: 'The previous folder could not be opened. Open it again with “Load” in the toolbar.',
    },
  },
  'explorer.invalidDocumentName': {
    label: {
      ja: '無効なノート名です。空文字・スラッシュ・先頭ピリオドは使えません。',
      en: 'This name cannot be used. It cannot be empty, contain a slash, or start with a period.',
    },
  },
  'explorer.documentExists': {
    label: {
      ja: '同名のファイルが既に存在します。別名を指定してください。',
      en: 'A file with this name already exists. Choose another name.',
    },
  },
  'explorer.newDocumentName': {
    label: { ja: '新規ドキュメント名', en: 'New document name' },
  },
  'explorer.create': {
    label: { ja: '作成', en: 'Create' },
  },
  'explorer.createDocumentFailed': {
    label: {
      ja: 'ノート作成に失敗しました。パスと権限を確認してください。',
      en: 'The document could not be created. Check the path and permissions.',
    },
  },
  'explorer.invalidFolderName': {
    label: {
      ja: '無効なフォルダ名です。空文字・スラッシュ・先頭ピリオドは使えません。',
      en: 'This folder name cannot be used. It cannot be empty, contain a slash, or start with a period.',
    },
  },
  'explorer.folderExists': {
    label: {
      ja: '同名のフォルダが既に存在します。別名を指定してください。',
      en: 'A folder with this name already exists. Choose another name.',
    },
  },
  'explorer.newFolderName': {
    label: { ja: '新規フォルダ名', en: 'New folder name' },
  },
  'explorer.createFolderFailed': {
    label: {
      ja: 'フォルダ作成に失敗しました。パスと権限を確認してください。',
      en: 'The folder could not be created. Check the path and permissions.',
    },
  },
  'explorer.renameRootBlocked': {
    label: { ja: 'ルートディレクトリは改名できません。', en: 'The root folder cannot be renamed.' },
  },
  'explorer.invalidEntryName': {
    label: {
      ja: '無効な名前です。空文字・スラッシュ・先頭ピリオドは使えません。',
      en: 'This name cannot be used. It cannot be empty, contain a slash, or start with a period.',
    },
  },
  'explorer.entryExists': {
    label: {
      ja: '同名の項目が既に存在します。別名を指定してください。',
      en: 'An item with this name already exists. Choose another name.',
    },
  },
  'explorer.renameConfirm': {
    label: { ja: '変更', en: 'Rename' },
  },
  'explorer.renameRegisteredFolderBlocked': {
    label: {
      ja: '登録済みの本文 / 資料、または付箋を含むフォルダの名前変更は現在対応していません。先にフォルダ内ファイルの登録を解除してからお試しください。',
      en: 'Folders that contain registered chapters or materials, or sticky notes, cannot be renamed yet. Unregister the files in the folder first, then try again.',
    },
  },
  'explorer.renameFailed': {
    label: {
      ja: '改名に失敗しました。パスと権限を確認してください。',
      en: 'The item could not be renamed. Check the path and permissions.',
    },
  },
  'explorer.revealFailed': {
    label: { ja: 'Finder/Explorerの表示に失敗しました。', en: 'Could not show the item in Finder / Explorer.' },
  },
  'explorer.deleteTabsChanged': {
    label: {
      ja: '削除対象のタブの状態が変わりました。もう一度お試しください。',
      en: 'The tabs for the item to delete have changed. Try again.',
    },
  },
  'explorer.trashFailed': {
    label: {
      ja: 'ゴミ箱への移動に失敗しました。パスと権限を確認してください。',
      en: 'Could not move the item to the Trash. Check the path and permissions.',
    },
  },
  'explorer.dismissError': {
    label: { ja: 'エラーを閉じる', en: 'Dismiss error' },
  },
  'explorer.transferConflict.keepBoth': {
    label: { ja: '両方とも残す', en: 'Keep Both' },
  },
  'explorer.transferConflict.cancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'explorer.transferConflict.replace': {
    label: { ja: '置き換える', en: 'Replace' },
  },
  'explorer.transferConflict.errorKeepBothUnexpected': {
    label: {
      ja: '別名でのコピー / 移動に失敗しました。パスと権限を確認してください。',
      en: 'Could not copy or move with a new name. Check the path and permissions.',
    },
  },
  'explorer.transferConflict.errorKeepBothExhausted': {
    label: {
      ja: '利用できる別名を見つけられませんでした。手動で名前を変更してから再度お試しください。',
      en: 'Could not find an available name. Rename files manually and try again.',
    },
  },
  'workspace.outline.empty': {
    label: { ja: '見出しがありません', en: 'No headings yet' },
  },
  'workspace.outline.preview': {
    label: { ja: '見出し内容プレビュー', en: 'Preview heading content' },
  },
  'workspace.outline.expand': {
    label: { ja: '展開', en: 'Expand' },
  },
  'workspace.outline.collapse': {
    label: { ja: '折りたたみ', en: 'Collapse' },
  },
  'workspace.outline.modeDocument': {
    label: { ja: '現在の文書', en: 'This document' },
  },
  'workspace.outline.modeBook': {
    label: { ja: 'Book全体', en: 'Whole book' },
  },
  'bookOutline.title': {
    label: { ja: 'Book全体', en: 'Whole book' },
  },
  'bookOutline.bookLabel': {
    label: { ja: 'Book', en: 'Book' },
  },
  'bookOutline.refresh': {
    label: { ja: '更新', en: 'Refresh' },
  },
  'bookOutline.loading': {
    label: { ja: '読み込み中…', en: 'Loading…' },
  },
  'bookOutline.unavailable': {
    label: {
      ja: 'この文書では Book全体Outline を表示できません',
      en: 'Whole-book outline is unavailable for this document',
    },
  },
  'bookOutline.notInProject': {
    label: {
      ja: 'この文書は作品に属していません',
      en: 'This document is not in a project',
    },
  },
  'bookOutline.noCurrentBook': {
    label: {
      ja: '現在のファイルは Book に属していません',
      en: 'The current file does not belong to a book',
    },
  },
  'bookOutline.error': {
    label: {
      ja: 'Book全体Outline を読み込めませんでした',
      en: 'Could not load the whole-book outline',
    },
  },
  'bookOutline.chaptersEmpty': {
    label: {
      ja: 'この Book には章ファイルがありません',
      en: 'This book has no chapter files',
    },
  },
  'bookOutline.noHeadings': {
    label: { ja: '（見出しなし）', en: '(no headings)' },
  },
  'bookOutline.currentBadge': {
    label: { ja: '現在', en: 'Current' },
  },
  'bookOutline.chapterPreview': {
    label: { ja: '冒頭プレビュー', en: 'Preview chapter opening' },
  },
  'bookOutline.previousChapter': {
    label: { ja: '前章', en: 'Previous' },
  },
  'bookOutline.nextChapter': {
    label: { ja: '次章', en: 'Next' },
  },
  'workspace.document.unavailable': {
    label: {
      ja: '文書メタデータを表示できません。',
      en: 'Document Metadata is unavailable.',
    },
  },
  'workspace.document.internalShortcutUnavailable': {
    label: {
      ja: 'この内部ドキュメントでは文書メタデータは使用できません。',
      en: 'Document Metadata is not available for this built-in document.',
    },
  },
  'workspace.theme.unavailable': {
    label: { ja: 'テーマ設定を表示できません。', en: 'Theme settings are unavailable.' },
  },
  'documentType.label.novel': {
    label: { ja: '小説・本文', en: 'Fiction' },
  },
  'documentType.label.article': {
    label: { ja: '記事・文書', en: 'Article / Document' },
  },
  'documentType.label.unset': {
    label: { ja: '未設定', en: 'Unset' },
  },
  'documentType.sublabel.novel': {
    label: { ja: '小説・本文向けの文書スタイル', en: 'Prose / fiction writing style' },
  },
  'documentType.sublabel.article': {
    label: { ja: '記事・文書向けの文書スタイル', en: 'Article / document writing style' },
  },
  'documentType.sublabel.unset': {
    label: { ja: '標準の執筆設定を使います', en: 'Use the standard writing settings' },
  },
  'documentType.overrideHelp': {
    label: {
      ja: 'この文書は文書内の互換設定により、Document Type とは別の改行解釈が固定されています。必要なら Source Mode で互換設定を編集または削除してください。',
      en: 'This document uses a compatibility override that locks line break behavior apart from Document Type. Edit or remove it in Source Mode if needed.',
    },
  },
  'documentType.overrideLockedNotice': {
    label: {
      ja: '文書内の互換設定により改行解釈が固定されています',
      en: 'Line break behavior is locked by a compatibility override in this document',
    },
  },
  'documentType.fixedBadge': {
    label: { ja: '固定', en: 'Fixed' },
  },
  'documentSettings.panelTitle': {
    label: { ja: '文書メタデータ', en: 'Document Metadata' },
  },
  'documentSettings.openPanel': {
    label: { ja: '文書メタデータを開く', en: 'Open Document Metadata' },
  },
  'documentSettings.panelHelper': {
    label: {
      ja: '現在のMarkdownファイルのfrontmatterに保存される情報と、文書単位の表示設定を編集します。',
      en: 'Edit frontmatter metadata and document-specific display settings for the current Markdown file.',
    },
    helper: {
      ja: '現在のMarkdownファイルのfrontmatterに保存される情報と、文書単位の表示設定を編集します。',
      en: 'Edit frontmatter metadata and document-specific display settings for the current Markdown file.',
    },
  },
  'documentSettings.saveHelper': {
    label: {
      ja: '変更は現在のMarkdownファイルに保存されます。',
      en: 'Changes are saved to the current Markdown file.',
    },
    helper: {
      ja: '変更は現在のMarkdownファイルに保存されます。',
      en: 'Changes are saved to the current Markdown file.',
    },
  },
  'documentSettings.projectCallout.registered': {
    label: {
      ja: '作品内の表示情報は books.json で管理されます。',
      en: 'Project display metadata is managed in books.json.',
    },
    helper: {
      ja: '作品内の表示情報は books.json で管理されます。',
      en: 'Project display metadata is managed in books.json.',
    },
  },
  'documentSettings.projectCallout.unregistered': {
    label: {
      ja: 'このファイルは作品に未登録です。',
      en: 'This file is not registered in the Project.',
    },
    helper: {
      ja: 'このファイルは作品に未登録です。',
      en: 'This file is not registered in the Project.',
    },
  },
  'documentSettings.projectCallout.unresolved': {
    label: {
      ja: '作品の表示情報は作品タブで確認できます。',
      en: 'Project display metadata is available in the Project tab.',
    },
    helper: {
      ja: '作品の表示情報は作品タブで確認できます。',
      en: 'Project display metadata is available in the Project tab.',
    },
  },
  'documentSettings.projectCallout.editProjectDisplay': {
    label: { ja: '作品の表示情報を編集', en: 'Edit Project display metadata' },
  },
  'documentSettings.projectCallout.openProjectTab': {
    label: { ja: '作品タブを開く', en: 'Open Project tab' },
  },
  'documentSettings.documentType': {
    label: { ja: '文書タイプ', en: 'Document Type' },
    helper: {
      ja: '文書タイプは文書の性格と改行スタイルを決めます。表示方向（縦書き / 横書き）の設定ではありません。',
      en: "Document Type sets the document's character and line-break style — not the display direction (vertical / horizontal).",
    },
  },
  'documentSettings.option.novel': {
    label: { ja: '小説・本文', en: 'Fiction' },
  },
  'documentSettings.option.article': {
    label: { ja: '記事・文書', en: 'Article / Document' },
  },
  'documentSettings.option.unset': {
    label: { ja: '未設定', en: 'Unset' },
  },
  'documentSettings.typeHint.novel': {
    label: {
      ja: '小説・本文 — テキストエディタに近い操作感。Enterで改行',
      en: 'Fiction — Text-editor style. Enter inserts a line break.',
    },
  },
  'documentSettings.typeHint.article': {
    label: {
      ja: '記事・文書 — Markdownエディタの操作感。Enterで段落区切り / Shift+Enterで段落内改行',
      en: 'Article / Document — Markdown-editor style. Enter splits paragraphs, Shift+Enter stays inside one paragraph.',
    },
  },
  'documentSettings.paragraphSpacing': {
    label: { ja: '段落間隔', en: 'Paragraph Spacing' },
  },
  'documentSettings.preserveEmptyParagraphs': {
    label: { ja: '空段落を保持', en: 'Preserve empty paragraphs' },
  },
  'documentSettings.preserveEmptyParagraphs.meta': {
    label: {
      ja: 'Article 文書で連続空行を空段落として保持します。',
      en: 'Keep consecutive blank lines as empty paragraphs in Article documents.',
    },
  },
  'documentSettings.preserveEmptyParagraphs.singleLineBreak': {
    label: {
      ja: '単改行は引き続き同じ段落の中に留まります。',
      en: 'Single line breaks still stay inside the same paragraph.',
    },
  },
  'documentSettings.preserveEmptyParagraphs.autoDetected': {
    label: {
      ja: 'source content から検出されています。オフにしない限り、保存時も空段落を保持します。',
      en: 'Detected from source content. Saving will preserve empty paragraphs unless you turn this off.',
    },
  },
  'documentSettings.preserveEmptyParagraphs.saveAsSetting': {
    label: { ja: '文書設定として保存', en: 'Save as document setting' },
  },
  'documentSettings.titleField': {
    label: { ja: 'タイトル', en: 'Title' },
  },
  'documentSettings.authorField': {
    label: { ja: '著者', en: 'Author' },
  },
  'documentSettings.translatorField': {
    label: { ja: '翻訳者', en: 'Translator' },
  },
  'documentSettings.readOnly.sourceMode': {
    label: {
      ja: 'Source Mode 編集中は文書メタデータを編集できません。',
      en: 'Document Metadata is read-only while Source Mode is active.',
    },
  },
  'documentSettings.readOnly.paragraphPlain': {
    label: {
      ja: '段落プレーン編集中は文書メタデータを編集できません。段落プレーン編集を終了してから変更してください。',
      en: 'Document Metadata is read-only while Paragraph Plain editing is active. Finish Paragraph Plain editing before making changes.',
    },
  },
  'documentSettings.readOnly.safePatch': {
    label: {
      ja: 'この frontmatter は安全に書き換えられないため、文書メタデータでは read-only です。複雑な frontmatter は Source Mode を使ってください。',
      en: 'This frontmatter cannot be patched safely, so Document Metadata stays read-only. Use Source Mode for complex frontmatter edits.',
    },
  },
  'documentSettings.writingMode.vertical': {
    label: { ja: '縦書き', en: 'Vertical' },
  },
  'documentSettings.writingMode.horizontal': {
    label: { ja: '横書き', en: 'Horizontal' },
  },
  'documentSettings.writingModeSection': {
    label: { ja: '表示方向', en: 'Writing direction' },
  },
  'documentSettings.currentDisplay': {
    label: { ja: '現在の表示', en: 'Current display' },
  },
  'documentSettings.writingModeSource': {
    label: { ja: '適用元', en: 'Applied from' },
  },
  'documentSettings.writingModeSource.manual': {
    label: { ja: '手動切替', en: 'Manual override' },
  },
  'documentSettings.writingModeSource.document': {
    label: { ja: '文書の指定', en: 'Document setting' },
  },
  'documentSettings.writingModeSource.typeDefault': {
    label: { ja: '文書タイプ別の既定', en: 'Per-type default' },
  },
  'documentSettings.writingMode.unsupportedIgnored': {
    label: {
      ja: '未対応の writingMode は無視されています',
      en: 'An unsupported writingMode is ignored',
    },
  },
  'documentSettings.clearManualOverride': {
    label: { ja: '手動切替を解除', en: 'Clear manual override' },
  },
  'documentSettings.documentWritingMode.label': {
    label: { ja: 'この文書の表示方向', en: "This document's writing direction" },
  },
  'documentSettings.documentWritingMode.help': {
    label: { ja: '文書の表示方向', en: 'Document writing direction' },
    helper: {
      ja: 'frontmatter の writingMode に保存します。固定すると文書タイプ別の既定より優先されます。',
      en: 'Saved to the frontmatter writingMode. A fixed value takes precedence over the per-type default.',
    },
  },
  'documentSettings.documentWritingMode.followDefault': {
    label: { ja: '既定に従う', en: 'Follow default' },
  },
  'documentSettings.documentWritingMode.fixVertical': {
    label: { ja: '縦書きに固定', en: 'Fix to vertical' },
  },
  'documentSettings.documentWritingMode.fixHorizontal': {
    label: { ja: '横書きに固定', en: 'Fix to horizontal' },
  },
  'documentSettings.documentWritingMode.unsupportedHelp': {
    label: {
      ja: '未対応値があるため、既定に従っています',
      en: 'An unsupported value is present, so the default applies',
    },
    helper: {
      ja: '未対応値があるため、既定に従っています。選択すると未対応値を置き換え / 削除します。',
      en: 'An unsupported value is present, so the default applies. Selecting an option replaces / removes it.',
    },
  },
  'settings.uiLanguageMode': {
    label: { ja: 'UI言語', en: 'UI Language' },
    helper: {
      ja: 'short label は英語、helper や説明文は日本語で表示します。',
      en: 'Show short labels in English and helper text in Japanese.',
    },
  },
  'settings.uiLanguageMode.option.ja': {
    label: { ja: '日本語', en: 'Japanese' },
    helper: {
      ja: '主要 UI と説明文を日本語で表示します。',
      en: 'Show primary UI labels and helper text in Japanese.',
    },
  },
  'settings.uiLanguageMode.option.en': {
    label: { ja: '英語', en: 'English' },
    helper: {
      ja: '主要 UI と説明文を英語で表示します。',
      en: 'Show primary UI labels and helper text in English.',
    },
  },
  'settings.uiLanguageMode.option.mixed': {
    label: { ja: '英日ミックス', en: 'Mixed' },
    helper: {
      ja: '短いラベルは英語、説明文は日本語に分けます。',
      en: 'Use English for short labels and Japanese for helper copy.',
    },
  },
  'displaySettings.title': {
    label: { ja: '表示設定', en: 'Display Settings' },
  },
  'displaySettings.section.basic': {
    label: { ja: '基本設定', en: 'Basics' },
  },
  'displaySettings.section.writingDirection': {
    label: { ja: '文書タイプ別の既定表示方向', en: 'Default Direction by Document Type' },
    helper: {
      ja: 'frontmatter に writingMode が無い文書にだけ効きます。タブの縦横切替や文書の writingMode が優先されます。',
      en: 'Applies only to documents without a frontmatter writingMode. The tab toggle and a document writingMode take precedence.',
    },
  },
  'displaySettings.writingDirection.novel': {
    label: { ja: '小説・本文 / Fiction', en: 'Fiction' },
  },
  'displaySettings.writingDirection.article': {
    label: { ja: '記事・文書 / Article', en: 'Article / Document' },
  },
  'displaySettings.writingDirection.unset': {
    label: { ja: '未設定文書', en: 'Unset documents' },
  },
  'displaySettings.writingDirection.option.vertical': {
    label: { ja: '縦書き', en: 'Vertical' },
  },
  'displaySettings.writingDirection.option.horizontal': {
    label: { ja: '横書き', en: 'Horizontal' },
  },
  'displaySettings.section.tcy': {
    label: { ja: '縦中横', en: 'TCY' },
    helper: {
      ja: '表示専用の縦中横。本文のマークダウンは変えません。',
      en: 'Tate-chu-yoko in the preview only. Markdown source is unchanged.',
    },
  },
  'displaySettings.section.font': {
    label: { ja: 'フォント', en: 'Fonts' },
  },
  'displaySettings.section.ruby': {
    label: { ja: 'ルビ', en: 'Ruby' },
  },
  'displaySettings.section.heading': {
    label: { ja: '見出し設定', en: 'Headings' },
  },
  'displaySettings.section.spacing': {
    label: { ja: '余白設定', en: 'Spacing' },
  },
  'displaySettings.section.frontmatter': {
    label: { ja: 'タイトル・著者表示', en: 'Titles and credits' },
  },
  'displaySettings.section.uiTheme': {
    label: { ja: 'UIテーマ', en: 'UI Theme' },
  },
  'displaySettings.section.toolbar': {
    label: { ja: 'ツールバー', en: 'Toolbar' },
  },
  'displaySettings.section.caret': {
    label: { ja: 'キャレット', en: 'Caret' },
  },
  'displaySettings.section.documentTheme': {
    label: { ja: '文書テーマ', en: 'Document Theme' },
  },
  'displaySettings.section.support': {
    label: { ja: 'サポート', en: 'Support' },
  },
  // WINDOWS-RENDERER-ACCESSIBILITY-COMPAT1: Windows でだけ表示する互換性 section。
  'displaySettings.section.windowsCompatibility': {
    label: { ja: 'Windows互換性', en: 'Windows compatibility' },
  },
  'displaySettings.windowsCompatibility.disableRendererAccessibility': {
    label: {
      ja: 'Chromiumアクセシビリティを無効化する',
      en: 'Disable Chromium accessibility',
    },
    helper: {
      ja: 'DeepLなど一部の常駐アプリと同時に使用した際、編集が著しく遅くなる場合に有効にしてください。',
      en: 'May improve severe editing delays when Nyoze is used with some background apps such as DeepL.',
    },
  },
  'displaySettings.windowsCompatibility.disableRendererAccessibilityWarning': {
    label: {
      ja: 'Chromiumのアクセシビリティ機能を無効にするため、スクリーンリーダーなどの支援技術を利用している場合は有効にしないでください。',
      en: 'Do not enable this option if you use a screen reader or other assistive technology.',
    },
  },
  'displaySettings.windowsCompatibility.restartRequired': {
    label: {
      ja: '変更はNyozeの再起動後に反映されます。',
      en: 'Restart Nyoze to apply this change.',
    },
  },
  // PIS-DEFAULT-ON1: 作者・レビュー担当が承認した文言（2026-11-06、作者の判断で「従来の」を「以前の」へ）。
  'displaySettings.section.input': { label: { ja: '入力', en: 'Input' } },
  'displaySettings.classicInput.enabled': {
    label: { ja: '以前の入力方式を使う', en: 'Use the previous input method' },
    helper: {
      ja: '入力に問題がある場合や、スクリーンリーダーなどで以前の方式が必要な場合にのみ、この設定をオンにしてください。（推奨：オフ）',
      en: 'Turn this on only if you have input problems or need the previous method, for example when using a screen reader. (Recommended: off)',
    },
  },
  'displaySettings.input.linuxUnsupported': {
    label: {
      ja: 'Linuxは動作保証および公式サポートの対象外です。入力に問題がある場合は、以前の入力方式をお試しください。',
      en: 'Linux is not officially supported or guaranteed. If you have input problems, try the previous input method.',
    },
  },
  'inputMethod.notice.startFailed': {
    label: {
      ja: '新しい入力方式を開始できませんでした。以前の入力方式で続けます。',
      en: "Couldn't start the new input method. The previous input method stays in use.",
    },
  },
  // PIS-S10-PREEDIT-DISPLAY1: 変換中の文字の表示（PISで長文編集モードがONのときだけ出す）。
  'displaySettings.input.preeditDisplay': {
    label: { ja: '変換中の文字の表示', en: 'Display of text being converted' },
    helper: {
      ja: '押し出す: 入力中の文字の分だけ、後ろの本文が動きます。重ねる: 後ろの本文は動かず、入力中の文字を本文の上に重ねて表示します。',
      en: 'Push: the following text moves to make room for the text being converted. Overlay: the following text stays in place and the text being converted is drawn over it.',
    },
  },
  'displaySettings.input.preeditDisplay.inline': {
    label: { ja: '後ろの本文を押し出す', en: 'Push the following text' },
  },
  'displaySettings.input.preeditDisplay.overlay': {
    label: { ja: '後ろの本文に重ねる', en: 'Overlay the following text' },
  },
  'inputSurface.notice.awaitingSave': {
    label: { ja: '変換中の文字を確定すると保存を続けます。', en: 'Confirm the composing text to continue saving.' },
  },
  'inputSurface.notice.awaitingComposition': {
    label: { ja: '変換中の文字を確定してから、もう一度操作してください。', en: 'Confirm the composing text, then try again.' },
  },
  // PIS-S10-ENTRY-UI1: 作者が承認した文言。
  'inputSurface.notice.retained': {
    label: { ja: '確定できなかった文字が入力欄に残っています（本文には入っていません）。必要ならコピーしてから、破棄してください。', en: 'Uncommitted text remains in the input field (it has not been entered into the document). Copy it if needed, then discard it.' },
  },
  'inputSurface.notice.copy': { label: { ja: 'コピー', en: 'Copy' } },
  'inputSurface.notice.discard': { label: { ja: '破棄…', en: 'Discard…' } },
  'inputSurface.notice.confirmDiscard': {
    label: { ja: '残った文字を破棄', en: 'Discard remaining text' },
    helper: { ja: '入力欄に残った文字を破棄します。取り消せません。', en: 'Discards the text left in the input field. This cannot be undone.' },
  },
  // PIS-S10-ENTRY-UI1: 入力面の名前（画面読み上げなどが読む。画面には出ない）。
  'inputSurface.accessibleName': {
    label: { ja: '本文の入力', en: 'Document text input' },
  },
  // PIS-S10-ENTRY-UI1: 切り替えを止めたときの文（理由ごと。作者が承認した文言）。
  'inputMethod.notice.switchBlocked.composing': {
    label: {
      ja: '変換中は切り替えられません。変換を確定してから、もう一度お試しください。',
      en: "You can't switch while converting. Finish the conversion and try again.",
    },
  },
  'inputMethod.notice.switchBlocked.hostPendingInput': {
    label: {
      ja: 'ルビ・縦中横の直後の入力が確定していないため、切り替えられません。Escキーを押してから、もう一度お試しください。',
      en: "Input right after ruby or tate-chu-yoko has not been committed, so you can't switch. Press Esc and try again.",
    },
  },
  'inputMethod.notice.switchBlocked.surfacePayload': {
    label: {
      ja: '入力欄に確定できなかった文字が残っているため、切り替えられません。コピーするか破棄してから、もう一度お試しください。',
      en: "Uncommitted text remains in the input field, so you can't switch. Copy or discard it, then try again.",
    },
  },
  // PIS-S10-ENTRY1b（E4）。ENTRY-UI1で作者が承認した文言（「本文に入りません」）。
  'inputMethod.notice.confirmDiscardComposition': {
    label: {
      ja: '変換が終わっていません。変換中の文字を破棄して切り替えますか？（破棄した文字は本文に入りません）',
      en: 'The conversion has not finished. Discard the text being converted and switch? (The discarded text will not be entered.)',
    },
  },
  'inputMethod.notice.confirmDiscardComposition.confirm': {
    label: { ja: '破棄して切り替える', en: 'Discard and switch' },
  },
  'inputMethod.notice.dismiss': {
    label: { ja: '通知を閉じる', en: 'Dismiss notification' },
  },
  'displaySettings.fontSize': {
    label: { ja: 'フォントサイズ', en: 'Font Size' },
  },
  'displaySettings.lineHeight': {
    label: { ja: '行間', en: 'Line Height' },
  },
  'displaySettings.autoTcy': {
    label: { ja: '自動縦中横', en: 'Auto TCY' },
    helper: {
      ja: '表示のみ。文書自体は変更しない',
      en: 'Display only. The document source is not modified.',
    },
  },
  'displaySettings.autoTcyVerticalWysiwyg': {
    label: {
      ja: '縦書き WYSIWYG で有効にする',
      en: 'Enable in vertical WYSIWYG',
    },
  },
  'displaySettings.autoTcyTarget': {
    label: { ja: '自動縦中横 対象', en: 'Auto TCY Target' },
    helper: {
      ja: '英字を含む短い単語や URL 断片を対象外にする',
      en: 'Excludes short words with Latin letters and URL-like fragments.',
    },
  },
  'displaySettings.autoTcyDigitsOnly': {
    label: { ja: '数字だけを対象にする', en: 'Digits only' },
  },
  'displaySettings.minDigits': {
    label: { ja: '最小桁数', en: 'Minimum Digits' },
    helper: {
      ja: '対象トークンの下限。記号ペア（!! / !? / ??）は常に対象です',
      en: 'Minimum run length. Punctuation pairs (!! / !? / ??) are always included.',
    },
  },
  'displaySettings.maxDigits': {
    label: { ja: '最大桁数', en: 'Maximum Digits' },
  },
  'displaySettings.documentFont': {
    label: { ja: '文書フォント', en: 'Document Font' },
  },
  'displaySettings.customFonts': {
    label: { ja: 'カスタムフォント', en: 'Custom Fonts' },
  },
  'displaySettings.fontNamePlaceholder': {
    label: { ja: 'フォント名を入力', en: 'Enter a font name' },
  },
  'displaySettings.fetchSystemFonts': {
    label: { ja: 'システムフォント取得', en: 'Fetch System Fonts' },
  },
  'displaySettings.fetchingSystemFonts': {
    label: { ja: '取得中…', en: 'Fetching…' },
  },
  'displaySettings.systemFonts': {
    label: { ja: 'システムフォント', en: 'System Fonts' },
  },
  'displaySettings.registered': {
    label: { ja: '登録済', en: 'Registered' },
  },
  'displaySettings.rubySize': {
    label: { ja: 'ルビサイズ', en: 'Ruby Size' },
  },
  'displaySettings.rubyOffset': {
    label: { ja: 'ルビ位置オフセット', en: 'Ruby Offset' },
  },
  'displaySettings.headingFont': {
    label: { ja: '見出しフォント', en: 'Heading Font' },
  },
  'displaySettings.headingColor': {
    label: { ja: '見出し色', en: 'Heading Color' },
  },
  'displaySettings.resetToBodyColor': {
    label: { ja: '本文色でリセット', en: 'Reset to body color' },
  },
  'displaySettings.headingAlign': {
    label: { ja: '見出し位置', en: 'Heading Alignment' },
  },
  'displaySettings.headingAlignHorizontal': {
    label: { ja: '横書き（H1〜H6 共通）', en: 'Horizontal writing (shared by H1-H6)' },
  },
  'displaySettings.headingAlignVertical': {
    label: { ja: '縦書き（H1〜H6 共通）', en: 'Vertical writing (shared by H1-H6)' },
  },
  'displaySettings.align.left': {
    label: { ja: '左', en: 'Left' },
  },
  'displaySettings.align.center': {
    label: { ja: '中央', en: 'Center' },
  },
  'displaySettings.align.right': {
    label: { ja: '右', en: 'Right' },
  },
  'displaySettings.align.top': {
    label: { ja: '上', en: 'Top' },
  },
  'displaySettings.align.bottom': {
    label: { ja: '下', en: 'Bottom' },
  },
  'displaySettings.headingMarginAfter': {
    label: { ja: '見出し後マージン', en: 'Space After Heading' },
  },
  'displaySettings.headingFontScale': {
    label: { ja: '見出しの文字サイズ', en: 'Heading Size' },
  },
  'displaySettings.headingFontScaleDesc': {
    label: {
      ja: '本文の文字サイズに対する割合です。ページビューアと書き出しにも反映されます。',
      en: 'Relative to the body text size. Also applies to the Page Viewer and exports.',
    },
  },
  'displaySettings.headingDividers': {
    label: { ja: '見出し区切り線（レベル別）', en: 'Heading Dividers' },
  },
  'displaySettings.paddingTop': {
    label: { ja: '上余白', en: 'Top Padding' },
  },
  'displaySettings.paddingBottom': {
    label: { ja: '下余白', en: 'Bottom Padding' },
  },
  'displaySettings.frontmatterVisible': {
    label: { ja: 'タイトル・著者を表示', en: 'Show titles and credits' },
  },
  'displaySettings.frontmatterAuthors': {
    label: { ja: '著者情報を表示', en: 'Show Authors' },
  },
  'displaySettings.frontmatterTranslators': {
    label: { ja: '翻訳者情報を表示', en: 'Show Translators' },
  },
  'displaySettings.frontmatterRoleLabels': {
    label: { ja: '役割ラベルを表示', en: 'Show Role Labels' },
  },
  'displaySettings.frontmatter.standalone.heading': {
    label: { ja: '単独文書', en: 'Standalone documents' },
    helper: {
      ja: '単独文書では frontmatter のタイトル・著者などを、作品内の本文では books.json の Book 情報を使います。',
      en: 'Standalone documents use frontmatter titles and credits. Project body files use Book information from books.json.',
    },
  },
  'displaySettings.frontmatter.project.heading': {
    label: { ja: '作品内ファイル', en: 'Project files' },
    helper: {
      ja: '通常は OFF。短編集やアンソロジーなど、各ファイルに個別のタイトル・著者がある場合に使います。',
      en: 'Usually off. Use this for short-story collections or anthologies where each file has its own title and author.',
    },
  },
  'displaySettings.frontmatterShowInProjectFiles': {
    label: {
      ja: '作品内ファイルのタイトル・著者も表示',
      en: 'Show per-file titles and credits in Projects',
    },
  },
  'displaySettings.frontmatterProjectShowTitle': {
    label: { ja: 'タイトルを表示', en: 'Show title' },
  },
  'displaySettings.frontmatterProjectShowAuthors': {
    label: { ja: '著者を表示', en: 'Show authors' },
  },
  'displaySettings.select': {
    label: { ja: '選択', en: 'Selection' },
  },
  'displaySettings.uiFont': {
    label: { ja: 'UIフォント', en: 'UI Font' },
  },
  'displaySettings.uiTextColor': {
    label: { ja: 'UI文字色', en: 'UI Text Color' },
  },
  'displaySettings.uiFontScale': {
    label: { ja: 'UI文字サイズ倍率', en: 'UI Text Scale' },
  },
  'displaySettings.themeManagement': {
    label: { ja: 'テーマ管理', en: 'Theme Studio' },
    helper: {
      ja: 'UIテーマプリセットの作成・編集',
      en: 'Create and edit UI theme presets',
    },
  },
  'displaySettings.openThemeStudio': {
    label: { ja: '開く', en: 'Open' },
  },
  'displaySettings.toolbarIconColor': {
    label: { ja: 'ツールバーアイコン色', en: 'Toolbar Icon Color' },
  },
  'displaySettings.resetToNormalColor': {
    label: { ja: '通常色に戻す', en: 'Reset to normal color' },
  },
  'displaySettings.toolbarIconStroke': {
    label: { ja: 'ツールバー線の太さ', en: 'Toolbar Stroke Width' },
  },
  'displaySettings.toolbarScale': {
    label: { ja: 'ツールバーサイズ倍率', en: 'Toolbar Scale' },
  },
  'displaySettings.appTitleVisible': {
    label: { ja: 'アプリ名を表示', en: 'Show App Title' },
  },
  'displaySettings.appTitlePreset': {
    label: { ja: 'アプリ名', en: 'App Title' },
  },
  'displaySettings.appTitleCustom': {
    label: { ja: 'カスタム名', en: 'Custom Title' },
  },
  'displaySettings.appTitlePlaceholder': {
    label: { ja: 'アプリ名を入力', en: 'Enter an app title' },
  },
  'displaySettings.appTitleColor': {
    label: { ja: 'アプリ名文字色', en: 'App Title Color' },
  },
  'displaySettings.appTitleFont': {
    label: { ja: 'アプリ名フォント', en: 'App Title Font' },
  },
  'displaySettings.sameAsUiFont': {
    label: { ja: 'UIフォントと同じ', en: 'Same as UI Font' },
  },
  'displaySettings.appTitlePreset.custom': {
    label: { ja: 'カスタム...', en: 'Custom...' },
  },
  'displaySettings.documentTheme.uiLinked': {
    label: { ja: 'UIテーマに追従', en: 'Follow UI Theme' },
  },
  'displaySettings.documentTheme.paperLight': {
    label: { ja: 'Paper Light', en: 'Paper Light' },
  },
  'displaySettings.documentTheme.paperDark': {
    label: { ja: 'Paper Dark', en: 'Paper Dark' },
  },
  'displaySettings.documentTheme.bow': {
    label: { ja: 'BOW', en: 'BOW' },
  },
  'displaySettings.documentTheme.wob': {
    label: { ja: 'WOB', en: 'WOB' },
  },
  'displaySettings.documentTheme.softNeutral': {
    label: { ja: 'Soft Neutral', en: 'Soft Neutral' },
  },
  'displaySettings.pageColor': {
    label: { ja: 'ページ色', en: 'Page Color' },
  },
  'displaySettings.bodyColor': {
    label: { ja: '本文色', en: 'Body Color' },
  },
  'displaySettings.caretColor': {
    label: { ja: 'キャレット色', en: 'Caret Color' },
  },
  'displaySettings.caretColorAuto': {
    label: { ja: '自動（背景に合わせる）', en: 'Auto (match background)' },
  },
  'displaySettings.caretColorCustom': {
    label: { ja: 'カスタム', en: 'Custom' },
  },
  'displaySettings.caretColorHighlight': {
    label: { ja: 'ハイライト色', en: 'Highlight Color' },
  },
  'displaySettings.caretColorCustomValue': {
    label: { ja: 'キャレットカスタム色', en: 'Custom Caret Color' },
  },
  'displaySettings.editorArrowPointer': {
    label: { ja: 'エディタで矢印ポインターを使う', en: 'Use Arrow Pointer in Editor' },
    helper: {
      ja: 'Windows の一部環境で I-beam ポインターが白く見えなくなる場合の回避策です。通常編集、Paragraph Plain、Source Mode に適用します。',
      en: 'Workaround for Windows environments where the I-beam pointer can turn white. Applies to the main editor, Paragraph Plain, and Source Mode.',
    },
  },
  'displaySettings.pseudoCaret.heading': {
    label: { ja: '擬似キャレット', en: 'Pseudo caret' },
    helper: {
      ja: '通常編集（WYSIWYG）で、表示専用の擬似キャレットを表示します。有効時は WYSIWYG の標準キャレットを非表示にします。Source Mode・段落プレーン編集には影響しません。',
      en: 'Shows a display-only pseudo caret in WYSIWYG. When enabled, the WYSIWYG native caret is hidden. Source Mode and Paragraph Plain are unaffected.',
    },
  },
  'displaySettings.pseudoCaret.enabled': {
    label: { ja: '擬似キャレットを表示', en: 'Show pseudo caret' },
  },
  'displaySettings.pseudoCaret.thickness': {
    label: { ja: 'キャレットの太さ', en: 'Caret thickness' },
    helper: {
      ja: '擬似キャレットの太さ（短軸）です。横書きは縦線の幅、縦書きは横線の高さに反映します。',
      en: 'Short-axis thickness of the pseudo caret. Applies to the line width in horizontal writing and the line height in vertical writing.',
    },
  },
  'displaySettings.pseudoCaret.blink': {
    label: { ja: '点滅', en: 'Blink' },
    helper: {
      ja: '擬似キャレットをゆっくり点滅させます。',
      en: 'Blink the pseudo caret at a gentle interval.',
    },
  },
  'displaySettings.section.paragraphPlain': {
    label: { ja: '段落プレーン編集', en: 'Paragraph Plain' },
  },
  'displaySettings.paragraphPlainBehavior': {
    label: { ja: '段落プレーン編集の動作', en: 'Paragraph Plain behavior' },
    helper: {
      ja:
        '軽さ優先: 入力・クリック・スクロールを軽くします。編集中の段落が後続本文に重なることがあります。\n表示優先: 後続本文を隠しにくい表示を優先します。文書の内容によっては一部の操作が重くなることがあります。',
      en:
        'Performance: lighter typing, clicks, and scrolling while editing in Paragraph Plain; the edited block may overlap following text.\nComfort: keeps following text more visible; some operations may feel heavier depending on document content.',
    },
  },
  'displaySettings.paragraphPlainBehavior.fast': {
    label: { ja: '軽さ優先', en: 'Performance' },
  },
  'displaySettings.paragraphPlainBehavior.comfortable': {
    label: { ja: '表示優先', en: 'Comfort' },
  },
  'displaySettings.section.typewriter': {
    label: { ja: 'タイプライターモード', en: 'Typewriter Mode' },
  },
  'displaySettings.typewriter.scrollHeading': {
    label: { ja: 'タイプライタースクロール', en: 'Typewriter Scroll' },
    helper: {
      ja: '入力時にキャレットが読みやすい位置へスクロールが追従します（通常編集のみ）。',
      en: 'Scroll follows the caret while typing so it stays in a comfortable reading position (WYSIWYG only).',
    },
  },
  'displaySettings.typewriter': {
    label: { ja: 'タイプライターモード', en: 'Typewriter Mode' },
    helper: {
      ja: 'タイプライター機能の説明は「タイプライタースクロール」に分割しました。',
      en: 'See Typewriter Scroll for scroll-follow options.',
    },
  },
  'displaySettings.typewriter.enabled': {
    label: { ja: 'タイプライタースクロール', en: 'Typewriter scroll' },
  },
  'displaySettings.typewriter.followPosition': {
    label: { ja: '追従位置', en: 'Follow position' },
    helper: {
      ja: 'キャレットを置きたい画面内位置のオフセットです。',
      en: 'Offsets where the caret is kept within the viewport.',
    },
  },
  'displaySettings.typewriter.followBandWidth': {
    label: { ja: '追従帯の幅', en: 'Follow band width' },
    helper: {
      ja: 'この範囲からキャレットが外れたときだけスクロールします。',
      en: 'Scroll only when the caret leaves this band around the target position.',
    },
  },
  'displaySettings.section.visualFocus': {
    label: { ja: 'ビジュアルフォーカス', en: 'Visual focus' },
  },
  'displaySettings.visualFocus.editBlockHighlight': {
    label: { ja: '編集ブロックのハイライト', en: 'Edit block highlight' },
    helper: {
      ja:
        '通常編集（WYSIWYG）で、キャレットのある段落などを薄く強調します。Source Mode・段落プレーン編集では無効です。',
      en:
        'Highlights the active paragraph-like block in WYSIWYG. Disabled in Source Mode and Paragraph Plain.',
    },
  },
  'displaySettings.visualFocus.dimNonFocusedBlocks': {
    label: { ja: '編集ブロック以外を薄くする', en: 'Dim non-focused blocks' },
    helper: {
      ja:
        'キャレットのないブロックを薄くします（行単位ではなくブロック単位）。Source Mode・段落プレーン編集では無効です。',
      en:
        'Dims blocks without the caret (block-level, not line-level). Disabled in Source Mode and Paragraph Plain.',
    },
  },
  'displaySettings.visualFocus.blockHighlightColor': {
    label: { ja: '編集ブロックの色', en: 'Block highlight color' },
    helper: {
      ja: '編集ブロックのハイライトの下地色です。透明度は別スライダーで調整します。',
      en: 'Fill color for the active block highlight; opacity is adjusted separately.',
    },
  },
  'displaySettings.visualFocus.blockHighlightOpacity': {
    label: { ja: '編集ブロックの透明度', en: 'Block highlight opacity' },
    helper: {
      ja: '編集ブロックのハイライトの不透明度です。',
      en: 'Opacity of the active block highlight fill.',
    },
  },
  'displaySettings.visualFocus.dimNonFocusedOpacity': {
    label: { ja: '非フォーカス時の透明度', en: 'Non-focused block opacity' },
    helper: {
      ja: '編集ブロック以外を薄くするときの不透明度です。',
      en: 'Opacity applied when dimming blocks without the caret.',
    },
  },
  'displaySettings.visualFocus.currentLineHighlight': {
    label: { ja: '現在行のハイライト', en: 'Current line highlight' },
    helper: {
      ja:
        '通常編集で、折り返し後の表示行（キャレット行）だけを薄く強調します。Source Mode・段落プレーン編集では非表示です。IME 入力・変換中も表示を維持します。ON/OFF はツールバーのクイックメニューからも切り替えられます。色・透明度は表示設定が正本です。',
      en:
        'In WYSIWYG, subtly highlights only the current visual line. Hidden in Source Mode and Paragraph Plain; remains visible during IME input and composition. You can toggle it from the toolbar quick menu; color and opacity stay in Display Settings.',
    },
  },
  'displaySettings.visualFocus.currentLineColor': {
    label: { ja: '現在行の色', en: 'Current line color' },
    helper: {
      ja: '現在行ハイライトの下地色です。透明度は別スライダーで調整します。',
      en: 'Fill color for the current line highlight; opacity is adjusted separately.',
    },
  },
  'displaySettings.visualFocus.currentLineOpacity': {
    label: { ja: '現在行の透明度', en: 'Current line opacity' },
    helper: {
      ja: '現在行ハイライトの不透明度です。',
      en: 'Opacity of the current line highlight fill.',
    },
  },
  'toolbar.typewriterFocusMenu.button': {
    label: { ja: 'タイプライター', en: 'Typewriter' },
  },
  'toolbar.typewriterFocusMenu.menuAriaLabel': {
    label: {
      ja: 'タイプライターとビジュアルフォーカス',
      en: 'Typewriter and Visual Focus',
    },
  },
  'toolbar.typewriterFocusMenu.openInDisplaySettings': {
    label: {
      ja: '表示設定で詳細を編集…',
      en: 'Edit details in Display Settings…',
    },
  },
  'toolbar.pageViewerTargetMenu.menuAriaLabel': {
    label: {
      ja: 'ページビューアの対象',
      en: 'Page Viewer target',
    },
  },
  'toolbar.pageViewerTargetMenu.openDocument': {
    label: {
      ja: '現在の文書をページビューアで開く',
      en: 'Open current document in Page Viewer',
    },
  },
  'toolbar.pageViewerTargetMenu.openBook': {
    label: {
      ja: 'Book 全体をページビューアで開く',
      en: 'Open whole Book in Page Viewer',
    },
  },
  'toolbar.exportPreviewTargetMenu.menuAriaLabel': {
    label: { ja: '書き出す対象', en: 'What to export' },
  },
  'toolbar.exportPreviewTargetMenu.openDocument': {
    label: { ja: '現在の文書を書き出す', en: 'Export current document' },
  },
  'toolbar.exportPreviewTargetMenu.openBook': {
    label: { ja: 'Book 全体を書き出す', en: 'Export whole Book' },
  },
  'displaySettings.support.bugReport': {
    label: { ja: '不具合報告', en: 'Bug Report' },
  },
  'displaySettings.support.feedback': {
    label: { ja: 'フィードバック', en: 'Feedback' },
  },
  'displaySettings.support.updateCheck': {
    label: { ja: '更新確認', en: 'Check for Updates' },
  },
  'displaySettings.support.repository': {
    label: { ja: 'リポジトリ', en: 'Repository' },
  },
  'displaySettings.section.recovery': {
    label: { ja: '保存と復元', en: 'Saving and Recovery' },
  },
  'displaySettings.recovery.snapshots': {
    label: { ja: '未保存の内容の控えを取る', en: 'Keep recovery copies of unsaved changes' },
    helper: {
      ja: '保存していない内容を、数秒おきに、このパソコンの中の控えのフォルダに書きます。元のファイルは変わりません。異常終了した時に、次の起動で復元できます。',
      en: 'Saves unsaved changes to the recovery folder on this computer every few seconds. Your original file stays unchanged. If the app quits unexpectedly, you can recover your changes the next time you open it.',
    },
  },
  // DOCUMENT-AUTOSAVE1: 選択の名前と説明は、作者がまとまり ③ の確かめで直した（2026-12-19）。英語は同じ意味で書いた。
  'displaySettings.autosave.mode': {
    label: { ja: 'ファイルの自動保存', en: 'Autosave files' },
    helper: {
      ja: '変更された文書を自動で保存します。保存前の新規の文書は保存しません。（控えには残ります）',
      en: 'Automatically saves documents that have changes. New documents that have not been saved yet are not saved. (They are still kept as recovery copies.)',
    },
  },
  'displaySettings.autosave.option.off': {
    label: { ja: 'しない', en: 'Off' },
  },
  'displaySettings.autosave.option.afterChange': {
    label: { ja: '変更のあと（数秒後）', en: 'After changes (a few seconds later)' },
  },
  'displaySettings.autosave.option.every1m': {
    label: { ja: '1 分ごと', en: 'Every minute' },
  },
  'displaySettings.autosave.option.every5m': {
    label: { ja: '5 分ごと', en: 'Every 5 minutes' },
  },
  'displaySettings.autosave.option.every10m': {
    label: { ja: '10 分ごと', en: 'Every 10 minutes' },
  },
  'autosave.untitledNotSaved': {
    label: {
      ja: 'この文書はまだ保存先がないため、自動保存されません。一度保存すると、自動保存が始まります。',
      en: 'This document has not been saved to a file yet, so it is not autosaved. Save it once to start autosaving.',
    },
  },
  'autosave.pausedConflict': {
    label: {
      ja: 'ファイルが外で変更されたため、この文書の自動保存を止めました。手動で保存すると、確認のあとで再開します。',
      en: 'Autosave for this document was paused because the file was changed outside Nyoze. Save manually to confirm and resume.',
    },
  },
  'autosave.pausedFailed': {
    label: {
      ja: 'この文書を自動保存できませんでした。手動で保存すると再開します。',
      en: 'This document could not be autosaved. Save manually to resume.',
    },
  },
  // RELEASE-FIX1 A4: 「保存して閉じる」が、外で変わった前面でないタブで止まった時の知らせ。
  'saveBeforeClose.stoppedByConflict': {
    label: {
      ja: '「{name}」は、Nyoze の外で変更されています。閉じるのをやめました。このタブを開いて保存すると、上書きするかどうかを選べます。',
      en: '“{name}” was changed outside Nyoze, so closing was stopped. Open this tab and save it to choose whether to overwrite.',
    },
  },
  // RECOVERY-RESTORE1: 文言は設計 §5 の表（作者が確かめる）。英語は同じ意味で書いた。
  'recoveryRestore.title': {
    label: { ja: '保存されていない内容の控え', en: 'Unsaved Content Snapshots' },
  },
  'recoveryRestore.intro': {
    label: { ja: '前回、保存されていない内容がありました。開くと、未保存のタブとして入ります。元のファイルは、保存するまで変わりません。', en: 'There was unsaved content last time. Opening a snapshot adds it as an unsaved tab. The original file stays unchanged until you save.' },
  },
  'recoveryRestore.state.unchanged': {
    label: { ja: '元のファイルは控えの時から変わっていません。', en: 'The original file has not changed since this snapshot.' },
  },
  'recoveryRestore.state.changed': {
    label: { ja: '元のファイルは、控えの後に変更されています。保存の時に確かめます。', en: 'The original file was changed after this snapshot. You will be asked when you save.' },
  },
  'recoveryRestore.state.noBase': {
    label: { ja: '元のファイルと比べられないため、無題として開きます。', en: 'This snapshot cannot be compared with the original file, so it opens as an untitled document.' },
  },
  'recoveryRestore.state.missing': {
    label: { ja: '元のファイルが見つからないため、無題として開きます。', en: 'The original file was not found, so this snapshot opens as an untitled document.' },
  },
  'recoveryRestore.state.untitled': {
    label: { ja: '無題の文書です。', en: 'An untitled document.' },
  },
  'recoveryRestore.state.unknown': {
    label: { ja: '情報の読めない控えです。無題として開きます。', en: 'The details of this snapshot cannot be read. It opens as an untitled document.' },
  },
  'recoveryRestore.state.unreadable': {
    label: { ja: 'この控えは読めないため、開けません。', en: 'This snapshot cannot be read, so it cannot be opened.' },
  },
  'recoveryRestore.notIncluded': {
    label: { ja: '入力欄に残っていた字は、本文に入っていません:', en: 'Text left in the input field is not in the body:' },
  },
  'recoveryRestore.unnamed': {
    label: { ja: '名前の分からない控え', en: 'Unnamed snapshot' },
  },
  'recoveryRestore.savedAt': {
    label: { ja: '{time} の控え', en: 'Snapshot from {time}' },
  },
  'recoveryRestore.characters': {
    label: { ja: '{count} 字', en: '{count} characters' },
  },
  'recoveryRestore.metaSeparator': {
    label: { ja: '・', en: ' · ' },
  },
  'recoveryRestore.open': {
    label: { ja: '開く', en: 'Open' },
  },
  'recoveryRestore.trash': {
    label: { ja: 'ゴミ箱へ', en: 'Move to Trash' },
  },
  'recoveryRestore.openFolder': {
    label: { ja: '控えのフォルダを開く', en: 'Open Recovery Folder' },
  },
  'recoveryRestore.openAll': {
    label: { ja: 'すべて開く', en: 'Open All' },
  },
  'recoveryRestore.later': {
    label: { ja: 'あとで', en: 'Later' },
  },
  'recoveryRestore.notice.tabLimit': {
    label: { ja: 'タブがいっぱいです（12 個まで）。', en: 'Too many tabs are open (up to 12).' },
  },
  'recoveryRestore.notice.sameFileDirty': {
    label: { ja: '同じファイルが未保存の変更つきで開いています。', en: 'The same file is open with unsaved changes.' },
  },
  'recoveryRestore.notice.openFailed': {
    label: { ja: '控えを開けませんでした。', en: 'Could not open the snapshot.' },
  },
  'recoveryRestore.notice.trashFailed': {
    label: { ja: 'ゴミ箱へ送れませんでした。', en: 'Could not move it to the Trash.' },
  },
  // RECOVERY-RENDERER-GONE1: 編集画面が落ちた・止まった時の確認（main の dialog）。文言は設計 §4（作者が確かめる）。英語は同じ意味で書いた。
  'rendererLoss.gone.title': {
    label: { ja: '編集画面が異常終了しました', en: 'The editor stopped unexpectedly' },
  },
  'rendererLoss.gone.message': {
    label: { ja: '編集画面が異常終了しました。', en: 'The editor stopped unexpectedly.' },
  },
  'rendererLoss.gone.detail.clean': {
    label: { ja: '保存していない変更はありませんでした。読み込み直すと、続けて編集できます。', en: 'There were no unsaved changes. Reload to keep editing.' },
  },
  'rendererLoss.gone.detail.snapshot': {
    label: { ja: '{time} までの内容は、控えに残っています。読み込み直すと、控えから戻せます。', en: 'Your content up to {time} is kept in a recovery copy. Reload to restore it from the copy.' },
  },
  'rendererLoss.gone.detail.snapshotNoTime': {
    label: { ja: '保存していない内容は、控えに残っています。読み込み直すと、控えから戻せます。', en: 'Your unsaved content is kept in a recovery copy. Reload to restore it from the copy.' },
  },
  'rendererLoss.gone.detail.lost': {
    label: { ja: '最後に保存した後の変更は失われました。', en: 'Changes made after your last save were lost.' },
  },
  'rendererLoss.button.reload': {
    label: { ja: '読み込み直す', en: 'Reload' },
  },
  'rendererLoss.button.closeWindow': {
    label: { ja: 'ウインドウを閉じる', en: 'Close Window' },
  },
  'rendererLoss.button.keepAndClose': {
    label: { ja: '控えを残して閉じる', en: 'Keep the Copy and Close' },
  },
  'rendererLoss.button.keepAndQuit': {
    label: { ja: '控えを残して終了', en: 'Keep the Copy and Quit' },
  },
  'rendererLoss.button.close': {
    label: { ja: '閉じる', en: 'Close' },
  },
  'rendererLoss.button.quit': {
    label: { ja: '終了する', en: 'Quit' },
  },
  'rendererLoss.wait.title': {
    label: { ja: '編集画面が応答しません', en: 'The editor is not responding' },
  },
  'rendererLoss.wait.message': {
    label: { ja: '編集画面が応答しません。', en: 'The editor is not responding.' },
  },
  'rendererLoss.wait.detail.snapshot': {
    label: { ja: '今は保存できません。{time} までの内容は、控えに残っています。閉じると、次に開いた時に控えから戻せます。', en: 'It cannot be saved right now. Your content up to {time} is kept in a recovery copy. If you close now, you can restore it from the copy the next time you open the app.' },
  },
  'rendererLoss.wait.detail.snapshotNoTime': {
    label: { ja: '今は保存できません。保存していない内容は、控えに残っています。閉じると、次に開いた時に控えから戻せます。', en: 'It cannot be saved right now. Your unsaved content is kept in a recovery copy. If you close now, you can restore it from the copy the next time you open the app.' },
  },
  'rendererLoss.wait.detail.none': {
    label: { ja: '今は保存できません。閉じると、最後に保存した後の変更は失われます。', en: 'It cannot be saved right now. If you close now, changes made after your last save will be lost.' },
  },
  'rendererLoss.wait.then.saveClose': {
    label: { ja: '待つと、応答した時に続けて保存して閉じます。', en: 'If you wait, it will save and close when the editor responds.' },
  },
  'rendererLoss.wait.then.discardClose': {
    label: { ja: '待つと、応答した時に続けて破棄して閉じます。', en: 'If you wait, it will discard your changes and close when the editor responds.' },
  },
  'rendererLoss.wait.then.saveQuit': {
    label: { ja: '待つと、応答した時に続けて保存して終了します。', en: 'If you wait, it will save and quit when the editor responds.' },
  },
  'rendererLoss.wait.then.discardQuit': {
    label: { ja: '待つと、応答した時に続けて破棄して終了します。', en: 'If you wait, it will discard your changes and quit when the editor responds.' },
  },
  'rendererLoss.button.wait': {
    label: { ja: '閉じずに待つ', en: 'Wait Without Closing' },
  },
  'rendererLoss.button.closeWithoutSaving': {
    label: { ja: '保存せずに閉じる', en: 'Close Without Saving' },
  },
  'rendererLoss.button.quitWithoutSaving': {
    label: { ja: '保存せずに終了', en: 'Quit Without Saving' },
  },
  'recovery.writeFailed': {
    label: { ja: '未保存の内容の控えを書けません。', en: 'Could not write a recovery copy of your unsaved changes.' },
  },
  'displaySettings.support.diagnosticsLog': {
    // DIAG-LOG1: 説明の文は仕様の案の D-33。
    label: { ja: '診断ログを記録する', en: 'Record diagnostics log' },
    helper: {
      ja: '起動・終了・異常の時刻などを、このパソコンの中に記録します。原稿の内容、文書の名前、入力した文字は記録しません。自動では送信しません。',
      en: 'Records the times of startup, exit, and problems on this computer. It does not record your manuscript, document names, or what you type. Nothing is sent automatically.',
    },
  },
  'displaySettings.support.clearDiagnostics': {
    label: { ja: 'いまある診断情報を消す', en: 'Clear Existing Diagnostics' },
  },
  'displaySettings.support.clearDiagnosticsDone': {
    label: { ja: '診断情報を消しました。', en: 'Diagnostics cleared.' },
  },
  'displaySettings.support.clearDiagnosticsFailed': {
    label: { ja: '一部の診断情報を消せませんでした。', en: 'Some diagnostics could not be cleared.' },
  },
  'displaySettings.support.reportBug': {
    label: { ja: '不具合を報告', en: 'Report a Bug' },
  },
  'displaySettings.support.sendFeedback': {
    label: { ja: 'フィードバックを送る', en: 'Send Feedback' },
  },
  'displaySettings.support.checkNow': {
    label: { ja: '更新を確認', en: 'Check Now' },
  },
  'displaySettings.support.checking': {
    label: { ja: '確認中…', en: 'Checking…' },
  },
  'displaySettings.support.openRepository': {
    label: { ja: 'リポジトリを開く', en: 'Open Repository' },
  },
  'displaySettings.resetDefaults': {
    label: { ja: '初期値に戻す', en: 'Reset Defaults' },
  },
  'themeStudio.preparing': {
    label: { ja: 'テーマプリセットを準備中です。', en: 'Preparing theme presets…' },
  },
  'themeStudio.preset': {
    label: { ja: 'プリセット', en: 'Preset' },
  },
  'themeStudio.currentNoPreset': {
    label: { ja: '現在の設定（プリセット未選択）', en: 'Current settings (no preset selected)' },
  },
  'themeStudio.currentUnsavedCustom': {
    label: { ja: '現在の設定（未保存カスタム）', en: 'Current settings (unsaved custom draft)' },
  },
  'themeStudio.duplicate': {
    label: { ja: '複製', en: 'Duplicate' },
  },
  'themeStudio.searchCustom': {
    label: { ja: 'カスタムを検索', en: 'Search presets' },
  },
  'themeStudio.sort.newest': {
    label: { ja: '新しい順', en: 'Newest' },
  },
  'themeStudio.sort.oldest': {
    label: { ja: '古い順', en: 'Oldest' },
  },
  'themeStudio.sort.name': {
    label: { ja: '名前順', en: 'Name' },
  },
  'themeStudio.emptyCustom': {
    label: { ja: '該当するカスタムテーマはありません。', en: 'No matching custom presets.' },
  },
  'themeStudio.unsaved': {
    label: { ja: '未保存', en: 'Unsaved' },
  },
  'themeStudio.renameTheme': {
    label: { ja: 'テーマ名を変更', en: 'Rename theme' },
  },
  'themeStudio.baseTheme': {
    label: { ja: 'ベーステーマ', en: 'Base Theme' },
  },
  'themeStudio.fixedInSystemPreset': {
    label: { ja: '標準プリセットでは固定です', en: 'Fixed for built-in presets' },
  },
  'themeStudio.mainColors': {
    label: { ja: '主要色', en: 'Main Colors' },
  },
  'themeStudio.color.panelBg': {
    label: { ja: 'パネル背景', en: 'Pane Background' },
  },
  'themeStudio.color.surfaceBg': {
    label: { ja: 'サーフェス背景', en: 'Surface Background' },
  },
  'themeStudio.color.text': {
    label: { ja: 'テキスト', en: 'Text' },
  },
  'themeStudio.color.accent': {
    label: { ja: 'アクセント', en: 'Accent' },
  },
  'themeStudio.color.border': {
    label: { ja: 'ボーダー', en: 'Border' },
  },
  'themeStudio.color.paneBorder': {
    label: { ja: 'トップバー/スプリッタ', en: 'Top Bar / Splitter' },
  },
  'themeStudio.color.paneBgOptional': {
    label: { ja: '左右パネル背景（任意）', en: 'Side Pane Background (Optional)' },
  },
  'themeStudio.resetToAuto': {
    label: { ja: '自動に戻す', en: 'Reset to Auto' },
  },
  'themeStudio.color.scrollbar': {
    label: { ja: 'スクロールバー', en: 'Scrollbar' },
  },
  'themeStudio.uiFont': {
    label: { ja: 'UIフォント', en: 'UI Font' },
  },
  'themeStudio.uiScale': {
    label: { ja: 'UI文字サイズ倍率', en: 'UI Text Scale' },
  },
  'themeStudio.discardChanges': {
    label: { ja: '変更を取り消す', en: 'Discard Changes' },
  },
  'themeStudio.saveNew': {
    label: { ja: '新規保存', en: 'Save New' },
  },
  'themeStudio.saveOverwrite': {
    label: { ja: '上書き保存', en: 'Overwrite Save' },
  },
  'themeStudio.showSample': {
    label: { ja: 'サンプル表示', en: 'Show Sample' },
  },
  'themeStudio.hideSample': {
    label: { ja: 'サンプル非表示', en: 'Hide Sample' },
  },
  'themeStudio.color.pageBg': {
    label: { ja: 'ページ背景', en: 'Page Background' },
  },
  'themeStudio.color.bodyText': {
    label: { ja: '本文テキスト', en: 'Body Text' },
  },
  'themeStudio.color.headingText': {
    label: { ja: '見出しテキスト', en: 'Heading Text' },
  },
  'themeStudio.documentFont': {
    label: { ja: '文書フォント', en: 'Document Font' },
  },
  'themeStudio.headingFont': {
    label: { ja: '見出しフォント', en: 'Heading Font' },
  },
  'themeStudio.displaySettingsNote': {
    label: {
      ja: 'フォント・フォントサイズ・行間は表示設定です。テーマ preset には保存されません。',
      en: 'Font, font size, and line height are display settings and are not saved into theme presets.',
    },
  },
  'themeStudio.newSave.uiTitle': {
    label: { ja: 'UIテーマを新規保存', en: 'Save New UI Theme' },
  },
  'themeStudio.newSave.docTitle': {
    label: { ja: '文書テーマを新規保存', en: 'Save New Document Theme' },
  },
  'themeStudio.rename.uiTitle': {
    label: { ja: 'UIテーマ名を変更', en: 'Rename UI Theme' },
  },
  'themeStudio.rename.docTitle': {
    label: { ja: '文書テーマ名を変更', en: 'Rename Document Theme' },
  },
  'themeStudio.themeName': {
    label: { ja: 'テーマ名', en: 'Theme Name' },
  },
  // ---- Library manager (read-only shell) ----
  'library.menuOpen': {
    // 末尾の ellipsis は menu 側の withEllipsis() に統一する。ここで `...` / `…`
    // を入れると `withEllipsis` で二重化されるため、必ず素のラベルにする。
    label: { ja: '書庫を管理', en: 'Manage Libraries' },
  },
  'library.manageTitle': {
    label: { ja: '書庫', en: 'Libraries' },
    helper: {
      ja: '通常は 1 つの書庫で十分です。用途を分けたい場合だけ、複数の書庫を登録できます。',
      en: 'One library is usually enough. Register additional libraries only when you want to separate use cases.',
    },
  },
  'library.activeBadge': {
    label: { ja: '現在の書庫', en: 'Current' },
  },
  'library.lastOpened': {
    label: { ja: '最終使用', en: 'Last opened' },
  },
  'library.count': {
    label: { ja: '登録済み {n} / 最大 {max}', en: 'Registered {n} / max {max}' },
  },
  'library.empty': {
    // 「Load 経由で気軽にフォルダを開いて書庫追加」と読める文言は使わない。
    // 新規作成と既存フォルダ登録は、この管理画面の操作群から行う。
    label: {
      ja: '書庫が登録されていません。新しい書庫を作成するか、原稿のある既存フォルダを書庫として登録してください。',
      en: 'No libraries are registered. Create a new library or register an existing folder containing your manuscripts.',
    },
  },
  'library.loading': {
    label: { ja: '読み込み中...', en: 'Loading…' },
  },
  'library.error': {
    label: {
      ja: '書庫情報を読み込めませんでした。',
      en: 'Failed to load library information.',
    },
  },
  'library.close': {
    label: { ja: '閉じる', en: 'Close' },
  },
  'library.comingSoon': {
    label: {
      ja: '次のスライスで実装します',
      en: 'Coming in the next slice',
    },
  },
  'library.placeholderHelper': {
    label: {
      ja: '書庫の追加・切り替えはこの画面から行えます。',
      en: 'Add or switch libraries from this screen.',
    },
  },
  'library.actionCreate': {
    label: { ja: '新しい書庫を作成', en: 'Create new library' },
  },
  'library.actionRegister': {
    label: { ja: '既存フォルダを書庫として登録', en: 'Register existing folder' },
  },
  'library.actionRename': {
    label: { ja: '名前変更', en: 'Rename' },
  },
  'library.actionUnregister': {
    label: { ja: '登録解除', en: 'Unregister' },
  },
  'library.actionReveal': {
    label: { ja: 'Finder / Explorer で表示', en: 'Show in Finder / Explorer' },
  },
  'library.open': {
    label: { ja: '開く', en: 'Open' },
  },
  'library.opening': {
    label: { ja: '切り替え中...', en: 'Opening…' },
  },
  'library.openFailed': {
    label: {
      ja: '書庫を開けませんでした。フォルダが移動・削除された可能性があります。',
      en: 'Could not open the library. The folder may have been moved or removed.',
    },
  },
  'library.registering': {
    label: { ja: '登録中...', en: 'Registering…' },
  },
  'library.registerLimitReached': {
    label: {
      ja: '登録できる書庫は最大 10 件までです。先に不要な書庫を整理してください。',
      en: 'You can register up to 10 libraries. Remove an existing one first.',
    },
  },
  'library.registerFailed': {
    label: {
      ja: 'フォルダを書庫として登録できませんでした。',
      en: 'Could not register the folder as a library.',
    },
  },
  'library.renameSave': {
    label: { ja: '保存', en: 'Save' },
  },
  'library.renameCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'library.renameInputLabel': {
    label: { ja: '書庫名', en: 'Library name' },
  },
  'library.renameFailed': {
    label: {
      ja: '書庫名を変更できませんでした。',
      en: 'Could not rename the library.',
    },
  },
  'library.renameInvalidName': {
    label: {
      ja: '書庫名を入力してください（80 文字以内）。',
      en: 'Enter a library name (up to 80 characters).',
    },
  },
  'library.unregisterConfirm': {
    label: {
      ja: 'この書庫を登録から外しますか？フォルダやファイルは削除しません。',
      en: 'Remove this library from the registry?',
    },
    helper: {
      ja: '登録から外すだけです。フォルダ、Markdown、作品データは削除されません。',
      en: 'This only removes the library from Nyoze. Folders and files on disk are not deleted.',
    },
  },
  'library.unregisterConfirmAction': {
    label: { ja: '解除する', en: 'Unregister' },
  },
  'library.unregisterCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'library.unregistering': {
    label: { ja: '解除中...', en: 'Unregistering…' },
  },
  'library.unregisterLastLibrary': {
    label: {
      ja: '最後の 1 件の書庫は登録解除できません。',
      en: 'You cannot unregister the last remaining library.',
    },
  },
  'library.unregisterFailed': {
    label: {
      ja: '書庫を登録解除できませんでした。',
      en: 'Could not unregister the library.',
    },
  },
  'library.revealing': {
    label: { ja: '表示中...', en: 'Revealing…' },
  },
  'library.revealNotFound': {
    label: {
      ja: '書庫フォルダが見つかりません。移動または削除された可能性があります。',
      en: 'The library folder could not be found. It may have been moved or removed.',
    },
  },
  'library.revealFailed': {
    label: {
      ja: 'ファイル管理アプリで書庫フォルダを開けませんでした。',
      en: 'Could not open the library folder in the file manager.',
    },
  },
  'library.createNameLabel': {
    label: { ja: '書庫名', en: 'Library name' },
    helper: {
      ja: 'この名前で新しい書庫フォルダを作成します。管理画面の書庫名は後から変更できますが、フォルダ名は変更しません。',
      en: 'A new library folder will be created with this name. You can rename the library in this screen later, but the folder name on disk will not change.',
    },
  },
  'library.createPickParent': {
    label: { ja: '親フォルダを選択', en: 'Choose parent folder' },
  },
  'library.createPickingParent': {
    label: { ja: '選択中...', en: 'Choosing…' },
  },
  'library.createParentBeforePick': {
    label: {
      ja: '新しい書庫フォルダを作る場所を選びます。',
      en: 'Choose where to create the new library folder.',
    },
  },
  'library.createParentReady': {
    label: {
      ja: '選択した場所の中に、新しい書庫フォルダを作成します。',
      en: 'The new library folder will be created inside the selected location.',
    },
  },
  'library.createParentMissing': {
    label: {
      ja: '先に親フォルダを選択してください。',
      en: 'Choose a parent folder first.',
    },
  },
  'library.createSubmit': {
    label: { ja: '作成する', en: 'Create' },
  },
  'library.createCancel': {
    label: { ja: 'キャンセル', en: 'Cancel' },
  },
  'library.creating': {
    label: { ja: '作成中...', en: 'Creating…' },
  },
  'library.createInvalidName': {
    label: {
      ja: '書庫名を入力してください（80 文字以内。/ \\ は使えません）。',
      en: 'Enter a library name (up to 80 characters; no / or \\).',
    },
  },
  'library.createAlreadyExists': {
    label: {
      ja: '同じ名前のフォルダが既にあります。別名にするか、「既存フォルダを書庫として登録」を使ってください。',
      en: 'A folder with that name already exists. Choose another name or use Register existing folder.',
    },
  },
  'library.createFailed': {
    label: {
      ja: '書庫フォルダを作成できませんでした。',
      en: 'Could not create the library folder.',
    },
  },
} as const satisfies Record<string, UiTextEntry>

export type UiTextKey = keyof typeof UI_TEXT_REGISTRY
