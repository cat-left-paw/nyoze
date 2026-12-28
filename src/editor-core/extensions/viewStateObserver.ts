import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'

export const viewStateObserverPluginKey = new PluginKey('nyozeViewStateObserver')

export type ViewStateObserverOptions = {
  /** view の state が変わった（transaction・`updateState()`）。同期で呼ぶので、受け手は state を読むだけの軽い処理にする。 */
  onViewStateUpdate: () => void
}

/**
 * EDITOR-SELECTION-CHARCOUNT1: view の state が変わったことを知らせる plugin view。
 *
 * transaction の通知（Tiptap の `selectionUpdate` / `update`）は、`view.updateState()` で state を置き換える経路
 * （EDITOR-TAB-HISTORY1 の復元、`clearHistory()`）と、文書の読み込みで選択が変わらない場合（全選択のまま読み込む）を
 * 知らせない。plugin view は、そのどれでも `update`（plugins が変われば作り直し）が呼ばれる。
 * transaction を出さず、DOM・Selection に触れず、timer・rAF も使わない。state・props・decoration を持たない。
 * `buildExtensions` に受け手を渡したときだけ（editor の生成のときに）登録する。
 */
export function createViewStateObserverPlugin(options: ViewStateObserverOptions): Plugin {
  return new Plugin({
    key: viewStateObserverPluginKey,
    view() {
      options.onViewStateUpdate()
      return {
        update() {
          options.onViewStateUpdate()
        },
      }
    },
  })
}

export const ViewStateObserver = Extension.create<ViewStateObserverOptions>({
  name: 'viewStateObserver',

  addOptions() {
    return { onViewStateUpdate: () => {} }
  },

  addProseMirrorPlugins() {
    return [createViewStateObserverPlugin(this.options)]
  },
})
