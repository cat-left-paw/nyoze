/**
 * WB-IMG-1: main side operation for the active-document Web Book export.
 * PUBLICATION-EXPORT-PV-4c: called only from the export preview window's
 * "出力" (`exportPreviewMain.ts`); the editor window's IPC
 * (`dialog:exportWebBook`) was removed.
 *
 * S7a: main builds the template and image requests from the validated Markdown
 * snapshot, then uses the same asset boundary, capacity check and writer.
 *
 * Invariants:
 * - Zero asset requests: an unsaved (no `documentPath`) active document can
 *   still export (no image, no origin needed) — unchanged from before WB-IMG-1.
 * - One or more asset requests but `documentPath` cannot be resolved to a
 *   real, boundary-safe file: the whole export is rejected as
 *   `source-document-unavailable` before any Save dialog / write.
 * - Any single asset validation failure aborts the whole export
 *   (`asset-error`) before any Save dialog / write.
 * - Materialized single-HTML over the 100 MiB hard cap aborts as
 *   `html-too-large` before any Save dialog / write (package profile is
 *   exempt; WB-IMG-3A).
 * - Soft capacity warnings return `needs-capacity-confirm` before any
 *   Save / folder dialog / write unless `capacityWarningsAcknowledged`
 *   is true (UX-only; never bypasses validation).
 */

import type { SaveErrorKind } from "./atomicSave";
import type { ProjectIpcBoundary } from "./projectIpc";
import {
  materializeWebBookDataUrls,
  resolveWebBookAssets,
  type ResolvedWebBookAssetRegistry,
  type WebBookResolvedLargeImageWarning,
} from "./webBookAssetResolution";
import {
  evaluateWebBookCapacity,
  isSingleHtmlHardCapExceeded,
  type WebBookCapacityReport,
} from "./webBookCapacity";
import {
  materializeWebBookTemplate,
  type HtmlTemplatePart,
  type WebBookAssetFailure,
  type WebBookAssetRequest,
} from "../src/editor-core/export/webBookAssetPlan";
import { DEFAULT_WEB_BOOK_OUTPUT_PROFILE, type WebBookOutputProfile } from "../src/editor-core/export/webBookAssetPlan";
import { packageAssetUrlByRefId, webBookPackageWriteErrorMessage, writeWebBookPackage } from "./webBookPackageWrite";

import { getPublicationEpubSchema } from "./publicationEpubBuild";
import { resolveDocumentAssetContext } from "./publicationExportShared";
import type { WebBookDocumentExportPayload } from "./singleDocumentWebBookExportPayload";
import { buildSingleDocumentWebBook } from "../src/editor-core/export/singleDocumentWebBook";
import { currentUiMessage } from "../src/ui/i18n/currentUiText";

export type WebBookDocumentContentResolutionResult =
  | {
      kind: "ok";
      html: string;
      registry: ResolvedWebBookAssetRegistry;
      capacity: WebBookCapacityReport;
    }
  | { kind: "source-document-unavailable" }
  | { kind: "asset-error"; failures: readonly WebBookAssetFailure[] }
  | { kind: "html-too-large" }
  | { kind: "needs-capacity-confirm"; capacity: WebBookCapacityReport };

/**
 * Resolve every asset request (if any) against the active document's own
 * boundary, then materialize the final HTML string. Never opens a Save
 * dialog or writes a file, so it stays unit-testable without Electron.
 */
export function resolveWebBookDocumentExportContent(
  boundary: ProjectIpcBoundary,
  documentPath: string | undefined,
  template: readonly HtmlTemplatePart[],
  assetRequests: readonly WebBookAssetRequest[],
  outputProfile: WebBookOutputProfile = DEFAULT_WEB_BOOK_OUTPUT_PROFILE,
  capacityWarningsAcknowledged = false,
): WebBookDocumentContentResolutionResult {
  let registry: ResolvedWebBookAssetRegistry = { assetByRefId: new Map(), assets: [] };
  let largeImageWarnings: readonly WebBookResolvedLargeImageWarning[] = [];

  if (assetRequests.length > 0) {
    const context = resolveDocumentAssetContext(boundary, documentPath ?? null);
    if (!context.realPath) return { kind: "source-document-unavailable" };
    const resolved = resolveWebBookAssets(assetRequests, context.resolveAssetOrigin);
    if (!resolved.ok) return { kind: "asset-error", failures: resolved.failures };
    registry = resolved.registry;
    largeImageWarnings = resolved.largeImageWarnings;
  }

  const values = payloadProfileValues(registry, outputProfile);
  const html = materializeWebBookTemplate(template, values);
  const htmlByteLength = Buffer.byteLength(html, "utf8");

  if (isSingleHtmlHardCapExceeded(outputProfile, htmlByteLength)) {
    return { kind: "html-too-large" };
  }

  const capacity = evaluateWebBookCapacity({
    profile: outputProfile,
    htmlByteLength,
    registry,
    largeImages: largeImageWarnings,
  });

  if (capacity.needsSoftConfirm && !capacityWarningsAcknowledged) {
    return { kind: "needs-capacity-confirm", capacity };
  }

  return { kind: "ok", html, registry, capacity };
}

