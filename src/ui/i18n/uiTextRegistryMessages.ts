import type { UiTextEntry } from './uiTextRegistry'

/**
 * SMALL-FIXES3: 検索の欄・小さな対話・知らせ・エラーの文言（`UI_TEXT_REGISTRY` へ展開する）。
 *
 * - 題・ボタン・欄の名前は label で、説明・知らせ・エラーの文は `helper` で引く（混在の表示では、説明の文は日本語）。
 *   どちらも `label` に両方の言語を書く（`helper` が無ければ `label` へ落ちる。`getUiText`）。
 * - `{名前}` は `fillUiText` で入れる。
 */
export const UI_TEXT_MESSAGES = {
  // ─── 検索の欄 ───
  'search.noResults': { label: { ja: '0 件', en: 'No results' } },
  'search.count': { label: { ja: '{current} / {total} 件', en: '{current} / {total}' } },
  'search.replaceUnavailable': { label: { ja: '置換はこのドキュメントでは使用できません', en: 'Replace is not available in this document' } },
  'search.closeReplace': { label: { ja: '置換を閉じる', en: 'Hide Replace' } },
  'search.openReplace': { label: { ja: '置換を開く', en: 'Show Replace' } },
  'search.placeholder': { label: { ja: '検索…', en: 'Search…' } },
  'search.caseSensitive': { label: { ja: '大文字小文字を区別', en: 'Match Case' } },
  'search.run': { label: { ja: '検索 (Enter)', en: 'Search (Enter)' } },
  'search.previous': { label: { ja: '前の一致 (Shift+Enter)', en: 'Previous Match (Shift+Enter)' } },
  'search.next': { label: { ja: '次の一致 (Enter)', en: 'Next Match (Enter)' } },
  'search.close': { label: { ja: '閉じる (Escape)', en: 'Close (Escape)' } },
  'search.replacePlaceholder': { label: { ja: '置換…', en: 'Replace…' } },
  'search.replace': { label: { ja: '置換', en: 'Replace' } },
  'search.replaceAll': { label: { ja: 'すべて置換', en: 'Replace All' } },

  // ─── ルビ・傍点・画像の入力 ───
  'prompt.imageTitle': { label: { ja: '画像挿入', en: 'Insert Image' } },
  'prompt.imageSrc': { label: { ja: 'パス (src)', en: 'Path (src)' } },
  'prompt.imageAlt': { label: { ja: '代替テキスト (alt)', en: 'Alternative Text (alt)' } },
  'prompt.imageAltPlaceholder': { label: { ja: '画像の説明', en: 'Describe the image' } },
  'prompt.imageCaption': { label: { ja: 'タイトル (任意)', en: 'Title (optional)' } },
  'prompt.imageCaptionPlaceholder': { label: { ja: 'ツールチップ', en: 'Tooltip' } },
  'prompt.ruby': { label: { ja: 'ルビ', en: 'Ruby' } },
  'prompt.bouten': { label: { ja: '傍点', en: 'Emphasis Marks' } },
  'prompt.rubyPlaceholder': { label: { ja: 'ルビを入力', en: 'Enter ruby text' } },
  'prompt.customBoutenPlaceholder': { label: { ja: '任意の傍点文字を1文字入力', en: 'One character' } },
  'prompt.addBouten': { label: { ja: '追加', en: 'Add' } },
  'prompt.removeBouten': { label: { ja: '選択を削除', en: 'Remove Selected' } },
  'prompt.boutenNote': { label: { ja: '候補はローカル保存されます', en: 'Your marks are saved on this computer' } },

  // ─── 保存の失敗・外での変更・未保存の確認 ───
  'saveFailure.title': { label: { ja: '保存に失敗しました', en: 'Could Not Save' } },
  'saveFailure.saveAs': { label: { ja: '名前を付けて保存', en: 'Save As' } },
  'saveFailure.retry': { label: { ja: '再試行', en: 'Try Again' } },
  'saveFailure.canceled': { label: { ja: '保存がキャンセルされました。', en: 'The save was canceled.' } },
  'saveError.diskFull': { label: { ja: 'ディスクの空き容量が不足しています。', en: 'There is not enough free disk space.' } },
  'saveError.permission': { label: { ja: 'ファイルに書き込む権限がありません。', en: 'You do not have permission to write to this file.' } },
  'saveError.parentMissing': { label: { ja: '保存先のフォルダが見つかりません。', en: 'The destination folder could not be found.' } },
  'saveError.writeFailed': { label: { ja: 'ファイルの保存に失敗しました。', en: 'The file could not be saved.' } },
  'saveError.invalidTarget': { label: { ja: '保存先の情報が不正です。', en: 'The save destination is not valid.' } },
  'saveError.invalidOptions': { label: { ja: '保存オプションが不正です。', en: 'The save options are not valid.' } },
  'saveError.outsideWorkspace': { label: { ja: 'ワークスペース外への保存は許可されていません。', en: 'Saving outside the workspace is not allowed.' } },
  'saveError.invalidRequest': { label: { ja: '保存情報が不正です。', en: 'The save request is not valid.' } },
  'saveError.invalidContent': { label: { ja: '保存する内容が不正です。', en: 'The content to save is not valid.' } },
  'saveError.invalidDefaultPath': { label: { ja: '保存先の既定パスが不正です。', en: 'The suggested save path is not valid.' } },
  'saveError.documentSwitched': {
    label: {
      ja: '保存する文書が切り替わったため、保存を中断しました。',
      en: 'Saving stopped because the document to save has changed.',
    },
  },
  'saveError.checkDocument': {
    label: {
      ja: '保存する文書を確認して、もう一度保存してください。',
      en: 'Check which document you want to save, then save again.',
    },
  },
  'editConflict.title': { label: { ja: '外部変更の検出', en: 'File Changed Outside Nyoze' } },
  'editConflict.deleted': {
    label: {
      ja: 'ファイルが外部で削除または移動されています。保存を続行しますか？',
      en: 'The file was deleted or moved outside Nyoze. Do you want to continue saving?',
    },
  },
  'editConflict.modified': {
    label: {
      ja: 'ファイルが外部で変更されています。上書きすると外部の変更が失われます。',
      en: 'The file was changed outside Nyoze. Overwriting it will lose those changes.',
    },
  },
  'editConflict.saveAs': { label: { ja: '別名で保存', en: 'Save As' } },
  'editConflict.overwrite': { label: { ja: '上書き保存', en: 'Overwrite' } },
  'unsavedChanges.title': { label: { ja: '未保存の変更があります', en: 'Unsaved Changes' } },
  'unsavedChanges.message': {
    label: {
      ja: '保存していない内容があります。続行する前にどうしますか？',
      en: 'You have unsaved changes. What do you want to do before continuing?',
    },
  },
  'unsavedChanges.save': { label: { ja: '保存して続行', en: 'Save and Continue' } },
  'unsavedChanges.discard': { label: { ja: '破棄して続行', en: 'Discard and Continue' } },
  'backupWarning.message': {
    label: {
      ja: '保存は完了しましたが、バックアップ作成に失敗しました: {message}',
      en: 'The file was saved, but a backup could not be made: {message}',
    },
  },
  'notice.dismiss': { label: { ja: '通知を閉じる', en: 'Dismiss' } },

  // ─── 閉じる・終了する時の確認（main の画面）───
  'dirtyClose.title': { label: { ja: '未保存の変更があります', en: 'Unsaved Changes' } },
  'dirtyClose.quitMessage': { label: { ja: '未保存の変更があります。終了しますか？', en: 'You have unsaved changes. Do you want to quit?' } },
  'dirtyClose.closeMessage': {
    label: { ja: '未保存の変更があります。ウインドウを閉じますか？', en: 'You have unsaved changes. Do you want to close the window?' },
  },
  'dirtyClose.detail': { label: { ja: '保存していない内容は失われます。', en: 'Content you have not saved will be lost.' } },
  'dirtyClose.saveAndQuit': { label: { ja: '保存して終了', en: 'Save and Quit' } },
  'dirtyClose.discardAndQuit': { label: { ja: '破棄して終了', en: 'Discard and Quit' } },
  'dirtyClose.saveAndClose': { label: { ja: '保存して閉じる', en: 'Save and Close' } },
  'dirtyClose.discardAndClose': { label: { ja: '破棄して閉じる', en: 'Discard and Close' } },

  // ─── ファイルを開く・バックアップ・書庫（main の画面と、renderer へ返すエラー）───
  'documentRead.tooLarge': { label: { ja: 'ファイルが大きすぎるため開けません。', en: 'The file is too large to open.' } },
  'documentRead.decodeFailed': { label: { ja: 'このファイルは UTF-8 として読み込めません。', en: 'This file could not be read as UTF-8.' } },
  'documentRead.notFile': { label: { ja: '通常ファイルのみ開けます。', en: 'Only regular files can be opened.' } },
  'documentRead.invalidRequest': { label: { ja: '開くファイルの情報が不正です。', en: 'The file to open is not valid.' } },
  'documentRead.failed': { label: { ja: 'ファイルを開けませんでした。', en: 'The file could not be opened.' } },
  'documentRead.outsideWorkspace': { label: { ja: 'ワークスペース外のファイルは開けません。', en: 'Files outside the workspace cannot be opened.' } },
  'backupFolder.noneTitle': { label: { ja: 'バックアップなし', en: 'No Backups' } },
  'backupFolder.noneMessage': { label: { ja: 'このファイルのバックアップはまだありません。', en: 'This file has no backups yet.' } },
  'backupFolder.noneDetail': {
    label: {
      ja: 'このファイルへの上書き保存が行われると、バックアップが自動作成されます。',
      en: 'A backup is made automatically when you save over this file.',
    },
  },
  'library.pickCreateParentTitle': { label: { ja: '書庫を作成する親フォルダを選択', en: 'Choose the folder to create the library in' } },

  // ─── 書き出し（main が返すエラー）───
  'exportError.invalidRequest': { label: { ja: '書き出し情報が不正です。', en: 'The export request is not valid.' } },
  'exportError.invalidBookRequest': { label: { ja: 'Book 書き出し情報が不正です。', en: 'The Book export request is not valid.' } },
  'exportError.invalidSourcePath': { label: { ja: '書き出し元のファイルパスが不正です。', en: 'The path of the file to export is not valid.' } },
  'exportError.invalidViewerRequest': { label: { ja: 'Book Page Viewer の入力が不正です。', en: 'The Book Page Viewer request is not valid.' } },
  'exportError.invalidViewerSnapshot': { label: { ja: 'Book Page Viewer の snapshot が不正です。', en: 'The Book Page Viewer snapshot is not valid.' } },
  'exportError.invalidViewerSourcePath': { label: { ja: '表示元のファイルパスが不正です。', en: 'The path of the file to show is not valid.' } },
  'exportError.saveDocumentFirst': {
    label: {
      ja: '画像を含む文書を書き出すには、先に文書を保存してください。',
      en: 'Save the document before exporting it with images.',
    },
  },
  'exportError.webBookImagesFailed': {
    label: {
      ja: '一部の画像を埋め込めなかったため、Web Book の書き出しを中止しました。',
      en: 'The Web Book export stopped because some images could not be embedded.',
    },
  },
  'exportError.webBookHtmlTooLarge': {
    label: {
      ja: '画像を埋め込んだ結果、単一 HTML のサイズが上限（100 MiB）を超えました。Web 公開用パッケージを選んでください。',
      en: 'With the images embedded, the single HTML file is over the limit (100 MiB). Choose the web package instead.',
    },
  },
  'exportError.webBookCapacityConfirm': {
    label: { ja: '書き出し前に容量の確認が必要です。', en: 'Please confirm the size before exporting.' },
  },
  'exportError.webBookPackageFailed': {
    label: { ja: 'Web 公開用パッケージを書き出せませんでした。', en: 'The web package could not be exported.' },
  },
  'exportError.packageTargetNotEmpty': {
    label: {
      ja: '選択したフォルダには既存のファイルがあるため、Web 公開用パッケージを書き出せません。空のフォルダを選択してください。',
      en: 'The web package could not be exported because the chosen folder already has files in it. Choose an empty folder.',
    },
  },
  'exportError.packageTargetSymlink': {
    label: {
      ja: 'シンボリックリンクのフォルダには、Web 公開用パッケージを書き出せません。',
      en: 'The web package cannot be exported to a folder that is a symbolic link.',
    },
  },
  'exportError.packageTargetInvalid': {
    label: {
      ja: '選択したフォルダは、Web 公開用パッケージの出力先として使用できません。',
      en: 'The chosen folder cannot be used for the web package.',
    },
  },
  'exportError.packageWriteFailed': {
    label: { ja: 'Web 公開用パッケージの書き込みに失敗しました。', en: 'The web package could not be written.' },
  },
  // 書き出したファイルを開く（`ExportedFileButtons.tsx`）。
  'export.openFile': { label: { ja: '開く', en: 'Open' } },
  'export.revealFile': { label: { ja: 'フォルダで表示', en: 'Show in Folder' } },
  'export.openFileMissing': { label: { ja: '出力したファイルが見つかりません。', en: 'The exported file could not be found.' } },
  'export.openFileFailed': { label: { ja: 'ファイルを開けませんでした。', en: 'The file could not be opened.' } },

  // 書き出しの変換の知らせ（`conversionWarningText.ts`）。
  'exportWarning.name.bold': { label: { ja: '太字', en: 'bold' } },
  'exportWarning.name.italic': { label: { ja: '斜体', en: 'italic' } },
  'exportWarning.name.strike': { label: { ja: '打ち消し線', en: 'strikethrough' } },
  'exportWarning.name.highlight': { label: { ja: 'ハイライト', en: 'highlight' } },
  'exportWarning.name.underline': { label: { ja: '下線', en: 'underline' } },
  'exportWarning.name.code': { label: { ja: 'インラインコード', en: 'inline code' } },
  'exportWarning.name.link': { label: { ja: 'リンク', en: 'link' } },
  'exportWarning.name.paragraph': { label: { ja: '段落', en: 'paragraph' } },
  'exportWarning.name.heading': { label: { ja: '見出し', en: 'heading' } },
  'exportWarning.name.blockquote': { label: { ja: '引用', en: 'blockquote' } },
  'exportWarning.name.bulletList': { label: { ja: '箇条書き', en: 'bullet list' } },
  'exportWarning.name.orderedList': { label: { ja: '番号付きリスト', en: 'ordered list' } },
  'exportWarning.name.listItem': { label: { ja: 'リストの項目', en: 'list item' } },
  'exportWarning.name.codeBlock': { label: { ja: 'コードブロック', en: 'code block' } },
  'exportWarning.name.horizontalRule': { label: { ja: '区切り線', en: 'divider' } },
  'exportWarning.name.hardBreak': { label: { ja: '改行', en: 'line break' } },
  'exportWarning.name.image': { label: { ja: '画像', en: 'image' } },
  'exportWarning.name.noteAnchor': { label: { ja: '付箋', en: 'sticky note' } },
  'exportWarning.name.ruby': { label: { ja: 'ルビ', en: 'ruby' } },
  'exportWarning.name.tcy': { label: { ja: '縦中横', en: 'tate-chu-yoko' } },
  'exportWarning.name.pageBreak': { label: { ja: '改ページ', en: 'page break' } },
  'exportWarning.name.blankPage': { label: { ja: '空白ページ', en: 'blank page' } },
  'exportWarning.markStripped': { label: { ja: 'この形式では使えない装飾「{value}」を外しました。文字は残しています。', en: 'The formatting "{value}" is not supported in this format and was removed. The text was kept.' } },
  'exportWarning.nodeTextOnly': { label: { ja: 'この形式では使えない要素「{value}」を、文字だけで出力しました。', en: 'The element "{value}" is not supported in this format, so only its text was exported.' } },
  'exportWarning.nodeOmitted': { label: { ja: 'この形式では使えない要素「{value}」を省きました。', en: 'The element "{value}" is not supported in this format and was left out.' } },
  'exportWarning.directiveTextOnly': { label: { ja: 'この形式では使えないブロックの指定「{value}」を外し、中の文だけを出力しました。', en: 'The block setting "{value}" is not supported in this format, so only the text inside it was exported.' } },
  'exportWarning.styleTextOnly': { label: { ja: 'ブロックの書式「{value}」を外し、中の文だけを出力しました。', en: 'The block style "{value}" was removed and only the text inside it was exported.' } },
  'exportWarning.htmlTagsRemoved': { label: { ja: '文の中の HTML のタグを外しました。タグで挟んだ文字は残しています。', en: 'HTML tags in the text were removed. The text between them was kept.' } },
  'exportWarning.htmlBlockOmitted': { label: { ja: 'HTML のブロックを、中の文字も含めて省きました。', en: 'An HTML block was left out, including the text inside it.' } },
  'exportWarning.htmlEscaped': { label: { ja: '本文の中の HTML は、働かないように、書いたままの文字として出力しました。', en: 'HTML in the text was exported as plain characters so that it does not run.' } },
  'exportWarning.headingEmpty': { label: { ja: '文字の無い見出しがあり、見出しの注記を付けられませんでした。', en: 'A heading has no text, so no heading annotation was added.' } },
  'exportWarning.taskListPlain': { label: { ja: 'チェックリストを、ふつうの箇条書きにして出力しました。', en: 'A task list was exported as a plain bulleted list.' } },
  'exportWarning.rubyAozoraStyle': { label: { ja: 'ルビの親文字か読みに「{」「}」「|」があるため、青空文庫の書き方で出力しました。', en: 'The ruby text contains a brace or a vertical bar, so it was exported in the Aozora Bunko style.' } },
  'exportWarning.tableAlignDropped': { label: { ja: '表の形の段落の位置の指定（中央・右など）を外して出力しました。', en: 'The alignment of a table-like paragraph was removed.' } },
  'exportWarning.blankPageAozora': { label: { ja: '白紙のページ（{value} ページ）を、改ページの注記を続けて置くことで近似しました。電子書籍に変換した時の見え方は確かめていません。', en: 'Blank pages ({value}) were approximated with repeated page break annotations. How it looks after conversion to an e-book has not been checked.' } },
  'exportWarning.blankPageDiv': { label: { ja: '白紙のページ（{value} ページ）を、改ページを付けた空の枠で近似しました。電子書籍の読み手での見え方は確かめていません。', en: 'Blank pages ({value}) were approximated with empty blocks that have page breaks. How it looks in e-book readers has not been checked.' } },
  'exportWarning.linkUnsafe': { label: { ja: '安全でないリンクを外し、文字だけを出力しました。', en: 'An unsafe link was removed and only its text was exported.' } },
  'exportWarning.imageNoSource': { label: { ja: '場所の指定が無い画像を省きました。', en: 'An image with no source was left out.' } },
  'exportWarning.imageUnsafe': { label: { ja: '安全でない場所を指す画像を省きました。', en: 'An image with an unsafe source was left out.' } },
  'exportWarning.imageAbsolutePath': { label: { ja: '絶対パスで指定した画像を省きました（パソコンの中のフォルダの名前が、出力したファイルに残らないようにするため）。', en: 'An image with an absolute path was left out so that folder names on this computer are not included in the file.' } },
  'exportWarning.alignCenter': {
    label: {
      ja: 'align-center は青空文庫の「ページの左右中央」注記（ページ単位配置）とは意味が異なるため、５字下げとして近似出力',
      en: 'align-center was exported as a 5-character indent, because the Aozora "center of page" annotation places a whole page',
    },
  },
  'exportWarning.alignEnd': {
    label: {
      ja: 'align-end は青空文庫の地付き注記として近似出力',
      en: 'align-end was approximated with the Aozora "align to end" annotation',
    },
  },
  'webBookAsset.redacted': { label: { ja: '(参照元は伏せています)', en: '(source hidden)' } },
  'webBookAsset.unknownOrigin': { label: { ja: '画像の参照元文書を特定できませんでした。', en: 'The document that refers to the image could not be found.' } },
  'webBookAsset.invalidReference': { label: { ja: '画像の参照が不正です。', en: 'The image reference is not valid.' } },
  'webBookAsset.unsupportedScheme': {
    label: { ja: 'リモート URL や特殊な scheme の画像は埋め込めません。', en: 'Images from remote URLs or special schemes cannot be embedded.' },
  },
  'webBookAsset.notFound': { label: { ja: '画像ファイルが見つかりませんでした。', en: 'The image file could not be found.' } },
  'webBookAsset.outsideBoundary': { label: { ja: '許可された範囲外の画像は埋め込めません。', en: 'Images outside the allowed folders cannot be embedded.' } },
  'webBookAsset.readFailed': { label: { ja: '画像ファイルを読み込めませんでした。', en: 'The image file could not be read.' } },
  'webBookAsset.changed': {
    label: { ja: '画像ファイルの検証中に内容が変化したため中止しました。', en: 'The image file changed while it was being checked, so the export stopped.' },
  },
  'webBookAsset.notRegularFile': { label: { ja: '通常のファイルではない参照は埋め込めません。', en: 'Only regular files can be embedded.' } },
  'webBookAsset.tooLarge': { label: { ja: '画像のファイルサイズが上限（25MB）を超えています。', en: 'The image file is over the size limit (25 MB).' } },
  'webBookAsset.unsupportedFormat': {
    label: {
      ja: '対応していない画像形式です（PNG / JPEG / WebP / GIF のみ埋め込めます）。',
      en: 'This image format is not supported (only PNG, JPEG, WebP and GIF can be embedded).',
    },
  },
  'webBookAsset.unreadableHeader': {
    label: {
      ja: '画像ヘッダを解析できませんでした（PNG / JPEG / WebP / GIF のみ埋め込めます）。',
      en: 'The image header could not be read (only PNG, JPEG, WebP and GIF can be embedded).',
    },
  },
  'webBookAsset.tooManyPixels': { label: { ja: '画像の画素数が上限（1億画素）を超えています。', en: 'The image is over the pixel limit (100 million pixels).' } },

  // ─── タブ・知らせ ───
  'tabs.close': { label: { ja: 'タブを閉じる', en: 'Close Tab' } },
  'tabs.new': { label: { ja: '新しいタブ', en: 'New Tab' } },
  'tabs.limitReached': { label: { ja: 'タブ数の上限に達しています', en: 'The maximum number of tabs is open' } },
  'tabs.limitNotice': {
    label: {
      ja: 'タブ数の上限（{max}）に達しています。不要なタブを閉じてください。',
      en: 'You have reached the maximum number of tabs ({max}). Close a tab you do not need.',
    },
  },
  'sourceMode.applyFailedSaveStopped': {
    label: { ja: 'Markdown適用に失敗しました。保存を中断します。', en: 'The Markdown could not be applied. Saving has stopped.' },
  },
  'sourceMode.applyFailed': {
    label: { ja: 'Markdown適用に失敗しました。入力内容を確認してください。', en: 'The Markdown could not be applied. Check what you entered.' },
  },
  'paragraphPlain.closeBlocked': {
    label: {
      ja: '段落プレーン編集に未確定の文字があります。もう一度閉じて保存または破棄を選んでください。',
      en: 'Paragraph Plain has text that is not applied yet. Close again, then choose to save or discard it.',
    },
  },
  'editorHint.shiftEnterDisabled': {
    label: {
      ja: '現在の文書タイプでは通常段落の Shift+Enter は無効です',
      en: 'Shift+Enter is off in normal paragraphs for this document type',
    },
  },
  'externalPage.bugReportFailed': { label: { ja: '不具合報告ページを開けませんでした。', en: 'The bug report page could not be opened.' } },
  'externalPage.manualFailed': {
    label: {
      ja: 'MANUAL を開けませんでした。\nブラウザ連携を確認してください。',
      en: 'The manual could not be opened.\nCheck your default browser.',
    },
  },
  'externalPage.feedbackFailed': { label: { ja: 'フィードバックページを開けませんでした。', en: 'The feedback page could not be opened.' } },
  'externalPage.repositoryMissing': { label: { ja: 'リポジトリURLはまだ設定されていません。', en: 'The repository URL is not set yet.' } },
  'externalPage.repositoryFailed': { label: { ja: 'リポジトリページを開けませんでした。', en: 'The repository page could not be opened.' } },
  'plainMode.formattingInSource': { label: { ja: 'Source Mode 中は書式操作できません', en: 'Formatting is not available in Source Mode' } },
  'plainMode.formattingInParagraph': { label: { ja: 'Paragraph Plain 中は書式操作できません', en: 'Formatting is not available in Paragraph Plain' } },
  'plainMode.contextMenuInSource': {
    label: { ja: 'Source Mode 中は editor context menu は使えません', en: 'The editor context menu is not available in Source Mode' },
  },
  'plainMode.contextMenuInParagraph': {
    label: { ja: 'Paragraph Plain 中は editor context menu は使えません', en: 'The editor context menu is not available in Paragraph Plain' },
  },
  'plainMode.shortcutInSource': {
    label: { ja: 'Source Mode 中は editor command shortcut は使えません', en: 'Editor command shortcuts are not available in Source Mode' },
  },
  'plainMode.shortcutInParagraph': {
    label: { ja: 'Paragraph Plain 中は editor command shortcut は使えません', en: 'Editor command shortcuts are not available in Paragraph Plain' },
  },
  'projectPanel.readError': { label: { ja: '作品情報を読み込めませんでした。', en: 'The project information could not be read.' } },

  // ─── 文書タイプの変更の確認・知らせ ───
  'documentTypeChange.titleArticle': { label: { ja: '記事・文書 に変更しますか？', en: 'Change to Article / Document?' } },
  'documentTypeChange.titleNovel': { label: { ja: '小説・本文 に変更しますか？', en: 'Change to Fiction?' } },
  'documentTypeChange.titleUnset': { label: { ja: '未設定に変更しますか？', en: 'Change to Unset?' } },
  'documentTypeChange.apply': { label: { ja: '変更して適用', en: 'Change and Apply' } },
  'documentTypeChange.noteArticle': {
    label: {
      ja: '記事・文書 に変更すると、段落の扱いが変わり、『空行区切り』で、一つの段落になります。Paragraph Plain の編集範囲と保存後の見た目が変わる可能性があります。変換は Undo で元に戻せます。',
      en: 'With Article / Document, paragraphs are separated by blank lines. The range that Paragraph Plain edits and how the saved file looks may change. You can undo the conversion.',
    },
  },
  'documentTypeChange.noteUnset': {
    label: {
      ja: '未設定に変更すると、このタブの既定により段落のまとまり方が変わる場合があります。Paragraph Plain の編集範囲と保存後の見た目が変わる可能性があります。変換は Undo で元に戻せます。',
      en: 'With Unset, this tab’s default decides how lines are grouped into paragraphs. The range that Paragraph Plain edits and how the saved file looks may change. You can undo the conversion.',
    },
  },
  'documentTypeChange.noteOther': {
    label: {
      ja: 'この変更により、段落のまとまり方が変わる場合があります。Paragraph Plain の編集範囲と保存後の見た目が変わる可能性があります。変換は Undo で元に戻せます。',
      en: 'This may change how lines are grouped into paragraphs. The range that Paragraph Plain edits and how the saved file looks may change. You can undo the conversion.',
    },
  },
  'documentTypeNotice.subjectArticle': { label: { ja: '記事・文書 向けの改行解釈', en: 'Line breaks for Article / Document' } },
  'documentTypeNotice.subjectNovel': { label: { ja: '小説・本文 向けの改行解釈', en: 'Line breaks for Fiction' } },
  'documentTypeNotice.subjectUnset': { label: { ja: '未設定文書の現在タブ既定の改行解釈', en: 'This tab’s default line breaks' } },
  'documentTypeNotice.changed': {
    label: {
      ja: '{subject}を適用しました。段落のまとまり方や Paragraph Plain の編集範囲が変わる場合があります。',
      en: '{subject}: applied. How lines are grouped into paragraphs and the range that Paragraph Plain edits may change.',
    },
  },
  'documentTypeNotice.dirty': {
    label: { ja: '{subject}を確認しました。未保存の変更があります。', en: '{subject}: already in use. There are unsaved changes.' },
  },
  'documentTypeNotice.same': { label: { ja: '{subject}を確認しました。', en: '{subject}: already in use.' } },

  // ─── 付箋の追加の対話 ───
  'noteDialog.title': { label: { ja: '付箋', en: 'Sticky Note' } },
  'noteDialog.addTitle': { label: { ja: '付箋を追加', en: 'Add Sticky Note' } },
  'noteDialog.titlePlaceholder': { label: { ja: 'タイトル（任意）', en: 'Title (optional)' } },
  'noteDialog.titleLabel': { label: { ja: '付箋タイトル', en: 'Note title' } },
  'noteDialog.bodyPlaceholder': { label: { ja: 'メモの詳細', en: 'Note details' } },
  'noteDialog.bodyLabel': { label: { ja: '付箋メモ', en: 'Note text' } },
  'noteDialog.untitled': { label: { ja: '（無題）', en: '(Untitled)' } },

  // ─── 付箋の知らせ・エラー ───
  'noteMessage.firstNotice': {
    label: {
      ja: '付箋を作成すると、位置を保持するための非表示コメントが Markdown本文に追加されます。\nこのコメントは通常の表示や書籍出力には含まれません。\nObsidianなどの外部エディタで編集する場合は、コメントを削除しないようご注意ください。',
      en: 'When you add a note, a hidden comment is added to the Markdown text to keep its position.\nThe comment does not appear in the normal view or in exported books.\nIf you edit the file in another editor such as Obsidian, take care not to delete the comment.',
    },
  },
  'noteMessage.notInProject': {
    label: {
      ja: 'このファイルは作品に属していません。\n付箋を使用するには、原稿を含むフォルダを作品として設定してください。',
      en: 'This file does not belong to a project.\nTo use sticky notes, set up the folder that contains the manuscript as a project.',
    },
  },
  'noteMessage.unsavedFile': { label: { ja: '付箋を追加するには、先にファイルを保存してください。', en: 'Save the file before adding a note.' } },
  'noteMessage.storeReadError': {
    label: {
      ja: '付箋データ (notes.json) を読み込めませんでした。\nファイルが壊れている可能性があります。付箋データは変更していません。',
      en: 'The note data (notes.json) could not be read.\nThe file may be damaged. The note data was not changed.',
    },
  },
  'noteMessage.addWriteError': {
    label: {
      ja: '付箋データ (notes.json) を保存できなかったため、付箋を追加しませんでした。\n本文は変更されていません。',
      en: 'The note was not added because the note data (notes.json) could not be saved.\nThe text was not changed.',
    },
  },
  'noteMessage.insertError': { label: { ja: '本文へ付箋マーカーを挿入できませんでした。', en: 'The note marker could not be added to the text.' } },
  'noteMessage.empty': { label: { ja: 'タイトルまたはメモを入力してください。', en: 'Enter a title or some text.' } },
  'noteMessage.unavailable': { label: { ja: 'この環境では付箋機能を利用できません。', en: 'Sticky notes are not available here.' } },
  'noteMessage.writeError': {
    label: {
      ja: '付箋データ (notes.json) を保存できませんでした。付箋データは変更していません。',
      en: 'The note data (notes.json) could not be saved. The note data was not changed.',
    },
  },
  'noteMessage.tagWriteError': {
    label: {
      ja: '付箋データ (notes.json) を保存できませんでした。付箋タグは変更していません。',
      en: 'The note data (notes.json) could not be saved. The note tags were not changed.',
    },
  },
  'noteMessage.deleteNotFound': { label: { ja: '削除対象の付箋が見つかりません。', en: 'The note to delete could not be found.' } },
  'noteMessage.editNotFound': { label: { ja: '編集対象の付箋が見つかりません。', en: 'The note to edit could not be found.' } },
  'noteMessage.statusNotFound': { label: { ja: '対象の付箋が見つかりません。', en: 'The note could not be found.' } },
  'noteMessage.orphanHasMarker': {
    label: {
      ja: '本文中にマーカーがある付箋は、この操作では削除できません。',
      en: 'A note that has a marker in the text cannot be deleted this way.',
    },
  },
  'noteMessage.markerRemoveError': { label: { ja: '本文の付箋マーカーを削除できませんでした。', en: 'The note marker in the text could not be deleted.' } },
  'noteMessage.discardError': {
    label: {
      ja: '付箋データ (notes.json) を更新できなかったため、変更を破棄できませんでした。\n本文と付箋データは変更していません。',
      en: 'The changes could not be discarded because the note data (notes.json) could not be updated.\nThe text and the note data were not changed.',
    },
  },
  'noteMessage.discardMultiProject': {
    label: {
      ja: '複数の作品にまたがる未保存の付箋があるため、まとめて破棄できません。\n付箋データは変更していません。保存するか、作品ごとにタブを閉じてください。',
      en: 'The changes cannot be discarded together because there are unsaved notes in more than one project.\nThe note data was not changed. Save them, or close the tabs one project at a time.',
    },
  },
  // 追跡 record は、付箋を足した時点の絶対 path / project root を持つ。「名前を付けて保存」は保存先を変えるため、新しい本文には
  // anchor があるのに追跡は旧 path のまま残り、後の破棄の cleanup が旧 project の付箋を消して、印だけが残り得る。付箋を安全に
  // 移す処理は無いので、明示的に止める。
  'noteMessage.saveAsBlocked': {
    label: {
      ja: '未保存の付箋があるため、この文書は「名前を付けて保存」できません。\nいったん上書き保存して付箋を確定してから、改めて保存し直してください。',
      en: 'Save As is not available because this document has unsaved notes.\nSave the document first to keep the notes, then use Save As.',
    },
  },
  'noteMessage.reconcileError': {
    label: {
      ja: '付箋データ (notes.json) を更新できませんでした。\n本文は保存しました。付箋の追加・削除は、次の保存で改めて確定します。',
      en: 'The note data (notes.json) could not be updated.\nThe text was saved. Added and deleted notes will be recorded at the next save.',
    },
  },
  'noteMessage.relocationError': {
    label: {
      ja: '付箋データの移動追従に失敗しました。手動で確認してください。',
      en: 'The note data could not follow the moved file. Please check it yourself.',
    },
  },
  'noteMessage.listReadError': { label: { ja: '付箋データを読み込めませんでした。', en: 'The note data could not be read.' } },
  'noteTagError.duplicate': { label: { ja: '同じ名前のタグが既にあります: {name}', en: 'A tag with this name already exists: {name}' } },
  'noteTagError.empty': { label: { ja: 'タグ名を入力してください。', en: 'Enter a tag name.' } },
  'noteTagError.tooLong': { label: { ja: 'タグ名は {max} 文字以内にしてください。', en: 'Tag names can be up to {max} characters.' } },
  'noteTagError.tooMany': { label: { ja: 'タグは最大6件まで登録できます。', en: 'You can register up to 6 tags.' } },
  'noteTagError.notFound': { label: { ja: 'タグが見つかりませんでした。', en: 'The tag could not be found.' } },
  'noteTagError.inUse': { label: { ja: '付箋で使用中のタグは空にできません。', en: 'A tag that is used by a note cannot be cleared.' } },
  'noteTagError.invalidSlots': { label: { ja: 'タグスロットの数が不正です。', en: 'The number of tag slots is not valid.' } },
  'noteTagError.saveFailed': { label: { ja: 'タグを保存できませんでした。', en: 'The tag could not be saved.' } },

  // ─── 本文の中の印（`body` で引く。混在の表示では日本語）───
  'editorMark.pageBreak': { label: { ja: '改ページ', en: 'Page Break' } },
  'editorMark.blankPage': { label: { ja: '空白ページ', en: 'Blank Page' } },
  'editorMark.blankPages': { label: { ja: '空白ページ x {count}', en: 'Blank Page x {count}' } },
  'editorMark.note': { label: { ja: '付箋', en: 'Note' } },
  'editorMark.expandHeading': { label: { ja: '展開', en: 'Expand' } },
  'editorMark.collapseHeading': { label: { ja: '折りたたみ', en: 'Collapse' } },
  'editorMark.foldedContent': { label: { ja: '折りたたまれた内容', en: 'Folded content' } },

  // ─── 表示設定・Theme Studio の残り ───
  'displaySettings.updateCheckFailed': { label: { ja: '確認できませんでした', en: 'Could not check' } },
  'displaySettings.updateAvailable': { label: { ja: '新しいバージョンがあります', en: 'A new version is available' } },
  'displaySettings.updateLatest': { label: { ja: '最新版です', en: 'You have the latest version' } },
  'displaySettings.systemFontCount': { label: { ja: '（{count}件）', en: ' ({count})' } },
  'displaySettings.appTitleWidthHint': { label: { ja: '（半角20/全角10目安）', en: ' (about 20 letters, or 10 full-width)' } },
  'displaySettings.toolbarScaleDescription': { label: { ja: 'トップバー内に収まる範囲で調整します', en: 'Adjusts the size within what fits in the top bar' } },
  'displaySettings.caretColorDescription': { label: { ja: 'カーソル（キャレット）の色を指定します', en: 'Sets the color of the text cursor (caret)' } },
  'displaySettings.support.bugReportDescription': { label: { ja: '不具合報告フォームを開きます', en: 'Opens the bug report form' } },
  'displaySettings.support.feedbackDescription': { label: { ja: '感想・要望のフィードバックフォームを開きます', en: 'Opens the form for comments and requests' } },
  'displaySettings.support.updateDescription': { label: { ja: 'GitHub Releases の公開版を確認します', en: 'Checks the version published on GitHub Releases' } },
  'displaySettings.support.updateDescriptionNote': {
    label: { ja: '※主に GitHub zip 版など、Store 版以外の更新確認向けです', en: 'Mainly for versions not from the Store, such as the GitHub zip' },
  },
  'displaySettings.support.repositoryDescription': { label: { ja: 'ソースコードと GitHub 配布ページを開きます', en: 'Opens the source code and downloads on GitHub' } },
  'displaySettings.support.repositoryDescriptionNote': {
    label: { ja: '※Microsoft Store 版は Store アプリのライブラリから更新できます', en: 'You can update the Microsoft Store version from the library in the Store app' },
  },
  'displaySettings.resetConfirm': {
    label: { ja: 'すべての表示設定を初期値に戻します。よろしいですか？', en: 'Reset all view settings to their defaults?' },
  },
  'themeStudio.copyName': { label: { ja: '{name} コピー', en: '{name} Copy' } },
  'themeStudio.newUiThemeName': { label: { ja: 'カスタムUIテーマ {number}', en: 'Custom UI Theme {number}' } },
  'themeStudio.newDocThemeName': { label: { ja: 'カスタム文書テーマ {number}', en: 'Custom Document Theme {number}' } },
  'themeStudio.overwriteConfirm': { label: { ja: '「{name}」を上書き保存します。よろしいですか？', en: 'Save over “{name}”?' } },
  'themeStudio.deleteConfirm': { label: { ja: '「{name}」を削除しますか？', en: 'Delete “{name}”?' } },
  'themeStudio.sample.title': { label: { ja: 'UIサンプルウィンドウ', en: 'UI Sample Window' } },
  'themeStudio.sample.close': { label: { ja: 'サンプルモーダルを閉じる', en: 'Close the sample window' } },
  'themeStudio.sample.menu': { label: { ja: 'メニュー', en: 'Menu' } },
  'themeStudio.sample.dashboard': { label: { ja: 'ダッシュボード', en: 'Dashboard' } },
  'themeStudio.sample.notes': { label: { ja: 'ノート', en: 'Notes' } },
  'themeStudio.sample.settings': { label: { ja: '設定', en: 'Settings' } },
  'themeStudio.sample.button': { label: { ja: '標準ボタン', en: 'Standard Button' } },
  'themeStudio.sample.accent': { label: { ja: 'アクセント', en: 'Accent' } },
  'themeStudio.sample.scrollbar': { label: { ja: 'スクロールバー確認', en: 'Scrollbar Check' } },
} as const satisfies Record<string, UiTextEntry>
