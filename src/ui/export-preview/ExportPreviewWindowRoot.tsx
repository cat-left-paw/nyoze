/**
 * PUBLICATION-EXPORT-PV-1a・PV-1b・PV-1c: PDF のプレビューの窓の UI（`index.html?nyozeWindow=export-preview`）。
 *
 * 並び（PV-1c。設計 §14、決定案の画面）: 上の帯（`ExportPreviewToolbar`）、左に章と見出しの一覧（`ExportPreviewNavPane`。幅
 * 216px）、中央にページ（中身の矩形）とその下の細い状態の行、右に設定の欄（`ExportPreviewInspector`。幅 320px。上の帯の
 * ボタンで隠せる）。PV-1d 追記 9: 状態の行は、中央の欄と右の欄の下にまたがる下の帯（`ExportPreviewFooter`）の左の部分に
 * なり、帯の右端に「既定として保存」と「出力」を常に出す（上の帯からは消した）。チップの hook は 1 つだけで、上の帯と下の帯へ
 * 渡す。
 *
 * 組んだページは main が持つ別の view（専用の session・preload なし）で、この UI の `.export-preview__content` の矩形に重ねて
 * 置かれる（中身の矩形の上には、この UI の要素を描けない）。そこで、操作の案内・知らせ・書き出しの進み具合と結果は、中身の
 * 矩形の下の状態の行に置く。この UI は矩形を main へ知らせ、状態を受けて表示し、操作の要求を送るだけ（中身に直接触れない）。
 *
 * 色は編集の窓のテーマの写し（状態の `uiTheme`）を CSS の変数として根の要素に置く。無ければ CSS の既定（mist）で表示する。
 *
 * PV-4a: 上の帯に出力の形のタブ（PDF｜EPUB｜Web Book）。Web Book のタブ（PV-4a2 から Book の窓でも）では、左の欄・数える帯・ページの
 * 道具を出さず、右の欄は Web Book の欄（`ExportPreviewWebBookInspector`）、下の帯の左は「書体と色は、表示設定から決まります」、
 * 出力は Web Book（`useExportPreviewWebBookExport`）。中身の view は main が選んでいるタブの分だけを見せる。PDF のタブの値・
 * 表示・部品は変えない（タブを戻すと同じページ・同じ組み）。
 *
 * PV-4b: EPUB のタブ（単体の文書・Book の窓とも）では、上の帯の真ん中に EPUB の道具（`ExportPreviewEpubTools`）、左の欄に章の一覧
 * （`ExportPreviewEpubNav`）、右の欄は EPUB の欄（`ExportPreviewEpubInspector`）、下の帯の左は「実際のリーダーでは、…変わります。」、
 * 出力は EPUB（`useExportPreviewEpubExport`）。数える帯・ページの道具は出さない。PDF・Web Book のタブの値・表示・部品は変えない。
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { IconPointer } from '@tabler/icons-react'
import { BookExportResultDetailsModal } from '../components/BookExportResultDetailsModal'
import { PublicationExportProgressPanel } from '../components/PublicationExportProgressPanel'
import { SaveFailureModal } from '../components/SaveFailureModal'
import { WebBookCapacityConfirmModal } from '../components/WebBookCapacityConfirmModal'
import { getUiText, type UiTextVariant } from '../i18n/uiText'
import type { UiTextKey } from '../i18n/uiTextRegistry'
import type {
  ExportPreviewCommand,
  ExportPreviewErrorKind,
  ExportPreviewNoticeKind,
  ExportPreviewState,
} from './exportPreviewProtocol'
import { resolveExportPreviewKeyAction } from './exportPreviewKeys'
import { bookPageText } from './exportPreviewToolbarModel'
import { exportPreviewUiThemeStyle } from './exportPreviewUiTheme'
import { ExportPreviewInspector } from './ExportPreviewInspector'
import { ExportPreviewNavPane } from './ExportPreviewNavPane'
import { ExportPreviewCountBand } from './ExportPreviewCountBand'
import { ExportPreviewFooter } from './ExportPreviewFooter'
import { ExportPreviewToolbar } from './ExportPreviewToolbar'
import { ExportPreviewWebBookInspector } from './ExportPreviewWebBookInspector'
import { webBookCenterText } from './exportPreviewWebBookModel'
import { ExportPreviewEpubInspector } from './ExportPreviewEpubInspector'
import { ExportPreviewEpubNav } from './ExportPreviewEpubNav'
import { epubCenterText } from './exportPreviewEpubModel'
import { resolveEpubPageKeyAction } from './exportPreviewEpubPageModel'
import { useExportPreviewEpubExport } from './useExportPreviewEpubExport'
import { useExportPreviewEpubSettings } from './useExportPreviewEpubSettings'
import { useExportPreviewExport } from './useExportPreviewExport'
import { useExportPreviewWebBookExport } from './useExportPreviewWebBookExport'
import { useCurrentUiLanguageSync } from '../i18n/useCurrentUiText'
import { useExportPreviewWebBookSettings } from './useExportPreviewWebBookSettings'
import { useExportPreviewInspector } from './useExportPreviewInspector'
import { useExportPreviewSettings } from './useExportPreviewSettings'
import { useExportPreviewToolbarTooltip } from './useExportPreviewToolbarTooltip'
import './ExportPreviewWindowRoot.css'

const ERROR_KEYS: Record<ExportPreviewErrorKind, UiTextKey> = {
  'internal-error': 'exportPreview.errorInternal',
  'not-in-project': 'exportPreview.errorInternal',
  'loader-failed': 'exportPreview.errorInternal',
  'chapter-unavailable': 'exportPreview.errorChapterUnavailable',
  'missing-chapters': 'exportPreview.errorMissingChapters',
  'asset-error': 'exportPreview.errorAsset',
  'source-document-unavailable': 'exportPreview.errorSourceDocument',
  'invalid-characters': 'exportPreview.errorInvalidCharacters',
  'layout-does-not-fit': 'exportPreview.errorLayoutDoesNotFit',
  'render-failed': 'exportPreview.errorRender',
}

const NOTICE_KEYS: Record<ExportPreviewNoticeKind, UiTextKey> = {
  'reload-done': 'exportPreview.noticeReloadDone',
  'reload-source-closed': 'exportPreview.noticeReloadSourceClosed',
  'reload-not-active': 'exportPreview.noticeReloadNotActive',
  'reload-blocked': 'exportPreview.noticeReloadBlocked',
  'reload-failed': 'exportPreview.noticeReloadFailed',
  'reload-book-dirty': 'exportPreview.noticeReloadBookDirty',
  'save-default-done': 'exportPreview.noticeSaveDefaultDone',
  'save-default-failed': 'exportPreview.noticeSaveDefaultFailed',
  'count-failed': 'exportPreview.noticeCountFailed',
  // PV-2b-2: 保存したプリセットの保存・消す（拒否の文は、名前の欄の下の文と同じ）。
  'preset-saved': 'exportPreview.noticePresetSaved',
  'preset-save-failed': 'exportPreview.noticePresetSaveFailed',
  'preset-deleted': 'exportPreview.noticePresetDeleted',
  'preset-delete-failed': 'exportPreview.noticePresetDeleteFailed',
  'preset-name-empty': 'exportPreview.presetNameEmpty',
  'preset-name-too-long': 'exportPreview.presetNameTooLong',
  'preset-name-duplicate': 'exportPreview.presetNameDuplicate',
  'preset-limit': 'exportPreview.presetLimit',
}

/** 窓の UI のキーのうち、ページの操作に使わない要素（文字の欄・選択・ボタンの Space）。 */
function ignoresPageKeys(target: HTMLElement | null, key: string): boolean {
  if (!target) return false
  const tag = target.tagName
  if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return true
  // PV-1d: 目次・設定の欄の中の ↑ ↓ は、focus のある部品の動き（欄の scroll など）のまま。
  if ((key === 'ArrowUp' || key === 'ArrowDown') && target.closest('.export-preview-nav, .export-preview-inspector')) return true
  // ボタンの Space・Enter は、その要素の操作に任せる。
  return tag === 'BUTTON' && (key === ' ' || key === 'Spacebar' || key === 'Enter')
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}

