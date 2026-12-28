/**
 * 文書の操作の前のdocument-action barrier（`documentActionBarrier.ts`）の結果の型。
 *
 * LOCAL-WINDOW-RETIRE1（2026-11）で、Local Window / 旧局所IME slotの入力のsessionの状態機械
 * （session mode・再armの判定・段落の下書きの扱い）を撤去し、barrierとPISの入力面
 * （`inputSurface/documentAction.ts`）・各preflightが共有するこの型だけを残した。
 * PUBLICATION-EXPORT-RENAME1（2026-11）で名前を付け替えた（旧`localImeInputSessionState.ts`）。
 */

export type DocumentActionPreparation =
  | { status: 'ready' }
  | { status: 'wait-for-composition' }
  | { status: 'busy-flushing' }
  | { status: 'recovery-required' }

export type DocumentActionPreparationStatus =
  DocumentActionPreparation['status']
