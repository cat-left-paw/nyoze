/**
 * PUBLICATION-EXPORT-S5b: PDF・EPUB の書き出しの操作が共有する部品（純粋な組み立てと、画像の解決の境界）。
 * EPUB（`publicationExportOperation.ts`）と PDF（`publicationPdfExportOperation.ts`）の両方が使う（S4b の EPUB の中に
 * あった関数を、動きを変えずにここへ移した）。
 */
import path from "node:path";
import type { PublicationPackageOptions } from "../src/editor-core/export/publicationPackage";
import type { WebBookAutoTcySnapshot } from "../src/editor-core/export/webBookAutoTcySnapshot";
import { BUILTIN_BLOCK_STYLE_DEFINITIONS } from "../src/editor-core/style/blockStyleDefinitions";
import { resolveBoundedDocumentPath, sanitizeBookExportNameSegment } from "./bookExportOperation";
import type { EpubExportOptions, EpubOnlyOptionKey } from "./epubExportOptions";
import type { ProjectIpcBoundary } from "./projectIpc";
import { resolveProjectRootWithFs } from "./projectStore";
import type { ResolveWebBookAssetOriginContext } from "./webBookAssetResolution";

/** 出力パッケージへ渡す HTML の設定（EPUB・PDF で共通の項目。組版の設定と、形式だけの項目は除く）。 */
export type PublicationHtmlOptions = Omit<EpubExportOptions, EpubOnlyOptionKey | "hangingPunctuation" | "lineBreak">;

/** 出力の設定 → 出力パッケージの設定。 */
export function toPublicationPackageOptions(
  options: PublicationHtmlOptions,
  autoTcy: WebBookAutoTcySnapshot,
  boundary?: PublicationPackageOptions["boundary"],
): PublicationPackageOptions {
  return {
    // スタイルの定義は、今は組み込みの 3 つ（アプリ全体・プロジェクトの定義の保存は、この版では作らない。設計 §7.7）。
    blockStyles: BUILTIN_BLOCK_STYLE_DEFINITIONS,
    autoTcy,
    ...(boundary ? { boundary } : {}),
    html: { ...options },
  };
}

/** 題名から、保存の dialog の既定の名前を作る（EPUB の `suggestEpubFileName` と同じ規則。拡張子だけが違う）。 */
export function suggestPublicationFileName(title: string, extension: "epub" | "pdf"): string {
  const sanitized = sanitizeBookExportNameSegment(title);
  return (sanitized.length > 0 ? sanitized : "nyoze-export") + "." + extension;
}

/** 単体の文書の画像の解決の文脈。 */
export type DocumentAssetContext = {
  /** 境界の中の、文書の実際のパス（無題・境界の外なら `null`）。 */
  realPath: string | null;
  resolveAssetOrigin: ResolveWebBookAssetOriginContext;
  /** 画像を解決しようとしたが、基準（文書のフォルダ）が無かったか。 */
  sourceDocumentUnavailable: () => boolean;
};

/**
 * 単体の文書の画像の解決の境界（今の Web Book の単体の書き出し `resolveWebBookDocumentExportContent` と同じ）:
 * 文書のパスが境界の中にあるときだけ、文書のフォルダを基準に、project があれば project の範囲で解決する。
 */
export function resolveDocumentAssetContext(boundary: ProjectIpcBoundary, documentPath: string | null): DocumentAssetContext {
  const realPath = documentPath ? resolveBoundedDocumentPath(boundary, documentPath) : null;
  let unavailable = false;
  let originContext: ReturnType<ResolveWebBookAssetOriginContext> = null;
  if (realPath) {
    const baseDir = path.dirname(realPath);
    const project = resolveProjectRootWithFs(realPath, boundary.getWorkspaceRoot());
    originContext = {
      baseDir,
      allowedRoot: project ? project.projectRoot : baseDir,
      originLabel: path.basename(realPath),
    };
  }
  return {
    realPath,
    resolveAssetOrigin: (origin) => {
      if (origin.kind !== "active-document") return null;
      if (!originContext) unavailable = true;
      return originContext;
    },
    sourceDocumentUnavailable: () => unavailable,
  };
}
