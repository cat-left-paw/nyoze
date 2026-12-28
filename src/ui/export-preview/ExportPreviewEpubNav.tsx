/**
 * PUBLICATION-EXPORT-PV-4b: EPUB のタブの左の欄（章の一覧）。
 *
 * - 項目は、表紙（あれば）・扉（あれば）・目次（あれば）・各章（題。無題の章は「第 n 章」、単体の文書の無題の本文は「本文」）。
 *   main が組んだファイルの並び（spine）から作った `items` をそのまま並べる。
 * - 押すと、その項目の最初のファイルを表示する（`epub-item`）。表示中のファイルを含む項目を目立たせる（PDF の目次の欄の章の行と
 *   同じ見た目・`aria-current`）。今の項目が欄の中に見えるように scroll する（見えているときは動かさない）。
 * - PV-4b2 追記: 項目の下に見出しを並べる（PDF の左の欄の見出しの行と同じ見た目・字下げ）。見出しは書き出す EPUB の nav の目次と
 *   同じ項目（main が組み立てからメモリーで渡す `headings`。章の始まりの印は項目の行なので除く）。単体の文書は文書の題の下、Book は
 *   各章の下。押すと、その見出しへ移る（`epub-heading`）。今の印は、今いる見出し（`location.heading`。直し 2: ページの表示は今の
 *   ページまでに始まった見出し、スクロールの表示は画面の読み始めの側から 4 分の 1 の所までに始まった見出し）に付け、無ければ項目に
 *   付ける（印は 1 つ）。
 * - PDF だけの動き（ページの番号・数える帯・畳む）は持ち込まない。
 */
import { useLayoutEffect, useRef } from 'react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { epubItemLabel } from './exportPreviewEpubModel'
import type { ExportPreviewCommand, ExportPreviewEpubHeading, ExportPreviewState } from './exportPreviewProtocol'

type Props = {
  state: ExportPreviewState | null
  send: (command: ExportPreviewCommand) => void
  t: (key: UiTextKey, variant?: UiTextVariant) => string
}

/** 見出しの字下げ（PDF の左の欄の見出しの行と同じ。章の題の字の始まりより 1 段右。段ごとに 12px）。 */
const HEADING_INDENT = 48

const NO_HEADINGS: readonly ExportPreviewEpubHeading[] = []

export function ExportPreviewEpubNav({ state, send, t }: Props) {
  const epub = state?.epub ?? null
  const ready = epub?.phase === 'ready'
  const items = ready ? epub.items : []
  const headings = ready ? epub.headings : NO_HEADINGS
  const currentItem = ready ? epub.location?.item ?? null : null
  const currentHeading = ready ? epub.location?.heading ?? null : null
  const currentRef = useRef<HTMLButtonElement | null>(null)

  // 今の項目・見出しが欄の外なら、欄の中に入れる（見えているときは動かさない）。
  useLayoutEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest' })
  }, [currentItem, currentHeading])

  // 項目ごとの見出し（並びは nav と同じ）。
  const headingsOf = new Map<number, { heading: ExportPreviewEpubHeading; index: number }[]>()
  headings.forEach((heading, index) => {
    const list = headingsOf.get(heading.item)
    if (list) list.push({ heading, index })
    else headingsOf.set(heading.item, [{ heading, index }])
  })

  return (
    <nav className='export-preview-nav' data-testid='export-preview-epub-nav' aria-label={t('exportPreview.epubChapters')}>
      <div className='export-preview-nav__heading'>{t('exportPreview.epubChapters')}</div>
      <ul className='export-preview-nav__list export-preview-nav__outline' data-testid='export-preview-epub-items'>
        {items.map((item, index) => {
          const current = index === currentItem && currentHeading === null
          return [
            <li key={item.kind + ':' + item.firstFile} className='export-preview-nav__row'>
              <span className='export-preview-nav__toggle-space' aria-hidden='true' />
              <button
                type='button'
                className='export-preview-nav__item export-preview-nav__chapter'
                data-testid='export-preview-epub-item'
                data-item-index={index}
                data-item-kind={item.kind}
                aria-current={current ? 'true' : undefined}
                ref={current ? currentRef : undefined}
                onClick={() => send({ kind: 'epub-item', index })}
              >
                <span className='export-preview-nav__item-name'>{epubItemLabel(item, t)}</span>
              </button>
            </li>,
            ...(headingsOf.get(index) ?? []).map(({ heading, index: headingIndex }) => {
              const currentRow = headingIndex === currentHeading
              return (
                <li key={'heading:' + headingIndex} className='export-preview-nav__row export-preview-nav__row--heading'>
                  <button
                    type='button'
                    className='export-preview-nav__item export-preview-nav__heading-item'
                    data-testid='export-preview-epub-heading'
                    data-heading-index={headingIndex}
                    data-item-index={heading.item}
                    aria-current={currentRow ? 'true' : undefined}
                    ref={currentRow ? currentRef : undefined}
                    style={{ paddingInlineStart: `${HEADING_INDENT + (Math.max(1, heading.level) - 1) * 12}px` }}
                    onClick={() => send({ kind: 'epub-heading', index: headingIndex })}
                  >
                    <span className='export-preview-nav__item-name'>{heading.text}</span>
                  </button>
                </li>
              )
            }),
          ]
        })}
      </ul>
    </nav>
  )
}
