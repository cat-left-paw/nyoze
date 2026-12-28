export type DocumentLeaveOperation =
  | "save-before-close"
  | "active-tab-load"
  | "tab-close-active"
  | "tab-close-background-activation"
  | "tab-switch"
  | "tab-add"
  | "open-file-new-tab"
  | "shortcut-reference"
  | "snapshot-active-tab";

export type DocumentLeaveDisposition =
  | "destructive"
  | "non-destructive";

export type DocumentLeaveDirtyNotice = {
  readonly dirty: boolean;
  readonly documentIdentity: string | null;
};

/**
 * LOCAL-WINDOW-RETIRE1（2026-11）: 下書きのdirtyの書き手（Local Window）を撤去した。受け手（save-before-close・
 * 文書の離脱・File Explorerの削除の計画）は関数の形を変えず、この定数を渡す（撤去の前も、Local Windowが動いていない
 * 起動ではこの値だった）。PUBLICATION-EXPORT-RENAME1（2026-11）でファイル・型・関数の名前を付け替えた（旧`localImeDocumentLeaveSafety.ts`）。
 * 下書きのdirtyの名前（`NO_LOCAL_IME_DRAFT_DIRTY_NOTICE`など）は、引数ごと消すまで（`docs/local-window-retire1-2026-11.md` §2.1.4の1の案B）残す。
 */
export const NO_LOCAL_IME_DRAFT_DIRTY_NOTICE: DocumentLeaveDirtyNotice = Object.freeze({
  dirty: false,
  documentIdentity: null,
});
export const readNoLocalImeDraftDirtyNotice = (): DocumentLeaveDirtyNotice =>
  NO_LOCAL_IME_DRAFT_DIRTY_NOTICE;

export type DocumentLeaveCapture =
  | {
      readonly kind: "none";
      readonly operation: DocumentLeaveOperation;
      readonly activeTabId: string;
      readonly documentIdentity: string | null;
    }
  | {
      readonly kind: "captured";
      readonly operation: DocumentLeaveOperation;
      readonly activeTabId: string;
      readonly ownerTabId: string;
      readonly documentIdentity: string;
    };

export type DocumentLeaveFailureReason =
  | "dirty-owner-missing"
  | "dirty-owner-mismatch"
  | "dirty-document-identity-missing"
  | "stale-dirty-owner"
  | "barrier-blocked"
  | "document-action-pending"
  | "document-identity-changed"
  | "draft-still-dirty"
  | "post-barrier-owner-mismatch"
  | "active-tab-changed"
  | "active-tab-missing"
  | "active-tab-duplicated"
  | "captured-tab-missing"
  | "captured-tab-duplicated";

export type DocumentLeaveState<T extends { id: string }> = {
  readonly activeTabId: string;
  readonly dirtyOwnerTabId: string | null;
  readonly dirtyNotice: DocumentLeaveDirtyNotice;
  readonly tabs: readonly T[];
  readonly documentActionPending: boolean;
};

export type DocumentLeaveProof<T extends { id: string }> =
  | {
      readonly ok: true;
      readonly capture: DocumentLeaveCapture;
      readonly activeTab: T;
      readonly tabs: readonly T[];
    }
  | {
      readonly ok: false;
      readonly reason: DocumentLeaveFailureReason;
    };

export function captureDocumentLeave(input: {
  readonly operation: DocumentLeaveOperation;
  readonly activeTabId: string;
  readonly dirtyOwnerTabId: string | null;
  readonly dirtyNotice: DocumentLeaveDirtyNotice;
}):
  | { readonly ok: true; readonly capture: DocumentLeaveCapture }
  | { readonly ok: false; readonly reason: DocumentLeaveFailureReason } {
  if (input.dirtyNotice.dirty) {
    if (input.dirtyOwnerTabId === null) {
      return { ok: false, reason: "dirty-owner-missing" };
    }
    if (input.dirtyOwnerTabId !== input.activeTabId) {
      return { ok: false, reason: "dirty-owner-mismatch" };
    }
    if (input.dirtyNotice.documentIdentity === null) {
      return { ok: false, reason: "dirty-document-identity-missing" };
    }
    return {
      ok: true,
      capture: {
        kind: "captured",
        operation: input.operation,
        activeTabId: input.activeTabId,
        ownerTabId: input.dirtyOwnerTabId,
        documentIdentity: input.dirtyNotice.documentIdentity,
      },
    };
  }
  if (input.dirtyOwnerTabId !== null) {
    return { ok: false, reason: "stale-dirty-owner" };
  }
  return {
    ok: true,
    capture: {
      kind: "none",
      operation: input.operation,
      activeTabId: input.activeTabId,
      documentIdentity: input.dirtyNotice.documentIdentity,
    },
  };
}

