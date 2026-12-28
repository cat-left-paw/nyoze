import { useEffect } from "react";
import { getInputPath, readInputPathDiagnostics, readInputStrategyCapability } from '../../editor-core/features/inputSurface/inputPathRuntime'
import { getActiveRubyOverlayForE2e } from '../../editor-core/features/rubyOverlay'
import { listDocumentActionParticipantIdsForE2e } from '../../editor-core/features/documentActionBarrier'
import { hasPendingSpecialInlineBoundaryInput, snapshotSpecialInlineBoundaryCompositionPendingForE2e } from "../../editor-core/extensions/specialInlineBoundarySentinel";
import {
  consumeSpecialInlineDiagLines,
  setSpecialInlineBoundaryDiagEnabled,
} from "../../editor-core/features/specialInlineBoundaryDiagnostics";
import type { SpecialInlineAdjacentPmInspection } from "../../editor-core/types";
import type {
  EditMenuCommandResult,
  EditMenuOperation,
} from "../../editor-core/features/editMenuCommandState";
import {
  computeMacosArrowScrollClampOffsets,
  shouldGateMacosArrowScrollClamp,
} from "../../editor-core/features/macosArrowScrollClamp";
import type { MacosArrowScrollClampGateInput } from "../../editor-core/features/macosArrowScrollClamp";
import {
  destroyImeCompositionLatencyProbe,
  isImeCompositionLatencyProbeActive,
  reportImeCompositionLatencyProbe,
  resetImeCompositionLatencyProbe,
  snapshotImeCompositionLatencyProbe,
  startImeCompositionLatencyProbe,
  stopImeCompositionLatencyProbe,
} from "../../editor-core/features/imeCompositionLatencyProbeHost";
import type { SavedFileStat } from "../utils/externalEditConflict";
import { getPathBaseName } from "../utils/path";
import type { ActiveTabLoadResult, TabAddResult } from "./useTabManager";
import type { EditorTab } from "./useAppUiState";
import type { EditorSessionHydrationStatus } from "./useEditorSession";
import { getUiText } from "../i18n/uiText";
import { getShortcutReferenceContent } from "../internalDocs/getShortcutReferenceContent";
import { setChapterBoundaryHideDelayMsForE2e } from "../utils/editorChapterBoundaryVisibility";
import {
  armSaveCompletionHoldForE2e, releaseSaveCompletionHoldForE2e, snapshotSaveCompletionHoldForE2e,
  armSaveCompletionMarkdownMeasurementForE2e, snapshotSaveCompletionMarkdownMeasurementForE2e,
  armSavedStatPatchHoldForE2e,
  armTabLeaveSnapshotApplyHoldForE2e,
  releaseSavedStatPatchHoldForE2e,
  releaseTabLeaveSnapshotApplyHoldForE2e,
  snapshotSavedStatPatchHoldForE2e,
  snapshotTabLeaveSnapshotApplyHoldForE2e,
  armRestoreTabFailureForE2e,
} from "../utils/savedStatPatchLatchForE2e";
import {
  armDocumentAutoSaveCompletionHoldForE2e, releaseDocumentAutoSaveCompletionHoldForE2e,
  setDocumentAutoSaveClockScaleForE2e, snapshotDocumentAutoSaveForE2e,
} from "../autosave/documentAutoSaveForE2e";
import {
  armExplorerTrashHoldForE2e,
  releaseExplorerTrashHoldForE2e,
  snapshotExplorerTrashHoldForE2e,
} from "../utils/fileExplorerTrashLatchForE2e";

