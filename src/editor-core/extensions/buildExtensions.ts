import Bold from '@tiptap/extension-bold'
import { Code } from '@tiptap/extension-code'
import Link from '@tiptap/extension-link'
import Italic from '@tiptap/extension-italic'
import ListItem from '@tiptap/extension-list-item'
import Strike from '@tiptap/extension-strike'
import StarterKit from '@tiptap/starter-kit'
import { NyozeCodeBlockHighlight } from './codeBlockHighlight'
import { keepInlineTextInCodeBlockRule } from './codeBlockTextGuard'
import { HtmlInlineAtom } from '../schema/htmlInlineAtom'
import { HtmlBlockAtom } from '../schema/htmlBlockAtom'
import { NoteAnchor } from '../schema/noteAnchor'
import { withHardBreakSource } from '../schema/hardBreakSource'
import { NyozeDirectiveBlock } from '../schema/nyozeDirectiveBlock'
import { NyozePageBreak } from '../schema/nyozePageBreak'
import { NyozeBlankPage } from '../schema/nyozeBlankPage'
import { AozoraRuby } from '../schema/aozoraRuby'
import { AozoraTcy } from '../schema/aozoraTcy'
import { Highlight } from '../schema/highlight'
import { Underline } from '../schema/underline'
import { SourceSpelling } from '../schema/sourceSpelling'
import { NyozeImage } from '../schema/nyozeImage'
import { AutoTcyDecoration } from './autoTcyDecoration'
import { CaretMarks } from './caretMarks'
import { HeadingFold } from './headingFold'
import { SearchHighlight } from './searchHighlight'
import { ReferenceDefinitionDecoration } from './referenceDefinitionDecoration'
import { SpecialInlineBoundarySentinel } from './specialInlineBoundarySentinel'
import { NoteAnchorProtection } from './noteAnchorProtection'
import { ViewDescIdentity } from './viewDescIdentity'
import { VisualFocusBlockDecoration } from './visualFocusBlockDecoration'
import type { VisualFocusBlockDecorationOptions } from './visualFocusBlockDecoration'
import { InlineMarkInputRulesHost } from './inlineMarkInputRulesHost'
import { ParagraphReparse } from './paragraphReparse'
import { ViewStateObserver } from './viewStateObserver'
import type { ParagraphReparsePluginOptions } from '../features/paragraphReparse/reparsePlugin'
import { isInputSurfaceCapable } from '../features/inputSurface/inputSurfaceGate'
import { InputSurfaceFocus } from '../features/inputSurface/focusCommand'
import { withSourceSpellingInputRuleGuard } from './sourceSpellingInputRuleGuard'
import { keepPreUpdateTiptapBehavior } from './tiptapBehaviorPins'

export const DEFAULT_EDITOR_CONTENT = `
  <p></p>
`.trim()

export type BuildExtensionsOptions = {
  autoTcy?: {
    isEnabled: () => boolean
    getDigitRange: () => { minDigits: number; maxDigits: number }
    getNumbersOnly?: () => boolean
    beginPerfSpan?: () => (() => void) | null
  }
  visualFocus?: VisualFocusBlockDecorationOptions
  /** EDITOR-PARAGRAPH-REPARSE1: 渡したときだけ、段落を離れたときの読み直しの plugin を editor の生成時に登録する。 */
  paragraphReparse?: ParagraphReparsePluginOptions
  /** EDITOR-SELECTION-CHARCOUNT1: 渡したときだけ、view の state の変化を知らせる plugin を editor の生成時に登録する。 */
  onViewStateUpdate?: () => void
  /** CARET-MARKS1: 範囲を選ばずに入れた装飾が、始まった・変わった・終わった。同期で呼ぶので、受け手は state を読むだけにする。 */
  onCaretMarksChange?: () => void
}

