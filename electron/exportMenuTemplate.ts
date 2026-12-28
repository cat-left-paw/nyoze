/**
 * PUBLICATION-EXPORT-PV-4c: ファイルのメニューの「書き出し」のサブメニュー（純粋。Electron の実物に触れない）。
 *
 * 形（設計 §15 の第 71 版、プレビューの設計 §17 の 4。作者の判断）:
 *   1. PDF・EPUB・Web Book に書き出す…            → `menu:export-preview`（書き出しの窓を開く）
 *   2. テキストとして書き出す ▸                    → 青空文庫風テキスト… / LeME 互換 Markdown… / でんでんコンバーター向け Markdown…
 *   ─
 *   3. Book を PDF・EPUB・Web Book に書き出す…     → `menu:export-book-preview`
 *   4. Book をテキストとして書き出す ▸             → 青空文庫風テキスト… / LeME 互換 Markdown… / でんでんコンバーター向け Markdown…
 *
 * - 「…」は呼び出し側の `withEllipsis` で付ける。サブメニューの親（2・4）には付けない。
 * - Book の項目（3・4・4 の子）は、Book を開いているときだけ有効（`bookAvailable`）。4 の親にも id を付け、無効のときは
 *   子を開けない。id の一覧（`EXPORT_BOOK_MENU_ITEM_IDS`）は、main の `updateBookExportMenuItemsEnabled` が使う。
 * - Mac のアプリのメニューと、Windows・Linux の窓の中のメニュー（`menu:openAppMenu`）は、同じ `buildAppMenuTemplate` から
 *   作るので、同じ形になる。
 */
import type { BaseWindow, MenuItem, MenuItemConstructorOptions } from 'electron'
import type { UiTextKey } from '../src/ui/i18n/uiTextRegistry'

/** このサブメニューが送る命令（renderer の `onMenuCommand` の一覧にあるもの）。 */
export const EXPORT_MENU_COMMANDS = [
  'menu:export-preview',
  'menu:export-aozora-text',
  'menu:export-leme-markdown',
  'menu:export-denden-markdown',
  'menu:export-book-preview',
  'menu:export-book-aozora',
  'menu:export-book-leme',
  'menu:export-book-denden',
] as const

export type ExportMenuCommand = (typeof EXPORT_MENU_COMMANDS)[number]

/** Book を開いているときだけ有効にする項目の id（4 の親 `export-book-text` を含む）。 */
export const EXPORT_BOOK_MENU_ITEM_IDS = [
  'export-book-preview',
  'export-book-text',
  'export-book-aozora',
  'export-book-leme',
  'export-book-denden',
] as const

export type ExportMenuInput = {
  t: (key: UiTextKey) => string
  withEllipsis: (label: string) => string
  /** Book を開いているか（`bookExportMenuAvailable`）。 */
  bookAvailable: boolean
  send: (focusedWindow: BaseWindow | undefined, command: ExportMenuCommand) => void
}

type TextFormatItem = { labelKey: UiTextKey; documentCommand: ExportMenuCommand; bookCommand: ExportMenuCommand; bookId: string }

/** テキストの 3 形式（2・4 の子の順）。 */
const TEXT_FORMAT_ITEMS: readonly TextFormatItem[] = [
  { labelKey: 'menu.exportTextAozora', documentCommand: 'menu:export-aozora-text', bookCommand: 'menu:export-book-aozora', bookId: 'export-book-aozora' },
  { labelKey: 'menu.exportTextLeme', documentCommand: 'menu:export-leme-markdown', bookCommand: 'menu:export-book-leme', bookId: 'export-book-leme' },
  { labelKey: 'menu.exportTextDenden', documentCommand: 'menu:export-denden-markdown', bookCommand: 'menu:export-book-denden', bookId: 'export-book-denden' },
]

export function buildExportSubmenu(input: ExportMenuInput): MenuItemConstructorOptions[] {
  const { t, withEllipsis, bookAvailable, send } = input
  const sendOnClick = (command: ExportMenuCommand) =>
    (_item: MenuItem, focusedWindow: BaseWindow | undefined) => {
      send(focusedWindow, command)
    }
  return [
    {
      label: withEllipsis(t('menu.exportToPublication')),
      click: sendOnClick('menu:export-preview'),
    },
    {
      label: t('menu.exportAsText'),
      submenu: TEXT_FORMAT_ITEMS.map((item) => ({
        label: withEllipsis(t(item.labelKey)),
        click: sendOnClick(item.documentCommand),
      })),
    },
    { type: 'separator' },
    {
      id: 'export-book-preview',
      label: withEllipsis(t('menu.exportBookToPublication')),
      enabled: bookAvailable,
      click: sendOnClick('menu:export-book-preview'),
    },
    {
      id: 'export-book-text',
      label: t('menu.exportBookAsText'),
      enabled: bookAvailable,
      submenu: TEXT_FORMAT_ITEMS.map((item) => ({
        id: item.bookId,
        label: withEllipsis(t(item.labelKey)),
        enabled: bookAvailable,
        click: sendOnClick(item.bookCommand),
      })),
    },
  ]
}