export function proveDocumentLeaveAfterBarrier<T extends { id: string }>(input: {
  readonly capture: DocumentLeaveCapture;
  readonly state: DocumentLeaveState<T>;
}): DocumentLeaveProof<T> {
  const { capture, state } = input;
  if (state.documentActionPending) {
    return { ok: false, reason: "document-action-pending" };
  }
  if (state.activeTabId !== capture.activeTabId) {
    return { ok: false, reason: "active-tab-changed" };
  }
  if (state.dirtyNotice.dirty) {
    return { ok: false, reason: "draft-still-dirty" };
  }
  if (
    capture.documentIdentity !== null &&
    state.dirtyNotice.documentIdentity !== capture.documentIdentity
  ) {
    return { ok: false, reason: "document-identity-changed" };
  }
  if (capture.kind === "captured") {
    if (
      state.dirtyOwnerTabId !== null &&
      state.dirtyOwnerTabId !== capture.ownerTabId
    ) {
      return { ok: false, reason: "post-barrier-owner-mismatch" };
    }
    const ownerCount = state.tabs.reduce(
      (count, tab) => count + (tab.id === capture.ownerTabId ? 1 : 0),
      0,
    );
    if (ownerCount === 0) return { ok: false, reason: "captured-tab-missing" };
    if (ownerCount !== 1) return { ok: false, reason: "captured-tab-duplicated" };
  } else if (state.dirtyOwnerTabId !== null) {
    return { ok: false, reason: "post-barrier-owner-mismatch" };
  }
  const activeTabs = state.tabs.filter((tab) => tab.id === capture.activeTabId);
  if (activeTabs.length === 0) return { ok: false, reason: "active-tab-missing" };
  if (activeTabs.length !== 1) return { ok: false, reason: "active-tab-duplicated" };
  return { ok: true, capture, activeTab: activeTabs[0], tabs: state.tabs };
}

/** capture → barrier exact 1 → post-proof を同じ同期call内で完了する唯一の入口。 */
export function prepareDocumentLeave<T extends { id: string }>(input: {
  readonly operation: DocumentLeaveOperation;
  readonly readBeforeBarrier: () => Omit<
    DocumentLeaveState<T>,
    "tabs" | "documentActionPending"
  >;
  readonly prepareDocumentAction: (
    reason: DocumentLeaveOperation,
  ) => { readonly status: string };
  readonly readAfterBarrier: () => DocumentLeaveState<T>;
}): DocumentLeaveProof<T> {
  const before = input.readBeforeBarrier();
  const captured = captureDocumentLeave({
    operation: input.operation,
    activeTabId: before.activeTabId,
    dirtyOwnerTabId: before.dirtyOwnerTabId,
    dirtyNotice: before.dirtyNotice,
  });
  if (!captured.ok) return captured;
  const preparation = input.prepareDocumentAction(input.operation);
  if (preparation.status !== "ready") {
    return { ok: false, reason: "barrier-blocked" };
  }
  return proveDocumentLeaveAfterBarrier({
    capture: captured.capture,
    state: input.readAfterBarrier(),
  });
}

export function resolveDocumentLeaveDerivedDirty(input: {
  readonly canonicalDirty: boolean;
  readonly capture: DocumentLeaveCapture;
  readonly tabId: string;
  readonly internalDocument: boolean;
}): boolean {
  if (input.internalDocument) return false;
  return (
    input.canonicalDirty ||
    (input.capture.kind === "captured" && input.capture.ownerTabId === input.tabId)
  );
}

export function resolveDocumentLeavePromptAuthority(input: {
  readonly disposition: DocumentLeaveDisposition;
  readonly derivedDirty: boolean;
}): {
  readonly mustPrompt: boolean;
  readonly forcePrompt: boolean;
  readonly mustPersistSnapshot: boolean;
} {
  if (input.disposition === "destructive") {
    return {
      mustPrompt: input.derivedDirty,
      forcePrompt: input.derivedDirty,
      mustPersistSnapshot: true,
    };
  }
  return {
    mustPrompt: false,
    forcePrompt: false,
    mustPersistSnapshot: true,
  };
}