export function buildExtensions(options?: BuildExtensionsOptions) {
  return [
    // commandの差し替えはeditorの生成時にしか登録できない。portがない・ineligibleなら元のfocusへ委譲する。
    ...(isInputSurfaceCapable() ? [InputSurfaceFocus] : []),
    // MD-ESCAPE-EXPLICIT1: StarterKit の入力規則（見出し・引用・リスト・水平線）は、綴りのある文字（ファイルの `\#` など）を
    // 含む範囲では何もしない。子の拡張は名前・順序を変えず、規則だけを包む。
    // PUBLICATION-EXPORT-S1-DEPS: Tiptap の更新で子の既定に加わった、文書を変えるキー・貼り付けの動きを止める。
    StarterKit.extend({
      addExtensions() {
        return (this.parent?.() ?? []).map(withSourceSpellingInputRuleGuard).map(keepPreUpdateTiptapBehavior).map(withHardBreakSource)
      },
    }).configure({
      bold: false,
      italic: false,
      strike: false,
      underline: false,
      link: false,
      listItem: false,
      // Code を StarterKit から外して直後に同じ Code を明示登録する（mark 登録順は変えない:
      // StarterKit が提供する mark は元から code だけ）。mark の入力規則は、Tiptap の input rule の
      // 仕組みから外して `InlineMarkInputRulesHost` の plugin に移した（下の各 mark の
      // `addInputRules()` は `[]`。override を消すと vendor の既定の規則が戻る）。
      code: false,
      codeBlock: false,
    }),
    Code.configure({
      HTMLAttributes: {
        class: 'tategaki-md-code',
      },
    }).extend({
      addInputRules() {
        return []
      },
    }),
    Bold.extend({
      inclusive() {
        return false
      },
      addInputRules() {
        return []
      },
    }),
    Italic.extend({
      inclusive() {
        return false
      },
      addInputRules() {
        return []
      },
    }),
    Strike.extend({
      inclusive() {
        return false
      },
      addInputRules() {
        return []
      },
      // SAVE-AS-SHORTCUT1: 既定の Mod-Shift-s は「名前を付けて保存」。取り消し線は Mod+Shift+X（useGlobalShortcuts）。
      addKeyboardShortcuts() {
        return {}
      },
    }),
    // EDITOR-INPUT-RULE-INLINE-NODE1: mark の入力規則（共有の run を使う plugin）。
    InlineMarkInputRulesHost,
    CaretMarks.configure({ onChange: options?.onCaretMarksChange ?? (() => {}) }),
    ListItem.extend({
      addAttributes() {
        return {
          ...this.parent?.(),
          checked: {
            default: null,
            parseHTML: (element: HTMLElement) => {
              const val = element.getAttribute('data-checked')
              if (val === 'true') return true
              if (val === 'false') return false
              return null
            },
            renderHTML: (attributes: Record<string, unknown>) => {
              if (attributes.checked === null || attributes.checked === undefined) return {}
              return { 'data-checked': String(attributes.checked) }
            },
          },
        }
      },
    }),
    Link.extend({
      inclusive() {
        return false
      },
      addAttributes() {
        return {
          ...this.parent?.(),
          title: {
            default: null,
            parseHTML: (element: HTMLElement) => element.getAttribute('title'),
            renderHTML: (attributes: Record<string, unknown>) => {
              if (!attributes.title) return {}
              return { title: attributes.title }
            },
          },
        }
      },
    }).configure({
      openOnClick: false,
      autolink: false,
      linkOnPaste: false,
    }),
    withSourceSpellingInputRuleGuard(NyozeCodeBlockHighlight.extend({
      // RELEASE-FIX1-C C5: 「``` 」でコードブロックにするとき、ルビ・画像などを文字で残す。
      addInputRules() {
        return (this.parent?.() ?? []).map((rule) => keepInlineTextInCodeBlockRule(rule, () => this.editor.view))
      },
    })),
    Highlight,
    Underline,
    // MD-ESCAPE-EXPLICIT1: 文字の元の綴り（`\*` `&amp;`）を覚える、表示に出ない mark。
    SourceSpelling,
    NyozeImage,
    HtmlInlineAtom,
    HtmlBlockAtom,
    NoteAnchor,
    NoteAnchorProtection,
    NyozeDirectiveBlock,
    NyozePageBreak,
    NyozeBlankPage,
    AozoraRuby,
    AozoraTcy,
    SpecialInlineBoundarySentinel,
    options?.autoTcy ? AutoTcyDecoration.configure(options.autoTcy) : AutoTcyDecoration,
    HeadingFold,
    SearchHighlight,
    // MD-ESCAPE-EXPLICIT1: リンクの定義の行（`[注]: 説明`）の `[注]:` を薄く表示する。
    ReferenceDefinitionDecoration,
    // EDITOR-VIEWDESC-IDENTITY-PERF1: view の更新の後に、block の desc の node を文書の node と
    // 同じ object に保つ（state・props・decoration を持たない）。
    ViewDescIdentity,
    ...(options?.visualFocus
      ? [VisualFocusBlockDecoration.configure(options.visualFocus)]
      : []),
    // EDITOR-PARAGRAPH-REPARSE1: 段落を離れたときの読み直し（Decoration を持たないので、合成順の注記の対象外）。
    ...(options?.paragraphReparse ? [ParagraphReparse.configure(options.paragraphReparse)] : []),
    // EDITOR-SELECTION-CHARCOUNT1: state の変化の通知（Decoration を持たないので、合成順の注記の対象外）。
    ...(options?.onViewStateUpdate ? [ViewStateObserver.configure({ onViewStateUpdate: options.onViewStateUpdate })] : []),
  ]
}
