/**
 * PUBLICATION-EXPORT-PV-4a: Web Book のタブの右の欄（PDF の右の欄と同じ部品・同じ見た目）。
 *
 * - 上: 要約「Web Book・縦書き・1 ファイル」（押すと分類ごとの要約の吹き出し）。
 * - 分類は 4 つ: 本文（縦中横。表示設定に従うので読むだけ）・扉・目次・改ページ・ファイル（出力の形。書き出しの対話と同じ言葉）。
 *   紙・柱・ノンブル・プリセット・小さなページの図は無い（PDF だけ）。
 * - 下: ⓘ「この Web Book について」。
 * - 開いている分類・ⓘ は、この欄だけの値（PDF の右の欄の開き・ページの場所の目立たせを変えない）。
 * - PDF だけの動き（簡易表紙で「情報の後で改ページ」を覚える、奇数ページ起こしなど）は持たない。
 * - PV-4a2: Book の窓でも使う。Book で違う項目は、今の Book の書き出しの対話（`ExportOptionsFields.tsx` の Book の項目）と同じ
 *   項目: 「扉・目次」に作品情報（`includeBookInfo`）・章の情報（`includeChapterInfo`）、「改ページ」に章と章の間の改ページ
 *   （`insertPageBreakBetweenChapters`）。役割ラベルを押せる条件も対話と同じ（作品情報か章の情報のどちらかを出すとき）。
 *   「作品情報の後で改ページ」は、単体の文書の「文書情報の後で改ページ」と同じくこの窓の文（PDF の Book のタブと同じ）。
 *   並びは PDF の Book のタブと同じ。
 * - PV-4b2（作者の判断）: Book の 3 項目の文は、同じ窓の PDF のタブの文（`exportPreview.itemBookInfo`・`itemChapterInfo`・
 *   `itemChapterBreak`）。編集の窓の対話の文（`export.*`）は、対話のためにそのまま残す。
 */
import { IconChevronRight, IconFileCode, IconList, IconPageBreak, IconTypography } from '@tabler/icons-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { InfoTip, InspectorRow, InspectorSelect, InspectorSwitch } from './ExportPreviewControls'
import type { ExportPreviewState, ExportPreviewWebBookState } from './exportPreviewProtocol'
import {
  webBookAutoTcyText,
  webBookOverview,
  webBookSectionSummaries,
  type WebBookInspectorSection,
} from './exportPreviewWebBookModel'
import type { ExportPreviewWebBookSettings } from './useExportPreviewWebBookSettings'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

const ICON = { size: 15, stroke: 1.6 } as const

const SECTION_ICONS: Record<WebBookInspectorSection, ReactNode> = {
  body: <IconTypography {...ICON} aria-hidden='true' />,
  front: <IconList {...ICON} aria-hidden='true' />,
  breaks: <IconPageBreak {...ICON} aria-hidden='true' />,
  file: <IconFileCode {...ICON} aria-hidden='true' />,
}

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const