function useExportPreviewState(): ExportPreviewState | null {
  const [state, setState] = useState<ExportPreviewState | null>(null)
  useEffect(() => {
    const bridge = window.nyozeExportPreview
    if (!bridge) return
    let disposed = false
    const accept = (next: ExportPreviewState | null) => {
      if (disposed || !next) return
      setState((current) => (current && current.revision > next.revision ? current : next))
    }
    const unsubscribe = bridge.onState(accept)
    void bridge.getState().then(accept)
    return () => {
      disposed = true
      unsubscribe()
    }
  }, [])
  return state
}

export function ExportPreviewWindowRoot() {
  const state = useExportPreviewState()
  const contentRef = useRef<HTMLDivElement | null>(null)
  const mode = state?.uiLanguageMode ?? 'mixed'
  // 言語を props で受け取らない共有の画面（保存の失敗）のため。
  useCurrentUiLanguageSync(mode)
  const t = useCallback((key: UiTextKey, variant?: UiTextVariant) => getUiText(mode, key, variant), [mode])
  const settings = useExportPreviewSettings(state)
  const exporter = useExportPreviewExport(state?.scope ?? null, t)
  // PV-4a: Web Book のタブ（単体の文書だけ）。値・出力は PDF と別に持つ。
  const webBookTab = state?.format === 'webBook'
  const webBookSettings = useExportPreviewWebBookSettings(state)
  const webBookExporter = useExportPreviewWebBookExport(state?.title ?? '', t)
  // PV-4b: EPUB のタブ（単体の文書・Book）。値・出力は PDF・Web Book と別に持つ。
  const epubTab = state?.format === 'epub'
  const epubSettings = useExportPreviewEpubSettings(state)
  const epubExporter = useExportPreviewEpubExport(state?.title ?? '', t)
  /** PDF のタブ（ページの道具・数える帯・PDF の目次の欄を出す）。 */
  const pdfTab = !webBookTab && !epubTab

  const send = useCallback((command: ExportPreviewCommand) => {
    void window.nyozeExportPreview?.command(command)
  }, [])
  const inspector = useExportPreviewInspector(state, settings.ready ? settings.pdfLayout.preview : null, send)
  // 上の帯と下の帯のボタンのチップ（main の透明な view に描く）。
  const { measureRef, tooltipProps } = useExportPreviewToolbarTooltip()

  // 中身を置く矩形を main へ知らせる（窓の大きさ・右の欄の開閉・状態の行の高さが変わるたびと、タブを切り替えたとき）。
  // PV-4b2 の確認で直した: main は矩形を選んでいるタブの view へだけ渡す（PV-4a）。PDF と EPUB のタブは中身の矩形が同じなので、
  // 切り替えても大きさの知らせが出ず、隠れていた間に窓を変えると、その view が前の矩形のまま出ていた。切り替えのたびに知らせ直す。
  const formatKey = webBookTab ? 'webBook' : epubTab ? 'epub' : 'pdf'
  useLayoutEffect(() => {
    const element = contentRef.current
    const bridge = window.nyozeExportPreview
    if (!element || !bridge) return
    const report = () => {
      const rect = element.getBoundingClientRect()
      bridge.setContentBounds({
        x: Math.max(0, Math.round(rect.left)),
        y: Math.max(0, Math.round(rect.top)),
        width: Math.max(0, Math.round(rect.width)),
        height: Math.max(0, Math.round(rect.height)),
      })
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(element)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
    }
  }, [formatKey])

  useEffect(() => {
    document.title = state?.title ? t('exportPreview.windowTitle') + ' — ' + state.title : t('exportPreview.windowTitle')
  }, [state?.title, t])

  const writingMode = state?.summary?.writingMode ?? state?.layoutWritingMode ?? null
  // PV-1d: ↑ ↓ は「画面に合わせる」の間だけページを送る。
  const zoomFit = state?.zoom.mode !== 'manual'
  const epubPaged = state?.format === 'epub' && state.epub?.display.kind === 'page' ? state.epub : null
  const onKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    // PV-4b2: EPUB のタブのページの表示は、PDF のタブ（画面に合わせる）と同じ対応で 1 ページずつ送る（中身の view を押した後は main の
    // `before-input-event` が同じ関数で受ける）。スクロールの表示は PV-4b のまま（窓の UI のキーでは送らない）。
    if (epubPaged) {
      if (event.defaultPrevented || ignoresPageKeys(event.target as HTMLElement | null, event.key)) return
      const action = resolveEpubPageKeyAction({
        type: 'keyDown', key: event.key, shift: event.shiftKey, control: event.ctrlKey, alt: event.altKey, meta: event.metaKey,
      }, epubPaged.writingMode, epubPaged.display.kind)
      if (!action) return
      event.preventDefault()
      send({ kind: 'epub-page', action })
      return
    }
    // PV-4a: Web Book のタブでは、窓の UI のキーでページを送らない（読み手のページ送りは読み手の中の操作）。
    // PV-4b: EPUB のタブも同じ（前・次は上の帯と左の欄。中身の中のキーは Chromium のまま）。
    if (!pdfTab || !writingMode || event.defaultPrevented || ignoresPageKeys(event.target as HTMLElement | null, event.key)) return
    // 中身の view で押したキーと同じ対応（main の `before-input-event` と同じ関数）。
    const action = resolveExportPreviewKeyAction({
      type: 'keyDown', key: event.key, shift: event.shiftKey, control: event.ctrlKey, alt: event.altKey, meta: event.metaKey,
    }, writingMode, { fitToScreen: zoomFit })
    if (!action) return
    event.preventDefault()
    send({ kind: 'page', action })
  }, [send, pdfTab, writingMode, zoomFit, epubPaged])

  const ready = state !== null && state.page !== null
  const progressText = (() => {
    if (!state) return ''
    if (state.reloading) return t('exportPreview.reloading')
    if (state.phase === 'preparing') return t('exportPreview.preparing')
    if (state.progress && (state.phase === 'rendering' || state.phase === 'ready' || state.navigating)) {
      const percent = Math.round(state.progress.fraction * 100)
      const base = state.progress.pages > 0
        ? fill(t('exportPreview.renderingPages'), { pages: state.progress.pages })
        : t('exportPreview.rendering')
      return percent > 0 ? base + ' ' + fill(t('exportPreview.zoomPercent'), { percent }) : base
    }
    return ''
  })()

  const pageText = (() => {
    // PV-1d: Book はノンブルと同じ番号（目安なら「約」）。扉・目次だけのページは「扉・目次」。総ページ数は出さない。
    if (state?.scope === 'book') return bookPageText(state, t)
    if (!state?.page || state.page.shown.length === 0) return ''
    const shown = [...state.page.shown].sort((a, b) => a - b)
    const position = shown.length > 1
      ? fill(t('exportPreview.pagePositionSpread'), { from: shown[0], to: shown[shown.length - 1] })
      : fill(t('exportPreview.pagePosition'), { page: shown[0] })
    return state.page.total !== null ? position + fill(t('exportPreview.pageTotal'), { total: state.page.total }) : position
  })()

  const canReload = state?.scope !== null && state !== null && !state.reloading && !(state.scope === 'document' && state.sourceClosed)
  const canSave = settings.ready && !settings.blocked
  const canExport = state?.scope !== null && state !== null && settings.ready && !settings.blocked && !exporter.running
  // PV-4a2: Book の窓でも出力できる（開く要求に Web Book を作る値があるとき）。
  const canExportWebBook = !!state?.scope && !!state.webBook && webBookSettings.ready && !webBookExporter.running
  const webBookText = webBookTab ? webBookCenterText(state?.webBook ?? null, t) : null
  const canExportEpub = !!state?.scope && !!state.epub && epubSettings.ready && !epubExporter.running
  const epubText = epubTab ? epubCenterText(state?.epub ?? null, t) : null
  const themeStyle = exportPreviewUiThemeStyle(state?.uiTheme ?? null) as CSSProperties

  return (
    <div
      className='export-preview'
      style={themeStyle}
      data-testid='export-preview-root'
      data-phase={state?.phase ?? 'idle'}
      data-inspector={inspector.visible ? 'shown' : 'hidden'}
      data-format={webBookTab ? 'webBook' : epubTab ? 'epub' : 'pdf'}
      onKeyDown={onKeyDown}
    >
      <ExportPreviewToolbar
        state={state}
        ready={ready}
        pageText={pageText}
        canReload={canReload}
        inspectorVisible={inspector.visible}
        onToggleInspector={() => inspector.setVisible(!inspector.visible)}
        send={send}
        tooltipProps={tooltipProps}
        t={t}
      />
      {pdfTab && (
        <ExportPreviewNavPane state={state} ready={ready} manuscript={settings.ready && settings.selection.pdfPrintForm === 'manuscript'} send={send} t={t} />
      )}
      {epubTab && <ExportPreviewEpubNav state={state} send={send} t={t} />}
      <div className='export-preview__center'>
        {pdfTab && <ExportPreviewCountBand state={state} send={send} t={t} />}
        <main className='export-preview__content' ref={contentRef} data-testid='export-preview-content'>
          {epubTab ? (epubText && (
            <p
              className={'export-preview__message' + (epubText.error ? ' export-preview__message--error' : '')}
              data-testid='export-preview-epub-message'
              data-error={epubText.error ?? undefined}
            >
              {epubText.text}
            </p>
          )) : webBookTab ? (webBookText && (
            <p
              className={'export-preview__message' + (webBookText.error ? ' export-preview__message--error' : '')}
              data-testid='export-preview-webbook-message'
              data-error={webBookText.error ?? undefined}
            >
              {webBookText.text}
            </p>
          )) : state?.phase === 'error' && state.error ? (
            <p className='export-preview__message export-preview__message--error' data-testid='export-preview-error' data-error={state.error}>
              {t(ERROR_KEYS[state.error])}
            </p>
          ) : !ready ? (
            <p className='export-preview__message'>{progressText || t('exportPreview.preparing')}</p>
          ) : null}
        </main>
      </div>
      {webBookTab
        ? <ExportPreviewWebBookInspector state={state} settings={webBookSettings} visible={inspector.visible} t={t} />
        : epubTab
          ? <ExportPreviewEpubInspector state={state} settings={epubSettings} visible={inspector.visible} send={send} t={t} />
          : <ExportPreviewInspector state={state} settings={settings} inspector={inspector} send={send} tooltipProps={tooltipProps} t={t} />}
      {epubTab ? (
        // PV-4b: EPUB のタブの下の帯（左は状態と「実際のリーダーでは、…変わります。」、右は既定として保存と出力）。
        <ExportPreviewFooter canSave={epubSettings.ready} canExport={canExportEpub} onExport={epubExporter.run} exportLabelKey='exportPreview.exportEpub' send={send} tooltipProps={tooltipProps} t={t}>
          <div className='export-preview__status' data-testid='export-preview-status' aria-live='polite'>
            <span className='export-preview__status-text' data-testid='export-preview-progress' role='status'>{state?.reloading ? t('exportPreview.reloading') : ''}</span>
            {!state?.reloading && (
              <span className='export-preview__hint' data-testid='export-preview-epub-footer-note'>{t('exportPreview.epubFooterNote')}</span>
            )}
            {state?.notice && (
              <span className='export-preview__notice' data-testid='export-preview-notice' data-notice={state.notice} key={state.noticeRevision}>
                {t(NOTICE_KEYS[state.notice])}
              </span>
            )}
            {epubExporter.message && (
              <span className='export-preview__notice' data-testid='export-preview-export-message'>{epubExporter.message}</span>
            )}
            <span className='export-preview__status-spacer' />
            <PublicationExportProgressPanel controls={epubExporter} uiLanguageMode={mode} />
          </div>
        </ExportPreviewFooter>
      ) : !webBookTab ? <ExportPreviewFooter canSave={canSave} canExport={canExport} onExport={exporter.run} send={send} tooltipProps={tooltipProps} t={t}>
        <div className='export-preview__status' data-testid='export-preview-status' aria-live='polite'>
          <span className='export-preview__status-text' data-testid='export-preview-progress' role='status'>{progressText}</span>
          {!progressText && (
            <span className='export-preview__hint' data-testid='export-preview-hint'>
              <IconPointer size={14} stroke={1.6} aria-hidden='true' />
              {t('exportPreview.pageClickHint')}
            </span>
          )}
          {state?.notice && (
            <span className='export-preview__notice' data-testid='export-preview-notice' data-notice={state.notice} key={state.noticeRevision}>
              {t(NOTICE_KEYS[state.notice])}
            </span>
          )}
          {exporter.message && (
            <span className='export-preview__notice' data-testid='export-preview-export-message'>{exporter.message}</span>
          )}
          <span className='export-preview__status-spacer' />
          <PublicationExportProgressPanel controls={exporter} uiLanguageMode={mode} />
        </div>
      </ExportPreviewFooter> : (
        // PV-4a: Web Book のタブの下の帯（左は状態と「書体と色は、表示設定から決まります」、右は既定として保存と出力）。
        <ExportPreviewFooter canSave={webBookSettings.ready} canExport={canExportWebBook} onExport={webBookExporter.run} exportLabelKey='exportPreview.exportWebBook' send={send} tooltipProps={tooltipProps} t={t}>
          <div className='export-preview__status' data-testid='export-preview-status' aria-live='polite'>
            <span className='export-preview__status-text' data-testid='export-preview-progress' role='status'>{state?.reloading ? t('exportPreview.reloading') : ''}</span>
            {!state?.reloading && (
              <span className='export-preview__hint' data-testid='export-preview-webbook-footer-note'>{t('exportPreview.webBookFooterNote')}</span>
            )}
            {state?.notice && (
              <span className='export-preview__notice' data-testid='export-preview-notice' data-notice={state.notice} key={state.noticeRevision}>
                {t(NOTICE_KEYS[state.notice])}
              </span>
            )}
            {webBookExporter.message && (
              <span className='export-preview__notice' data-testid='export-preview-export-message'>{webBookExporter.message}</span>
            )}
            <span className='export-preview__status-spacer' />
            <PublicationExportProgressPanel controls={webBookExporter} uiLanguageMode={mode} />
          </div>
        </ExportPreviewFooter>
      )}
      {/* チップの吹き出しの大きさを測る見えない要素（main の view と同じ書体・余白）。 */}
      <span className='export-preview__tooltip-measure' ref={measureRef} aria-hidden='true' />
      <BookExportResultDetailsModal state={exporter.details} uiLanguageMode={mode} onClose={exporter.closeDetails} />
      <BookExportResultDetailsModal state={webBookExporter.details} uiLanguageMode={mode} onClose={webBookExporter.closeDetails} />
      <WebBookCapacityConfirmModal capacity={webBookExporter.capacity} uiLanguageMode={mode} onResolve={webBookExporter.resolveCapacity} />
      <SaveFailureModal info={webBookExporter.saveFailure} onAction={webBookExporter.resolveSaveFailure} />
      <BookExportResultDetailsModal state={epubExporter.details} uiLanguageMode={mode} onClose={epubExporter.closeDetails} />
      <SaveFailureModal info={epubExporter.saveFailure} onAction={epubExporter.resolveSaveFailure} />
    </div>
  )
}