type UseE2eBridgeOptions = {
  loadIntoActiveTab: (
    filePath: string | null,
    title: string,
    content: string,
    savedStat?: SavedFileStat,
    options?: { reload?: boolean },
  ) => Promise<ActiveTabLoadResult>;
  openFileInNewTab: (
    filePath: string | null,
    title: string,
    content: string,
    savedStat?: SavedFileStat,
  ) => Promise<TabAddResult>;
  flushImeCompositionSideEffects: (reason: string) => void;
  showTabLimitNotice: () => void;
  /** When set, E2E can open a fixture directory as the File Explorer root (NYOZE_E2E only). */
  setExplorerRootForE2e?: (rootDir: string) => void;
  /** When set, E2E can sync library registry + explorer after fixture setup. */
  onLibraryActivatedForE2e?: (activeRoot: string) => void;
  reloadLibraryRegistryForE2e?: () => void;
  inspectSpecialInlineAdjacentCaretPm?: () => SpecialInlineAdjacentPmInspection | null;
  /**
   * P2-G2b E2E: `EditorCoreHandle.peekMarkdown()` の読み取り専用入口。
   * live PM state を保存せずに serialize するだけで、PM Doc / file / IPC には
   * 一切触れない。E2E は返り値を診断へ出さず文字列比較にだけ使うこと。
   */
  peekCoreMarkdownForE2e?: () => string | null;
  /**
   * P2-G1a: `EditorCoreHandle.routeEditMenuCommand()` の**実経路**入口（NYOZE_E2E only）。
   * integration port → controller port → 既存 P2-D1 adapter を実 instance で通す。
   * 製品の Edit menu はまだ native role なので、この入口が唯一の実経路検証手段になる。
   */
  routeEditMenuCommandForE2e?: (
    operation: EditMenuOperation,
  ) => EditMenuCommandResult | null;
  runEditorUndoRedoForE2e?: (operation: 'undo' | 'redo') => boolean;
  getNavigationPerformanceSnapshotForE2e?: () => ReturnType<
    import('../../editor-core/features/editorInstrumentation').EditorInstrumentationHandle['getNavigationPerformanceSnapshotForE2e']
  >;
  /** EDITOR-INTERACTION-PERF1: canonical host composition authorityのread-only E2E入口。 */
  getHostImeCompositionActiveForE2e?: () => boolean;
  /** Toggle pseudo caret overlay at runtime (NYOZE_E2E only). */
  setPseudoCaretEnabledForE2e?: (on: boolean) => void;
  /** Set pseudo caret thickness at runtime (NYOZE_E2E only). */
  setPseudoCaretThicknessForE2e?: (px: number) => void;
  /** Toggle pseudo caret blink at runtime (NYOZE_E2E only). */
  setPseudoCaretBlinkEnabledForE2e?: (on: boolean) => void;
  /** Opens or focuses the fixed shortcut-reference tab (NYOZE_E2E). */
  openOrFocusShortcutReferenceTab?: (args: {
    title: string;
    markdown: string;
    bundleKey: "ja" | "en";
  }) => Promise<TabAddResult>;
  documentLeaveTabsForE2e?: {
    tabs: readonly EditorTab[];
    activeTabId: string;
    switchTo: (tabId: string) => Promise<"switched" | "cancelled">;
    add: () => Promise<TabAddResult>;
    close: (tabId: string) => Promise<void>;
  };
  getEditorSessionStatusForE2e?: () => EditorSessionHydrationStatus;
  /** EDITOR-TAB-HISTORY1: capsule の診断と、戻すときの post-check の失敗の注入（試験専用）。 */
  readDocumentStateDiagnosticsForE2e?: () => import('../../editor-core/features/documentStateCapsule').DocumentStateDiagnostics | null;
  injectDocumentStateRestoreFailureForE2e?: (kind: 'post-check' | null) => void;
  /** MD-SOURCE-PRESERVE1: 元の文字列で書いた子の数・境目の確かめ・全体を今どおりに倒した理由（試験専用の読み取り）。 */
  readSourcePreservationDiagnosticsForE2e?: () => import('../../editor-core/features/sourcePreservationController').SourcePreservationDiagnostics | null;
  /** PUBLICATION-EXPORT-S1: 今の文書の読み方（試験専用の読み取り。外部出力の入力の境界の E2E が使う）。 */
  readExportReadSettingsForE2e?: () => E2eExportReadSettings | null;
};

/** PUBLICATION-EXPORT-S1: `__NYOZE_E2E__.exportReadSettings()` の値。 */
export type E2eExportReadSettings = {
  lineBreakPolicy: import('../../editor-core/types').LineBreakPolicy;
  markdownOptions: import('../../editor-core/types').MarkdownDocumentOptions;
  enableRuby: boolean;
};

