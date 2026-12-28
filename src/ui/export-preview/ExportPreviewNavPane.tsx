/**
 * PUBLICATION-EXPORT-PV-1c・PV-1d: プレビューの窓の左の欄（目次）。設計 §15 の 2、`mock-estimate.png`。
 *
 * PV-1d（作者の承認した形）: Book は本全体のアウトライン 1 本（「本全体」・区切り・別の章の一覧を無くした）。
 * - 見出し「目次」、番号の枠（追記 5 §3: 「⚠ ページ番号は仮の表示です ⓘ ／［ページ番号を確定］」「⚠ ページ番号は仮の表示です
 *   ／数えています…」「✓ 全 N ページ ⓘ」。
 *   段階 B。押せないときは理由のチップ）、アウトライン。
 * - 扉・目次を出す設定なら、先頭に「扉・目次」（番号なし。押すと扉・目次の最初のページ）。
 * - 章（1 段目）は畳む・開く（山形のボタン。`aria-expanded`）。見出しの無い章は山形を出さない。最初は今の章だけ開く。利用者が
 *   開いた・畳んだ状態は窓を閉じるまで覚える（Book を開き直したら、最初の形に戻す）。章を移ったら、その章を開く（ほかは畳まない）。
 * - 章を押すと章の最初のページへ、見出しを押すとその見出しへ移る（章が違えば章をまたいで。章を組み直さない）。
 * - 今見ている章（背景・太さ・左の線・`aria-current`）と、今見ている見出し（太さ・`aria-current`）を示す。ページを送ると付いて
 *   いく。今の項目が欄の中に見えるように scroll する（見えているときは動かさない）。
 * - 章・見出しの右にページ番号（目安でも正確でも数だけ。追記 3: 目安か正確かは番号の枠だけで示す）。見出しの番号は、その章を
 *   組んで分かったものだけ。
 * - 読めない章は今の印のまま並べ、押せない。
 * - 単体の文書: 見出し「目次」と見出しの一覧だけ（今のまま）。
 * - PV-2b-2: 印刷の形が原稿のときだけ、「400 字詰め 約 N 枚 ⓘ」を出す（Book は番号の枠の最後の行、単体の文書は同じ位置に
 *   1 行だけの枠）。値は main が開いたとき・読み直したときに数えたもの（原稿用紙換算のコマンドと同じ数え方）。数えられない
 *   （読めない章がある）ときは出さない。ルビ表示がオフの文書は ⓘ に注記を足す。
 */
import { IconAlertTriangle, IconCheck, IconChevronDown, IconChevronRight } from '@tabler/icons-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { InfoTip } from './ExportPreviewControls'
import {
  buildNavModel,
  currentChapterIndex,
  currentNavKey,
  expandCurrentChapter,
  toggleChapter,
  type NavNumber,
} from './exportPreviewNavModel'
import { COUNT_BLOCKED_KEYS, numberFrameOf } from './exportPreviewCountModel'
import type { ExportPreviewCommand, ExportPreviewState } from './exportPreviewProtocol'

