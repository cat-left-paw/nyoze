import { createDocumentInstanceId, matchesDocumentIdentity, type DocumentIdentity } from "../utils/saveTargetIdentity";
import { useCallback, useRef } from "react";
import type { RefObject } from "react";
import type {
  EditorCoreHandle,
  MarkdownDocumentOptions,
} from "../../editor-core/types";
import type { FrontmatterFields } from "../../editor-core/io/frontmatter";
import {
  parseFrontmatterFields,
  splitLeadingFrontmatter,
} from "../../editor-core/io/frontmatter";
import type { LineBreakPolicy } from "../../editor-core/types";
import type { WritingMode } from "../../settings/types";
import type {
  EditorTab,
  ActiveTabPatch,
  LineBreakPolicyTargetTab,
} from "./useAppUiState";
import { generateTabId, generateUntitledName } from "./useAppUiState";
import type { SavedFileStat } from "../utils/externalEditConflict";
import { isSameDocumentPath, resolveActiveDocumentReopen, type ReopenRow } from "../utils/reopenActiveDocument";
import { hasPayloadBearingDocumentActionState } from "../../editor-core/features/documentActionBarrier";
import { countBodyCharacters } from "../utils/countBodyCharacters";
import {
  buildTabLeaveContentFields,
  resolveTabLeaveDirtyState,
  applyTabLeaveSnapshotOntoCurrentTab,
} from "./tabLeaveSnapshot";
import {
  deferTabLeaveSnapshotApplyForE2e,
  consumeRestoreTabFailureForE2e,
} from "../utils/savedStatPatchLatchForE2e";
import {
  shouldGuardSourceModeBeforeTabClose,
  type GuardResult,
} from "./sourceModeDraftGuard";
import { detectEol } from "../../editor-core/io/eolHelper";
import {
  prepareDocumentLeave,
  proveDocumentLeaveAfterBarrier,
  resolveDocumentLeaveDerivedDirty,
  resolveDocumentLeavePromptAuthority,
  type DocumentLeaveCapture,
  type DocumentLeaveDirtyNotice,
  type DocumentLeaveOperation,
  type DocumentLeaveProof,
} from "./documentLeaveSafety";
import {
  applyFileExplorerDeleteTabFinalizePlan,
  demoteFileExplorerDeleteTabFinalizePlanToDetach,
  gateFileExplorerDeleteTabPreflight,
  isFileExplorerDeleteDocumentActionReady,
  proveFileExplorerDeleteTabPlan,
  resolveFileExplorerDeleteTabFinalizePlan,
  resolveFileExplorerDeleteTabPreflight,
  type FileExplorerDeleteTabFinalizePlan,
  type FileExplorerDeleteTabFinalizeResult,
  type FileExplorerDeleteTabPlan,
  type FileExplorerDeleteTabPreflight,
  type FileExplorerDeleteTabState,
  type FileExplorerDeleteDocumentActionReason,
} from "../utils/fileExplorerDeleteTabPlan";
import {
  createShortcutReferenceEditorTab,
  deriveShortcutReferenceTabCore,
} from "../internalDocs/createShortcutReferenceTab";
import { SHORTCUT_REFERENCE_INTERNAL_DOC_ID } from "../internalDocs/internalDocIds";
import type { ShortcutBundleKey } from "../internalDocs/resolveShortcutBundleKey";
import type { RecoveryOpened } from "../recovery/recoveryRestore";
import { buildRecoveredTab, decideRecoveryPlacement } from "../recovery/recoveryRestoreTab";

export type TabManagerDeps = {
  coreRef: RefObject<EditorCoreHandle | null>;
  recovery: import("./useDocumentAutoSave").DocumentNotices;
  documentIdentity: import("../utils/saveTargetIdentity").DocumentIdentityState;
  readActiveTabId: () => string;
  tabs: EditorTab[];
  readSynchronizedTabs?: () => EditorTab[];
  activeTabId: string;
  activeTab: EditorTab;
  setActiveTabId: (id: string) => void;
  patchActiveTab: (patch: ActiveTabPatch) => void;
  patchTab: (tabId: string, patch: ActiveTabPatch) => void;
  addTab: (tab: EditorTab) => void;
  removeTab: (tabId: string) => void;
  setTabs: React.Dispatch<React.SetStateAction<EditorTab[]>>;
  setSuppressNextDirty: (value: boolean) => void;
  ensureSafeLineBreakPolicyBeforeDocumentLoad: (options?: {
    targetTabId?: string;
    targetTabSnapshot?: LineBreakPolicyTargetTab;
  }) => boolean;
  closePlainEditModes: () => void;
  refreshHeadings: () => void;
  confirmContinueWithUnsavedChanges: (options?: {
    onDiscard?: () => void;
    forcePrompt?: boolean;
    saveTargetTab?: UnsavedChangesSaveTargetTab;
    documentActionPrepared?: boolean;
    proveBeforeDiskWrite?: () => boolean;
  }) => Promise<boolean>;
  onTabContentLoaded: (
    markdown: string,
    frontmatterFields: FrontmatterFields,
    characterCount: number,
    documentMarkdownOptions: MarkdownDocumentOptions,
  ) => void;
  /** SEC-5: Notify main of the active file path before loading a document. */
  notifyActiveDocumentPath?: (filePath: string | null) => void;
  /** Capture the current editor surface scroll before leaving the active tab. */
  captureEditorScroll: () => Pick<EditorTab, "scrollTop" | "scrollLeft">;
  /** BETA-Q1: Reset editor scroll to document start after loading a new document. */
  resetEditorScroll: () => void;
  /** Restore saved editor scroll when returning to the same tab/document. */
  restoreEditorScroll: (
    position: Pick<EditorTab, "scrollTop" | "scrollLeft">,
  ) => void;
  /** New-tab default writing mode from app settings. */
  defaultWritingMode: WritingMode;
  /** New-tab default line break policy from app settings. */
  defaultLineBreakPolicy: LineBreakPolicy;
  /** BETA-SP1: Source Mode ドラフト消失防止ガード。 */
  guardSourceModeDraft: (options?: {
    onDiscard?: () => void;
    documentActionPrepared?: boolean;
    proveBeforeDiskWrite?: () => boolean;
  }) => Promise<GuardResult>;
  localImeDraftDirtyOwnerTabId: string | null;
  /**
   * FILE-EXPLORER-DELETE-OPEN-TABS1: active 文書の Source Mode draft /
   * Paragraph Plain 未確定 overlay 入力の probe。`tab.dirty` には即時反映されないため、
   * 削除 preflight ではこれも dirty として扱う。
   */
  hasActiveDocumentUncommittedDraft?: () => boolean;
  /** Source Mode の、本文へ入れていない下書き（`guardSourceModeDraft` が確認を出す条件と同じ）。 */
  hasUnappliedSourceDraft?: () => boolean;
  readLocalImeDraftDirtyNotice: () => DocumentLeaveDirtyNotice;
  prepareDocumentAction: (
    reason: DocumentLeaveOperation | FileExplorerDeleteDocumentActionReason,
  ) => { readonly status: string };
  isDocumentActionPending: () => boolean;
  flushDeferredUiSync?: (reason: string) => unknown;
};

/** Maximum number of simultaneously open tabs. */
export const MAX_OPEN_TABS = 12;

