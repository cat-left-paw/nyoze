/**
 * PUBLICATION-EXPORT-PV-4b: EPUB のタブの上の帯の真ん中の道具（PDF のページ・見開き・倍率の代わり）。
 *
 * - 前・次（spine の前・次のファイル。章を改ページで分けたときは、その章の次の部分）と、今の位置（「第 1 章（2/3）」）。並びは
 *   PDF のページ送りと同じ考えで、縦書きは左右を逆にする（左が次）。
 * - 文字の大きさ（5 段。標準 100%）を 1 段ずつ上げ下げする。
 * - 背景（白・黒）。
 * - どれも表示を試すだけで、EPUB の中身は変えない（設定に保存しない。窓を開いている間だけ保つ。main が `epub-display` で中身へ
 *   固定の CSS を入れる）。
 * - PV-4b2: 表示の種類（ページ｜スクロール）を選ぶ 2 つのボタン（左端）。ページの表示では、前・次は 1 ページずつ（章の境目は
 *   前・次のファイル）。スクロールの表示は PV-4b のまま。
 * - PV-4b2 追記（作者の確認の後の直し 2、12/14）: 位置は、ページの表示の本全体のページの番号だけ（「3 / 120」。表紙・扉・目次の
 *   ページも数える。見出しの名前は出さない。今いる見出しは左の欄の印で示す）。説明（tooltip）と読み上げは「3 / 120 ページ」
 *   （英語は「page 3 of 120」）。数え終える前・数え直している間・スクロールの表示は空（位置の欄の幅は変えない。
 *   `export-preview-toolbar__page--epub` の固定の幅）。
 */
import { IconChevronLeft, IconChevronRight, IconFile, IconLayoutRows, IconMoon, IconSun, IconTextDecrease, IconTextIncrease } from '@tabler/icons-react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { epubLocationDescription, epubPageNumbers, epubStepAvailability, stepEpubFontScale } from './exportPreviewEpubModel'
import { epubPageStepAvailability } from './exportPreviewEpubPageModel'
import type { ExportPreviewCommand, ExportPreviewEpubDisplay, ExportPreviewState } from './exportPreviewProtocol'
import { ExportPreviewIconButton } from './ExportPreviewToolbar'
import type { ToolbarTooltipAlign, ToolbarTooltipHandlers } from './useExportPreviewToolbarTooltip'

const ICON = { size: 16, stroke: 1.6 } as const

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

type Props = {
  state: ExportPreviewState | null
  send: (command: ExportPreviewCommand) => void
  tip: (text: string, align?: ToolbarTooltipAlign) => ToolbarTooltipHandlers
  t: (key: UiTextKey, variant?: UiTextVariant) => string
}