function headingLevelLabel(t: Text, level: number): string {
  return level === 1 ? t('export.optionsHeadingLevelH1Only') : t('export.optionsHeadingLevelUpTo').replace('{level}', String(level))
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

type Props = {
  state: ExportPreviewState | null
  settings: ExportPreviewWebBookSettings
  visible: boolean
  t: Text
}

export function ExportPreviewWebBookInspector({ state, settings, visible, t }: Props) {
  const [openSection, setOpenSection] = useState<WebBookInspectorSection | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const sessionId = state?.sessionId ?? 0
  const [shownSession, setShownSession] = useState(sessionId)
  // 開き直したら、分類と ⓘ を畳む。
  if (shownSession !== sessionId) {
    setShownSession(sessionId)
    setOpenSection(null)
    setInfo(null)
  }

  // ⓘ の説明: Esc と外側のクリックで閉じる（PDF の右の欄と同じ）。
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

  const webBook = state?.webBook ?? null
  if (!visible || !webBook) return null
  const { selection } = settings
  const book = state?.scope === 'book'
  const summaries = webBookSectionSummaries(selection, webBook, t, book ? 'book' : 'document')
  const overview = webBookOverview(selection, webBook, t)
  const overviewOpen = info === 'wb-summary'
  const overviewId = 'export-preview-webbook-info-summary'
  const infoTip = (id: string, itemLabel: string, text: string) => (
    <InfoTip
      id={id}
      label={fill(t('exportPreview.infoButton'), { item: itemLabel })}
      text={text}
      open={info === id}
      allowTransient={info === null}
      onToggle={() => setInfo(info === id ? null : id)}
    />
  )

  return (
    <aside className='export-preview-inspector' data-testid='export-preview-webbook-inspector' aria-label={t('exportPreview.settings')}>
      <div className='export-preview-inspector__head'>
        <div className='export-preview-inspector__summary' data-info-id='wb-summary'>
          <button
            type='button'
            data-testid='export-preview-webbook-summary'
            aria-expanded={overviewOpen}
            aria-controls={overviewId}
            onClick={() => setInfo(overviewOpen ? null : 'wb-summary')}
          >
            {overview.text}
            <IconChevronRight size={14} stroke={1.8} aria-hidden='true' />
          </button>
          {overviewOpen && (
            <div className='export-preview-info__popover export-preview-inspector__details' id={overviewId} data-testid='export-preview-webbook-summary-popover'>
              <strong>{overview.heading}</strong>
              <dl>
                {summaries.map(({ section, label, summary }) => (
                  <div key={section} data-testid={'export-preview-webbook-detail-' + section}>
                    <dt>{label}</dt>
                    <dd>{summary}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>
      <div className='export-preview-inspector__scroll'>
        {settings.ready && (
          <div className='export-preview-inspector__sections' data-testid='export-preview-webbook-sections'>
            {summaries.map(({ section, label, summary }) => (
              <WebBookSectionBlock
                key={section}
                section={section}
                label={label}
                open={openSection === section}
                summary={summary}
                onToggle={() => setOpenSection(openSection === section ? null : section)}
              >
                <WebBookSectionItems section={section} book={book} webBook={webBook} settings={settings} infoTip={infoTip} t={t} />
              </WebBookSectionBlock>
            ))}
          </div>
        )}
        <div className='export-preview-inspector__about'>
          <InfoTip
            id='wb-about'
            label={t('exportPreview.aboutWebBook')}
            text={(
              <>
                <span className='export-preview-info__line'>{t('exportPreview.aboutWebBookBody')}</span>
                {/* PV-4a2: Book の窓は、PDF の Book のタブと同じく「保存してある章を書き出します。」 */}
                {book && (
                  <span className='export-preview-info__line' data-testid='export-preview-webbook-export-input'>{t('exportPreview.exportInputBook')}</span>
                )}
              </>
            )}
            open={info === 'wb-about'}
            allowTransient={info === null}
            onToggle={() => setInfo(info === 'wb-about' ? null : 'wb-about')}
            upward
            visibleLabel={t('exportPreview.aboutWebBook')}
          />
        </div>
      </div>
    </aside>
  )
}

function WebBookSectionBlock({ section, label, open, summary, onToggle, children }: {
  section: WebBookInspectorSection
  label: string
  open: boolean
  summary: string
  onToggle: () => void
  children: ReactNode
}) {
  const panelId = useId()
  return (
    <div className='export-preview-section' data-section={section} data-open={open ? 'true' : 'false'}>
      <button
        type='button'
        className='export-preview-section__row'
        aria-expanded={open}
        aria-controls={panelId}
        data-testid={'export-preview-webbook-section-' + section}
        onClick={onToggle}
      >
        <span className='export-preview-section__icon'>{SECTION_ICONS[section]}</span>
        <span className='export-preview-section__name'>{label}</span>
        <span className='export-preview-section__summary' data-testid={'export-preview-webbook-section-summary-' + section}>{summary}</span>
        <IconChevronRight className='export-preview-section__chevron' size={14} stroke={1.8} aria-hidden='true' />
      </button>
      <div className='export-preview-section__body' id={panelId} hidden={!open} role='region' aria-label={label}>
        {open ? children : null}
      </div>
    </div>
  )
}

function WebBookSectionItems({ section, book, webBook, settings, infoTip, t }: {
  section: WebBookInspectorSection
  book: boolean
  webBook: ExportPreviewWebBookState
  settings: ExportPreviewWebBookSettings
  infoTip: (id: string, itemLabel: string, text: string) => ReactNode
  t: Text
}) {
  const { selection, patch } = settings
  const profileName = useId()
  const items = (() => {
    switch (section) {
      case 'body':
        return (
          <InspectorRow
            label={t('exportPreview.itemAutoTcy')}
            info={infoTip('wb-auto-tcy', t('exportPreview.itemAutoTcy'), t('exportPreview.autoTcyInfo'))}
            testId='export-preview-webbook-auto-tcy'
          >
            <span className='export-preview-inspector__value'>{webBookAutoTcyText(webBook.autoTcy, t)}</span>
          </InspectorRow>
        )
      case 'front': {
        const infoOff = book ? !selection.includeBookInfo : !selection.includeDocumentInfo
        return (
          <>
            {book
              ? <InspectorSwitch label={t('exportPreview.itemBookInfo')} testId='export-preview-webbook-book-info' checked={selection.includeBookInfo} onChange={(checked) => patch({ includeBookInfo: checked })} />
              : <InspectorSwitch label={t('exportPreview.itemDocumentInfo')} testId='export-preview-webbook-document-info' checked={selection.includeDocumentInfo} onChange={(checked) => patch({ includeDocumentInfo: checked })} />}
            <InspectorSwitch label={t('exportPreview.itemTitlePage')} testId='export-preview-webbook-title-page' checked={selection.documentInfoTitlePage} disabled={infoOff} onChange={(checked) => patch({ documentInfoTitlePage: checked })} />
            {selection.documentInfoTitlePage && (
              <div className='export-preview-inspector__group' data-testid='export-preview-webbook-title-page-options'>
                <InspectorSelect
                  indent
                  label={t('exportPreview.itemTitlePageWritingMode')}
                  testId='export-preview-webbook-title-page-writing-mode'
                  value={selection.documentInfoTitlePageWritingMode}
                  disabled={infoOff}
                  onChange={(value) => patch({ documentInfoTitlePageWritingMode: value })}
                  options={[
                    { value: 'inherit', label: t('export.webBookOptionsTitlePageWritingModeInherit') },
                    { value: 'vertical-rl', label: t('export.webBookOptionsTitlePageWritingModeVertical') },
                    { value: 'horizontal-tb', label: t('export.webBookOptionsTitlePageWritingModeHorizontal') },
                  ]}
                />
                <InspectorSelect
                  indent
                  label={t('exportPreview.itemTitlePageLayout')}
                  testId='export-preview-webbook-title-page-layout'
                  value={selection.documentInfoTitlePageLayout}
                  disabled={infoOff}
                  onChange={(value) => patch({ documentInfoTitlePageLayout: value })}
                  options={[
                    { value: 'normal', label: t('export.webBookOptionsTitlePageLayoutNormal') },
                    { value: 'center', label: t('export.webBookOptionsTitlePageLayoutCenter') },
                  ]}
                />
              </div>
            )}
            <InspectorSwitch label={t(book ? 'exportPreview.itemBreakAfterBookInfo' : 'exportPreview.itemBreakAfterDocumentInfo')} testId='export-preview-webbook-break-after-info' checked={selection.breakAfterDocumentInfo} disabled={infoOff} onChange={(checked) => patch({ breakAfterDocumentInfo: checked })} />
            <InspectorSwitch label={t('exportPreview.itemToc')} testId='export-preview-webbook-toc' checked={selection.includeTableOfContents} onChange={(checked) => patch({ includeTableOfContents: checked })} />
            <InspectorSelect
              label={t('exportPreview.itemTocLevel')}
              testId='export-preview-webbook-toc-level'
              value={selection.tableOfContentsMaxLevel}
              disabled={!selection.includeTableOfContents}
              onChange={(value) => patch({ tableOfContentsMaxLevel: value })}
              options={HEADING_LEVELS.map((level) => ({ value: level, label: headingLevelLabel(t, level) }))}
            />
            {book && (
              <InspectorSwitch label={t('exportPreview.itemChapterInfo')} testId='export-preview-webbook-chapter-info' checked={selection.includeChapterInfo} onChange={(checked) => patch({ includeChapterInfo: checked })} />
            )}
            <InspectorSwitch
              label={t('exportPreview.itemRoleLabels')}
              testId='export-preview-webbook-role-labels'
              checked={selection.showRoleLabels}
              disabled={book ? !selection.includeBookInfo && !selection.includeChapterInfo : infoOff}
              onChange={(checked) => patch({ showRoleLabels: checked })}
            />
          </>
        )
      }
      case 'breaks':
        return (
          <>
            <InspectorSwitch label={t('exportPreview.itemPageBreak')} testId='export-preview-webbook-page-break' checked={selection.pageBreak} onChange={(checked) => patch({ pageBreak: checked })} />
            <InspectorSelect
              label={t('exportPreview.itemPageBreakBeforeHeading')}
              testId='export-preview-webbook-page-break-before-heading'
              value={selection.pageBreakBeforeHeading ? selection.pageBreakBeforeHeadingMaxLevel : 0}
              disabled={!selection.pageBreak}
              onChange={(value) => patch(value === 0 ? { pageBreakBeforeHeading: false } : { pageBreakBeforeHeading: true, pageBreakBeforeHeadingMaxLevel: value })}
              options={[{ value: 0, label: t('exportPreview.headingBreakOff') }, ...HEADING_LEVELS.map((level) => ({ value: level as number, label: headingLevelLabel(t, level) }))]}
            />
            {book && (
              <InspectorSwitch label={t('exportPreview.itemChapterBreak')} testId='export-preview-webbook-chapter-break' checked={selection.insertPageBreakBetweenChapters} onChange={(checked) => patch({ insertPageBreakBetweenChapters: checked })} />
            )}
          </>
        )
      case 'file':
        return (
          <div className='export-preview-inspector__block' role='radiogroup' aria-label={t('exportPreview.itemOutputProfile')} data-testid='export-preview-webbook-output-profile'>
            {(['singleHtml', 'package'] as const).map((profile) => (
              <label key={profile} className='export-preview-inspector__radio'>
                <input
                  type='radio'
                  name={profileName}
                  value={profile}
                  data-testid={'export-preview-webbook-output-' + profile}
                  checked={selection.webBookOutputProfile === profile}
                  onChange={() => patch({ webBookOutputProfile: profile })}
                />
                <span>{t(profile === 'package' ? 'export.webBookOutputProfilePackage' : 'export.webBookOutputProfileSingleHtml')}</span>
              </label>
            ))}
          </div>
        )
    }
  })()
  return (
    <div className='export-preview-section__items' data-testid={'export-preview-webbook-section-items-' + section}>
      {items}
    </div>
  )
}
