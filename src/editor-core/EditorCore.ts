import { Editor } from '@tiptap/core'
import { createMarkdownVersion } from './io/markdownVersion'
import { EditorState, Selection, type Transaction } from '@tiptap/pm/state'
import { parseMarkdown } from './io/parseMarkdown'
import { serializeMarkdown, serializeStrictForLineReading } from './io/serializeMarkdown'
import { resolveEffectiveDocumentMarkdownOptionsForLoad } from './io/emptyParagraphPreservation'
import {
  joinWithFrontmatter,
  parseFrontmatterFields,
  splitLeadingFrontmatter,
} from './io/frontmatter'
import type {
  ClientRectSnapshot,
  CommandAvailability,
  HeadingInfo,
  HeadingUiSnapshot,
  LineBreakPolicy,
  LineBreakPolicyListener,
  MarkdownDocumentOptions,
  ParagraphPlainModeListener,
  ParagraphSourceContext,
  RubyEditContext,
  SearchState,
  SearchStateListener,
  SelectionRange,
  UpdateListener,
  EditorCoreHandle,
  LogListener,
  OpenExternalUrl,
  SelectionListener,
} from './types'
import { buildExtensions, DEFAULT_EDITOR_CONTENT } from './extensions/buildExtensions'
import { createCustomBlockDirectiveController } from './commands/customBlockDirectiveCommands'
import {
  allocateSearchCloseFocusRestoreCoreInstanceId,
  classifySearchCloseFocusOwner,
  createAutoTcyRuntimeController,
  createBasicCommandsController,
  bindEditorDomEvents,
  buildCommandAvailability,
  clearStoredMarksAtBoundary,
  clearCheckedChecklistItemsInRange,
  createCommandAvailabilityController,
  createCoreNotifiers,
  createEditorClickHandler,
  createEditorLifecycleCallbacks,
  createEditorPropsKeyDownHandler,
  createEditorPropsPasteHandler,
  editorClipboardCopyCutDOMHandlers,
  clipboardNodeCodecEditorProps,
  createCompositionEventHandlers,
  createFoldTooltipController,
  createNoteAnchorPreviewController,
  createNoteAnchorHoverPreviewController,
  createNoteAnchorJumpController,
  findNoteAnchorPosition,
  buildRemoveNoteAnchorTransaction,
  buildRemoveNoteAnchorTransactionAtDom,
  collectNoteAnchorIdsInDoc, registerNoteAnchorProtectionNoticeSink, registerNoteAnchorEditDetachListener, registerInlineMarkInputRuleNoticeSink, registerInputRestrictionNoticeSink,
  NOTE_ANCHOR_DOCUMENT_LOAD_META_KEY,
  createEditorSurfaceWheelController,
  createInlineAnnotationController,
  createLineBreakPolicyController,
  createListenerSubscriptions,
  createMarkdownIoController,
  createOutlineNavigationController,
  createEditorInstrumentation,
  createHostTransactionNotifier,
  createEditorWidgetClickWiring,
  createParagraphPlainModeController,
  createPseudoCaretController,
  createSearchController,
  createTypewriterModeController,
  createVisualFocusDisplay,
  deleteHorizontalRuleWithKey,
  emitSearchCloseFocusTraceForTest,
  inspectPmCollapsedAfterSpecialInline,
  isEditingFocusHandoffAllowed,
  moveListItemDown,
  moveListItemUp,
  MAX_DIFF_LOG_LENGTH,
  MAX_DIFF_LOG_OPS,
  measureCanonicalDiff,
  nextSearchCloseFocusRestoreEpoch,
  captureViewportAnchor,
  restoreViewportAnchor,
  scrollEditorSurfaceToTextOffset,
  scrollEditorSurfaceToRatio,
  parseSingleParagraphNode,
  recordSpecialInlinePointerSample,
  resolveParagraphElement,
  resolveParagraphNodeContext,
  resolveEditingFocusRestore,
  resolveRubyEditContext,
  resolveSearchCloseFocusRestore,
  serializeParagraphNode,
  shortenForLog,
  shouldBlockShiftEnterInRegularBody,
  shouldInsertHardBreakOnShiftEnterInRegularBody,
  toggleChecklistInSelection,
  toggleChecklistItemAtSelection,
  toClientRectSnapshot,
  resetHomeEndState,
  notifySelectionChanged,
  scheduleMacosArrowScrollClampForView,
  registerMacosArrowScrollClampHostInteractions,
  type SearchCloseFocusRestoreToken,
} from './features'
import { FOLD_ELLIPSIS_CLASS } from './extensions/headingFold'
import { searchHighlightPluginKey } from './extensions/searchHighlight'
import { notifyEditorAction, registerEditorActionNoticeSink, registerHeadingUnfoldSink, replaceMatchInDoc, replaceAllMatchesInDoc } from './features'
import { serializeClipboardSliceToPlainText } from './io/clipboardSlicePlainText'
import { AOZORA_TCY_BODY_PATTERN } from './schema/aozoraTcy'
import { createInputSurfaceIntegration, isInputSurfacePathActive, connectLazyInputSurface, getInputSurfaceFocusPort, selectSinglePseudoCaretExternalGeometrySource, createInputSurfaceDisplayCallbacks, createParagraphReparsePort, runParagraphReparseCommand, runLineEndSpacesCommand, getInputSurfaceNoticeSnapshot } from './features'
import { createDocumentStateController, createSourcePreservationController, attachRubyOverlay, attachEditMarks } from './features'

const TCY_VALID_PATTERN = AOZORA_TCY_BODY_PATTERN

export interface CreateEditorCoreOptions {
  /** Required: the DOM element to mount the editor into */
  element: HTMLElement
  /** Optional: markdown line break policy */
  lineBreakPolicy?: LineBreakPolicy
  /** Optional: safely open a validated https URL outside the editor. */
  openExternalUrl?: OpenExternalUrl
  /** App-wide Typewriter scroll: live getters (ref-backed from UI). */
  getTypewriterModeEnabled?: () => boolean
  getTypewriterOffsetRatio?: () => number
  getTypewriterFollowBandRatio?: () => number
  /** Source Mode active — suppresses Typewriter scroll / scroll past end. */
  getIsSourceModeActive?: () => boolean
  /** Hidden settings.json: macOS Arrow scroll clamp (default true). */
  getMacosArrowScrollClampEnabled?: () => boolean
  /** Visual Focus Phase 1: block highlight in WYSIWYG (not Typewriter scroll). */
  getVisualFocusBlockHighlightEnabled?: () => boolean
  /** Visual Focus Phase 2: dim non-focused textblocks (not Typewriter scroll). */
  getVisualFocusDimNonFocusedBlocksEnabled?: () => boolean
  /** Visual Focus Phase 5: current visual line overlay (WYSIWYG; not Typewriter scroll). */
  getVisualFocusCurrentLineHighlightEnabled?: () => boolean
  /** Pseudo caret (Task 2-2): display-only caret overlay (WYSIWYG; collapsed selection). */
  getPseudoCaretEnabled?: () => boolean
  /** Pseudo caret (Task 2-4): caret short-axis thickness in px (already sanitized in the UI). */
  getPseudoCaretThickness?: () => number
  /** Pseudo caret blink: overlay opacity animation ON/OFF (default true when unset). */
  getPseudoCaretBlinkEnabled?: () => boolean
}