function payloadProfileValues(registry: ResolvedWebBookAssetRegistry, profile: WebBookOutputProfile): ReadonlyMap<string, string> {
  return profile === "package" ? packageAssetUrlByRefId(registry) : materializeWebBookDataUrls(registry);
}

export type WebBookDocumentExportErrorKind =
  | "validation"
  | "canceled"
  | "parent-missing"
  | "permission"
  | "disk-full"
  | "write-failed"
  | "source-document-unavailable"
  | "asset-error"
  | "html-too-large"
  | "needs-capacity-confirm";

export type WebBookDocumentExportIpcResult =
  | { saved: true; filePath: string; warningCount: number; backupWarning?: string }
  | {
      saved: false;
      errorKind: WebBookDocumentExportErrorKind;
      filePath?: string;
      errorMessage?: string;
      assetFailures?: readonly WebBookAssetFailure[];
      capacity?: WebBookCapacityReport;
      backupWarning?: string;
    };

export type WebBookDocumentExportOperationDeps = {
  createBackupBeforeOverwrite: (filePath: string) => Promise<void>;
  showSaveDialog: (
    opts: Electron.SaveDialogOptions,
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  showOpenDialog?: (opts: Electron.OpenDialogOptions) => Promise<{ canceled: boolean; filePaths: string[] }>;
  writeHtmlExportFile: (filePath: string, html: string) => Promise<void>;
  classifySaveError: (error: unknown) => { errorKind: SaveErrorKind; errorMessage: string };
};

/**
 * Full active-document Web Book export flow: resolve assets, materialize,
 * show the Save dialog, back up, and write. Aborts before the Save dialog on
 * any asset / size failure / unacknowledged soft capacity warning.
 */
export async function runWebBookDocumentExportOperation(
  deps: WebBookDocumentExportOperationDeps,
  boundary: ProjectIpcBoundary,
  payload: WebBookDocumentExportPayload,
): Promise<WebBookDocumentExportIpcResult> {
  const { template, assetRequests, warnings } = buildSingleDocumentWebBook(
    getPublicationEpubSchema(),
    payload.request,
    payload.options,
  );
  const warningCount = warnings.length;
  const contentResult = resolveWebBookDocumentExportContent(
    boundary,
    payload.documentPath ?? undefined,
    template,
    assetRequests,
    payload.outputProfile,
    payload.capacityWarningsAcknowledged,
  );

  if (contentResult.kind === "source-document-unavailable") {
    return {
      saved: false,
      errorKind: "source-document-unavailable",
      errorMessage: currentUiMessage("exportError.saveDocumentFirst"),
    };
  }
  if (contentResult.kind === "asset-error") {
    return {
      saved: false,
      errorKind: "asset-error",
      errorMessage: currentUiMessage("exportError.webBookImagesFailed"),
      assetFailures: contentResult.failures,
    };
  }
  if (contentResult.kind === "html-too-large") {
    return {
      saved: false,
      errorKind: "html-too-large",
      errorMessage:
        currentUiMessage("exportError.webBookHtmlTooLarge"),
    };
  }
  if (contentResult.kind === "needs-capacity-confirm") {
    return {
      saved: false,
      errorKind: "needs-capacity-confirm",
      errorMessage: currentUiMessage("exportError.webBookCapacityConfirm"),
      capacity: contentResult.capacity,
    };
  }

  if (payload.outputProfile === "package") {
    if (!deps.showOpenDialog) {
      return { saved: false, errorKind: "write-failed", errorMessage: currentUiMessage("exportError.webBookPackageFailed") };
    }
    const directoryResult = await deps.showOpenDialog({
      defaultPath: payload.suggestedPath?.replace(/\.html$/i, ""),
      properties: ["openDirectory", "createDirectory"],
    });
    if (directoryResult.canceled || directoryResult.filePaths.length !== 1) {
      return { saved: false, errorKind: "canceled" };
    }
    try {
      await writeWebBookPackage(directoryResult.filePaths[0], contentResult.html, contentResult.registry);
      return { saved: true, filePath: directoryResult.filePaths[0], warningCount };
    } catch (error) {
      return { saved: false, errorKind: "write-failed", errorMessage: webBookPackageWriteErrorMessage(error) };
    }
  }

  const opts: Electron.SaveDialogOptions = {
    defaultPath: payload.suggestedPath ?? undefined,
    filters: [{ name: "HTML", extensions: ["html"] }, { name: "All Files", extensions: ["*"] }],
  };
  const dialogResult = await deps.showSaveDialog(opts);
  if (dialogResult.canceled || !dialogResult.filePath) {
    return { saved: false, errorKind: "canceled" };
  }

  let backupWarning: string | undefined;
  try {
    await deps.createBackupBeforeOverwrite(dialogResult.filePath);
  } catch (error) {
    backupWarning = `pre-save backup failed: ${error instanceof Error ? error.message : String(error)}`;
    console.warn("[Nyoze]", backupWarning);
  }

  try {
    await deps.writeHtmlExportFile(dialogResult.filePath, contentResult.html);
    return { saved: true, filePath: dialogResult.filePath, warningCount, backupWarning };
  } catch (error) {
    const { errorKind, errorMessage } = deps.classifySaveError(error);
    return { saved: false, errorKind, errorMessage, backupWarning };
  }
}