type Props = {
  state: ExportPreviewState | null
  ready: boolean
  /** PV-2b-2: 印刷の形が原稿（右の欄の今の値）。 */
  manuscript: boolean
  send: (command: ExportPreviewCommand) => void
  t: (key: UiTextKey, variant?: UiTextVariant) => string
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

const EMPTY = new Set<number>()

/** 見出しの字下げ（章の題の字の始まり（山形の 22px・間 2px・余白 10px）より 1 段右。段ごとに 12px）。 */
const HEADING_INDENT = 48

export function ExportPreviewNavPane({ state, ready, manuscript, send, t }: Props) {
  const sessionId = state?.sessionId ?? 0
  const current = currentChapterIndex(state)
  // 開いている章（窓を閉じるまで覚える。Book を開き直したら、最初の形（今の章だけ）に戻す）。
  const [expansion, setExpansion] = useState<{ sessionId: number; expanded: ReadonlySet<number> }>({ sessionId, expanded: EMPTY })
  const expanded = expansion.sessionId === sessionId ? expansion.expanded : EMPTY
  // 章を移ったら、その章を開く（ほかの章は畳まない）。
  useLayoutEffect(() => {
    setExpansion((previous) => {
      const base = previous.sessionId === sessionId ? previous.expanded : EMPTY
      const next = expandCurrentChapter(base, current)
      return next === base && previous.sessionId === sessionId ? previous : { sessionId, expanded: next }
    })
  }, [current, sessionId])
  // 押して固定している ⓘ（番号の枠・400 字詰めの換算）。
  const [info, setInfo] = useState<'numbers' | 'manuscript' | null>(null)
  // ⓘ の説明: Esc と外側のクリックで閉じる（右の欄の ⓘ と同じ）。
  useEffect(() => {
    if (info === null) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target && target.closest(`[data-info-id="${info}"]`)) return
      setInfo(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setInfo(null)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [info])
  const toggleInfo = (id: 'numbers' | 'manuscript') => setInfo((open) => (open === id ? null : id))

  const model = buildNavModel(state, expanded)
  // PV-1d 段階 B: 番号の枠（目安・数えている・正確）と、「正確にする」を押せない理由。
  const frame = numberFrameOf(state)
  const blocked = frame?.kind === 'estimate' ? frame.blocked : null
  const toc = state?.toc ?? []
  const currentKey = currentNavKey(model)
  const currentRef = useRef<HTMLButtonElement | null>(null)

  // 今の項目を、欄の中で見えるようにする（見えているときは動かさない）。
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest' })
  }, [currentKey, toc.length])

  const numberText = (number: NavNumber | null): string =>
    number === null ? '' : String(number.page)

  // PV-2b-2: 400 字詰めの換算（原稿の形で、数えられたときだけ）。
  const sheets = manuscript ? state?.manuscriptSheets ?? null : null
  const sheetsLine = sheets === null ? null : (
    <>
      <span
        className='export-preview-nav__numbers-label export-preview-nav__sheets'
        data-testid='export-preview-manuscript-sheets'
        data-sheets={sheets.sheets}
        data-ruby-as-text={sheets.rubyAsText ? 'true' : 'false'}
      >
        {fill(t('exportPreview.manuscriptSheets'), { sheets: sheets.sheets })}
      </span>
      <InfoTip
        id='manuscript'
        label={t('exportPreview.infoButton').replace('{item}', t('exportPreview.presetSheet400'))}
        text={(
          <>
            <span className='export-preview-info__line'>{t('exportPreview.manuscriptSheetsInfo')}</span>
            {sheets.rubyAsText && (
              <span className='export-preview-info__line' data-testid='export-preview-manuscript-sheets-ruby'>{t('manuscriptCount.rubyAsText')}</span>
            )}
          </>
        )}
        open={info === 'manuscript'}
        onToggle={() => toggleInfo('manuscript')}
      />
    </>
  )

  const headings = (
    <ul className='export-preview-nav__list export-preview-nav__headings' data-testid='export-preview-toc'>
      {toc.map((entry) => (
        <li key={entry.id}>
          <button
            type='button'
            data-testid='export-preview-toc-item'
            data-toc-id={entry.id}
            style={{ paddingInlineStart: `${10 + (Math.max(1, entry.level) - 1) * 12}px` }}
            disabled={!ready}
            onClick={() => send({ kind: 'toc', id: entry.id })}
          >
            {entry.text}
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <nav className='export-preview-nav' data-testid='export-preview-nav' aria-label={t('exportPreview.toc')}>
      <div className='export-preview-nav__heading'>{t('exportPreview.toc')}</div>
      {model.kind === 'book' ? (
        <>
          <div
            className='export-preview-nav__numbers'
            data-testid='export-preview-numbers'
            data-exact={model.numbersExact ? 'true' : 'false'}
            data-frame={frame?.kind ?? 'estimate'}
          >
            {frame?.kind === 'exact' ? (
              <>
                <span
                  className='export-preview-nav__numbers-label'
                  data-testid='export-preview-total-pages'
                  data-total={frame.total}
                >
                  <IconCheck size={14} stroke={1.8} aria-hidden='true' />
                  {fill(t('exportPreview.countTotalPages'), { total: frame.total })}
                </span>
                <InfoTip
                  id='numbers'
                  label={t('exportPreview.numbersInfoButton')}
                  text={t('exportPreview.numbersExactInfo')}
                  open={info === 'numbers'}
                  onToggle={() => toggleInfo('numbers')}
                />
              </>
            ) : frame?.kind === 'counting' ? (
              <>
                <span className='export-preview-nav__numbers-label'>
                  <IconAlertTriangle size={14} stroke={1.6} aria-hidden='true' />
                  {t('exportPreview.numbersEstimate')}
                </span>
                <span className='export-preview-nav__numbers-break' aria-hidden='true' />
                <span className='export-preview-nav__numbers-running' data-testid='export-preview-count-running'>{t('exportPreview.countRunning')}</span>
              </>
            ) : (
              <>
                <span className='export-preview-nav__numbers-label'>
                  <IconAlertTriangle size={14} stroke={1.6} aria-hidden='true' />
                  {t('exportPreview.numbersEstimate')}
                </span>
                <InfoTip
                  id='numbers'
                  label={t('exportPreview.numbersInfoButton')}
                  text={t('exportPreview.numbersEstimateInfo')}
                  open={info === 'numbers'}
                  onToggle={() => toggleInfo('numbers')}
                />
                <span className='export-preview-nav__numbers-break' aria-hidden='true' />
                <button
                  type='button'
                  className='export-preview-nav__count'
                  data-testid='export-preview-count-start'
                  disabled={blocked !== null}
                  aria-describedby={blocked !== null ? 'export-preview-count-blocked' : undefined}
                  onClick={() => send({ kind: 'count', action: 'start' })}
                >
                  {t('exportPreview.countStart')}
                </button>
                {blocked !== null && (
                  <span
                    className='export-preview-nav__numbers-chip'
                    id='export-preview-count-blocked'
                    data-testid='export-preview-count-blocked'
                    data-reason={blocked}
                  >
                    {t(COUNT_BLOCKED_KEYS[blocked])}
                  </span>
                )}
              </>
            )}
            {sheetsLine && (
              <>
                <span className='export-preview-nav__numbers-break' aria-hidden='true' />
                {sheetsLine}
              </>
            )}
          </div>
          <ul className='export-preview-nav__list export-preview-nav__outline' data-testid='export-preview-outline'>
            {model.rows.map((row) => {
              if (row.kind === 'front') {
                return (
                  <li key={row.key} className='export-preview-nav__row'>
                    <span className='export-preview-nav__toggle-space' aria-hidden='true' />
                    <button
                      type='button'
                      className='export-preview-nav__item export-preview-nav__chapter'
                      data-testid='export-preview-front'
                      aria-current={row.current ? 'true' : undefined}
                      ref={row.current ? currentRef : undefined}
                      disabled={!ready}
                      onClick={() => send({ kind: 'outline', target: { kind: 'front' } })}
                    >
                      <span className='export-preview-nav__item-name'>{t('exportPreview.frontMatter')}</span>
                    </button>
                  </li>
                )
              }
              if (row.kind === 'chapter') {
                return (
                  <li key={row.key} className='export-preview-nav__row'>
                    {row.expandable ? (
                      <button
                        type='button'
                        className='export-preview-nav__toggle'
                        data-testid='export-preview-chapter-toggle'
                        data-chapter-index={row.index}
                        aria-expanded={row.expanded}
                        aria-label={fill(t(row.expanded ? 'exportPreview.collapseChapter' : 'exportPreview.expandChapter'), { title: row.title })}
                        onClick={() => setExpansion({ sessionId, expanded: toggleChapter(expanded, row.index) })}
                      >
                        {row.expanded
                          ? <IconChevronDown size={14} stroke={1.8} aria-hidden='true' />
                          : <IconChevronRight size={14} stroke={1.8} aria-hidden='true' />}
                      </button>
                    ) : (
                      <span className='export-preview-nav__toggle-space' aria-hidden='true' />
                    )}
                    <button
                      type='button'
                      className='export-preview-nav__item export-preview-nav__chapter'
                      data-testid='export-preview-chapter'
                      data-chapter-index={row.index}
                      data-available={row.available ? 'true' : 'false'}
                      aria-current={row.current ? 'true' : undefined}
                      ref={row.current && currentKey === row.key ? currentRef : undefined}
                      disabled={!ready || !row.available}
                      onClick={() => send({ kind: 'outline', target: { kind: 'chapter', index: row.index, headingId: null } })}
                    >
                      <span className='export-preview-nav__item-name'>{row.title}{row.available ? '' : t('exportPreview.chapterUnavailableMark')}</span>
                      <span className='export-preview-nav__item-number' data-testid='export-preview-chapter-number'>{numberText(row.number)}</span>
                    </button>
                  </li>
                )
              }
              return (
                <li key={row.key} className='export-preview-nav__row export-preview-nav__row--heading'>
                  <button
                    type='button'
                    className='export-preview-nav__item export-preview-nav__heading-item'
                    data-testid='export-preview-outline-heading'
                    data-chapter-index={row.chapterIndex}
                    data-heading-id={row.id}
                    aria-current={row.current ? 'true' : undefined}
                    ref={row.current ? currentRef : undefined}
                    style={{ paddingInlineStart: `${HEADING_INDENT + (Math.max(1, row.level) - 1) * 12}px` }}
                    disabled={!ready}
                    onClick={() => send({ kind: 'outline', target: { kind: 'chapter', index: row.chapterIndex, headingId: row.id } })}
                  >
                    <span className='export-preview-nav__item-name'>{row.text}</span>
                    <span className='export-preview-nav__item-number' data-testid='export-preview-heading-number'>{numberText(row.number)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <>
          {sheetsLine && (
            <div className='export-preview-nav__numbers export-preview-nav__numbers--sheets' data-testid='export-preview-sheets-frame'>
              {sheetsLine}
            </div>
          )}
          {toc.length > 0 ? headings : (
            <p className='export-preview-nav__empty'>{t('exportPreview.headingsEmpty')}</p>
          )}
        </>
      )}
    </nav>
  )
}