export function createEditorCore(options: CreateEditorCoreOptions): EditorCoreHandle {
  const logListeners = new Set<LogListener>()
  const selectionListeners = new Set<SelectionListener>()
  const lineBreakPolicyListeners = new Set<LineBreakPolicyListener>()
  const updateListeners = new Set<UpdateListener>()
  const foldChangeListeners = new Set<UpdateListener>()
  const searchStateListeners = new Set<SearchStateListener>()
  const viewStateListeners = new Set<() => void>() // EDITOR-SELECTION-CHARCOUNT1
  const listenerSubscriptions = createListenerSubscriptions({
    logListeners,
    selectionListeners,
    updateListeners,
    foldChangeListeners,
    lineBreakPolicyListeners,
    searchStateListeners,
  })
  let isComposing = false
  // host transactionの集計と性能の計測のport（LOCAL-WINDOW-RETIRE1でLocal Windowを撤去した）。
  const editorInstrumentation = createEditorInstrumentation()
  const searchCloseFocusRestoreCoreInstanceId = allocateSearchCloseFocusRestoreCoreInstanceId()
  let searchCloseFocusRestoreEpoch = 0
  let visualFocusCurrentLineController: ReturnType<typeof createVisualFocusDisplay> | null = null
  let pseudoCaretController: ReturnType<typeof createPseudoCaretController> | null = null
  let inputSurfaceIntegration: ReturnType<typeof createInputSurfaceIntegration> = null
  const markdownVersion = createMarkdownVersion()
  let enableRubyFlag = true
  const autoTcyRuntimeController = createAutoTcyRuntimeController()
  let documentLineBreakPolicy: LineBreakPolicy = options.lineBreakPolicy ?? 'obsidian-paragraph'
  let documentMarkdownOptions: MarkdownDocumentOptions = {
    preserveEmptyParagraphs: false,
  }

  function getSearchStateSnapshot(): SearchState {
    const pluginState = searchHighlightPluginKey.getState(editor.state)
    if (!pluginState || !pluginState.query) {
      return { query: '', caseSensitive: false, matchCount: 0, currentIndex: -1 }
    }
    return {
      query: pluginState.query,
      caseSensitive: pluginState.caseSensitive,
      matchCount: pluginState.matches.length,
      currentIndex: pluginState.currentIndex,
    }
  }

  const {
    pushLog,
    emitLineBreakPolicyChange,
    emitFoldChange,
    emitSearchStateChange,
  } = createCoreNotifiers({
    logListeners,
    lineBreakPolicyListeners,
    foldChangeListeners,
    searchStateListeners,
    getSearchStateSnapshot,
  })
  const { getLineBreakPolicy: readLineBreakPolicy, setLineBreakPolicy: applyLineBreakPolicy } =
    createLineBreakPolicyController({
      initialPolicy: options.lineBreakPolicy ?? 'obsidian-paragraph',
      pushLog,
      emitLineBreakPolicyChange,
    })

  type ParagraphPlainControllerHandle = ReturnType<typeof createParagraphPlainModeController>
  const paragraphPlainControllerRef: { current: ParagraphPlainControllerHandle | null } = {
    current: null,
  }

  /** Set immediately after `Editor` construction so extension getters can read `view.composing`. */
  const editorHolder: { current: Editor | null } = { current: null }

  const onEditorPropsKeyDown = createEditorPropsKeyDownHandler({
    getIsComposing: (viewComposing) => isComposing || viewComposing,
    onBareArrowNavigationKeydown: (view, event) => {
      scheduleMacosArrowScrollClampForView(view, event, {
        clampSettingEnabled: options.getMacosArrowScrollClampEnabled?.() ?? true,
        typewriterEnabled: options.getTypewriterModeEnabled?.() ?? false,
        wysiwygSuppressForSourceMode: options.getIsSourceModeActive?.() ?? false,
        paragraphPlainActive: paragraphPlainControllerRef.current?.isActive() ?? false,
        composing: isComposing || view.composing,
        selectionCollapsed: view.state.selection.empty,
        defaultPrevented: event.defaultPrevented,
      })
    },
    noteTypewriterKeyboardNavigationIntent: (event) => {
      typewriterModeController?.noteKeyboardNavigationIntent(event)
    },
    noteTypewriterJumpNavigationSuppress: (source) => {
      typewriterModeController?.noteJumpNavigationSuppress(source)
    },
    getLineBreakPolicy: readLineBreakPolicy,
    deleteHorizontalRuleWithKey,
    shouldInsertHardBreakOnShiftEnterInRegularBody,
    shouldBlockShiftEnterInRegularBody,
    pushLog,
  })
  const onEditorPropsPaste = createEditorPropsPasteHandler({
    getIsComposing: (viewComposing) => isComposing || viewComposing,
    getLineBreakPolicy: readLineBreakPolicy,
    getDocumentMarkdownOptions: () => documentMarkdownOptions,
    pushLog,
  })
  const { onSelectionUpdate: baseOnSelectionUpdate, onUpdate: emitUpdate } = createEditorLifecycleCallbacks({
    selectionListeners,
    updateListeners,
    pushLog,
  })
  const hostTransactionNotifier = createHostTransactionNotifier(editorInstrumentation)
  const onSelectionUpdate = (payload: Parameters<typeof baseOnSelectionUpdate>[0]) => {
    notifySelectionChanged(payload.editor.state.selection.from)
    baseOnSelectionUpdate(payload)
    typewriterModeController?.handleSelectionUpdate()
    visualFocusCurrentLineController?.scheduleUpdate()
    pseudoCaretController?.scheduleUpdate()
  }
  let typewriterModeController: ReturnType<typeof createTypewriterModeController> | null = null
  let noteAnchorPreviewController: ReturnType<typeof createNoteAnchorPreviewController> | null = null
  // STICKY-NOTE-ENDMARKER-LAYOUT1: hover preview は marker 内 CSS ::after ではなく
  // body 直下の単一 floating layer が正本（editor-panel の overflow に切られないため）。
  let noteAnchorHoverPreviewController:
    | ReturnType<typeof createNoteAnchorHoverPreviewController>
    | null = null
  let noteAnchorJumpController: ReturnType<typeof createNoteAnchorJumpController> | null = null
  let onNoteAnchorReveal: ((id: string) => void) | null = null
  const onUpdate = ({ transaction }: { transaction: Transaction }) => {
    // If policy changed without "apply now", the first user edit should treat the doc as the current policy.
    const activePolicy = readLineBreakPolicy()
    if (documentLineBreakPolicy !== activePolicy) {
      documentLineBreakPolicy = activePolicy
    }
    const isDocumentLoad = Boolean(transaction.getMeta(NOTE_ANCHOR_DOCUMENT_LOAD_META_KEY))
    if (!isDocumentLoad) {
      emitUpdate(transaction.docChanged)
      searchController.scheduleRefreshForDocChange()
    }
    typewriterModeController?.handleEditorUpdate({
      docChanged: transaction.docChanged,
    })
    visualFocusCurrentLineController?.scheduleUpdate()
    pseudoCaretController?.scheduleUpdate()
    if (transaction.docChanged) {
      noteAnchorPreviewController?.scheduleApply()
    }
  }

  // EDITOR-PARAGRAPH-REPARSE1: 段落を離れたとき・コマンドで読み直してよい場面の判定と、読み込みと同じ設定を束ねた port。
  const paragraphReparsePort = createParagraphReparsePort({
    getLineBreakPolicy: readLineBreakPolicy, getEnableRuby: () => enableRubyFlag, getPreserveEmptyParagraphs: () => documentMarkdownOptions.preserveEmptyParagraphs,
    isCompositionActive: () => isCompositionActive(), isParagraphPlainActive: () => paragraphPlainControllerRef.current?.isActive() ?? false,
    isSourceModeActive: () => options.getIsSourceModeActive?.() ?? false, isEditable: () => editorHolder.current?.isEditable ?? false,
    hasPendingInputSurfaceText: () => getInputSurfaceNoticeSnapshot().kind !== null,
    serializeDocument: (doc) => sourcePreservation.serializeQuietly(doc, readLineBreakPolicy(), documentMarkdownOptions), // 保存と同じ書き出し（診断を数えない）
  })
  const editor = new Editor({
    extensions: buildExtensions({
      paragraphReparse: paragraphReparsePort,
      onViewStateUpdate: () => {
        for (const listener of viewStateListeners) listener()
      },
      // CARET-MARKS1: 選択も文書も変わらない切り替えなので、ツールバーの点灯をここで知らせる。
      onCaretMarksChange: () => { if (editorHolder.current) baseOnSelectionUpdate({ editor: editorHolder.current }) },
      autoTcy: autoTcyRuntimeController.getExtensionOptions(() => editorInstrumentation.beginFlushPerfSpan('auto-tcy')),
      visualFocus: {
        getBlockHighlightEnabled: () => options.getVisualFocusBlockHighlightEnabled?.() ?? false,
        getSourceModeActive: () => options.getIsSourceModeActive?.() ?? false,
        getParagraphPlainActive: () => paragraphPlainControllerRef.current?.isActive() ?? false,
        getComposing: () => isCompositionActive(),
      },
    }),
    content: DEFAULT_EDITOR_CONTENT,
    autofocus: !isInputSurfacePathActive(),
    element: options.element,
    editorProps: {
      handleKeyDown: onEditorPropsKeyDown,
      handlePaste: onEditorPropsPaste,
      clipboardTextSerializer: (slice) => serializeClipboardSliceToPlainText(slice),
      handleDOMEvents: editorClipboardCopyCutDOMHandlers,
      ...clipboardNodeCodecEditorProps, // CLIPBOARD-INTERNAL-PASTE3: 画像・改ページなどを属性ごと書く・読む
    },
    onSelectionUpdate,
    onUpdate,
    onTransaction: (payload) => hostTransactionNotifier.noteTransaction(payload),
  })

  editorHolder.current = editor
  const rubyOverlay = attachRubyOverlay(editor, options.element) // EDITOR-RUBY-OVERLAY-P0: flag OFF は null
  const detachEditMarks = attachEditMarks(editor)
  /** アプリcommand・表示用composition判定。Host DOMの入力経路はHost専用判定を保つ。 */
  function isCompositionActive(): boolean {
    const view = editorHolder.current?.view; return isComposing || view?.composing === true || (view ? getInputSurfaceFocusPort(view.dom)?.isComposing() === true : false)
  }

  paragraphPlainControllerRef.current = createParagraphPlainModeController({
    editor,
    getLineBreakPolicy: readLineBreakPolicy,
    pushLog,
  })
  typewriterModeController = createTypewriterModeController({
    view: editor.view,
    getIsEnabled: options.getTypewriterModeEnabled ?? (() => false),
    getIsComposing: () => isCompositionActive(),
    getIsParagraphPlainActive: () => paragraphPlainControllerRef.current!.isActive(),
    getIsSourceModeActive: options.getIsSourceModeActive ?? (() => false),
    getOffsetRatio: options.getTypewriterOffsetRatio ?? (() => 0),
    getFollowBandRatio: options.getTypewriterFollowBandRatio ?? (() => 0.16),
    joinPostFlushFrame: (consumer) => editorInstrumentation.joinPostFlushFrame(consumer),
  })
  const unsubscribeTypewriterParagraphPlainMode = paragraphPlainControllerRef.current.onModeChange(() => {
    typewriterModeController?.syncRuntimeState()
  })
  const sourcePreservation = createSourcePreservationController({ isRubyEnabled: () => enableRubyFlag }) // MD-SOURCE-PRESERVE1
  const markdownIoController = createMarkdownIoController({
    getLineBreakPolicy: readLineBreakPolicy,
    setParagraphPlainMode: (enabled) => {
      paragraphPlainControllerRef.current!.setMode(enabled)
    },
    parseMarkdownToJson: (markdownBody, lineBreakPolicy) =>
      sourcePreservation.parseToJson(editor.schema, markdownBody, lineBreakPolicy, {
        enableRuby: enableRubyFlag,
        preserveEmptyParagraphs: documentMarkdownOptions.preserveEmptyParagraphs,
      }),
    setEditorContent: (content) => {
      const nextDoc = editor.schema.nodeFromJSON(content)
      sourcePreservation.attachToLoadedDoc(content, nextDoc)
      const tr = editor.state.tr
        .replaceWith(0, editor.state.doc.content.size, nextDoc.content)
        .setMeta(NOTE_ANCHOR_DOCUMENT_LOAD_META_KEY, true)
      editor.view.dispatch(tr)
    },
    clearEditorHistory: () => {
      const freshState = EditorState.create({
        doc: editor.state.doc,
        plugins: editor.state.plugins,
      })
      editor.view.updateState(freshState)
    },
    serializeCurrentDoc: (lineBreakPolicy) => sourcePreservation.serialize(editor.state.doc, lineBreakPolicy, documentMarkdownOptions),
    defaultEditorContent: DEFAULT_EDITOR_CONTENT,
    splitLeadingFrontmatter,
    joinWithFrontmatter,
    applyDocumentMarkdownOptionsForLoad: ({
      frontmatterPrefix,
      markdownBody,
      lineBreakPolicy,
    }) => {
      documentMarkdownOptions = resolveEffectiveDocumentMarkdownOptionsForLoad(
        parseFrontmatterFields(frontmatterPrefix),
        markdownBody,
        lineBreakPolicy,
      )
    },
    measureCanonicalDiff,
    shortenForLog,
    maxDiffLogOps: MAX_DIFF_LOG_OPS,
    maxDiffLogLength: MAX_DIFF_LOG_LENGTH,
    pushLog,
    // BETA-SP8: canonical diff/詳細ログは DEV ビルドのみ
    devMode: import.meta.env.DEV,
  })
  const inlineAnnotationController = createInlineAnnotationController({
    editor,
    getIsComposing: () => isCompositionActive(),
    getLineBreakPolicy: readLineBreakPolicy,
    pushLog,
    tcyValidPattern: TCY_VALID_PATTERN,
    resolveRubyEditContext,
    resolveParagraphNodeContext,
    serializeParagraphNode,
    parseSingleParagraphNode,
    resolveParagraphElement,
    toClientRectSnapshot,
  })

  // --- DOM event handlers (boundary guard & logging) ---
  const {
    onCompositionStart: handleCompositionStart,
    onCompositionUpdate,
    onCompositionEnd: handleCompositionEnd,
    onBeforeInput: handleBeforeInput,
    onInput: handleInput,
    onKeyDown,
  } = createCompositionEventHandlers({
    getState: () => editor.state,
    getView: () => editor.view,
    getIsComposing: () => isCompositionActive(),
    setIsComposing: (next) => {
      isComposing = next
      visualFocusCurrentLineController?.scheduleUpdate()
      pseudoCaretController?.scheduleUpdate()
    },
    noteTypewriterBeforeInput: (event) => {
      typewriterModeController?.noteBeforeInput(event)
    },
    scheduleVisualFocusCurrentLineUpdate: () => {
      visualFocusCurrentLineController?.scheduleUpdate()
      pseudoCaretController?.scheduleUpdate()
    },
    clearStoredMarks: () => clearStoredMarksAtBoundary(editor),
    pushLog,
  })
  registerHeadingUnfoldSink(editor.view, emitFoldChange) // RELEASE-FIX1-C C4: キーで章を開いたことをアウトラインへ伝える
  const widgetClick = createEditorWidgetClickWiring({
    editor,
    emitFoldChange,
    openExternalUrl: options.openExternalUrl,
    onHeadingFoldToggled: () => {
      typewriterModeController?.noteJumpNavigationSuppress('fold-toggle')
    },
    onNoteAnchorReveal: (id) => {
      onNoteAnchorReveal?.(id)
      pushLog('command', `noteAnchorReveal id=${id}`)
    },
    pushLog,
  })
  const onClick = createEditorClickHandler({
    getIsComposing: () => isCompositionActive(),
    getState: () => editor.state,
    posAtDOM: (node, offset) => editor.view.posAtDOM(node, offset),
    dispatch: (tr) => editor.view.dispatch(tr),
    ...widgetClick.clickHandlerWidget,
    getIsHostImeComposing: () => isComposing || editor.view.composing,
  })

  // --- Fold ellipsis tooltip ---
  const foldTooltipController = createFoldTooltipController('heading-fold-preview-tooltip')
  noteAnchorPreviewController = createNoteAnchorPreviewController(editor.view)
  noteAnchorJumpController = createNoteAnchorJumpController(editor.view)
  const editorSurface = editor.view.dom.closest('.editor-surface') as HTMLElement | null
  noteAnchorHoverPreviewController = createNoteAnchorHoverPreviewController({
    getVisibleAreaElement: () => editorSurface,
  })
  const wheelScrollController = editorSurface
    ? createEditorSurfaceWheelController(editor.view.dom, editorSurface)
    : null
  let unregisterMacosArrowScrollClampHost: (() => void) | null = null
  if (editorSurface) {
    unregisterMacosArrowScrollClampHost = registerMacosArrowScrollClampHostInteractions(editorSurface)
  }

  visualFocusCurrentLineController = createVisualFocusDisplay({
    editor,
    editorSurface,
    getEnabled: () => options.getVisualFocusCurrentLineHighlightEnabled?.() ?? false,
    getDimEnabled: () => options.getVisualFocusDimNonFocusedBlocksEnabled?.() ?? false,
    getIsSourceModeActive: () => options.getIsSourceModeActive?.() ?? false,
    getIsParagraphPlainActive: () => paragraphPlainControllerRef.current?.isActive() ?? false,
    getIsComposing: () => isCompositionActive(),
  })
  visualFocusCurrentLineController.scheduleUpdate()

  pseudoCaretController = createPseudoCaretController({
    view: editor.view,
    editorSurface,
    getEnabled: () => options.getPseudoCaretEnabled?.() ?? false,
    getThickness: () => options.getPseudoCaretThickness?.(),
    getBlinkEnabled: () => options.getPseudoCaretBlinkEnabled?.() ?? true,
    getIsSourceModeActive: () => options.getIsSourceModeActive?.() ?? false,
    getIsParagraphPlainActive: () => paragraphPlainControllerRef.current?.isActive() ?? false,
    getIsComposing: () => isCompositionActive(),
    getExternalGeometrySource: () => inputSurfaceIntegration
      ? selectSinglePseudoCaretExternalGeometrySource([inputSurfaceIntegration.getPseudoCaretExternalGeometrySource()])
      : null,
    joinPostFlushFrame: (consumer) => editorInstrumentation.joinPostFlushFrame(consumer),
  })
  pseudoCaretController.scheduleUpdate()

  editorInstrumentation.attach({ view: editor.view })
  const createInputSurface = () => createInputSurfaceIntegration({
    editor,
    getSourceMode: () => options.getIsSourceModeActive?.() ?? false,
    getParagraphPlain: () => paragraphPlainControllerRef.current?.isActive() ?? false,
    onParagraphPlainModeChange: (listener) => paragraphPlainControllerRef.current!.onModeChange(listener),
    ...createInputSurfaceDisplayCallbacks({ pseudoCaretController, visualFocusController: visualFocusCurrentLineController, typewriterModeController,
      onCompositionFinished: () => pushLog('commandAvailabilityInvalidate', 'input-surface-compositionend'),
    }),
  })
  const inputSurfaceLifecycle = connectLazyInputSurface({ editor, create: createInputSurface, onChange: (next) => { inputSurfaceIntegration = next }, isHostComposing: () => isComposing || editor.view.composing, isParagraphPlainActive: () => paragraphPlainControllerRef.current?.isActive() ?? false, onParagraphPlainModeChange: (listener) => paragraphPlainControllerRef.current!.onModeChange(listener), record: (kind, detail) => pushLog(kind, JSON.stringify(detail)) })
  function onMouseOver(event: MouseEvent) {
    foldTooltipController.onMouseOver(event, FOLD_ELLIPSIS_CLASS)
    noteAnchorHoverPreviewController?.onMouseOver(event)
  }

  function onMouseOut(event: MouseEvent) {
    foldTooltipController.onMouseOut(event, FOLD_ELLIPSIS_CLASS)
    noteAnchorHoverPreviewController?.onMouseOut(event)
  }

  const outlineNavigationController = createOutlineNavigationController({
    editor,
    getIsComposing: () => isCompositionActive(),
    pushLog,
    emitFoldChange,
    noteTypewriterProgrammaticJump: () => {
      typewriterModeController?.noteJumpNavigationSuppress('outline-search-scroll')
    },
    noteTypewriterFoldToggleJump: () => {
      typewriterModeController?.noteJumpNavigationSuppress('fold-toggle')
    },
  })
  const searchController = createSearchController({
    getIsComposing: () => isCompositionActive(),
    getLineBreakPolicy: readLineBreakPolicy,
    setSearchQueryCommand: (query, caseSensitive) => {
      editor.commands.setSearchQuery(query, caseSensitive)
    },
    refreshSearchCommand: (anchorPos) => {
      editor.commands.refreshSearch(anchorPos)
    },
    setSearchCurrentIndexCommand: (index) => {
      editor.commands.setSearchCurrentIndex(index)
    },
    closeSearchCommand: () => {
      editor.commands.closeSearch()
    },
    getSearchStateSnapshot,
    getSearchPluginState: () => searchHighlightPluginKey.getState(editor.state) ?? null,
    getEditorState: () => editor.state,
    dispatch: (tr) => editor.view.dispatch(tr),
    replaceMatchInDoc,
    replaceAllMatchesInDoc,
    emitSearchStateChange,
    // 検索の一致への移動は、入力の方式に依らず本文・入力欄へ focus を移さない（PUBLICATION-EXPORT-S1 の (7)・PIS-SEARCH-ENTER）。
    scrollToPos: (pos) => outlineNavigationController.scrollToPos(pos, { focus: false }),
    isReplaceBlocked: () => (paragraphPlainControllerRef.current?.isActive() ?? false) || (options.getIsSourceModeActive?.() ?? false),
    notifyReplaceSkipped: (count) => notifyEditorAction(editor.view, { kind: 'replace-skipped', count }),
    pushLog,
  })
  /**
   * 本文を置き換える入口（`loadMarkdown` と EDITOR-TAB-HISTORY1 の復元）が共有する前後の処理。
   * 片方だけ直さない。`reset()` は hover preview を畳まない従来の形のまま。
   */
  function prepareDocumentReplace(surfaceReason: string): boolean {
    if (inputSurfaceIntegration && !inputSurfaceIntegration.guardDocumentChange(surfaceReason)) return false
    editorInstrumentation.notifyDocumentChange()
    inputSurfaceIntegration?.documentChanged()
    // STICKY-NOTE-ENDMARKER-LAYOUT1: document / tab 切替で hover preview を畳む。
    noteAnchorHoverPreviewController?.hide()
    resetHomeEndState()
    return true
  }
  function finishDocumentReplace(): void {
    markdownVersion.invalidate()
    documentLineBreakPolicy = readLineBreakPolicy()
    searchController.refreshImmediately()
    inputSurfaceIntegration?.documentLoaded()
  }
  // EDITOR-TAB-HISTORY1: タブごとの履歴つき state の保持・復元・破棄。判定と順序は features 側
  // （documentStateCapsule / documentStateController）。ここは loadMarkdown と同じ処理を port で渡すだけ。
  const documentStateController = createDocumentStateController({
    getState: () => editor.state, getSchema: () => editor.schema, getView: () => editor.view,
    isComposing: () => isCompositionActive(),
    isSurfacePayloadBearing: () => inputSurfaceIntegration?.hasPayloadBearingState() ?? false,
    isCompositionPresented: () => inputSurfaceIntegration?.isCompositionPresented() ?? false,
    isParagraphPlainActive: () => paragraphPlainControllerRef.current?.isActive() ?? false,
    exitParagraphPlain: () => { paragraphPlainControllerRef.current!.setMode(false) },
    getFrontmatterPrefix: () => markdownIoController.getFrontmatterPrefix(),
    setFrontmatterPrefix: (prefix) => markdownIoController.setFrontmatterPrefix(prefix),
    getLineBreakPolicy: readLineBreakPolicy,
    getDocumentMarkdownOptions: () => documentMarkdownOptions,
    setDocumentMarkdownOptions: (options) => { documentMarkdownOptions = options },
    isRubyEnabled: () => enableRubyFlag,
    serialize: sourcePreservation.serialize, joinWithFrontmatter, peekMarkdown: () => markdownIoController.peekMarkdown(),
    prepareDocumentReplace: () => prepareDocumentReplace('core-document-restore'),
    readSearchState: () => searchHighlightPluginKey.getState(editor.state) ?? null,
    closeSearch: () => { editor.commands.closeSearch() },
    setSearchQuery: (query, caseSensitive) => { editor.commands.setSearchQuery(query, caseSensitive) },
    emitSearchStateChange,
    finishDocumentReplace,
    notifyDisplayAfterReplace: () => {
      // load の transaction が届けていた表示の通知（EditorCore.onUpdate / onSelectionUpdate と同じ順）。
      typewriterModeController?.handleEditorUpdate({ docChanged: true })
      visualFocusCurrentLineController?.scheduleUpdate()
      pseudoCaretController?.scheduleUpdate()
      noteAnchorPreviewController?.scheduleApply()
      notifySelectionChanged(editor.state.selection.from)
      baseOnSelectionUpdate({ editor })
    },
    pushLog,
  })
  const basicCommandsController = createBasicCommandsController({
    editor,
    getIsComposing: () => isCompositionActive(),
    getLineBreakPolicy: readLineBreakPolicy,
    pushLog,
    clearCheckedChecklistItemsInRange,
    toggleChecklistItemAtSelection,
    toggleChecklistInSelection,
    moveListItemUp,
    moveListItemDown,
  })
  const customBlockDirectiveController = createCustomBlockDirectiveController({
    editor,
    getIsComposing: () => isCompositionActive(),
    pushLog,
  })
  const commandAvailabilityController = createCommandAvailabilityController({
    getState: () => editor.state,
    getIsComposing: () => isCompositionActive(),
    getIsHistoryComposing: () => isComposing || editor.view.composing,
    getEnableRuby: () => enableRubyFlag,
    canMoveListUp: (state) => moveListItemUp(state, undefined),
    canMoveListDown: (state) => moveListItemDown(state, undefined),
    canUndo: () => editor.can().chain().focus().undo().run(),
    canRedo: () => editor.can().chain().focus().redo().run(),
    getActiveMarks: () => ({
      isBold: editor.isActive('bold'),
      isItalic: editor.isActive('italic'),
      isStrike: editor.isActive('strike'),
      isHighlight: editor.isActive('highlight'),
      isUnderline: editor.isActive('underline'),
      isInlineCode: editor.isActive('code'),
      isBulletList: editor.isActive('bulletList'),
      isOrderedList: editor.isActive('orderedList'),
      isBlockquote: editor.isActive('blockquote'),
      isCodeBlock: editor.isActive('codeBlock'),
    }),
    buildCommandAvailability,
  })

  // Attach DOM listeners
  // LOCAL-WINDOW-RETIRE1: 以前はLocal Windowへの通知の後にHostのhandlerを呼んでいた。Hostのhandlerの順・引数・
  // 呼ぶ条件は同じで、通知だけを外した（compositionendの後のmicrotaskはLocal Windowの通知だけだった）。
  const unbindDomEvents = bindEditorDomEvents(editor.view.dom, {
    onCompositionStart: handleCompositionStart,
    onCompositionUpdate,
    onCompositionEnd: handleCompositionEnd,
    onBeforeInput: handleBeforeInput,
    onInput: handleInput,
    onKeyDown,
    onClick,
    onMouseOver,
    onMouseOut,
    onPointerDown: (event) => recordSpecialInlinePointerSample(event),
    onPointerUp: (event) => recordSpecialInlinePointerSample(event),
  })
  if (editorSurface && wheelScrollController) {
    editorSurface.addEventListener('wheel', wheelScrollController.onWheel, {
      passive: false,
    })
  }

  function applyLineBreakPolicyImmediately(
    nextPolicy: LineBreakPolicy,
    nextOptions?: MarkdownDocumentOptions,
  ): boolean {
    paragraphPlainControllerRef.current!.setMode(false)
    const sourcePolicy = documentLineBreakPolicy
    const sourceOptions = documentMarkdownOptions
    const targetOptions: MarkdownDocumentOptions = {
      preserveEmptyParagraphs:
        nextOptions?.preserveEmptyParagraphs ?? sourceOptions.preserveEmptyParagraphs,
    }
    const normalizedMarkdown = serializeMarkdown(
      editor.state.doc,
      sourcePolicy,
      sourceOptions,
    )
    const normalizedDoc = parseMarkdown(editor.schema, normalizedMarkdown, nextPolicy, {
      enableRuby: enableRubyFlag,
      preserveEmptyParagraphs: targetOptions.preserveEmptyParagraphs,
    })
    if (editor.state.doc.eq(normalizedDoc)) {
      documentLineBreakPolicy = nextPolicy
      documentMarkdownOptions = targetOptions
      pushLog(
        'lineBreakPolicyApplyNow',
        `source=${sourcePolicy} target=${nextPolicy} preserveEmptyParagraphs=${targetOptions.preserveEmptyParagraphs ? 'true' : 'false'} changed=false`,
      )
      return false
    }
    const tr = editor.state.tr.replaceWith(
      0,
      editor.state.doc.content.size,
      normalizedDoc.content,
    )
    editor.view.dispatch(tr)
    documentLineBreakPolicy = nextPolicy
    documentMarkdownOptions = targetOptions
    pushLog(
      'lineBreakPolicyApplyNow',
      `source=${sourcePolicy} target=${nextPolicy} preserveEmptyParagraphs=${targetOptions.preserveEmptyParagraphs ? 'true' : 'false'} changed=true`,
    )
    return true
  }

  // --- Public API ---

  const handle: EditorCoreHandle = {
    undo(): boolean { return basicCommandsController.undo() },
    redo(): boolean { return basicCommandsController.redo() },

    // P2-G1a: Edit menu routing 用の限定 port。局所 IME 側の判定だけを返し、
    // 通常 PM / Source Mode / Paragraph Plain への fallback は P2-G1b が行う。
    routeEditMenuCommand(operation) {
      return editorInstrumentation.routeEditMenuCommand(operation)
    },

    execute(command: 'bold' | 'italic' | 'strike' | 'highlight' | 'underline') {
      basicCommandsController.execute(command)
    },

    toggleInlineCode() {
      basicCommandsController.toggleInlineCode()
    },

    clearFormat() {
      basicCommandsController.clearFormat()
    },

    toggleChecklistChecked() {
      basicCommandsController.toggleChecklistChecked()
    },

    toggleChecklist() {
      basicCommandsController.toggleChecklist()
    },

    toggleBulletList() {
      basicCommandsController.toggleBulletList()
    },

    toggleOrderedList() {
      basicCommandsController.toggleOrderedList()
    },

    toggleBlockquote() {
      basicCommandsController.toggleBlockquote()
    },

    toggleCodeBlock() {
      basicCommandsController.toggleCodeBlock()
    },

    insertHorizontalRule() {
      basicCommandsController.insertHorizontalRule()
    },

    applyCustomBlockDirective(token: string): boolean {
      return customBlockDirectiveController.applyToken(token)
    },

    removeCustomBlockDirective(): boolean {
      return customBlockDirectiveController.remove()
    },

    stepCustomBlockIndent(direction): boolean {
      return customBlockDirectiveController.stepIndent(direction)
    },

    reparseCurrentParagraph() {
      return runParagraphReparseCommand(editor.view, paragraphReparsePort)
    },

    convertLineEndSpaces(mode) {
      return runLineEndSpacesCommand(editor.view, mode, {
        canRunNow: () => paragraphReparsePort.canReparseNow(), // 読み直しと同じ「文書を置き換えてよい場面」
        serialize: (doc) => sourcePreservation.serializeQuietly(doc, readLineBreakPolicy(), documentMarkdownOptions),
        load: (markdown) => sourcePreservation.loadDoc(editor.schema, markdown, readLineBreakPolicy(), documentMarkdownOptions),
      })
    },

    getCustomBlockDirectiveToken(): string | null {
      return customBlockDirectiveController.getToken()
    },

    insertPageBreak(): boolean {
      return customBlockDirectiveController.insertPageBreak()
    },

    deletePageBreak(): boolean {
      return customBlockDirectiveController.deletePageBreak()
    },

    insertBlankPage(count?: number): boolean {
      return customBlockDirectiveController.insertBlankPage(count)
    },

    moveListItemUp(): boolean {
      return basicCommandsController.moveListItemUp()
    },

    selectAll() {
      if (!getInputSurfaceFocusPort(editor.view.dom)?.selectAll()) basicCommandsController.selectAll()
    },

    moveListItemDown(): boolean {
      return basicCommandsController.moveListItemDown()
    },

    getLinkHref(): string | undefined {
      return inlineAnnotationController.getLinkHref()
    },

    getSelectedText(): string {
      return inlineAnnotationController.getSelectedText()
    },

    getSelectionRange() {
      return inlineAnnotationController.getSelectionRange()
    },

    getRubyEditContext(): RubyEditContext | null {
      return inlineAnnotationController.getRubyEditContext()
    },

    inspectSpecialInlineAdjacentCaretPm() {
      return inspectPmCollapsedAfterSpecialInline(editor.state)
    },

    getParagraphSourceContext(range?: SelectionRange): ParagraphSourceContext | null {
      return inlineAnnotationController.getParagraphSourceContext(range)
    },

    insertRuby(ruby: string, range?: SelectionRange) {
      inlineAnnotationController.insertRuby(ruby, range)
    },

    replaceParagraphSource(markdown: string, range?: SelectionRange): boolean {
      return inlineAnnotationController.replaceParagraphSource(markdown, range)
    },

    getParagraphClientRect(range?: SelectionRange): ClientRectSnapshot | null {
      return inlineAnnotationController.getParagraphClientRect(range)
    },

    toggleTcy() {
      inlineAnnotationController.toggleTcy()
    },

    insertBouten(emphasisChar: string, range?: { from: number; to: number }) {
      inlineAnnotationController.insertBouten(emphasisChar, range)
    },

    setLink(href: string | null, range?: { from: number; to: number }) {
      inlineAnnotationController.setLink(href, range)
    },

    insertImage(src: string, alt: string, title?: string) {
      inlineAnnotationController.insertImage(src, alt, title)
    },

    insertNoteAnchor(id: string, range?: { from: number; to: number }) {
      return inlineAnnotationController.insertNoteAnchor(id, range)
    },

    canInsertNoteAnchor(range?: { from: number; to: number }) {
      return inlineAnnotationController.canInsertNoteAnchor(range)
    },

    setNoteAnchorPreviews(previews: Record<string, string>) {
      noteAnchorPreviewController?.setNoteAnchorPreviews(previews)
    },

    setNoteAnchorColors(colors: Record<string, import('../project/noteColor').NoteColorId>) {
      noteAnchorPreviewController?.setNoteAnchorColors(colors)
    },

    scrollToNoteAnchor(id: string): boolean {
      const pos = findNoteAnchorPosition(editor.state.doc, id)
      if (pos === null) return false
      if (!editor.view.dom.isConnected) return false
      outlineNavigationController.scrollToPos(pos)
      noteAnchorJumpController?.scheduleHighlightNoteAnchor(id)
      pushLog('command', `scrollToNoteAnchor id=${id}`)
      return true
    },

    removeNoteAnchor(id: string): boolean {
      const tr = buildRemoveNoteAnchorTransaction(editor.state, id)
      if (!tr) return false
      editor.view.dispatch(tr)
      pushLog('command', `removeNoteAnchor id=${id}`)
      return true
    },

    removeNoteAnchorAtDomMarker(markerElement: Element | null, id: string): boolean {
      if (markerElement) {
        const tr = buildRemoveNoteAnchorTransactionAtDom(
          editor.state,
          editor.view,
          markerElement,
          id,
        )
        if (tr) {
          editor.view.dispatch(tr)
          pushLog('command', `removeNoteAnchorAtDomMarker id=${id}`)
          return true
        }
      }
      return this.removeNoteAnchor(id)
    },

    getNoteAnchorIdsInDoc(): string[] {
      return collectNoteAnchorIdsInDoc(editor.state.doc)
    },
    setOnNoteAnchorReveal(listener: ((id: string) => void) | null) { onNoteAnchorReveal = listener },
    // STICKY-NOTE-LIFECYCLE1: 拒否の理由の通知の受け口（表示は App 側）。
    setNoteAnchorProtectionNoticeHandler: (handler, onDetachedByEdit = null) => { registerNoteAnchorProtectionNoticeSink(editor.view, handler); registerNoteAnchorEditDetachListener(editor.view, onDetachedByEdit) },
    // EDITOR-INPUT-RULE-INLINE-NODE1: 書式の入力規則が変換しなかった理由の通知の受け口（表示は App 側）。
    setInlineMarkInputRuleNoticeHandler: (handler) => registerInlineMarkInputRuleNoticeSink(editor.view, handler),
    setEditorActionNoticeHandler: (handler) => registerEditorActionNoticeSink(editor.view, handler),
    setInputRestrictionNoticeHandler: (handler) => registerInputRestrictionNoticeSink(editor.view, handler),
    loadMarkdown(md: string) {
      if (!prepareDocumentReplace('core-document-load')) return false
      markdownIoController.loadMarkdown(md)
      finishDocumentReplace()
      return true
    },
    setReadOnly(readOnly: boolean) {
      editor.setEditable(!readOnly)
      inputSurfaceIntegration?.sync()
    },

    setFrontmatterPrefix(prefix: string) {
      if (prefix !== markdownIoController.getFrontmatterPrefix()) markdownVersion.invalidate()
      markdownIoController.setFrontmatterPrefix(prefix)
    },

    saveMarkdown(): string {
      return markdownIoController.saveMarkdown()
    },

    getMarkdownVersion: () => markdownVersion.read(editor.state.doc, readLineBreakPolicy(), documentMarkdownOptions.preserveEmptyParagraphs, enableRubyFlag),
    readPendingParagraphText: () => paragraphPlainControllerRef.current?.readPendingText() ?? null,
    readRetainedInputText: () => inputSurfaceIntegration?.readRetainedText() ?? null,
    peekMarkdown(): string {
      return markdownIoController.peekMarkdown()
    },
    peekMarkdownForPageViewer: () => readLineBreakPolicy() !== 'commonmark-strict' ? markdownIoController.peekMarkdown()
      : joinWithFrontmatter(markdownIoController.getFrontmatterPrefix(), serializeStrictForLineReading(editor.state.doc, documentMarkdownOptions)),

    runWithEditorPerfSpan(span, run) {
      return editorInstrumentation.runWithFlushPerfSpan(span, run)
    },
    reset() {
      if (inputSurfaceIntegration && !inputSurfaceIntegration.guardDocumentChange('core-document-reset')) return false
      editorInstrumentation.notifyDocumentChange()
      inputSurfaceIntegration?.documentChanged()
      resetHomeEndState()
      markdownIoController.reset()
      markdownVersion.invalidate()
      documentLineBreakPolicy = readLineBreakPolicy()
      searchController.refreshImmediately()
      inputSurfaceIntegration?.documentLoaded()
      return true
    },

    clearHistory() {
      const freshState = EditorState.create({
        doc: editor.state.doc,
        plugins: editor.state.plugins,
      })
      editor.view.updateState(freshState)
    },

    // EDITOR-TAB-HISTORY1: タブごとの履歴の保持・復元・破棄（features/documentStateController.ts へ委譲）。
    captureDocumentState: (key, markdown, filePath) => documentStateController.capture(key, markdown, filePath),
    restoreDocumentState: (key, expectedMarkdown, filePath) => documentStateController.restore(key, expectedMarkdown, filePath),
    discardDocumentState: (key) => documentStateController.discard(key),
    readDocumentStateDiagnosticsForE2e: () => documentStateController.diagnosticsForE2e(),
    readSourcePreservationDiagnosticsForE2e: () => sourcePreservation.diagnosticsForE2e(),
    injectDocumentStateRestoreFailureForE2e: (kind) => documentStateController.injectRestoreFailureForE2e(kind),

    undoParagraphPlain() {
      paragraphPlainControllerRef.current!.undoOverlay()
    },

    redoParagraphPlain() {
      paragraphPlainControllerRef.current!.redoOverlay()
    },

    selectAllParagraphPlain() {
      paragraphPlainControllerRef.current!.selectAllOverlay()
    },

    setParagraphPlainMode(enabled: boolean): boolean {
      resetHomeEndState()
      return paragraphPlainControllerRef.current!.setMode(enabled)
    },

    toggleParagraphPlainMode(): boolean {
      return paragraphPlainControllerRef.current!.toggleMode()
    },

    isParagraphPlainModeActive(): boolean {
      return paragraphPlainControllerRef.current!.isActive()
    },
    commitParagraphPlainIfActive(): boolean {
      return paragraphPlainControllerRef.current!.commitIfActive()
    },
    hasParagraphPlainPendingOverlayChanges(): boolean { return paragraphPlainControllerRef.current!.hasPendingOverlayChanges() },
    discardParagraphPlainIfActive(): void { paragraphPlainControllerRef.current!.discardIfActive() },
    onParagraphPlainPendingChanges(listener) { return paragraphPlainControllerRef.current!.onPendingChanges(listener) },
    onParagraphPlainModeChange(listener: ParagraphPlainModeListener): () => void { return paragraphPlainControllerRef.current!.onModeChange(listener) },

    getLineBreakPolicy(): LineBreakPolicy {
      return readLineBreakPolicy()
    },

    setLineBreakPolicy(nextPolicy: LineBreakPolicy): LineBreakPolicy {
      return applyLineBreakPolicy(nextPolicy)
    },

    setDocumentMarkdownOptions(
      nextOptions: MarkdownDocumentOptions,
    ): MarkdownDocumentOptions {
      documentMarkdownOptions = {
        preserveEmptyParagraphs: nextOptions.preserveEmptyParagraphs === true,
      }
      return documentMarkdownOptions
    },

    getDocumentMarkdownOptions(): MarkdownDocumentOptions {
      return documentMarkdownOptions
    },

    applyLineBreakPolicyNow(
      nextPolicy: LineBreakPolicy,
      nextOptions?: MarkdownDocumentOptions,
    ): boolean {
      return applyLineBreakPolicyImmediately(nextPolicy, nextOptions)
    },

    onLineBreakPolicyChange(listener: LineBreakPolicyListener): () => void {
      return listenerSubscriptions.onLineBreakPolicyChange(listener)
    },

    onLog(listener: LogListener) {
      return listenerSubscriptions.onLog(listener)
    },

    onSelectionUpdate(listener: SelectionListener) {
      return listenerSubscriptions.onSelectionUpdate(listener)
    },

    onUpdate(listener: UpdateListener) {
      return listenerSubscriptions.onUpdate(listener)
    },
    // EDITOR-SELECTION-CHARCOUNT1: view の state の変化（タブの復元・clearHistory を含む）。受け手は state を読むだけにする。
    onViewStateUpdate(listener: () => void) {
      viewStateListeners.add(listener)
      return () => {
        viewStateListeners.delete(listener)
      }
    },

    getCommandAvailability(): CommandAvailability {
      return commandAvailabilityController.getCommandAvailability()
    },

    toggleHeading(level: number) {
      outlineNavigationController.toggleHeading(level)
    },

    getHeadings(): HeadingInfo[] {
      return outlineNavigationController.getHeadings()
    },

    getHeadingSnapshot(): HeadingUiSnapshot {
      return outlineNavigationController.getHeadingSnapshot()
    },

    getActiveHeadingIndex(): number {
      return outlineNavigationController.getActiveHeadingIndex()
    },

    onFoldChange(listener: UpdateListener): () => void {
      return listenerSubscriptions.onFoldChange(listener)
    },

    getEditorState() {
      return editor.state
    },

    toggleHeadingFold(pos: number) {
      outlineNavigationController.toggleHeadingFold(pos)
    },

    getFoldedHeadingPositions(): Set<number> {
      return outlineNavigationController.getFoldedHeadingPositions()
    },

    unfoldAll() {
      outlineNavigationController.unfoldAll()
    },

    scrollToPos(pos: number) {
      outlineNavigationController.scrollToPos(pos)
    },

    captureViewportAnchor() {
      return captureViewportAnchor(editor.view)
    },

    restoreViewportAnchor(anchor) {
      typewriterModeController?.noteJumpNavigationSuppress('viewport-restore')
      restoreViewportAnchor(editor.view, anchor)
    },

    scrollEditorSurfaceToRatio(ratio: number) {
      typewriterModeController?.noteJumpNavigationSuppress('programmatic-scroll')
      scrollEditorSurfaceToRatio(editor.view, ratio)
    },

    scrollEditorSurfaceToTextOffset(textOffset: number): boolean {
      typewriterModeController?.noteJumpNavigationSuppress('programmatic-scroll')
      return scrollEditorSurfaceToTextOffset(editor.view, textOffset)
    },

    getHeadingPreview(pos: number): string {
      return outlineNavigationController.getHeadingPreview(pos)
    },

    jumpToPreviousHeading(): boolean {
      return outlineNavigationController.jumpToPreviousHeading()
    },

    jumpToNextHeading(): boolean {
      return outlineNavigationController.jumpToNextHeading()
    },

    toggleCurrentHeadingFold(): boolean {
      return outlineNavigationController.toggleCurrentHeadingFold()
    },

    // --- Search / Replace ---

    setSearchQuery(query: string, caseSensitive: boolean): number {
      return searchController.setSearchQuery(query, caseSensitive)
    },

    searchNext(): number {
      return searchController.searchNext()
    },

    searchPrev(): number {
      return searchController.searchPrev()
    },

    replaceCurrentMatch(replacement: string): number {
      return searchController.replaceCurrentMatch(replacement)
    },

    replaceAllMatches(replacement: string): number {
      return searchController.replaceAllMatches(replacement)
    },

    closeSearch() {
      searchController.closeSearch()
    },

    getSearchState(): SearchState {
      return getSearchStateSnapshot()
    },

    onSearchStateChange(listener: SearchStateListener): () => void {
      return listenerSubscriptions.onSearchStateChange(listener)
    },

    setEnableRuby(enabled: boolean) {
      enableRubyFlag = enabled
    },

    isRubyEnabled(): boolean {
      return enableRubyFlag
    },
    isComposing(): boolean { return isCompositionActive() },
    isHostImeComposing(): boolean { return isComposing || editor.view.composing },
    setAutoTcyOptions(options) {
      const refreshRequest = autoTcyRuntimeController.setOptions(options)
      if (!refreshRequest) return
      editor.view.dispatch(editor.state.tr
        .setMeta('nyozeAutoTcyRefresh', refreshRequest.payload)
        .setMeta('addToHistory', refreshRequest.addToHistory))
    },

    focusEditor() {
      editor.commands.focus()
    },

    /**
     * EDITOR-SURFACE-DOCUMENT-END-CARET1: 本文末尾以降の編集面余白 click 用の限定 API。
     *
     * 文書末尾は `Selection.atEnd(doc)` で **PM state から**求める（click 座標から
     * 存在しない文字位置を推測しない）。selection だけを動かす transaction を 1 回
     * 出し、`addToHistory: false` で Undo/Redo へ余計な履歴を積まない。本文・
     * Markdown・frontmatter は書き換えないので docChanged は立たず dirty にもならない。
     *
     * fail-closed:
     * - read-only / internal 文書（`editor.isEditable === false`）では何もしない。
     * - composition 中（local session / host IME）は何もしない。
     * 既に末尾なら transaction を出さず focus だけ戻す。
     *
     * 「今回の gesture が drag だったか」は selection の形では判定できない（Shift+Arrow や
     * 過去の drag で残った range と区別が付かない）。その証明は click 境界側の
     * pointerdown 起点が持ち、ここでは呼ばれたら文書末尾へ collapse する。
     */
    placeCaretAtDocumentEnd() {
      if (!editor.isEditable) return false
      if (isCompositionActive() || editor.view.composing) return false
      try {
        const end = Selection.atEnd(editor.state.doc)
        if (!editor.state.selection.eq(end)) {
          const tr = editor.state.tr.setSelection(end).scrollIntoView()
          tr.setMeta('addToHistory', false)
          editor.view.dispatch(tr)
        }
      } catch {
        return false
      }
      editor.commands.focus()
      return true
    },

    /**
     * FILE-EXPLORER-CREATE-DELETE-FOCUS1: 現在の正規 focus owner へ戻す限定 API。
     * live state だけを読み token / epoch / timer は持たず、実 focus は host PM の
     * `commands.focus()`（PIS では入力面）だけで行う。本文 / selection / dirty は変えない。
     * 既に誰かが focus を持っていれば奪わない。
     */
    focusCurrentEditingOwner(handoffFrom, options) {
      const ownerDocument = editor.view.dom.ownerDocument
      const decision = resolveEditingFocusRestore({
        focusVacant: isEditingFocusHandoffAllowed(
          ownerDocument.activeElement,
          handoffFrom ?? null,
          // handoff 要求（文書 open）のときだけ OS focus を要求する。引数なしの
          // 削除フロー復帰は FILE-EXPLORER-CREATE-DELETE-FOCUS1 の契約のまま
          // （Windows の native 削除確認直後の復帰を hasFocus() で塞がない）。
          handoffFrom === undefined ? true : ownerDocument.hasFocus(),
        ),
        hostRootConnected: editor.view.dom.isConnected === true,
        hostComposing: editor.view.composing === true,
      })
      if (decision.target === 'skip') return 'skipped'
      if (!options?.keepScroll) editor.commands.focus()
      else if ((getInputSurfaceFocusPort(editor.view.dom)?.restoreEditorFocus() ?? 'none') === 'none') editor.view.focus()
      return 'host-editor'
    },

    captureSearchCloseFocusRestore() {
      searchCloseFocusRestoreEpoch = nextSearchCloseFocusRestoreEpoch(searchCloseFocusRestoreEpoch)
      const token = {
        epoch: searchCloseFocusRestoreEpoch,
        coreInstanceId: searchCloseFocusRestoreCoreInstanceId,
      }
      emitSearchCloseFocusTraceForTest('capture-search-close-focus-restore', {
        epoch: token.epoch,
        coreInstanceId: token.coreInstanceId,
      })
      return token
    },

    cancelSearchCloseFocusRestore() {
      searchCloseFocusRestoreEpoch = nextSearchCloseFocusRestoreEpoch(searchCloseFocusRestoreEpoch)
      emitSearchCloseFocusTraceForTest('cancel-search-close-focus-restore', {
        epoch: searchCloseFocusRestoreEpoch,
        coreInstanceId: searchCloseFocusRestoreCoreInstanceId,
      })
    },

    applySearchCloseFocusRestore(token: SearchCloseFocusRestoreToken) {
      const ownerDocument = editor.view.dom.ownerDocument
      const active = ownerDocument.activeElement
      const searchRoot = ownerDocument.querySelector('.search-bar')
      const hostRoot = editor.view.dom
      const focusOwner = classifySearchCloseFocusOwner({
        activeElement: active,
        searchContainsActive: Boolean(searchRoot && active && searchRoot.contains(active)),
        hostContainsActive: Boolean(active && hostRoot.contains(active)),
      })
      const decision = resolveSearchCloseFocusRestore({
        token,
        currentEpoch: searchCloseFocusRestoreEpoch,
        currentCoreInstanceId: searchCloseFocusRestoreCoreInstanceId,
        focusOwner,
      })
      emitSearchCloseFocusTraceForTest('apply-search-close-focus-restore', {
        epoch: token.epoch,
        currentEpoch: searchCloseFocusRestoreEpoch,
        coreInstanceId: searchCloseFocusRestoreCoreInstanceId,
        tokenCoreInstanceId: token.coreInstanceId,
        decision: decision.action,
        reason: decision.reason,
        focusOwner,
      })
      if (decision.action === 'skip') return
      emitSearchCloseFocusTraceForTest('focus-restore-host-editor', {
        decision: decision.action,
      })
      editor.commands.focus()
    },

    syncTypewriterRuntimeState() {
      typewriterModeController?.syncRuntimeState()
      inputSurfaceIntegration?.sync()
    },

    nudgeDecorationsRefresh() {
      const tr = editor.state.tr.setMeta('addToHistory', false)
      editor.view.dispatch(tr)
    },
    scheduleVisualFocusCurrentLineUpdate() {
      visualFocusCurrentLineController?.scheduleUpdate()
    },
    schedulePseudoCaretUpdate() {
      pseudoCaretController?.scheduleUpdate()
    },
    refreshInputSurfaceDisplay() { inputSurfaceIntegration?.displayChanged() },
    getNavigationPerformanceSnapshotForE2e: () => editorInstrumentation.getNavigationPerformanceSnapshotForE2e(),
    destroy() {
      searchCloseFocusRestoreEpoch = nextSearchCloseFocusRestoreEpoch(searchCloseFocusRestoreEpoch)
      if (inputSurfaceIntegration && !inputSurfaceIntegration.guardDocumentChange('core-destroy')) return false
      editorInstrumentation.destroy()
      inputSurfaceLifecycle.destroy()
      unsubscribeTypewriterParagraphPlainMode()
      visualFocusCurrentLineController?.destroy()
      visualFocusCurrentLineController = null
      pseudoCaretController?.destroy()
      pseudoCaretController = null
      typewriterModeController?.destroy()
      searchController.destroy()
      paragraphPlainControllerRef.current!.destroy()
      unregisterMacosArrowScrollClampHost?.()
      unregisterMacosArrowScrollClampHost = null
      unbindDomEvents()
      if (editorSurface && wheelScrollController) editorSurface.removeEventListener('wheel', wheelScrollController.onWheel)
      wheelScrollController?.destroy()
      foldTooltipController.destroy()
      noteAnchorPreviewController?.destroy()
      noteAnchorPreviewController = null
      noteAnchorHoverPreviewController?.destroy()
      noteAnchorHoverPreviewController = null
      noteAnchorJumpController?.destroy()
      noteAnchorJumpController = null
      listenerSubscriptions.clearAll()
      viewStateListeners.clear()
      rubyOverlay?.destroy()
      detachEditMarks()
      editor.destroy()
      return true
    },
  }
  return handle
}
