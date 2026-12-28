/**
 * RECOVERY-RESTORE1 (design §3.7): 控えの組を OS のごみ箱へ送る。
 * 順は本文 → 情報 → 空のフォルダー。本文を送れなければ何も変えない（控えはそのまま残す）。
 */
export type RecoveryTrashIo = {
  /** `shell.trashItem`。送れなければ reject する。 */
  trashItem(file: string): Promise<void>
  /** たどらない。無ければ null。 */
  lstat(file: string): Promise<unknown>
  remove(file: string): Promise<void>
  removeEmpty(dir: string): Promise<void>
}

export async function trashRecoveryPair(paths: { dir: string; body: string; info: string }, io: RecoveryTrashIo): Promise<boolean> {
  try { await io.trashItem(paths.body) } catch { return false }
  try {
    if (await io.lstat(paths.info)) {
      // The body is already in the trash; metadata alone holds no text.
      await io.trashItem(paths.info).catch(() => io.remove(paths.info))
    }
  } catch { /* a `.json` left alone is removed by the next scan */ }
  await io.removeEmpty(paths.dir).catch(() => undefined)
  return true
}
