/**
 * PUBLICATION-EXPORT-PV-4b: EPUB のタブの右の欄（PDF・Web Book の右の欄と同じ部品・同じ見た目）。
 *
 * - 上: 要約「EPUB・縦書き」（押すと分類ごとの要約の吹き出し）。
 * - 分類は 4 つ。今の EPUB の書き出しの対話（`ExportOptionsFields.tsx` の EPUB の項目）の項目を、漏れなく次へ入れた。
 *   - 本文: 縦中横（表示設定に従うので読むだけ。Web Book と同じ）・本文と見出しの書体（SMALL-FIXES2）・ぶら下げ・禁則（PDF の右の欄と同じ部品・同じ文言）。
 *   - 扉・目次: 文書情報（Book は作品情報）・簡易表紙とその書字方向・配置・目次とその段・章の情報（Book）・役割の表示。
 *   - 改ページ: 改ページ・見出しの前の改ページとその段・情報の後で改ページ・白紙のページの扱い・章と章の間の改ページ（Book）。
 *   - 表紙: 画像の選択・変更・なし（main の dialog で選ぶ。窓の UI は名前と失敗の理由だけを受ける）。
 *   紙・柱・ノンブル・プリセット・小さなページの図は無い（PDF だけ）。
 * - 下: ⓘ「この EPUB について」。
 * - Book の 3 項目（作品情報・章の情報・章と章の間の改ページ）は、Web Book のタブと同じ部品。文は同じ窓の PDF のタブと同じ key
 *   （`exportPreview.itemBookInfo`・`itemChapterInfo`・`itemChapterBreak`。PV-4b2、作者の判断）。
 * - 連動は今の EPUB の対話と同じ向き: 簡易表紙をオンにすると「情報の後で改ページ」もオンにし、簡易表紙の間は変えられない（「表紙の
 *   後ろで改ページ」として字下げして出す。PDF の右の欄と同じ見た目）。文書情報（作品情報）がオフなら、簡易表紙・情報の後で改ページは
 *   押せない。役割の表示は対話と同じ条件で押せる。PDF だけの「簡易表紙をオフにしたときに前の値へ戻す」記憶は持たない。
 */
import { IconChevronRight, IconList, IconPageBreak, IconPhoto, IconTypography } from '@tabler/icons-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { EPUB_BODY_FONTS, EPUB_HEADING_FONTS } from '../../editor-core/export/epubFonts'
import type { UiTextKey, UiTextVariant } from '../i18n/uiText'
import { InfoTip, InspectorRow, InspectorSegmented, InspectorSelect, InspectorSwitch } from './ExportPreviewControls'
import type { ExportPreviewCommand, ExportPreviewEpubState, ExportPreviewState } from './exportPreviewProtocol'
import {
  EPUB_COVER_FAILURE_KEYS,
  EPUB_FONT_LABEL_KEYS,
  epubCoverText,
  epubOverview,
  epubSectionSummaries,
  type EpubInspectorSection,
} from './exportPreviewEpubModel'
import { webBookAutoTcyText } from './exportPreviewWebBookModel'
import type { ExportPreviewEpubSettings } from './useExportPreviewEpubSettings'

type Text = (key: UiTextKey, variant?: UiTextVariant) => string

const ICON = { size: 15, stroke: 1.6 } as const

const SECTION_ICONS: Record<EpubInspectorSection, ReactNode> = {
  body: <IconTypography {...ICON} aria-hidden='true' />,
  front: <IconList {...ICON} aria-hidden='true' />,
  breaks: <IconPageBreak {...ICON} aria-hidden='true' />,
  cover: <IconPhoto {...ICON} aria-hidden='true' />,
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
  settings: ExportPreviewEpubSettings
  visible: boolean
  send: (command: ExportPreviewCommand) => void
  t: Text
}

