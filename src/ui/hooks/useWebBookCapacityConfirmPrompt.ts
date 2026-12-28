/**
 * WB-IMG-3A: Web Book の容量の確認（保存の dialog の前）の答え。
 *
 * PUBLICATION-EXPORT-PV-4c: 編集の窓の Web Book の書き出しを消したので、編集の窓で確認を出す hook
 * （`useWebBookCapacityConfirmPrompt`）も消した。確認はプレビューの窓が出す（`WebBookCapacityConfirmModal` と
 * `useExportPreviewWebBookExport.ts`）。この型は、その 2 つが使う。
 */
export type WebBookCapacityConfirmDecision =
  | { action: 'continue' }
  | { action: 'switch-to-package' }
  | { action: 'cancel' }