/** Result of switchTab to propagate Source Mode guard cancellation. */
export type TabSwitchResult = "switched" | "cancelled";
export type ActiveTabLoadResult =
  | "loaded"
  | "activated-existing"
  | "cancelled";

export type UnsavedChangesSaveTargetTab = Pick<
  EditorTab,
  "id" | "title" | "filePath" | "savedStat" | "eol"
>;

/** Result of addNewTab / openFileInTab to distinguish tab-limit from guard cancel. */
export type TabAddResult = "added" | "tab-limit" | "cancelled";

/** RECOVERY-RESTORE1: 控えを未保存のタブとして入れた結果。入れられなかった時、行と控えはそのまま。 */
export type RecoveredTabResult =
  | { status: "opened"; identity: DocumentIdentity }
  | { status: "tab-limit" | "same-file-dirty" | "cancelled" };

/** FILE-EXPLORER-DELETE-OPEN-TABS1: trash 成功後の tab finalize の結果（正本は pure module）。 */
export type { FileExplorerDeleteTabFinalizeResult };


function makeEmptyTab(
  defaultWritingMode: WritingMode,
  defaultLineBreakPolicy: LineBreakPolicy,
): EditorTab {
  return {
    id: generateTabId(),
    documentInstanceId: createDocumentInstanceId(),
    title: generateUntitledName(),
    dirty: false,
    filePath: null,
    markdownSnapshot: "",
    cleanMarkdownSnapshot: "",
    frontmatterFields: {},
    documentMarkdownOptions: { preserveEmptyParagraphs: false },
    characterCount: 0,
    savedStat: null,
    writingMode: defaultWritingMode,
    writingModeFollowsTypeRecommendation: true,
    lineBreakPolicy: defaultLineBreakPolicy,
    eol: "lf",
    scrollTop: 0,
    scrollLeft: 0,
    viewportAnchorPmPos: null,
    viewportAnchorTextOffset: null,
    viewportAnchorTextTotal: null,
    sourceModeTopOffset: null,
  };
}

