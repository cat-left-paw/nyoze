import type { Menu, MenuItemConstructorOptions } from "electron";

const ITEM_ID = "edit-marks";

/**
 * EDIT-MARKS1: 「表示」メニューの「編集記号を表示」。チェックは、保存した設定（`editMarksVisible`）だけに従う。
 * 押した時に Electron が自分で変えるチェックは戻し、編集の窓が切り替えて設定を書いた時に合わせる
 * （窓が受け取れなかった時に、チェックだけが変わらないように）。
 */
export function createEditMarksMenu(options: {
  getApplicationMenu: () => Pick<Menu, "getMenuItemById"> | null;
  requestToggle: () => void;
}) {
  let visible = false;
  return {
    /** 設定の値を写す。いまのメニューの項目も、作り直さずに合わせる。 */
    applySetting(value: unknown): void {
      visible = value === true;
      const item = options.getApplicationMenu()?.getMenuItemById(ITEM_ID);
      if (item) item.checked = visible;
    },
    item(label: string): MenuItemConstructorOptions {
      return {
        id: ITEM_ID,
        label,
        type: "checkbox",
        checked: visible,
        click: (item) => {
          item.checked = visible;
          options.requestToggle();
        },
      };
    },
  };
}
