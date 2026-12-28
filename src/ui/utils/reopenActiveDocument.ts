/**
 * 作業中のタブ自身のファイルを、もう一度開く操作（File Explorer の同じ行・⌘O・章の一覧など）の判断。
 *
 * 呼び出し側は、ファイルを読んでからここへ来る。読んだ後に自動保存・手動の保存が書いていると、その中身は古い。
 * そのまま読み込むと、保存した本文が画面から消えて、次の保存でファイルからも消える。
 * - 未保存がある: 読み込まない（確認も出さない）。
 * - 読んだ中身が、今の保存済みの本文と同じ: 読み込まない（Undo と caret が残る）。
 * - 違う: 外で変わったのか、読んだ中身が古いのかを、ディスクを読み直して決める。読み直せない時と、読み直しの間に
 *   保存・入力があった時は読み込まない。
 */
import { detectEol, type EolKind } from '../../editor-core/io/eolHelper'
import { buildExpectedDiskMarkdown } from './saveDocumentFirstWins'
import type { SavedFileStat } from './externalEditConflict'

export type OpenedDocument = { content: string; savedStat: SavedFileStat }
export type ReopenRow = { id: string; documentInstanceId: string; filePath: string | null; cleanMarkdownSnapshot: string; eol: EolKind }

/** 同じファイルを指すか（濁点の書き方の違い（NFC / NFD）だけをそろえる。symlink・大文字小文字は扱わない）。 */
export function isSameDocumentPath(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  return a === b || a.normalize('NFC') === b.normalize('NFC')
}

/**
 * ファイルの中身が、今の保存済みの本文と同じか。`cleanMarkdownSnapshot` は、保存の後は LF の本文、開いた直後は読んだ文字のまま
 * （改行コードが混ざることがある）。改行コードだけの違いは「外で変わった」に入れる。
 */
function isKnownDiskContent(row: ReopenRow, content: string): boolean {
  return content === buildExpectedDiskMarkdown(row.cleanMarkdownSnapshot, row.eol)
    || (content === row.cleanMarkdownSnapshot && detectEol(content) === row.eol)
}

/** stat を先に取る（stat と読み取りの間に外で変わったら、次の保存が外の変更として止まる側へ倒す）。 */
async function readDisk(filePath: string): Promise<OpenedDocument | null> {
  const fs = window.nyozeBridge?.fs
  if (!fs?.readFile || !fs.getFileStat) return null
  const stat = await fs.getFileStat(filePath).catch(() => null)
  const file = await fs.readFile(filePath).catch(() => null)
  return stat && file?.ok === true ? { content: file.content, savedStat: { mtimeMs: stat.mtimeMs, size: stat.size } } : null
}

/**
 * 読み込んでよい中身を返す。`null` は「読み込まない（今のタブのまま）」。
 * `readRow` は、全文の同期を済ませた後の今の行（未保存なら `null`）を、その場で読む。
 */
export async function resolveActiveDocumentReopen(
  filePath: string, openedContent: string, readRow: () => ReopenRow | null,
): Promise<OpenedDocument | null> {
  const before = readRow()
  if (!before || isKnownDiskContent(before, openedContent)) return null
  const current = await readDisk(filePath)
  const after = readRow()
  if (!current || !after || after.id !== before.id || after.documentInstanceId !== before.documentInstanceId) return null
  if (after.cleanMarkdownSnapshot !== before.cleanMarkdownSnapshot) return null
  return isKnownDiskContent(after, current.content) ? null : current
}