export function useE2eBridge({
  loadIntoActiveTab,
  openFileInNewTab,
  flushImeCompositionSideEffects,
  showTabLimitNotice,
  setExplorerRootForE2e,
  onLibraryActivatedForE2e,
  reloadLibraryRegistryForE2e,
  inspectSpecialInlineAdjacentCaretPm,
  peekCoreMarkdownForE2e,
  routeEditMenuCommandForE2e,
  runEditorUndoRedoForE2e,
  getNavigationPerformanceSnapshotForE2e,
  getHostImeCompositionActiveForE2e,
  openOrFocusShortcutReferenceTab,
  documentLeaveTabsForE2e,
  setPseudoCaretEnabledForE2e,
  setPseudoCaretThicknessForE2e,
  setPseudoCaretBlinkEnabledForE2e,
  getEditorSessionStatusForE2e,
  readDocumentStateDiagnosticsForE2e,
  injectDocumentStateRestoreFailureForE2e,
  readSourcePreservationDiagnosticsForE2e,
  readExportReadSettingsForE2e,
}: UseE2eBridgeOptions) {
  useEffect(() => {
    const bridge = window.nyozeBridge?.e2e;
    // main の `MAIN_E2E_ENABLED`（`NYOZE_E2E` かつ非 packaged）が true のときだけ
    // preload が bridge を expose し、`enabled` に true を載せる。packaged build では
    // ここで抜けるため `window.__NYOZE_E2E__` 自体が構築されず、IME latency probe を
    // 含むすべての診断入口が存在しない。
    if (!bridge || bridge.enabled !== true) return;
    const waitForNextPaint = () =>
      new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });

    const readDocumentFixture = async (filePath: string) => {
      const fixture = await bridge.readDocumentFixture(filePath);
      if (!fixture) return null;
      return {
        content: fixture.content,
        savedStat: fixture.savedStat,
        title: getPathBaseName(filePath),
      };
    };

    window.__NYOZE_E2E__ = {
      snapshotSpecialInlineBoundaryCompositionPendingForE2e,
      setSpecialInlineBoundaryDiagEnabled: (on: boolean) => {
        setSpecialInlineBoundaryDiagEnabled(on);
      },
      flushSpecialInlineBoundaryDiagLogs: () => consumeSpecialInlineDiagLines(),
      inspectSpecialInlineAdjacentCaretPm:
        inspectSpecialInlineAdjacentCaretPm ?? (() => null),
      // P2-G2b: live PM markdown の読み取り専用 peek。保存しない・IPC を持たない。
      peekMarkdown: () => peekCoreMarkdownForE2e?.() ?? null,
      // P2-G1a: Edit menu routing port の実経路（integration → controller → P2-D1 adapter）。
      routeEditMenuCommand: (operation: EditMenuOperation) =>
        routeEditMenuCommandForE2e?.(operation) ?? null,
      runEditorUndoRedo: (operation: 'undo' | 'redo') =>
        runEditorUndoRedoForE2e?.(operation) ?? false,
      // EDITOR-RUBY-OVERLAY-P0: 試作の層の読み取り（試験専用）。flag OFFのときは null / []。
      rubyOverlay: {
        diagnostics: (reset?: boolean) => getActiveRubyOverlayForE2e()?.diagnostics(reset) ?? null,
        entries: () => getActiveRubyOverlayForE2e()?.entries() ?? [],
      },
      // PIS-S10-ENTRY1a: 入力の方式の読み取り（試験専用。製品のport・bridgeへは載せない）。
      inputPath: {
        capability: () => ({ ...readInputStrategyCapability() }),
        current: () => getInputPath(),
        documentActionParticipants: () => listDocumentActionParticipantIdsForE2e(),
        diagnostics: () => readInputPathDiagnostics(),
        hostPendingInput: () => {
          const host = document.querySelector('.editor-core-host > .ProseMirror') as (HTMLElement & { editor?: { view: import('@tiptap/pm/view').EditorView } }) | null
          return host?.editor ? hasPendingSpecialInlineBoundaryInput(host.editor.view) : false
        },
      },
      longDocNavigationPerformance: {
        snapshot: () => getNavigationPerformanceSnapshotForE2e?.() ?? null,
      },
      hostImeComposition: {
        active: () => getHostImeCompositionActiveForE2e?.() ?? false,
      },
      setPseudoCaretEnabledForE2e: setPseudoCaretEnabledForE2e ?? (() => {}),
      setPseudoCaretThicknessForE2e: setPseudoCaretThicknessForE2e ?? (() => {}),
      setPseudoCaretBlinkEnabledForE2e: setPseudoCaretBlinkEnabledForE2e ?? (() => {}),
      setChapterBoundaryHideDelayMsForE2e: (delayMs: number) => {
        setChapterBoundaryHideDelayMsForE2e(delayMs);
      },
      saveCompletionHold: { arm: armSaveCompletionHoldForE2e, release: releaseSaveCompletionHoldForE2e, snapshot: snapshotSaveCompletionHoldForE2e,
        measureNextMarkdown: armSaveCompletionMarkdownMeasurementForE2e, markdownMeasurement: snapshotSaveCompletionMarkdownMeasurementForE2e },
      // DOCUMENT-AUTOSAVE1: 「N 分ごと」を短くする口、自動保存の完了を止める口、読み取り。
      documentAutoSave: {
        setClockScale: setDocumentAutoSaveClockScaleForE2e, snapshot: snapshotDocumentAutoSaveForE2e,
        completionHold: { arm: armDocumentAutoSaveCompletionHoldForE2e, release: releaseDocumentAutoSaveCompletionHoldForE2e },
      },
      savedStatPatchHold: {
        arm: () => armSavedStatPatchHoldForE2e(),
        release: () => releaseSavedStatPatchHoldForE2e(),
        snapshot: () => snapshotSavedStatPatchHoldForE2e(),
      },
      explorerTrashHold: {
        arm: () => armExplorerTrashHoldForE2e(),
        release: () => releaseExplorerTrashHoldForE2e(),
        snapshot: () => snapshotExplorerTrashHoldForE2e(),
      },
      tabLeaveSnapshotApplyHold: {
        arm: () => armTabLeaveSnapshotApplyHoldForE2e(),
        release: () => releaseTabLeaveSnapshotApplyHoldForE2e(),
        snapshot: () => snapshotTabLeaveSnapshotApplyHoldForE2e(),
      },
      establishFixtureWorkspace: async (dir: string) => {
        const establish = window.nyozeBridge?.e2e?.establishWorkspaceRoot;
        if (!establish || !setExplorerRootForE2e) return false;
        const root = await establish(dir);
        if (!root) return false;
        onLibraryActivatedForE2e?.(root);
        reloadLibraryRegistryForE2e?.();
        setExplorerRootForE2e(root);
        return true;
      },
      establishLibrariesFixture: async (payload: {
        libraryRoots: string[];
        activeRoot: string;
      }) => {
        const establish = window.nyozeBridge?.e2e?.establishLibrariesFixture;
        if (!establish || !setExplorerRootForE2e) return false;
        const result = await establish(payload);
        if (!result.ok) return false;
        onLibraryActivatedForE2e?.(result.activeRoot);
        reloadLibraryRegistryForE2e?.();
        setExplorerRootForE2e(result.activeRoot);
        return true;
      },
      queueOpenPathResult: async (payload: {
        kind: "file" | "directory";
        path: string;
      }) => {
        const queue = window.nyozeBridge?.e2e?.queueOpenPathResult;
        if (!queue) return false;
        const result = await queue(payload);
        return result.ok;
      },
      dispatchMenuCommand: async (command: string) => {
        const dispatch = window.nyozeBridge?.e2e?.dispatchMenuCommand;
        if (!dispatch) return false;
        return dispatch(command);
      },
      loadFileIntoActiveTab: async (filePath: string) => {
        const fixture = await readDocumentFixture(filePath);
        if (!fixture) return false;
        flushImeCompositionSideEffects("e2e-load-into-active-tab");
        const result = await loadIntoActiveTab(
          filePath,
          fixture.title,
          fixture.content,
          fixture.savedStat,
          { reload: true },
        );
        await waitForNextPaint();
        return result;
      },
      openFileInNewTab: async (filePath: string) => {
        const fixture = await readDocumentFixture(filePath);
        if (!fixture) return false;
        flushImeCompositionSideEffects("e2e-open-file-in-new-tab");
        const result = await openFileInNewTab(
          filePath,
          fixture.title,
          fixture.content,
          fixture.savedStat,
        );
        if (result === "tab-limit") showTabLimitNotice();
        await waitForNextPaint();
        return result;
      },
      openShortcutReferenceDoc:
        openOrFocusShortcutReferenceTab === undefined
          ? undefined
          : async () => {
              flushImeCompositionSideEffects("e2e-shortcut-reference");
              const title = getUiText("en", "help.shortcutsReference");
              const { markdown, bundleKey } =
                getShortcutReferenceContent("en");
              const result = await openOrFocusShortcutReferenceTab({
                title,
                markdown,
                bundleKey,
              });
              if (result === "tab-limit") showTabLimitNotice();
              await waitForNextPaint();
              return result;
            },
      documentLeaveTabs: {
        snapshot: () => (documentLeaveTabsForE2e?.tabs ?? []).map((tab) => ({
          id: tab.id,
          documentInstanceId: tab.documentInstanceId,
          cleanMarkdownSnapshot: tab.cleanMarkdownSnapshot,
          title: tab.title,
          dirty: tab.dirty,
          filePath: tab.filePath,
          markdownSnapshot: tab.markdownSnapshot,
          savedStat: tab.savedStat,
          internalDocId: tab.internalDocId,
          active: tab.id === documentLeaveTabsForE2e?.activeTabId,
        })),
        switchTo: (tabId: string) =>
          documentLeaveTabsForE2e?.switchTo(tabId) ?? Promise.resolve("cancelled"),
        add: () => documentLeaveTabsForE2e?.add() ?? Promise.resolve("cancelled"),
        close: async (tabId: string) => {
          await documentLeaveTabsForE2e?.close(tabId);
        },
      },
      editorSession: {
        snapshot: () =>
          getEditorSessionStatusForE2e?.() ?? {
            hydrated: false,
            source: "pending",
            restoredTabCount: 0,
            lastPersistedRevision: 0,
          },
      },
      // EDITOR-TAB-HISTORY1: 試験専用の診断と失敗の注入。製品の判断に使わない。
      documentState: {
        snapshot: () => readDocumentStateDiagnosticsForE2e?.() ?? null,
        injectRestoreFailure: (kind: 'post-check' | null) => {
          injectDocumentStateRestoreFailureForE2e?.(kind);
        },
        armRestoreTabFailure: () => armRestoreTabFailureForE2e(),
      },
      // MD-SOURCE-PRESERVE1: 試験専用の診断（保存のたびの、元の文字列で書いた子の数など）。製品の判断に使わない。
      sourcePreservation: {
        snapshot: () => readSourcePreservationDiagnosticsForE2e?.() ?? null,
      },
      // PUBLICATION-EXPORT-S1: 今の文書の読み方（試験専用。製品の判断に使わない）。
      exportReadSettings: () => readExportReadSettingsForE2e?.() ?? null,
      // Slice 0: baseline / 将来 PoC 共通の IME composition latency probe。
      // 起動されるまで listener / PerformanceObserver / rAF / timer を作らない。
      imeLatencyProbe: {
        start: (probeOptions?: {
          mode?: string;
          targetSelector?: string;
          maxSamples?: number;
          pendingTimeoutMs?: number;
        }) => startImeCompositionLatencyProbe(probeOptions),
        stop: (reason?: string) => stopImeCompositionLatencyProbe(reason),
        reset: (reason?: string) => resetImeCompositionLatencyProbe(reason),
        snapshot: () => snapshotImeCompositionLatencyProbe(),
        report: (reportOptions?: { pendingTimeoutMs?: number }) =>
          reportImeCompositionLatencyProbe(reportOptions),
        destroy: (reason?: string) => destroyImeCompositionLatencyProbe(reason),
        isActive: () => isImeCompositionLatencyProbeActive(),
      },
      macosArrowScrollClampE2eEvaluate: (payload: {
        gate: MacosArrowScrollClampGateInput;
        beforeTop: number;
        beforeLeft: number;
        afterTop: number;
        afterLeft: number;
        clientWidth: number;
        clientHeight: number;
      }) => {
        const host = {
          scrollTop: payload.afterTop,
          scrollLeft: payload.afterLeft,
          clientWidth: payload.clientWidth,
          clientHeight: payload.clientHeight,
        } as HTMLElement;
        const offsets = computeMacosArrowScrollClampOffsets(
          host,
          payload.beforeTop,
          payload.beforeLeft,
        );
        return {
          shouldGate: shouldGateMacosArrowScrollClamp(payload.gate),
          ...offsets,
        };
      },
    };

    return () => {
      // NOTE: ここで probe を destroy しないこと。この effect は依存 callback の
      // 再生成（dirty 化・タブ操作など）で普通に再実行されるため、cleanup で
      // 破棄すると計測中の session が黙って消える。probe の寿命は E2E からの
      // 明示 start / destroy だけで管理する（start されるまで listener は 0）。
      // savedStat patch latch も同じ理由でここでは解放しない。
      delete window.__NYOZE_E2E__;
    };
  }, [
    flushImeCompositionSideEffects,
    inspectSpecialInlineAdjacentCaretPm,
    peekCoreMarkdownForE2e,
    routeEditMenuCommandForE2e,
    runEditorUndoRedoForE2e,
    getNavigationPerformanceSnapshotForE2e,
    getHostImeCompositionActiveForE2e,
    loadIntoActiveTab,
    openFileInNewTab,
    openOrFocusShortcutReferenceTab,
    documentLeaveTabsForE2e,
    setExplorerRootForE2e,
    onLibraryActivatedForE2e,
    reloadLibraryRegistryForE2e,
    setPseudoCaretEnabledForE2e,
    setPseudoCaretThicknessForE2e,
    setPseudoCaretBlinkEnabledForE2e,
    showTabLimitNotice,
    getEditorSessionStatusForE2e,
    readDocumentStateDiagnosticsForE2e,
    injectDocumentStateRestoreFailureForE2e,
    readSourcePreservationDiagnosticsForE2e,
    readExportReadSettingsForE2e,
  ]);
}
