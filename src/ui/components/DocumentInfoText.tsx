import { useContext, type ReactNode } from 'react'
import { collectAutoTcyRanges } from '../../editor-core/io/autoTcy'
import { DocumentInfoTcyContext } from './documentInfoTcyContext'

/**
 * 文書情報・作品の情報の文字（題・著者など）。本文と同じ判定・同じ見た目で縦中横を付ける（SMALL-FIXES2）。
 * 表示だけで、frontmatter や books.json の値は変えない。
 */
export function DocumentInfoText({ text }: { text: string }) {
  const options = useContext(DocumentInfoTcyContext)
  const ranges = options?.enabled ? collectAutoTcyRanges(text, options) : []
  if (ranges.length === 0) return <>{text}</>
  const parts: ReactNode[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.from > cursor) parts.push(text.slice(cursor, range.from))
    parts.push(
      <span key={range.from} className='tategaki-md-tcy' data-document-info-tcy='1'>
        {range.text}
      </span>,
    )
    cursor = range.to
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return <>{parts}</>
}