export function useTabManager(deps: TabManagerDeps) {
  const switchingRef = useRef(false);
  /**
   * FILE-EXPLORER-DELETE-OPEN-TABS1: File Explorer 削除の操作 lease。
   * `trashItem()` の直前から finalize 完了までの間だけ削除対象 path を保持し、
   * `switchingRef` を握って tab lifecycle 操作を止める。
   */
  const deleteTabLeaseRef = useRef<string | null>(null);

  // Keep a ref to always access the latest deps without re-creating callbacks
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const readDocumentLeaveState = useCallback(() => {
    const d = depsRef.current;
    return {
      activeTabId: d.activeTabId,
      dirtyOwnerTabId: d.localImeDraftDirtyOwnerTabId,
      dirtyNotice: d.readLocalImeDraftDirtyNotice(),
      tabs: d.readSynchronizedTabs?.() ?? d.tabs,
      documentActionPending: d.isDocumentActionPending(),
    };
  }, []);

  const beginDocumentLeave = useCallback(
    (
      operation: DocumentLeaveOperation,
    ): DocumentLeaveProof<EditorTab> => {
      const d = depsRef.current;
      d.flushDeferredUiSync?.(operation);
      return prepareDocumentLeave({
        operation,
        readBeforeBarrier: () => ({
          activeTabId: d.activeTabId,
          dirtyOwnerTabId: d.localImeDraftDirtyOwnerTabId,
          dirtyNotice: d.readLocalImeDraftDirtyNotice(),
        }),
        prepareDocumentAction: d.prepareDocumentAction,
        readAfterBarrier: readDocumentLeaveState,
      });
    },
    [readDocumentLeaveState],
  );

  const reproveDocumentLeave = useCallback(
    (capture: DocumentLeaveCapture): DocumentLeaveProof<EditorTab> =>
      proveDocumentLeaveAfterBarrier({
        capture,
        state: readDocumentLeaveState(),
      }),
    [readDocumentLeaveState],
  );

  const prepareTabLeaveSnapshot = useCallback((
    capture: DocumentLeaveCapture,
  ): EditorTab | null => {
    const d = depsRef.current;
    const core = d.coreRef.current;
    if (!core) return null;
    const proofBeforeSnapshot = reproveDocumentLeave(capture);
    if (!proofBeforeSnapshot.ok || !matchesDocumentIdentity(d.documentIdentity.readEditor(), proofBeforeSnapshot.activeTab)) return null;

    const paragraphPlainOverlayChanged =
      core.hasParagraphPlainPendingOverlayChanges();
    if (!core.commitParagraphPlainIfActive()) return null;

    let markdown: string;
    try {
      markdown = core.peekMarkdown();
    } catch {
      return null;
    }
    const proofAfterSnapshot = reproveDocumentLeave(capture);
    if (!proofAfterSnapshot.ok) return null;
    // EDITOR-TAB-HISTORY1: 同じ Doc・同じ prefix・同じ方針で直列化した `markdown` と一緒に、履歴つきの
    // state を保持する（保持できない場面では false。戻るときは従来の読み込み直し）。
    core.captureDocumentState(
      proofAfterSnapshot.activeTab.id,
      markdown,
      proofAfterSnapshot.activeTab.filePath ?? null,
    );
    const { frontmatterFields, characterCount } =
      buildTabLeaveContentFields(markdown);
    const canonicalDirty = resolveTabLeaveDirtyState({
      internalDocId: proofAfterSnapshot.activeTab.internalDocId,
      paragraphPlainOverlayChanged,
      currentDirty: proofAfterSnapshot.activeTab.dirty,
      cleanMarkdownSnapshot: proofAfterSnapshot.activeTab.cleanMarkdownSnapshot,
      currentMarkdown: markdown,
    });
    const dirty = resolveDocumentLeaveDerivedDirty({
      canonicalDirty,
      capture,
      tabId: proofAfterSnapshot.activeTab.id,
      internalDocument: Boolean(proofAfterSnapshot.activeTab.internalDocId),
    });
    const scrollPosition = d.captureEditorScroll();
    const snapshot: EditorTab = {
      ...proofAfterSnapshot.activeTab,
      dirty,
      markdownSnapshot: markdown,
      frontmatterFields,
      characterCount,
      scrollTop: scrollPosition.scrollTop,
      scrollLeft: scrollPosition.scrollLeft,
    };

    // active IDを後から再解決せず、captureしたsource tabへfunctional updateする。
    // setActiveTabIdと同一React batchになっても元tab snapshotを失わない。
    const applySnapshot = () => {
      d.setTabs((tabs) =>
        tabs.map((tab) =>
          tab.id === capture.activeTabId
            ? applyTabLeaveSnapshotOntoCurrentTab(tab, snapshot)
            : tab,
        ),
      );
      d.recovery.leaving({ tabId: snapshot.id, documentInstanceId: snapshot.documentInstanceId });
    };
    // E2E-only: production never arms this, so apply は同期のまま。
    if (!deferTabLeaveSnapshotApplyForE2e(applySnapshot)) {
      applySnapshot();
    }
    return snapshot;
  }, [reproveDocumentLeave]);

  /**
   * Read the current active tab plus the live core markdown as a self-contained snapshot.
   * Used when we need to restore the current document after a temporary tab switch.
   */
  const captureActiveTabSnapshot = useCallback((
    capture: DocumentLeaveCapture,
  ): EditorTab | null => prepareTabLeaveSnapshot(capture), [prepareTabLeaveSnapshot]);

  /**
   * Snapshot the current active tab's editor content into its tab record.
   * Syncs markdownSnapshot, frontmatterFields, and characterCount atomically.
   */
  const snapshotActiveTabWithCapture = useCallback((
    capture: DocumentLeaveCapture,
  ): boolean => captureActiveTabSnapshot(capture) !== null, [captureActiveTabSnapshot]);

  const snapshotActiveTab = useCallback((): boolean => {
    const prepared = beginDocumentLeave("snapshot-active-tab");
    return prepared.ok && snapshotActiveTabWithCapture(prepared.capture);
  }, [beginDocumentLeave, snapshotActiveTabWithCapture]);

  /**
   * Restore a tab's snapshot into the editor.
   * NOTE: Must prepare the core with the target tab's effective policy first,
   * because restore still reparses markdown through core.loadMarkdown().
   */
  const restoreTab = useCallback((tab: EditorTab): boolean => {
    const d = depsRef.current;
    const core = d.coreRef.current;
    if (!core) return false;
    // E2E-only: 離脱の取り消し（離れる側の capsule が残る場面）を作る。production は常に false。
    if (consumeRestoreTabFailureForE2e()) return false;
    const previousPath = d.activeTab.filePath ?? null;
    d.notifyActiveDocumentPath?.(tab.filePath ?? null);
    d.setSuppressNextDirty(true);
    d.ensureSafeLineBreakPolicyBeforeDocumentLoad({
      targetTabSnapshot: tab,
    });
    // EDITOR-TAB-HISTORY1: 離れたときの履歴つき state を、現在の入力と `markdownSnapshot` で検証して戻す。
    // 戻せないときは従来どおり Markdown を読み込み直す（履歴なし）。どちらの経路も、この後の
    // read-only / plain mode / 見出し / 文字数 / scroll の同期は同じ。
    d.documentIdentity.invalidate();
    if (!core.restoreDocumentState(tab.id, tab.markdownSnapshot, tab.filePath ?? null)) {
      if (!core.loadMarkdown(tab.markdownSnapshot)) {
        d.setSuppressNextDirty(false);
        d.notifyActiveDocumentPath?.(previousPath);
        // 離脱の取り消し。離れる側の capsule を残さない（同じタブへ別の文書を読み込んでも使われない）。
        core.discardDocumentState(d.activeTab.id);
        return false;
      }
      core.clearHistory();
    }
    d.documentIdentity.install(tab);
    core.setReadOnly(Boolean(tab.internalDocId));
    d.closePlainEditModes();
    d.refreshHeadings();
    d.onTabContentLoaded(
      tab.markdownSnapshot,
      tab.frontmatterFields,
      tab.characterCount,
      core.getDocumentMarkdownOptions(),
    );
    d.restoreEditorScroll({
      scrollTop: tab.scrollTop,
      scrollLeft: tab.scrollLeft,
    });
    return true;
  }, []);

  /**
   * Switch to a different tab.
   * BETA-SP1: Source Mode ガードを snapshotActiveTab() の前に実行する。
   */
  const switchTab = useCallback(
    async (targetTabId: string,
      /** When the tab row is patched in the same tick, pass the resolved row for restore. */
      overrideTargetTab?: EditorTab,
    ): Promise<TabSwitchResult> => {
      const d = depsRef.current;
      if (targetTabId === d.activeTabId) return "switched";
      if (switchingRef.current) return "cancelled";
      const prepared = beginDocumentLeave("tab-switch");
      if (!prepared.ok) return "cancelled";
      switchingRef.current = true;
      try {
        const smResult = await d.guardSourceModeDraft({
          documentActionPrepared: true,
          proveBeforeDiskWrite: () => reproveDocumentLeave(prepared.capture).ok,
        });
        if (smResult === "cancelled") return "cancelled";
        if (!snapshotActiveTabWithCapture(prepared.capture)) return "cancelled";
        const targetTab =
          overrideTargetTab && overrideTargetTab.id === targetTabId
            ? overrideTargetTab
            : d.tabs.find((t) => t.id === targetTabId);
        if (!targetTab) return "cancelled";
        if (!restoreTab(targetTab)) return "cancelled";
        d.setActiveTabId(targetTabId);
        return "switched";
      } finally {
        switchingRef.current = false;
      }
    },
    [beginDocumentLeave, reproveDocumentLeave, snapshotActiveTabWithCapture, restoreTab],
  );

  /**
   * Add a new empty tab and switch to it.
   * Returns 'added', 'tab-limit', or 'cancelled' (Source Mode guard).
   */
  const addNewTab = useCallback(async (): Promise<TabAddResult> => {
    const d = depsRef.current;
    if (d.tabs.length >= MAX_OPEN_TABS) return "tab-limit";
    if (switchingRef.current) return "cancelled";
    const prepared = beginDocumentLeave("tab-add");
    if (!prepared.ok) return "cancelled";
    switchingRef.current = true;
    try {
      const smResult = await d.guardSourceModeDraft({
        documentActionPrepared: true,
        proveBeforeDiskWrite: () => reproveDocumentLeave(prepared.capture).ok,
      });
      if (smResult === "cancelled") return "cancelled";
      if (!snapshotActiveTabWithCapture(prepared.capture)) return "cancelled";
      const newTab = makeEmptyTab(
        d.defaultWritingMode,
        d.defaultLineBreakPolicy,
      );
      // New tab is an empty document — keep the app default tab policy as-is.
      const core = d.coreRef.current;
      if (core) {
        d.notifyActiveDocumentPath?.(newTab.filePath ?? null);
        d.setSuppressNextDirty(true);
        const previousEditorDocument = d.documentIdentity.beginLoad();
        if (!core.loadMarkdown(newTab.markdownSnapshot)) {
          d.documentIdentity.loadRefused(previousEditorDocument);
          d.setSuppressNextDirty(false);
          d.notifyActiveDocumentPath?.(d.activeTab.filePath ?? null);
          return "cancelled";
        }
        d.documentIdentity.install(newTab);
        core.clearHistory();
        core.setReadOnly(false);
        d.closePlainEditModes();
        d.refreshHeadings();
        d.onTabContentLoaded(
          newTab.markdownSnapshot,
          newTab.frontmatterFields,
          newTab.characterCount,
          core.getDocumentMarkdownOptions(),
        );
        d.resetEditorScroll();
        window.setTimeout(() => {
          depsRef.current.coreRef.current?.focusEditor();
        }, 0);
      }
      d.addTab(newTab);
      d.setActiveTabId(newTab.id);
      return "added";
    } finally {
      switchingRef.current = false;
    }
  }, [beginDocumentLeave, reproveDocumentLeave, snapshotActiveTabWithCapture]);

  /** Close a tab. If dirty, shows unsaved guard. Last tab cannot be closed. */
  const closeTab = useCallback(
    async (tabId: string) => {
      if (switchingRef.current) return;
      switchingRef.current = true;
      try {
        let d = depsRef.current;
        const originalActiveTabId = d.readActiveTabId();
        const startingTabs = d.readSynchronizedTabs?.() ?? d.tabs;

        // Last tab cannot be closed
        if (startingTabs.length <= 1) return;

        const tabToClose = startingTabs.find((t) => t.id === tabId);
        if (!tabToClose) return;
        const wasActiveTab = tabId === originalActiveTabId;
        const shouldTemporarilyActivateDirtyTab =
          !wasActiveTab && tabToClose.dirty;
        let previousActiveTabSnapshot: EditorTab | null = null;
        const returnToOriginal = () => {
          d = depsRef.current;
          const original = (d.readSynchronizedTabs?.() ?? d.tabs).find(tab => tab.id === originalActiveTabId);
          if (original && restoreTab(original)) d.setActiveTabId(original.id);
        };
        const refreshAfterAwait = (expectedActiveId: string) => {
          d = depsRef.current;
          const rows = d.readSynchronizedTabs?.() ?? d.tabs;
          const closing = rows.find(tab => tab.id === tabId);
          if (!closing || closing.documentInstanceId !== tabToClose.documentInstanceId || d.readActiveTabId() !== expectedActiveId) {
            returnToOriginal();
            return false;
          }
          return true;
        };
        const prepared =
          wasActiveTab || shouldTemporarilyActivateDirtyTab
            ? beginDocumentLeave(
                wasActiveTab
                  ? "tab-close-active"
                  : "tab-close-background-activation",
              )
            : null;
        if (prepared && !prepared.ok) return;

        // Keep the identity only within this attempt, including across the cleanup await.
        let discarded: DocumentIdentity | null = null;
        const rememberDiscard = () => {
          discarded = { tabId, documentInstanceId: tabToClose.documentInstanceId };
        };
        let smResult: GuardResult = "proceed";
        if (
          shouldGuardSourceModeBeforeTabClose({
            activeTabId: originalActiveTabId,
            closingTabId: tabId,
            closingTabDirty: tabToClose.dirty,
          })
        ) {
          // BETA-SP1: guard only when closing this tab leaves the current
          // active document. Background clean tab close must not touch the
          // current Source Mode session.
          smResult = await d.guardSourceModeDraft({
            onDiscard: wasActiveTab ? rememberDiscard : undefined,
            documentActionPrepared: prepared?.ok === true,
            proveBeforeDiskWrite: prepared?.ok
              ? () => reproveDocumentLeave(prepared.capture).ok
              : undefined,
          });
          if (!refreshAfterAwait(originalActiveTabId) || smResult === "cancelled") return;
        }

        const activeTabLeaveSnapshot =
          wasActiveTab && prepared?.ok
            ? captureActiveTabSnapshot(prepared.capture)
            : null;
        if (wasActiveTab && !activeTabLeaveSnapshot) return;

        // If closing the active tab and it is dirty, run unsaved guard.
        // When smResult === "resolved", save/discard already handled the draft
        // and the user has been prompted — skip the normal dirty guard to avoid
        // a second prompt.
        const activeClosePromptAuthority =
          activeTabLeaveSnapshot
            ? resolveDocumentLeavePromptAuthority({
                disposition: "destructive",
                derivedDirty: activeTabLeaveSnapshot.dirty,
              })
            : null;
        if (
          smResult !== "resolved" &&
          wasActiveTab &&
          activeClosePromptAuthority?.mustPrompt
        ) {
          const canProceed = await d.confirmContinueWithUnsavedChanges({
            onDiscard: rememberDiscard,
            forcePrompt: activeClosePromptAuthority.forcePrompt,
            saveTargetTab: activeTabLeaveSnapshot
              ? {
                  id: activeTabLeaveSnapshot.id,
                  title: activeTabLeaveSnapshot.title,
                  filePath: activeTabLeaveSnapshot.filePath,
                  savedStat: activeTabLeaveSnapshot.savedStat,
                  eol: activeTabLeaveSnapshot.eol,
                }
              : undefined,
            documentActionPrepared: true,
            proveBeforeDiskWrite: prepared?.ok
              ? () => reproveDocumentLeave(prepared.capture).ok
              : () => false,
          });
          if (!refreshAfterAwait(tabId) || !canProceed) return;
          if (
            !prepared?.ok ||
            !reproveDocumentLeave(prepared.capture).ok
          ) return;
        }

        // For non-active dirty tabs: snapshot (safe — guard already ran),
        // switch to the target tab, then show its unsaved guard.
        if (shouldTemporarilyActivateDirtyTab) {
          if (!prepared?.ok) return;
          previousActiveTabSnapshot = captureActiveTabSnapshot(prepared.capture);
          if (!previousActiveTabSnapshot) return;
          if (!restoreTab(tabToClose)) return;
          d.setActiveTabId(tabId);
          const canProceed = await d.confirmContinueWithUnsavedChanges({
            onDiscard: rememberDiscard,
            forcePrompt: true,
            saveTargetTab: {
              id: tabToClose.id,
              title: tabToClose.title,
              filePath: tabToClose.filePath,
              savedStat: tabToClose.savedStat,
              eol: tabToClose.eol,
            },
          });
          if (!refreshAfterAwait(tabId)) return;
          if (!canProceed) {
            returnToOriginal();
            return;
          }
        }

        const currentTabs = d.readSynchronizedTabs?.() ?? d.tabs;
        const remainingTabs = currentTabs.filter((t) => t.id !== tabId);

        if (wasActiveTab) {
          if (!prepared?.ok || !reproveDocumentLeave(prepared.capture).ok) return;
          // Find adjacent tab to switch to
          const closedIndex = currentTabs.findIndex((t) => t.id === tabId);
          const nextTab =
            remainingTabs[Math.min(closedIndex, remainingTabs.length - 1)];
          if (!restoreTab(nextTab)) return;
          d.coreRef.current?.discardDocumentState(tabId);
          d.removeTab(tabId);
          d.setActiveTabId(nextTab.id);
        } else if (previousActiveTabSnapshot) {
          if (!restoreTab(previousActiveTabSnapshot)) return;
          d.coreRef.current?.discardDocumentState(tabId);
          d.removeTab(tabId);
          d.setActiveTabId(previousActiveTabSnapshot.id);
        } else {
          d.coreRef.current?.discardDocumentState(tabId);
          d.removeTab(tabId);
        }
        if (discarded) d.recovery.discarded(discarded);
      } finally {
        switchingRef.current = false;
      }
    },
    [
      beginDocumentLeave,
      captureActiveTabSnapshot,
      reproveDocumentLeave,
      restoreTab,
    ],
  );

  /**
   * Open a file into a new tab (or activate an existing tab with that path).
   * Returns 'added', 'tab-limit', or 'cancelled' (Source Mode guard).
   * BETA-SP1: Source Mode ガードを snapshotActiveTab() の前に実行する。
   */
  const openFileInTab = useCallback(
    async (
      filePath: string | null,
      title: string,
      content: string,
      savedStat?: SavedFileStat,
    ): Promise<TabAddResult> => {
      const d = depsRef.current;
      const resolvedPath = filePath || null;

      // Check for duplicate: if filePath is already open, just activate that tab
      const existingTab = resolvedPath
        ? d.tabs.find((t) => isSameDocumentPath(t.filePath, resolvedPath))
        : undefined;
      if (existingTab) {
        const switchResult = await switchTab(existingTab.id);
        return switchResult === "cancelled" ? "cancelled" : "added";
      }

      // Tab limit guard
      if (d.tabs.length >= MAX_OPEN_TABS) return "tab-limit";
      if (switchingRef.current) return "cancelled";
      const prepared = beginDocumentLeave("open-file-new-tab");
      if (!prepared.ok) return "cancelled";
      switchingRef.current = true;
      try {

      // BETA-SP1: Source Mode guard before snapshot
      const smResult = await d.guardSourceModeDraft({
        documentActionPrepared: true,
        proveBeforeDiskWrite: () => reproveDocumentLeave(prepared.capture).ok,
      });
      if (smResult === "cancelled") return "cancelled";

      // Snapshot current tab, create new one with the loaded content
      if (!snapshotActiveTabWithCapture(prepared.capture)) return "cancelled";

      const { frontmatterPrefix } = splitLeadingFrontmatter(content);
      const fields = parseFrontmatterFields(frontmatterPrefix);
      const charCount = countBodyCharacters(content);

      const eol = detectEol(content);

      const newTab: EditorTab = {
        id: generateTabId(),
        documentInstanceId: createDocumentInstanceId(),
        title,
        dirty: false,
        filePath: resolvedPath,
        markdownSnapshot: content,
        cleanMarkdownSnapshot: content,
        frontmatterFields: fields,
        documentMarkdownOptions: { preserveEmptyParagraphs: false },
        characterCount: charCount,
        savedStat: savedStat ?? null,
        writingMode: d.defaultWritingMode,
        writingModeFollowsTypeRecommendation: true,
        lineBreakPolicy: d.defaultLineBreakPolicy,
        eol,
        scrollTop: 0,
        scrollLeft: 0,
        viewportAnchorPmPos: null,
        viewportAnchorTextOffset: null,
        viewportAnchorTextTotal: null,
        sourceModeTopOffset: null,
      };

      // File load — use ensureSafe for "load document" path
      const core = d.coreRef.current;
      if (core) {
        d.notifyActiveDocumentPath?.(resolvedPath);
        d.setSuppressNextDirty(true);
        d.ensureSafeLineBreakPolicyBeforeDocumentLoad({
          targetTabSnapshot: newTab,
        });
        const previousEditorDocument = d.documentIdentity.beginLoad();
        if (!core.loadMarkdown(content)) {
          d.documentIdentity.loadRefused(previousEditorDocument);
          d.setSuppressNextDirty(false);
          d.notifyActiveDocumentPath?.(d.activeTab.filePath ?? null);
          return "cancelled";
        }
        d.documentIdentity.install(newTab);
        core.clearHistory();
        core.setReadOnly(false);
        d.closePlainEditModes();
        d.refreshHeadings();
        d.onTabContentLoaded(
          content,
          fields,
          charCount,
          core.getDocumentMarkdownOptions(),
        );
        d.resetEditorScroll();
      }
      d.addTab(newTab);
      d.setActiveTabId(newTab.id);
      return "added";
      } finally {
        switchingRef.current = false;
      }
    },
    [beginDocumentLeave, reproveDocumentLeave, snapshotActiveTabWithCapture, switchTab],
  );

  /**
   * RECOVERY-RESTORE1 (R3): 控え（main が「開く」に返した答え）を、未保存のタブとして入れる。
   *
   * `openFileInTab` と同じ手順（barrier → Source Mode の確認 → 離れるタブの snapshot → `beginLoad` →
   * `loadMarkdown` → `install` → `clearHistory` → `refreshHeadings`）で、違いは次だけ。
   * - 行は `buildRecoveredTab`（`dirty: true`、`cleanMarkdownSnapshot` は元のファイルの今の中身、
   *   `savedStat` は main の返した値のまま）。
   * - 同じファイルのタブがきれいなら、新しいタブを足さずに、その行を同じ位置で置き換える
   *   （tab id は保ち、`documentInstanceId` は新しくする）。未保存なら入れない（確認を出して捨てさせない）。
   * - 入れた直後に、同じ同期の処理の中で `onInstalled` を呼ぶ（引き継ぎを、待ちを挟まずに頼むため）。
   * 行は、その場の同期の store から読む（「すべて開く」は描画を待たずに続けて呼ぶ）。
   */
  const openRecoveredInTab = useCallback(
    async (
      opened: RecoveryOpened,
      onInstalled: (identity: DocumentIdentity) => void,
    ): Promise<RecoveredTabResult> => {
      const d = depsRef.current;
      const rows = () => d.readSynchronizedTabs?.() ?? d.tabs;
      const filePath = opened.kind === "file" ? opened.filePath ?? null : null;
      const place = (activeDirty: boolean, busy: boolean) => {
        const activeId = d.readActiveTabId();
        return decideRecoveryPlacement({
          tabs: rows().map((tab) => ({
            id: tab.id,
            filePath: tab.filePath,
            dirty: tab.dirty || (tab.id === activeId && activeDirty),
          })),
          filePath,
          maxTabs: MAX_OPEN_TABS,
          busy,
        });
      };
      const refusal = (placement: ReturnType<typeof place>): RecoveredTabResult | null =>
        placement.kind !== "refused"
          ? null
          : { status: placement.reason === "busy" ? "cancelled" : placement.reason };

      // 前面の文書の未確定（Source Mode の下書き・段落プレーン編集の入力欄）は、行の dirty にまだ出ていない。
      const first = place(d.hasActiveDocumentUncommittedDraft?.() ?? false, switchingRef.current);
      const refusedFirst = refusal(first);
      if (refusedFirst) return refusedFirst;
      const replacingActive = first.kind === "replace" && first.tabId === d.readActiveTabId();
      const prepared = beginDocumentLeave(replacingActive ? "active-tab-load" : "open-file-new-tab");
      if (!prepared.ok) return { status: "cancelled" };
      switchingRef.current = true;
      try {
        const smResult = await d.guardSourceModeDraft({
          documentActionPrepared: true,
          proveBeforeDiskWrite: () => reproveDocumentLeave(prepared.capture).ok,
        });
        if (smResult === "cancelled") return { status: "cancelled" };
        const leaveSnapshot = captureActiveTabSnapshot(prepared.capture);
        if (!leaveSnapshot) return { status: "cancelled" };
        const core = d.coreRef.current;
        if (!core) return { status: "cancelled" };

        // 全文の同期・確認・snapshot（段落プレーン編集の確定を含む）の後の行で、決め直す。
        const placement = place(leaveSnapshot.dirty, false);
        const existing = placement.kind === "replace"
          ? rows().find((tab) => tab.id === placement.tabId)
          : undefined;
        const refused = refusal(placement) ?? (placement.kind === "replace" && !existing ? { status: "cancelled" as const } : null);
        if (refused) {
          // 離脱の取り消し。前面のタブに capsule を残さない。
          core.discardDocumentState(leaveSnapshot.id);
          return refused;
        }

        const newTab = buildRecoveredTab(opened, {
          existing,
          tabId: generateTabId(),
          documentInstanceId: createDocumentInstanceId(),
          untitledName: opened.title ? "" : generateUntitledName(),
          writingMode: d.defaultWritingMode,
          lineBreakPolicy: d.defaultLineBreakPolicy,
        });
        d.notifyActiveDocumentPath?.(newTab.filePath);
        d.setSuppressNextDirty(true);
        d.ensureSafeLineBreakPolicyBeforeDocumentLoad({
          targetTabSnapshot: newTab,
        });
        const previousEditorDocument = d.documentIdentity.beginLoad();
        if (!core.loadMarkdown(newTab.markdownSnapshot)) {
          d.documentIdentity.loadRefused(previousEditorDocument);
          d.setSuppressNextDirty(false);
          d.notifyActiveDocumentPath?.(leaveSnapshot.filePath ?? null);
          core.discardDocumentState(leaveSnapshot.id);
          return { status: "cancelled" };
        }
        d.documentIdentity.install(newTab);
        core.clearHistory();
        // 置き換える行の前の文書の capsule は使わない（同じタブへ別の文書を読み込んだ時と同じ。新しい行には無い）。
        core.discardDocumentState(newTab.id);
        core.setReadOnly(false);
        d.closePlainEditModes();
        d.refreshHeadings();
        newTab.documentMarkdownOptions = core.getDocumentMarkdownOptions();
        d.onTabContentLoaded(
          newTab.markdownSnapshot,
          newTab.frontmatterFields,
          newTab.characterCount,
          newTab.documentMarkdownOptions,
        );
        d.resetEditorScroll();
        if (existing) {
          d.setTabs((tabs) => tabs.map((tab) => (tab.id === existing.id ? newTab : tab)));
          // 置き換えた文書はきれいだった。その文書の控え（CRLF のファイルは、離れる時に書かれることがある）は要らない。
          d.recovery.discarded({ tabId: existing.id, documentInstanceId: existing.documentInstanceId });
        } else {
          d.addTab(newTab);
        }
        d.setActiveTabId(newTab.id);
        const identity: DocumentIdentity = {
          tabId: newTab.id,
          documentInstanceId: newTab.documentInstanceId,
        };
        onInstalled(identity);
        return { status: "opened", identity };
      } finally {
        switchingRef.current = false;
      }
    },
    [beginDocumentLeave, captureActiveTabSnapshot, reproveDocumentLeave],
  );

  /** 作業中のタブの行。未保存（本文へまだ入っていない文字・下書きを含む）なら null。 */
  const readUnchangedActiveRow = useCallback((): ReopenRow | null => {
    const d = depsRef.current;
    const core = d.coreRef.current;
    if (d.hasUnappliedSourceDraft?.() || core?.hasParagraphPlainPendingOverlayChanges()
      || core?.isComposing() || hasPayloadBearingDocumentActionState()) return null;
    d.flushDeferredUiSync?.("active-tab-load");
    const row = (d.readSynchronizedTabs?.() ?? d.tabs).find((t) => t.id === d.readActiveTabId());
    return row && !row.dirty ? row : null;
  }, []);

  /**
   * Load a file into the currently active tab (replacing its content).
   * If dirty, runs unsaved guard first. If same filePath is already
   * open in another tab, switches to that tab instead.
   * 作業中のタブ自身のファイルなら、外で変わった時だけ読み込む（未保存がある・中身が同じなら、確認を出さずにそのまま。
   * `reopenActiveDocument.ts`）。
   * BETA-SP1: Source Mode ガードを dirty チェックの前に実行する。
   */
  const loadIntoActiveTab = useCallback(
    async (
      filePath: string | null,
      title: string,
      content: string,
      savedStat?: SavedFileStat,
      /** 試験の道具（E2E の口）だけが渡す: 同じファイルでも読み込み直して、最初の状態に戻す。 */
      options?: { reload?: boolean },
    ): Promise<ActiveTabLoadResult> => {
      let d = depsRef.current;
      const resolvedPath = filePath || null;
      const activeRow = (d.readSynchronizedTabs?.() ?? d.tabs).find((t) => t.id === d.readActiveTabId());
      const reopening = isSameDocumentPath(activeRow?.filePath, resolvedPath);

      // If another tab already has this file open, switch to it
      // BETA-SP1: switchTab は async 化済み。Source Mode ガードはその中で走る。
      if (resolvedPath && !reopening) {
        const existingTab = d.tabs.find(
          (t) =>
            t.id !== d.activeTabId &&
            isSameDocumentPath(t.filePath, resolvedPath),
        );
        if (existingTab) {
          const switchResult = await switchTab(existingTab.id);
          if (switchResult === "cancelled") return "cancelled";
          return "activated-existing";
        }
      }

      if (switchingRef.current) return "cancelled";
      if (resolvedPath && reopening && !options?.reload) {
        switchingRef.current = true;
        try {
          const changed = await resolveActiveDocumentReopen(resolvedPath, content, readUnchangedActiveRow);
          if (!changed) return "activated-existing";
          ({ content, savedStat } = changed);
        } finally {
          switchingRef.current = false;
        }
        d = depsRef.current;
      }
      const prepared = beginDocumentLeave("active-tab-load");
      if (!prepared.ok) return "cancelled";
      switchingRef.current = true;
      try {

      let discarded: DocumentIdentity | null = null;
      const rememberDiscard = () => { discarded = d.documentIdentity.readEditor(); };
      // BETA-SP1: Source Mode guard before dirty check.
      // "resolved" = save/discard で Source Mode draft を解決済み → dirty guard 不要。
      // "proceed"  = Source Mode 非該当 or draft なし → dirty は PM Doc 基準で正確。
      const smResult = await d.guardSourceModeDraft({
        onDiscard: rememberDiscard,
        documentActionPrepared: true,
        proveBeforeDiskWrite: () => reproveDocumentLeave(prepared.capture).ok,
      });
      if (smResult === "cancelled") return "cancelled";
      const activeTabLeaveSnapshot = captureActiveTabSnapshot(prepared.capture);
      if (!activeTabLeaveSnapshot) return "cancelled";
      // When smResult === "resolved", save/discard already handled the draft
      // and the user has been prompted. Skip the normal dirty guard to avoid
      // a second prompt (depsRef.current is stale within this async continuation).
      const loadPromptAuthority =
        resolveDocumentLeavePromptAuthority({
          disposition: "destructive",
          derivedDirty: activeTabLeaveSnapshot.dirty,
        });
      if (smResult !== "resolved" && loadPromptAuthority.mustPrompt) {
        const canProceed = await d.confirmContinueWithUnsavedChanges({
          onDiscard: rememberDiscard,
          forcePrompt: loadPromptAuthority.forcePrompt,
          saveTargetTab: {
            id: activeTabLeaveSnapshot.id,
            title: activeTabLeaveSnapshot.title,
            filePath: activeTabLeaveSnapshot.filePath,
            savedStat: activeTabLeaveSnapshot.savedStat,
            eol: activeTabLeaveSnapshot.eol,
          },
          documentActionPrepared: true,
          proveBeforeDiskWrite: () => reproveDocumentLeave(prepared.capture).ok,
        });
        if (!canProceed) return "cancelled";
      }
      if (!reproveDocumentLeave(prepared.capture).ok) return "cancelled";

      const { frontmatterPrefix } = splitLeadingFrontmatter(content);
      const fields = parseFrontmatterFields(frontmatterPrefix);
      const charCount = countBodyCharacters(content);
      const eol = detectEol(content);

      // Load into editor
      const previousDocument = (d.readSynchronizedTabs?.() ?? d.tabs).find(tab => tab.id === d.readActiveTabId());
      if (!previousDocument) return "cancelled";
      const documentInstanceId = isSameDocumentPath(previousDocument.filePath, resolvedPath)
        ? previousDocument.documentInstanceId : createDocumentInstanceId();
      const loadedDocument = { id: d.readActiveTabId(), documentInstanceId };
      const core = d.coreRef.current;
      if (core) {
        d.notifyActiveDocumentPath?.(resolvedPath);
        d.setSuppressNextDirty(true);
        d.ensureSafeLineBreakPolicyBeforeDocumentLoad({
          targetTabSnapshot: {
            id: d.activeTab.id,
            frontmatterFields: fields,
            lineBreakPolicy: d.activeTab.lineBreakPolicy,
          },
        });
        const previousEditorDocument = d.documentIdentity.beginLoad();
        if (!core.loadMarkdown(content)) {
          d.documentIdentity.loadRefused(previousEditorDocument);
          d.setSuppressNextDirty(false);
          d.notifyActiveDocumentPath?.(d.activeTab.filePath ?? null);
          return "cancelled";
        }
        d.documentIdentity.install(loadedDocument);
        core.clearHistory();
        // 同じタブへ別の文書を読み込んだ。前の文書の capsule（離脱の取り消しで残り得る）は使わない。
        core.discardDocumentState(d.activeTab.id);
        core.setReadOnly(false);
        d.closePlainEditModes();
        d.refreshHeadings();
        d.onTabContentLoaded(
          content,
          fields,
          charCount,
          core.getDocumentMarkdownOptions(),
        );
        d.resetEditorScroll();
      }
      // Editor replacement succeeded. Only now publish the new path/tab metadata.
      d.patchActiveTab({
        documentInstanceId,
        title,
        filePath: resolvedPath,
        dirty: false,
        markdownSnapshot: content,
        cleanMarkdownSnapshot: content,
        frontmatterFields: fields,
        documentMarkdownOptions: { preserveEmptyParagraphs: false },
        characterCount: charCount,
        savedStat: savedStat ?? null,
        writingModeFollowsTypeRecommendation: true,
        eol,
        scrollTop: 0,
        scrollLeft: 0,
        viewportAnchorPmPos: null,
        viewportAnchorTextOffset: null,
        viewportAnchorTextTotal: null,
        sourceModeTopOffset: null,
        internalDocId: undefined,
        internalShortcutBundleKey: undefined,
      });
      if (discarded) d.recovery.discarded(discarded);
      // Reloading the same path retains the identity. Publish the body just
      // installed as the clean baseline, even when no core update is emitted.
      if (core) d.recovery.fullSync(content);
      d.recovery.editorReady();
      d.recovery.documentLoaded({ tabId: loadedDocument.id, documentInstanceId });
      return "loaded";
      } finally {
        switchingRef.current = false;
      }
    },
    [
      beginDocumentLeave,
      captureActiveTabSnapshot,
      readUnchangedActiveRow,
      reproveDocumentLeave,
      switchTab,
    ],
  );

  const openOrFocusShortcutReferenceTab = useCallback(
    async (args: {
      title: string;
      markdown: string;
      bundleKey: ShortcutBundleKey;
    }): Promise<TabAddResult> => {
      const d = depsRef.current;
      const existing = d.tabs.find(
        (t) => t.internalDocId === SHORTCUT_REFERENCE_INTERNAL_DOC_ID,
      );
      if (existing) {
        const needsContentRefresh =
          existing.internalShortcutBundleKey !== args.bundleKey ||
          existing.markdownSnapshot !== args.markdown ||
          existing.title !== args.title;

        if (needsContentRefresh) {
          const core = deriveShortcutReferenceTabCore(
            args.title,
            args.markdown,
            existing.lineBreakPolicy,
            args.bundleKey,
          );
          const merged: EditorTab = {
            ...existing,
            ...core,
            dirty: false,
          };
          if (d.activeTabId === existing.id) {
            if (!restoreTab(merged)) return "cancelled";
            d.patchTab(existing.id, { ...core, dirty: false });
            return "added";
          }

          const r = await switchTab(existing.id, merged);
          if (r !== "cancelled") {
            d.patchTab(existing.id, { ...core, dirty: false });
          }
          return r === "cancelled" ? "cancelled" : "added";
        }

        if (d.activeTabId === existing.id) {
          return "added";
        }

        const r = await switchTab(existing.id);
        return r === "cancelled" ? "cancelled" : "added";
      }

      if (d.tabs.length >= MAX_OPEN_TABS) return "tab-limit";
      if (switchingRef.current) return "cancelled";
      const prepared = beginDocumentLeave("shortcut-reference");
      if (!prepared.ok) return "cancelled";
      switchingRef.current = true;
      try {
      const smResult = await d.guardSourceModeDraft({
        documentActionPrepared: true,
        proveBeforeDiskWrite: () => reproveDocumentLeave(prepared.capture).ok,
      });
      if (smResult === "cancelled") return "cancelled";
      if (!snapshotActiveTabWithCapture(prepared.capture)) return "cancelled";
      const newTab = createShortcutReferenceEditorTab(
        args.title,
        args.markdown,
        d.defaultLineBreakPolicy,
        args.bundleKey,
      );
      if (!restoreTab(newTab)) return "cancelled";
      d.addTab(newTab);
      d.setActiveTabId(newTab.id);
      return "added";
      } finally {
        switchingRef.current = false;
      }
    },
    [
      beginDocumentLeave,
      reproveDocumentLeave,
      restoreTab,
      snapshotActiveTabWithCapture,
      switchTab,
    ],
  );

  /**
   * FILE-EXPLORER-DELETE-OPEN-TABS1
   *
   * Nyoze 自身の File Explorer から削除した項目と open tab を整合させる境界。
   * File Explorer / App はここを呼ぶだけで、`setTabs` / `setActiveTabId` /
   * EditorCore 内部 DOM / Local Window 内部 DOM / dirty flag を直接触らない。
   *
   *   prepare(preflight) → confirm → beginLease(再証明 + 操作 lease)
   *     → trashItem → finalize(close / detach) → release
   *
   * dirty な affected tab が 1 件でもあれば prepare が拒否し、confirm も trash も
   * 起こらない（fail-closed が安全なのは trash 前まで）。lease 取得後は tab 切替 /
   * 追加 / close / load / Shortcut Reference を全て拒否するので、trash 完了待ちの間に
   * tab 構成・active tab・document identity は動かせない。lease で止められない
   * 「active 文書への入力」だけは finalize 側で detach へ収束させる。
   */
  const readFileExplorerDeleteTabState = useCallback((): FileExplorerDeleteTabState => {
    const d = depsRef.current;
    return {
      tabs: d.tabs,
      activeTabId: d.activeTabId,
      localImeDraftDirtyOwnerTabId: d.localImeDraftDirtyOwnerTabId,
      localImeDraftDirtyNotice: d.readLocalImeDraftDirtyNotice(),
      documentActionPending: d.isDocumentActionPending(),
      activeDocumentHasUncommittedDraft:
        d.hasActiveDocumentUncommittedDraft?.() ?? false,
    };
  }, []);

  /**
   * 削除確認より前の preflight。ok:false なら confirm も trash も行わない。
   * 今の文書が対象なら、PIS の入力欄の未確定の文字を document-action barrier で見る（PUBLICATION-EXPORT-S1）。
   */
  const prepareFileExplorerDeleteTabPlan = useCallback(
    (targetPath: string): FileExplorerDeleteTabPreflight =>
      gateFileExplorerDeleteTabPreflight(
        resolveFileExplorerDeleteTabPreflight(
          readFileExplorerDeleteTabState(),
          targetPath,
        ),
        depsRef.current.prepareDocumentAction,
      ),
    [readFileExplorerDeleteTabState],
  );

  /**
   * `trashItem()` の直前に呼ぶ。plan を再証明し、成功したら操作 lease を取る。
   *
   * lease は既存の `switchingRef`（document lifecycle 進行中フラグ）そのもので、
   * `switchTab` / `addNewTab` / `closeTab` / `openFileInTab` / `loadIntoActiveTab` /
   * `openOrFocusShortcutReferenceTab` は全てこれを見て "cancelled" を返す。
   * false（未取得）で返るのは trash 前だけなので、ここでの fail-closed は安全側。
   */
  const beginFileExplorerDeleteTabLease = useCallback(
    (plan: FileExplorerDeleteTabPlan): boolean => {
      if (switchingRef.current) return false;
      if (!proveFileExplorerDeleteTabPlan(plan, readFileExplorerDeleteTabState())) {
        return false;
      }
      // 確認の間に入力欄へ未確定の文字ができていたら、trash の前に止める（PUBLICATION-EXPORT-S1）。
      if (!isFileExplorerDeleteDocumentActionReady(plan, depsRef.current.prepareDocumentAction)) {
        return false;
      }
      deleteTabLeaseRef.current = plan.targetPath;
      switchingRef.current = true;
      return true;
    },
    [readFileExplorerDeleteTabState],
  );

  /** lease の解放。finalize 済み / 未取得でも安全に呼べる（冪等）。 */
  const releaseFileExplorerDeleteTabLease = useCallback((): void => {
    if (deleteTabLeaseRef.current === null) return;
    deleteTabLeaseRef.current = null;
    switchingRef.current = false;
  }, []);

  /**
   * active tab を閉じるために別文書へ切り替える。成立しなければ ok:false を返し、
   * 呼び出し側が detach へ降格する（trash 済みなので「何もしない」は選べない）。
   */
  const switchActiveDocumentForDeleteFinalize = useCallback(
    (
      finalizePlan: FileExplorerDeleteTabFinalizePlan,
    ): { ok: true; newTab: EditorTab | null } | { ok: false } => {
      const d = depsRef.current;
      const prepared = beginDocumentLeave("tab-close-active");
      if (!prepared.ok) return { ok: false };

      // 残る tab が 0 件: Nyoze は最低 1 tab を保つので、既定 policy の空 tab を 1 件作る。
      if (finalizePlan.nextActiveTabId === null) {
        const newTab = makeEmptyTab(
          d.defaultWritingMode,
          d.defaultLineBreakPolicy,
        );
        const core = d.coreRef.current;
        if (core) {
          d.notifyActiveDocumentPath?.(newTab.filePath ?? null);
          d.setSuppressNextDirty(true);
          const previousEditorDocument = d.documentIdentity.beginLoad();
          if (!core.loadMarkdown(newTab.markdownSnapshot)) {
            d.documentIdentity.loadRefused(previousEditorDocument);
            d.setSuppressNextDirty(false);
            return { ok: false };
          }
          d.documentIdentity.install(newTab);
          core.clearHistory();
          core.setReadOnly(false);
          d.closePlainEditModes();
          d.refreshHeadings();
          d.onTabContentLoaded(
            newTab.markdownSnapshot,
            newTab.frontmatterFields,
            newTab.characterCount,
            core.getDocumentMarkdownOptions(),
          );
          d.resetEditorScroll();
        }
        return { ok: true, newTab };
      }

      const nextTab = d.tabs.find((tab) => tab.id === finalizePlan.nextActiveTabId);
      if (!nextTab) return { ok: false };
      if (!restoreTab(nextTab)) return { ok: false };
      return { ok: true, newTab: null };
    },
    [beginDocumentLeave, restoreTab],
  );

  /**
   * trash 成功後にだけ呼ぶ。affected tab を exact once で close / detach へ収束させる。
   *
   * ファイルは既にゴミ箱にあるので、ここに「証明できないから何もしない」分岐は無い。
   * - 現在 state から close / detach を決め直す（古い snapshot のままでは閉じない）。
   * - active tab が affected でなければ editor へ一切触れず、background tab だけ外す。
   * - trash 待ちの間に未保存内容が乗った tab は閉じずに detach（本文を残し `filePath` を外す）。
   * - document 切替が成立しない場合も active tab を detach へ降格して収束させる。
   */
  const finalizeFileExplorerDeleteTabPlan = useCallback(
    (plan: FileExplorerDeleteTabPlan): FileExplorerDeleteTabFinalizeResult => {
      const leased = deleteTabLeaseRef.current === plan.targetPath;
      try {
        const d = depsRef.current;
        const live = readFileExplorerDeleteTabState();
        const tabIdOrder = live.tabs.map((tab) => tab.id);
        let finalizePlan = resolveFileExplorerDeleteTabFinalizePlan(
          live,
          plan.targetPath,
        );
        if (
          finalizePlan.closeTabIds.length === 0 &&
          finalizePlan.detachTabIds.length === 0
        ) {
          return "no-affected-tabs";
        }

        // lease を持たない呼び出し（規約違反）では document 切替を証明できない。
        // editor へ触らない detach だけへ降格し、削除済み path は必ず外す。
        if (!leased) {
          finalizePlan = demoteFileExplorerDeleteTabFinalizePlanToDetach(
            finalizePlan,
            live.activeTabId,
            tabIdOrder,
          );
        }

        let newTab: EditorTab | null = null;
        if (finalizePlan.requiresDocumentSwitch) {
          const switched = switchActiveDocumentForDeleteFinalize(finalizePlan);
          if (switched.ok) {
            newTab = switched.newTab;
          } else {
            finalizePlan = demoteFileExplorerDeleteTabFinalizePlanToDetach(
              finalizePlan,
              live.activeTabId,
              tabIdOrder,
            );
          }
        }

        const appliedNewTab = newTab;
        for (const closedTabId of finalizePlan.closeTabIds) {
          d.coreRef.current?.discardDocumentState(closedTabId);
        }
        d.setTabs((tabs) => {
          const next = applyFileExplorerDeleteTabFinalizePlan(
            tabs,
            finalizePlan,
            generateUntitledName,
          );
          return appliedNewTab ? [...next, appliedNewTab] : next;
        });
        const nextActiveTabId = appliedNewTab
          ? appliedNewTab.id
          : finalizePlan.nextActiveTabId;
        if (nextActiveTabId !== null && nextActiveTabId !== live.activeTabId) {
          d.setActiveTabId(nextActiveTabId);
        }
        return finalizePlan.detachTabIds.length > 0
          ? "closed-with-detached"
          : "closed";
      } finally {
        if (leased) {
          deleteTabLeaseRef.current = null;
          switchingRef.current = false;
        }
      }
    },
    [
      readFileExplorerDeleteTabState,
      switchActiveDocumentForDeleteFinalize,
    ],
  );

  return {
    switchTab,
    addNewTab,
    closeTab,
    openFileInTab,
    openRecoveredInTab,
    loadIntoActiveTab,
    snapshotActiveTab,
    openOrFocusShortcutReferenceTab,
    prepareFileExplorerDeleteTabPlan,
    beginFileExplorerDeleteTabLease,
    releaseFileExplorerDeleteTabLease,
    finalizeFileExplorerDeleteTabPlan,
  };
}