export function ExportPreviewEpubInspector({ state, settings, visible, send, t }: Props) {
  const [openSection, setOpenSection] = useState<EpubInspectorSection | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const sessionId = state?.sessionId ?? 0
  const [shownSession, setShownSession] = useState(sessionId)
  // 開き直したら、分類と ⓘ を畳む。
  if (shownSession !== sessionId) {
    setShownSession(sessionId)
    setOpenSection(null)
    setInfo(null)
  }

  // ⓘ の説明: Esc と外側のクリックで閉じる（PDF・Web Book の右の欄と同じ）。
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

  const epub = state?.epub ?? null
  if (!visible || !epub) return null
  const { selection } = settings
  const book = state?.scope === 'book'
  const summaries = epubSectionSummaries(selection, epub, t, book ? 'book' : 'document')
  const overview = epubOverview(epub, t)
  const overviewOpen = info === 'epub-summary'
  const overviewId = 'export-preview-epub-info-summary'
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
    <aside className='export-preview-inspector' data-testid='export-preview-epub-inspector' aria-label={t('exportPreview.settings')}>
      <div className='export-preview-inspector__head'>
        <div className='export-preview-inspector__summary' data-info-id='epub-summary'>
          <button
            type='button'
            data-testid='export-preview-epub-summary'
            aria-expanded={overviewOpen}
            aria-controls={overviewId}
            onClick={() => setInfo(overviewOpen ? null : 'epub-summary')}
          >
            {overview.text}
            <IconChevronRight size={14} stroke={1.8} aria-hidden='true' />
          </button>
          {overviewOpen && (
            <div className='export-preview-info__popover export-preview-inspector__details' id={overviewId} data-testid='export-preview-epub-summary-popover'>
              <strong>{overview.heading}</strong>
              <dl>
                {summaries.map(({ section, label, summary }) => (
                  <div key={section} data-testid={'export-preview-epub-detail-' + section}>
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
          <div className='export-preview-inspector__sections' data-testid='export-preview-epub-sections'>
            {summaries.map(({ section, label, summary }) => (
              <EpubSectionBlock
                key={section}
                section={section}
                label={label}
                open={openSection === section}
                summary={summary}
                onToggle={() => setOpenSection(openSection === section ? null : section)}
              >
                <EpubSectionItems section={section} book={book} epub={epub} settings={settings} infoTip={infoTip} send={send} t={t} />
              </EpubSectionBlock>
            ))}
          </div>
        )}
        <div className='export-preview-inspector__about'>
          <InfoTip
            id='epub-about'
            label={t('exportPreview.aboutEpub')}
            text={(
              <>
                <span className='export-preview-info__line'>{t('export.epubOptionsNote')}</span>
                {/* Book の窓は、PDF・Web Book の Book のタブと同じく「保存してある章を書き出します。」 */}
                {book && (
                  <span className='export-preview-info__line' data-testid='export-preview-epub-export-input'>{t('exportPreview.exportInputBook')}</span>
                )}
              </>
            )}
            open={info === 'epub-about'}
            allowTransient={info === null}
            onToggle={() => setInfo(info === 'epub-about' ? null : 'epub-about')}
            upward
            visibleLabel={t('exportPreview.aboutEpub')}
          />
        </div>
      </div>
    </aside>
  )
}

function EpubSectionBlock({ section, label, open, summary, onToggle, children }: {
  section: EpubInspectorSection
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
        data-testid={'export-preview-epub-section-' + section}
        onClick={onToggle}
      >
        <span className='export-preview-section__icon'>{SECTION_ICONS[section]}</span>
        <span className='export-preview-section__name'>{label}</span>
        <span className='export-preview-section__summary' data-testid={'export-preview-epub-section-summary-' + section}>{summary}</span>
        <IconChevronRight className='export-preview-section__chevron' size={14} stroke={1.8} aria-hidden='true' />
      </button>
      <div className='export-preview-section__body' id={panelId} hidden={!open} role='region' aria-label={label}>
        {open ? children : null}
      </div>
    </div>
  )
}

function EpubCoverItems({ epub, send, infoTip, t }: {
  epub: ExportPreviewEpubState
  send: (command: ExportPreviewCommand) => void
  infoTip: (id: string, itemLabel: string, text: string) => ReactNode
  t: Text
}) {
  const [choosing, setChoosing] = useState(false)
  const choose = () => {
    const bridge = window.nyozeExportPreview
    if (!bridge || choosing) return
    setChoosing(true)
    // 選んだ結果（名前・大きさ・失敗の理由）は main の状態で届く。ここでは押せる・押せないだけを持つ。
    void bridge.chooseEpubCover().finally(() => setChoosing(false))
  }
  const errorKey: UiTextKey | null = epub.coverChoiceError ? EPUB_COVER_FAILURE_KEYS[epub.coverChoiceError] : null
  return (
    <>
      <InspectorRow
        label={t('export.epubOptionsCover')}
        info={infoTip('epub-cover', t('export.epubOptionsCover'), t('export.epubOptionsCover', 'helper'))}
        testId='export-preview-epub-cover'
      >
        <span className='export-preview-inspector__value export-preview-inspector__value--name' data-testid='export-preview-epub-cover-name'>{epubCoverText(epub.cover, t)}</span>
      </InspectorRow>
      <div className='export-preview-presets__save-row' data-testid='export-preview-epub-cover-actions'>
        <button type='button' className='export-preview-presets__action' data-testid='export-preview-epub-cover-choose' disabled={choosing} onClick={choose}>
          {t(epub.cover === null ? 'export.epubOptionsCoverChoose' : 'export.epubOptionsCoverChange')}
        </button>
        <button
          type='button'
          className='export-preview-presets__action'
          data-testid='export-preview-epub-cover-clear'
          disabled={epub.cover === null || choosing}
          onClick={() => send({ kind: 'epub-cover-clear' })}
        >
          {t('export.epubOptionsCoverClear')}
        </button>
      </div>
      {errorKey && (
        <p className='export-preview-inspector__error' role='alert' data-testid='export-preview-epub-cover-error'>{t(errorKey)}</p>
      )}
    </>
  )
}

function EpubSectionItems({ section, book, epub, settings, infoTip, send, t }: {
  section: EpubInspectorSection
  book: boolean
  epub: ExportPreviewEpubState
  settings: ExportPreviewEpubSettings
  infoTip: (id: string, itemLabel: string, text: string) => ReactNode
  send: (command: ExportPreviewCommand) => void
  t: Text
}) {
  const { selection, patch } = settings
  const infoOff = book ? !selection.includeBookInfo : !selection.includeDocumentInfo
  const items = (() => {
    switch (section) {
      case 'body':
        return (
          <>
            <InspectorRow
              label={t('exportPreview.itemAutoTcy')}
              info={infoTip('epub-auto-tcy', t('exportPreview.itemAutoTcy'), t('exportPreview.autoTcyInfo'))}
              testId='export-preview-epub-auto-tcy'
            >
              <span className='export-preview-inspector__value'>{webBookAutoTcyText(epub.autoTcy, t)}</span>
            </InspectorRow>
            <InspectorSelect
              label={t('exportPreview.itemEpubBodyFont')}
              info={infoTip('epub-body-font', t('exportPreview.itemEpubBodyFont'), t('exportPreview.infoEpubFont'))}
              testId='export-preview-epub-body-font'
              value={selection.epubBodyFont}
              onChange={(value) => patch({ epubBodyFont: value })}
              options={EPUB_BODY_FONTS.map((value) => ({ value, label: t(EPUB_FONT_LABEL_KEYS[value]) }))}
            />
            <InspectorSelect
              label={t('exportPreview.itemEpubHeadingFont')}
              testId='export-preview-epub-heading-font'
              value={selection.epubHeadingFont}
              onChange={(value) => patch({ epubHeadingFont: value })}
              options={EPUB_HEADING_FONTS.map((value) => ({ value, label: t(EPUB_FONT_LABEL_KEYS[value]) }))}
            />
            <InspectorSegmented
              label={t('exportPreview.itemHanging')}
              info={infoTip('epub-hanging', t('exportPreview.itemHanging'), t('exportPreview.infoHanging'))}
              testId='export-preview-epub-hanging'
              value={selection.publicationHangingPunctuation}
              onChange={(value) => patch({ publicationHangingPunctuation: value })}
              options={[
                { value: 'none', label: t('export.publicationOptionsHangingNone') },
                { value: 'allow-end', label: t('export.publicationOptionsHangingAllowEnd') },
                { value: 'force-end', label: t('export.publicationOptionsHangingForceEnd') },
              ]}
            />
            <InspectorSegmented
              label={t('exportPreview.itemLineBreak')}
              info={infoTip('epub-line-break', t('exportPreview.itemLineBreak'), t('exportPreview.infoLineBreak'))}
              testId='export-preview-epub-line-break'
              value={selection.publicationLineBreak}
              onChange={(value) => patch({ publicationLineBreak: value })}
              options={[
                { value: 'loose', label: t('export.publicationOptionsLineBreakLoose') },
                { value: 'normal', label: t('export.publicationOptionsLineBreakNormal') },
                { value: 'strict', label: t('export.publicationOptionsLineBreakStrict') },
              ]}
            />
            <p className='export-preview-inspector__note' data-testid='export-preview-epub-typesetting-note'>{t('export.epubOptionsTypesettingNote')}</p>
          </>
        )
      case 'front':
        return (
          <>
            {book
              ? <InspectorSwitch label={t('exportPreview.itemBookInfo')} testId='export-preview-epub-book-info' checked={selection.includeBookInfo} onChange={(checked) => patch({ includeBookInfo: checked })} />
              : <InspectorSwitch label={t('exportPreview.itemDocumentInfo')} testId='export-preview-epub-document-info' checked={selection.includeDocumentInfo} onChange={(checked) => patch({ includeDocumentInfo: checked })} />}
            <InspectorSwitch
              label={t('exportPreview.itemTitlePage')}
              testId='export-preview-epub-title-page'
              checked={selection.documentInfoTitlePage}
              disabled={infoOff}
              // 対話と同じ向き: 簡易表紙をオンにすると「情報の後で改ページ」もオン（簡易表紙の間は変えられない）。
              onChange={(checked) => patch(checked ? { documentInfoTitlePage: true, breakAfterDocumentInfo: true } : { documentInfoTitlePage: false })}
            />
            {selection.documentInfoTitlePage && (
              <div className='export-preview-inspector__group' data-testid='export-preview-epub-title-page-options'>
                <InspectorSelect
                  indent
                  label={t('exportPreview.itemTitlePageWritingMode')}
                  testId='export-preview-epub-title-page-writing-mode'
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
                  testId='export-preview-epub-title-page-layout'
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
            <InspectorSwitch label={t('exportPreview.itemToc')} testId='export-preview-epub-toc' checked={selection.includeTableOfContents} onChange={(checked) => patch({ includeTableOfContents: checked })} />
            <InspectorSelect
              label={t('exportPreview.itemTocLevel')}
              testId='export-preview-epub-toc-level'
              value={selection.tableOfContentsMaxLevel}
              disabled={!selection.includeTableOfContents}
              onChange={(value) => patch({ tableOfContentsMaxLevel: value })}
              options={HEADING_LEVELS.map((level) => ({ value: level, label: headingLevelLabel(t, level) }))}
            />
            {book && (
              <InspectorSwitch label={t('exportPreview.itemChapterInfo')} testId='export-preview-epub-chapter-info' checked={selection.includeChapterInfo} onChange={(checked) => patch({ includeChapterInfo: checked })} />
            )}
            <InspectorSwitch
              label={t('exportPreview.itemRoleLabels')}
              testId='export-preview-epub-role-labels'
              checked={selection.showRoleLabels}
              disabled={book ? !selection.includeBookInfo && !selection.includeChapterInfo : infoOff}
              onChange={(checked) => patch({ showRoleLabels: checked })}
            />
          </>
        )
      case 'breaks': {
        const titlePage = selection.documentInfoTitlePage
        return (
          <>
            <InspectorSwitch label={t('exportPreview.itemPageBreak')} testId='export-preview-epub-page-break' checked={selection.pageBreak} onChange={(checked) => patch({ pageBreak: checked })} />
            <InspectorSelect
              label={t('exportPreview.itemPageBreakBeforeHeading')}
              testId='export-preview-epub-page-break-before-heading'
              value={selection.pageBreakBeforeHeading ? selection.pageBreakBeforeHeadingMaxLevel : 0}
              disabled={!selection.pageBreak}
              onChange={(value) => patch(value === 0 ? { pageBreakBeforeHeading: false } : { pageBreakBeforeHeading: true, pageBreakBeforeHeadingMaxLevel: value })}
              options={[{ value: 0, label: t('exportPreview.headingBreakOff') }, ...HEADING_LEVELS.map((level) => ({ value: level as number, label: headingLevelLabel(t, level) }))]}
            />
            <InspectorSwitch
              label={t(titlePage ? 'exportPreview.itemBreakAfterTitlePage' : book ? 'exportPreview.itemBreakAfterBookInfo' : 'exportPreview.itemBreakAfterDocumentInfo')}
              testId='export-preview-epub-break-after-info'
              checked={selection.breakAfterDocumentInfo}
              disabled={infoOff || titlePage}
              onChange={(checked) => patch({ breakAfterDocumentInfo: checked })}
            />
            <InspectorSelect
              label={t('export.epubOptionsBlankPages')}
              testId='export-preview-epub-blank-pages'
              value={selection.epubBlankPageMode}
              onChange={(value) => patch({ epubBlankPageMode: value })}
              options={[
                { value: 'page-break', label: t('export.epubOptionsBlankPagesAsBreak') },
                { value: 'include', label: t('export.epubOptionsBlankPagesInclude') },
              ]}
            />
            <p className='export-preview-inspector__note' data-testid='export-preview-epub-blank-pages-note'>{t('export.epubOptionsBlankPages', 'helper')}</p>
            {book && (
              <InspectorSwitch label={t('exportPreview.itemChapterBreak')} testId='export-preview-epub-chapter-break' checked={selection.insertPageBreakBetweenChapters} onChange={(checked) => patch({ insertPageBreakBetweenChapters: checked })} />
            )}
          </>
        )
      }
      case 'cover':
        return <EpubCoverItems epub={epub} send={send} infoTip={infoTip} t={t} />
    }
  })()
  return (
    <div className='export-preview-section__items' data-testid={'export-preview-epub-section-items-' + section}>
      {items}
    </div>
  )
}