export function ExportPreviewEpubTools({ state, send, tip, t }: Props) {
  const epub = state?.epub ?? null
  const display = epub?.display ?? null
  const paged = display?.kind === 'page'
  const steps = paged ? epubPageStepAvailability(epub?.phase === 'ready' ? epub.location : null) : epubStepAvailability(epub)
  const vertical = epub?.writingMode === 'vertical-rl'
  const setDisplay = (next: Partial<ExportPreviewEpubDisplay>) => {
    if (!display) return
    send({ kind: 'epub-display', display: { ...display, ...next } })
  }
  const previousLabel = t(paged ? 'exportPreview.previousPage' : 'exportPreview.epubPrevious')
  const nextLabel = t(paged ? 'exportPreview.nextPage' : 'exportPreview.epubNext')
  const previous = (
    <ExportPreviewIconButton
      key='previous'
      testId='export-preview-epub-previous'
      label={previousLabel}
      icon={vertical ? <IconChevronRight {...ICON} aria-hidden='true' /> : <IconChevronLeft {...ICON} aria-hidden='true' />}
      disabled={!steps.previous}
      onClick={() => send(paged ? { kind: 'epub-page', action: 'previous' } : { kind: 'epub-step', direction: 'previous' })}
      tooltip={tip(previousLabel)}
    />
  )
  const next = (
    <ExportPreviewIconButton
      key='next'
      testId='export-preview-epub-next'
      label={nextLabel}
      icon={vertical ? <IconChevronLeft {...ICON} aria-hidden='true' /> : <IconChevronRight {...ICON} aria-hidden='true' />}
      disabled={!steps.next}
      onClick={() => send(paged ? { kind: 'epub-page', action: 'next' } : { kind: 'epub-step', direction: 'next' })}
      tooltip={tip(nextLabel)}
    />
  )
  // 直し 2: 本全体のページの番号（ページの表示で数え終えたときだけ）と、説明・読み上げの文「3 / 120 ページ」。
  const pageNumbers = paged ? epubPageNumbers(epub, t) : ''
  const locationFull = paged ? epubLocationDescription(epub, t) : ''
  const smaller = display ? stepEpubFontScale(display.fontScale, 'smaller') : null
  const larger = display ? stepEpubFontScale(display.fontScale, 'larger') : null
  return (
    <div className='export-preview-toolbar__middle' data-testid='export-preview-epub-tools'>
      <div className='export-preview-toolbar__group' role='group' aria-label={t('exportPreview.epubDisplayKind')}>
        <ExportPreviewIconButton testId='export-preview-epub-kind-page' label={t('exportPreview.epubDisplayPage')} icon={<IconFile {...ICON} aria-hidden='true' />} pressed={paged} disabled={!display} onClick={() => setDisplay({ kind: 'page' })} tooltip={tip(t('exportPreview.epubDisplayPage'))} />
        <ExportPreviewIconButton testId='export-preview-epub-kind-scroll' label={t('exportPreview.epubDisplayScroll')} icon={<IconLayoutRows {...ICON} aria-hidden='true' />} pressed={display?.kind === 'scroll'} disabled={!display} onClick={() => setDisplay({ kind: 'scroll' })} tooltip={tip(t('exportPreview.epubDisplayScroll'))} />
      </div>
      <span className='export-preview-toolbar__separator' role='separator' aria-orientation='vertical' />
      <div className='export-preview-toolbar__group' role='group' data-testid='export-preview-epub-step-buttons'>
        {vertical ? next : previous}
        <span
          className='export-preview-toolbar__page export-preview-toolbar__page--epub'
          data-testid='export-preview-epub-location'
          aria-live='polite'
          aria-label={locationFull || undefined}
          {...tip(locationFull)}
        >
          {pageNumbers
            ? (
              <>
                <span aria-hidden='true' data-testid='export-preview-epub-location-numbers'>{pageNumbers}</span>
                <span className='export-preview-toolbar__page-full'>{locationFull}</span>
              </>
            )
            : null}
        </span>
        {vertical ? previous : next}
      </div>
      <span className='export-preview-toolbar__separator' role='separator' aria-orientation='vertical' />
      <div className='export-preview-toolbar__group' role='group'>
        <ExportPreviewIconButton testId='export-preview-epub-font-smaller' label={t('exportPreview.epubFontSmaller')} icon={<IconTextDecrease {...ICON} aria-hidden='true' />} disabled={smaller === null} onClick={() => smaller !== null && setDisplay({ fontScale: smaller })} tooltip={tip(t('exportPreview.epubFontSmaller'))} />
        <span className='export-preview-toolbar__zoom' data-testid='export-preview-epub-font-scale'>{display ? fill(t('exportPreview.zoomPercent'), { percent: display.fontScale }) : ''}</span>
        <ExportPreviewIconButton testId='export-preview-epub-font-larger' label={t('exportPreview.epubFontLarger')} icon={<IconTextIncrease {...ICON} aria-hidden='true' />} disabled={larger === null} onClick={() => larger !== null && setDisplay({ fontScale: larger })} tooltip={tip(t('exportPreview.epubFontLarger'))} />
      </div>
      <span className='export-preview-toolbar__separator' role='separator' aria-orientation='vertical' />
      <div className='export-preview-toolbar__group' role='group' aria-label={t('exportPreview.epubBackground')}>
        <ExportPreviewIconButton testId='export-preview-epub-background-white' label={t('exportPreview.epubBackgroundWhite')} icon={<IconSun {...ICON} aria-hidden='true' />} pressed={display?.background !== 'black'} disabled={!display} onClick={() => setDisplay({ background: 'white' })} tooltip={tip(t('exportPreview.epubBackgroundWhite'))} />
        <ExportPreviewIconButton testId='export-preview-epub-background-black' label={t('exportPreview.epubBackgroundBlack')} icon={<IconMoon {...ICON} aria-hidden='true' />} pressed={display?.background === 'black'} disabled={!display} onClick={() => setDisplay({ background: 'black' })} tooltip={tip(t('exportPreview.epubBackgroundBlack'))} />
      </div>
    </div>
  )
}
