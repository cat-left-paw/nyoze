/**
 * PUBLICATION-EXPORT-PV-1a: プレビューの中身（印刷のホストのページ）で評価する固定の式と、返事の検査（純粋）。
 *
 * main が `webContents.executeJavaScript` で評価する。原稿の script ではない。引数は JSON の 1 つで埋め込むだけ。
 * PV-1b で、見ていた位置を読む式（読むだけ）と、見ていたページの先頭の字へ戻る移動（`seek-text`）を足した。
 * PV-1c で、押した位置にあるもの（余白の箱の名前・版面の中か・ページの入れ物の中か）を返す式（読むだけ。`buildPreviewHitScript`）を
 * 足した。
 * 式が書くのは、Core の表示の設定（`setOptions`）・移動（`navigateTo*`）と、移動を出し直すための印
 * （`window.__nyozePreviewNavToken`）だけで、文書・外へは触れない。PV-1d 追記 11: 命令は、Core が受けたかを読むため、命令を
 * 出す関数を呼ぶ間だけ Core の中の `adaptViewer_.sendCommand` を包み（呼び終えたら元に戻す。命令の中身は変えない）、受けなければ
 * Core の 'done' の事象の後に出し直す（`sendToCore`）。印刷のホスト（`src/print-host/`）の組み方は変えない
 * （PV-1b の予備の view は、ホストの待機の形と開始の口 `__nyozePrintStart` を使う。式ではなく `exportPreviewEnvironment.ts`）。
 *
 * Core の移動の癖（PV0 の報告 §2.3。設計 §13 の 6）への対処:
 * - 移動は文書の絶対 URL で出す（`'#id'` と相対 URL は黙って無視される）。
 * - `nav` の事象の後に、目的の要素のページが表示されているかを確かめ、違えばページの番号で `navigateToPosition` を出し直す
 *   （Core は目的のページの次の見開きを見せることがある）。
 * - 組みの途中で目的のページが見えないまま `RENAVIGATE_MS` たてば、移動を出し直す。
 * - 全部を組む短い文書（章だけの文書）は、組み終えてから移る（組みの途中の移動は届かないことがある）。
 *
 * 待ちの上限（時間を決めた待ち）は、下の定数に理由を書く。Core の事象で分かるもの（`nav`）は事象を使う。
 *
 * PV-1d（Book は章ごとの文書を 1 つの Core に並べる。設計 §15）:
 * - 章ごとの文書は、どれも id が `wb-c1-…` になる（章を 1 つの文書として準備するため）。並べると、同じ id が章の数だけ DOM に
 *   ある。並べる形では、id を文書の番号（`data-vivliostyle-spine-index`）と組で探す（`elementsByIdIn`）。
 * - 最初・最後の判定は、DOM の並び（`pageContainers()` の最初・最後）に頼らない（遠い章から組むと、DOM の最初が本の最初とは
 *   限らない）。最初は「文書 0 の page 0」、最後は「最後の文書を組み終えていて、その最後のページ」。組み終えたか・文書ごとの
 *   ページ数は Core の状態（`spineInfo`）から読む（DOM のページの数では判断しない）。`allLaidOut()` は並べる形では使わない。
 * - 見ていた位置（`buildPreviewSpineAnchorScript`）・先頭の字での移動（`seek-text` の `spineIndex`）は、その文書の中だけ。
 * - 単体の文書（1 つの XHTML）は、今までの式のまま（`documents`・`spineIndex` を渡さない）。
 */
import type { ExportPreviewPageAction } from "../src/ui/export-preview/exportPreviewProtocol";

/** 組みの途中で目的のページが見えないとき、移動を出し直す間隔（PV0 の試作の値。1 秒ごとの出し直しで届いた）。 */
export const RENAVIGATE_MS = 1_000;
/**
 * 移動の後に、表示が変わるのを見る間隔（ms）。DOM の表示を読むだけの軽い確かめで、`nav` の事象の後のページの番号での
 * 移り直し（PV0 では約 5 ms）を見落とさない短さにする。
 */
export const PAGE_POLL_MS = 16;
/** ページの番号で移り直した後、そのページが表示されるのを待つ上限（PV0 で約 5 ms。余裕をみて 2 秒）。 */
export const CORRECTION_WAIT_MS = 2_000;
/** 表示の設定（見開き・拡大）の後、Core の描き直しを待つ上限（描画の数回分。窓が隠れていても待ち続けない）。 */
export const VIEW_SETTLE_MS = 1_000;
/**
 * PV-1d 追記 11: 表示の設定の式が、Core が前の命令（移動の組みなど）を終えて設定を受けるのを待つ上限。Core は待っている命令を
 * 1 つしか持てず、受けなかった命令は、命令を 1 つ終えた事象（'done'）の後に出し直す。組みが止まっている（窓が隠れているなど）
 * ときに、表示の設定とページ送りの順番待ちを止め続けない。
 */
export const CORE_COMMAND_WAIT_MS = 10_000;
/** 画面に合わせるときの余白（ページの縁の影が切れないように、収まる値の 98%）。 */
export const FIT_MARGIN = 0.98;
/** 描画の 2 回を待つ上限（窓が隠れて描画が止まっているとき、待ち続けない。PV0 の「見える」の定義と同じ 2 秒）。 */
export const PAINT_WAIT_MS = 2_000;

/** 式で使う部品（ページの箱・表示の判定・Vivliostyle が付け直した id の照合。照合は `pdfNavigation.ts` と同じ規則）。 */
const HELPERS = `
  const pageContainers = () => Array.from(document.querySelectorAll('[data-vivliostyle-page-container]'));
  const isShown = (page) => !!page && getComputedStyle(page).display !== 'none' && getComputedStyle(page).visibility !== 'hidden';
  const pageRef = (page) => ({
    spineIndex: Number(page.getAttribute('data-vivliostyle-spine-index')),
    pageIndex: Number(page.getAttribute('data-vivliostyle-page-index')),
  });
  const shownPages = () => pageContainers().filter(isShown);
  const decodeVivId = (value) => value.replace(/:([0-9a-fA-F]{4})/g, (_match, hex) => String.fromCharCode(parseInt(hex, 16)));
  const elementsById = (id) => Array.from(document.querySelectorAll('[id]')).filter((element) => {
    let value = element.id;
    if (value.startsWith('viv-id-')) {
      const hash = value.indexOf(':0023');
      if (hash === -1) return false;
      value = decodeVivId(value.slice(hash + 5));
    }
    return value === id;
  });
  // PV-1d: 要素の元の id（Vivliostyle が付け直した viv-id- を戻す。戻せなければ null）。
  const originalId = (element) => {
    let value = element.id;
    if (value.startsWith('viv-id-')) {
      const hash = value.indexOf(':0023');
      if (hash === -1) return null;
      value = decodeVivId(value.slice(hash + 5));
    }
    return value;
  };
  // PV-1d: 文書（spine）の番号のページの入れ物。
  const spineContainers = (spineIndex) => Array.from(document.querySelectorAll('[data-vivliostyle-page-container][data-vivliostyle-spine-index="' + Number(spineIndex) + '"]'));
  // PV-1d: 文書の番号と組で id を探す（並べる形では、同じ id が文書の数だけある）。
  const elementsByIdIn = (id, spineIndex) => {
    const found = [];
    for (const container of spineContainers(spineIndex)) {
      for (const element of container.querySelectorAll('[id]')) if (originalId(element) === id) found.push(element);
    }
    return found;
  };
  // PV-1d: 文書ごとの、組み終えたか・組んだページの数（Core の状態。読めなければ null）。
  const spineInfo = () => {
    try {
      const items = window.coreViewer.adaptViewer_.opfView.spineItems;
      if (!Array.isArray(items)) return null;
      return Array.from(items, (item) => (item && Array.isArray(item.pages)
        ? { complete: item.complete === true, pages: item.pages.length }
        : { complete: false, pages: 0 }));
    } catch (error) {
      return null;
    }
  };
  const status = () => {
    const viewer = window.coreViewer;
    const progress = window.__nyozePrintProgress;
    const error = window.__nyozePrintError;
    return {
      readyState: viewer ? String(viewer.readyState) : 'none',
      pages: pageContainers().length,
      fraction: progress && typeof progress.fraction === 'number' ? progress.fraction : 0,
      error: typeof error === 'string' ? error : null,
      shown: shownPages().map(pageRef),
      spines: spineInfo(),
      continuity: typeof window.__nyozePageCounterContinuity === 'string' ? window.__nyozePageCounterContinuity : null,
    };
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // PV-1d 追記 11: Core へ命令を出す（表示の設定 \`setOptions\`・移動 \`navigateTo*\`）。Core は待っている命令を 1 つしか持てず、
  // 待っている命令がある間に来た命令を捨てる（中の \`sendCommand\` が false を返すが、\`setOptions\`・\`navigateTo*\` は返り値を見ない。
  // 捨てられた移動は 'nav' も出さず、移動の式が上限まで待ち続けた。報告 §17.6・§18）。命令を出す関数を呼ぶ間だけ中の
  // \`sendCommand\` を包んで返り値を読み、受けなかったら、Core が命令を 1 つ終えた事象（'done'）を待って出し直す（時間で推測しない）。
  // 事象を待つ間は \`giveUp\`（止める印・上限）を見る。中の \`sendCommand\` が無い版では、今までどおり呼ぶだけ。
  const offerToCore = (call) => {
    const adapt = window.coreViewer && window.coreViewer.adaptViewer_;
    if (!adapt || typeof adapt.sendCommand !== 'function') { call(); return true; }
    const original = adapt.sendCommand;
    let accepted = true;
    adapt.sendCommand = function (command) {
      const result = original.call(this, command);
      accepted = result !== false;
      return result;
    };
    try { call(); } finally { adapt.sendCommand = original; }
    return accepted;
  };
  const waitCoreDone = (giveUp) => new Promise((resolve) => {
    const viewer = window.coreViewer;
    let finished = false;
    const onDone = () => finish(true);
    const finish = (value) => {
      if (finished) return;
      finished = true;
      viewer.removeListener('done', onDone);
      resolve(value);
    };
    viewer.addListener('done', onDone);
    (async () => {
      while (!finished) {
        await sleep(${PAGE_POLL_MS});
        if (!finished && giveUp()) finish(false);
      }
    })();
  });
  const sendToCore = async (call, giveUp) => {
    for (;;) {
      if (offerToCore(call)) return true;
      if (!(await waitCoreDone(giveUp))) return false;
    }
  };
  // PV-1d 追記 5 §2:見開きで 1 ページだけの所（Core の \`data-vivliostyle-unpaired-page\`）の空いた側に、表示だけの白紙のページを
  // 足す（書き出す PDF の白紙のページ: 扉・目次の後、奇数ページ起こしの前。番号が目安の間は目安の計画のとおり）。Core の文書・
  // ページの数・番号は変えない。本の最初のページと、組み終えた最後の文書の最後のページは、PDF でも 1 ページだけなので足さない。
  // 白紙のページは、ほかのページと同じ大きさ（ページの入れ物の width・height）で、のどの側に Core の見開きと同じ 2px を空ける。
  // 見開きの入れ物（\`data-vivliostyle-spread-container\`）と拡大の箱（\`data-vivliostyle-outer-zoom-box\`）を 2 ページ分の幅に
  // 広げる。1 ページの表示では何も足さない。
  // 追記 7: 広げるのは \`min-width\`（Core が書かない property。Core の \`Viewport.zoom\` は \`width\`・\`height\` だけを書く）で、
  // Core の \`width\` には触らない。外すときは \`min-width\` を消すだけ。以前は \`width\` を書き換え、外すときに「今の幅が自分の
  // 書いた幅と同じか」で元の幅へ戻していたが、Core の 2 ページの見開きの幅（左＋右＋pageBorder×2）はこちらの広げる幅と同じ式
  // なので、読み返した文字が一致すると、次の見開きの Core の正しい幅を 1 ページ分へ戻していた。値を比べて戻す形にしない。
  const BLANK_ATTR = 'data-nyoze-blank-page';
  const MIN_WIDTH_ATTR = 'data-nyoze-blank-min-width';
  const undecorateSpread = () => {
    document.querySelectorAll('[' + BLANK_ATTR + ']').forEach((element) => element.remove());
    document.querySelectorAll('[' + MIN_WIDTH_ATTR + ']').forEach((element) => {
      element.style.removeProperty('min-width');
      element.removeAttribute(MIN_WIDTH_ATTR);
    });
  };
  // PV-1d 追記 6 §2: Core は表示の view の大きさが変わると（窓の幅・右の欄の開閉）表示し直し（showCurrent → setSpreadZoom）、
  // 見開きの入れ物と拡大の箱の幅を書き直す（白紙のページの要素と、前の幅から計算した min-width が残る）。ページを組み直して
  // 差し替えたときも同じ。見開きの表示の間は、この 2 つの style を MutationObserver で見て、Core が書き換えたら足し直す（timer・
  // polling を使わない。ページの番号・位置・拡大率は変えない）。足し終えたら自分で書いた分の記録を捨てる（足し直しが自分の書き込み
  // で回らない）。observer は窓に 1 つで、1 ページの表示の間は見ない。
  const BLANK_WATCH_KEY = '__nyozeBlankWatch';
  const watchSpread = (targets) => {
    let watch = window[BLANK_WATCH_KEY];
    if (!watch) {
      if (targets.length === 0 || typeof MutationObserver !== 'function') return;
      watch = { observer: new MutationObserver(() => decorateSpread()) };
      window[BLANK_WATCH_KEY] = watch;
    }
    watch.observer.disconnect();
    for (const target of targets) watch.observer.observe(target, { attributes: true, attributeFilter: ['style'] });
  };
  const dropOwnRecords = () => {
    const watch = window[BLANK_WATCH_KEY];
    if (watch) watch.observer.takeRecords();
  };
  // 追記 7: \`width\` は Core のまま、\`min-width\` で広げる（Core が \`width\` を書き換えたら、observer がその値から計算し直す）。
  const widen = (element, width) => {
    element.style.minWidth = width.toFixed(3) + 'px';
    element.setAttribute(MIN_WIDTH_ATTR, '');
  };
  // PV-2b-1: 原稿の形（片面）の view では、表示だけの白紙を足さない（書き出す PDF に白紙が無い）。印は、最初のページを待つ式が
  // view ごとに 1 回だけ置く（\`window.__nyozeSpreadBlanksOff\`）。
  const decorateSpread = () => {
    try {
      undecorateSpread();
      if (window.__nyozeSpreadBlanksOff === true) {
        watchSpread([]);
        return;
      }
      const viewport = document.querySelector('[data-vivliostyle-viewer-viewport]');
      if (!viewport || viewport.getAttribute('data-vivliostyle-spread-view') !== 'true') {
        watchSpread([]);
        return;
      }
      watchSpread(Array.from(viewport.querySelectorAll('[data-vivliostyle-outer-zoom-box], [data-vivliostyle-spread-container]')));
      const shown = shownPages();
      if (shown.length !== 1) return;
      const page = shown[0];
      if (page.getAttribute('data-vivliostyle-unpaired-page') !== 'true') return;
      const ref = pageRef(page);
      if (ref.spineIndex === 0 && ref.pageIndex === 0) return;
      const info = spineInfo();
      const last = info && info.length > 0 ? info[info.length - 1] : null;
      if (last && last.complete && ref.spineIndex === info.length - 1 && ref.pageIndex === last.pages - 1) return;
      const spread = page.parentElement;
      const outer = spread ? spread.parentElement : null;
      if (!spread || !outer || !spread.hasAttribute('data-vivliostyle-spread-container') || !outer.hasAttribute('data-vivliostyle-outer-zoom-box')) return;
      const pageWidth = parseFloat(page.style.width);
      const spreadWidth = parseFloat(spread.style.width);
      const outerWidth = parseFloat(outer.style.width);
      if (!(pageWidth > 0) || !(spreadWidth > 0) || !(outerWidth > 0)) return;
      const side = page.getAttribute('data-vivliostyle-page-side');
      const blankSide = side === 'left' ? 'right' : 'left';
      const blank = document.createElement('div');
      blank.setAttribute(BLANK_ATTR, blankSide);
      blank.setAttribute('aria-hidden', 'true');
      blank.style.width = page.style.width;
      blank.style.height = page.style.height;
      blank.style.flex = 'none';
      blank.style[blankSide === 'right' ? 'marginLeft' : 'marginRight'] = '2px';
      // row-reverse（右から左）では前の子が右、row では前の子が左。
      const reverse = getComputedStyle(spread).flexDirection === 'row-reverse';
      if (reverse === (blankSide === 'right')) spread.insertBefore(blank, page);
      else spread.insertBefore(blank, page.nextSibling);
      const widened = pageWidth * 2 + 2;
      widen(spread, widened);
      widen(outer, outerWidth * (widened / spreadWidth));
    } catch (error) {
      // 表示だけの飾り。失敗しても、表示（1 ページだけの見開き）はそのまま。
    } finally {
      dropOwnRecords();
    }
  };
  // 文書の最後まで組んだか。近くだけ組む形では readyState が 'complete' にならないので、Core の進み
  // （paginationprogress の fraction が 1 で、組んだページの数が DOM と同じ）でも判断する。
  const allLaidOut = () => {
    const viewer = window.coreViewer;
    if (!viewer) return false;
    if (viewer.readyState === 'complete') return true;
    const progress = window.__nyozePrintProgress;
    return !!progress && progress.fraction >= 1 && progress.pages === pageContainers().length;
  };
  // 「画面に合わせる」の拡大率: ページ（見開きなら 2 ページ）が窓に収まる値。Core 2.46 の fitToScreen は、読み込みの後に
  // 設定を変えても描き直さないので、拡大率を計算して明示する。
  const fitZoom = (pageViewMode) => {
    let size = null;
    try { const sizes = window.coreViewer.getPageSizes(); if (sizes && sizes[0]) size = sizes[0]; } catch (error) { size = null; }
    if (!size || !(size.width > 0) || !(size.height > 0)) {
      const page = shownPages()[0] || pageContainers()[0];
      if (!page) return null;
      size = { width: parseFloat(page.style.width), height: parseFloat(page.style.height) };
      if (!(size.width > 0) || !(size.height > 0)) return null;
    }
    const width = size.width * (pageViewMode === 'spread' ? 2 : 1);
    return Math.max(0.05, Math.min(innerWidth / width, innerHeight / size.height) * ${FIT_MARGIN});
  };
  // ページの本文の字（ルビの rt・rp を除き、空白を除く。PV-1b の見ていた位置の先頭の字）。
  const pageBodyText = (page) => {
    let text = '';
    for (const area of page.querySelectorAll('[data-vivliostyle-page-area]')) {
      const clone = area.cloneNode(true);
      clone.querySelectorAll('rt, rp').forEach((element) => element.remove());
      text += (clone.textContent || '').replace(/\\s+/g, '');
    }
    return text;
  };
  // PV-1d 追記 11: 設定は \`sendToCore\` で出す（Core が受けなければ、命令を 1 つ終えるのを待って出し直す。\`giveUp\` まで）。
  const applyView = async (o, giveUp) => {
    const fitted = o.fitToScreen ? fitZoom(o.pageViewMode) : null;
    if (o.fitToScreen && fitted === null) {
      // ページの大きさがまだ読めない: 拡大率は変えない（100% に戻さない。PV-1c のレビューで、開いた直後のページが 100% のまま
      // 表示されることがあった）。見開き・1 ページだけ当てる。
      await sendToCore(() => window.coreViewer.setOptions({ pageViewMode: o.pageViewMode, fitToScreen: false }), giveUp);
      return null;
    }
    const zoom = o.fitToScreen ? fitted : o.zoom;
    // 1 回の setOptions で当てる（分けると、後の拡大率が描き直しに入らないことがある）。
    await sendToCore(() => window.coreViewer.setOptions({ pageViewMode: o.pageViewMode, fitToScreen: false, zoom }), giveUp);
    return zoom;
  };
  // 描かれた拡大率（表示中のページの矩形 ÷ ページの大きさ）。読めなければ null。
  const renderedZoom = () => {
    const page = shownPages()[0];
    if (!page) return null;
    const width = parseFloat(page.style.width);
    const rect = page.getBoundingClientRect();
    return width > 0 && rect.width > 0 ? rect.width / width : null;
  };
  const nextFrames = () => new Promise((resolve) => {
    let done = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { done = true; resolve(true); }));
    setTimeout(() => { if (!done) resolve(false); }, ${PAINT_WAIT_MS});
  });
  // 当てた拡大率が描かれたかを確かめ、描かれていなければ、ごく少し違う値で描き直させる（Core 2.46 は、組み始めの描画の間に
  // 当てた拡大率を値として持ったまま 100% で描くことがあり、同じ値をもう一度当てても描き直さない。PV-1c のレビューで、開いた
  // 直後のページが 100% のままだった）。違いは 1 万分の 1 程度で、見た目は変わらない。
  const ensureZoomRendered = async (o, zoom, giveUp) => {
    if (zoom === null) return;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      if (!(await nextFrames())) return;
      const rendered = renderedZoom();
      if (rendered === null || Math.abs(rendered - zoom) <= zoom * 0.005) return;
      await sendToCore(() => window.coreViewer.setOptions({ pageViewMode: o.pageViewMode, fitToScreen: false, zoom: zoom * (1 + 0.0001 * attempt) }), giveUp);
    }
  };
`;

function embed(value: unknown): string {
  return JSON.stringify(value).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

/** 今の状態を読む式（読むだけ）。 */
export const PREVIEW_STATUS_SCRIPT = `(() => {${HELPERS}
  return status();
})()`;

/** Core の表示の設定（見開きと 1 ページ、拡大）。 */
export type PreviewViewOptions = {
  pageViewMode: "singlePage" | "spread";
  fitToScreen: boolean;
  /** `fitToScreen` が false のときの拡大率。 */
  zoom: number;
};

/**
 * 最初のページが見えるまで待つ式。Core ができたら、すぐ表示の設定を当てる（見える前に拡大を決める）。
 * 見える: 表示されたページがあり、書体と、そのページの画像の decode が済み、描画が 2 回終わった（上限 `PAINT_WAIT_MS`）。
 * `waitComplete` なら、全部を組み終えるまで待ってから返す（章だけの文書。ページ数と、組み終えた後の移動のため）。
 */
export function buildPreviewWaitVisibleScript(options: {
  viewOptions: PreviewViewOptions;
  timeoutMs: number;
  waitComplete: boolean;
  /** PV-2b-1: `false` なら、この view では見開きの表示だけの白紙を足さない（省くと足す）。 */
  spreadBlanks?: false;
}): string {
  return `(async (o) => {${HELPERS}
  if (o.spreadBlanks === false) window.__nyozeSpreadBlanksOff = true;
  const deadline = performance.now() + o.timeoutMs;
  while (!window.coreViewer) {
    if (window.__nyozePrintError) return { ok: false, reason: 'host-error', status: status() };
    if (performance.now() > deadline) return { ok: false, reason: 'timeout', status: status() };
    await sleep(${PAGE_POLL_MS});
  }
  // PV-1d 追記 11: Core へ命令を出すのを待つのは、この式の上限まで（ホストの失敗でも止める）。
  const giveUp = () => !!window.__nyozePrintError || performance.now() > deadline;
  // 読み込みの途中の設定は 1 回だけ出し、Core が受けなければ捨てる（出し直さない。下で、最初のページが出た後に当て直す）。
  // 読み込みの途中（\`readyState\` が \`loading\`）に Core が命令を 1 つ終えるのを待って設定を出し直すと、ときどき Core が最初の
  // ページを出さないまま止まった（追記 11 の確かめ。報告 §18.7）。
  offerToCore(() => window.coreViewer.setOptions({ pageViewMode: o.viewOptions.pageViewMode, fitToScreen: false, ...(o.viewOptions.fitToScreen ? {} : { zoom: o.viewOptions.zoom }) }));
  while (window.coreViewer.readyState === 'loading' || shownPages().length === 0 || (o.waitComplete && window.coreViewer.readyState !== 'complete')) {
    if (window.__nyozePrintError) return { ok: false, reason: 'host-error', status: status() };
    if (performance.now() > deadline) return { ok: false, reason: 'timeout', status: status() };
    await sleep(${PAGE_POLL_MS});
  }
  // PREVIEW-RESIZE-HANG1: ホストが止めておいた大きさの変化を、最初のページが出た後に Core へ渡し始める（プレビューの Book だけ。
  // ページができた後の変化では、Core は組み直さず表示を合わせるだけ）。
  if (window.__nyozeResizeHeld === true && await sendToCore(() => window.coreViewer.setOptions({ autoResize: true }), giveUp)) {
    window.__nyozeResizeHeld = false;
  }
  // 読み込みの途中で当てた設定は、Core が文書を読んだときに戻ることがある。最初のページが出た後にもう一度当てる。
  // 画面に合わせるときは、ページの大きさが読めるまで待つ（最初のページが出た直後は読めないことがある。上限は描画を待つ上限）。
  const sizeDeadline = Math.min(deadline, performance.now() + ${PAINT_WAIT_MS});
  while (o.viewOptions.fitToScreen && fitZoom(o.viewOptions.pageViewMode) === null && performance.now() <= sizeDeadline) {
    if (window.__nyozePrintError) return { ok: false, reason: 'host-error', status: status() };
    await sleep(${PAGE_POLL_MS});
  }
  const zoom = await applyView(o.viewOptions, giveUp);
  await ensureZoomRendered(o.viewOptions, zoom, giveUp);
  await document.fonts.ready;
  const images = shownPages().flatMap((page) => Array.from(page.querySelectorAll('img')));
  await Promise.allSettled(images.map((image) => image.decode()));
  const painted = await new Promise((resolve) => {
    let done = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { done = true; resolve(true); }));
    setTimeout(() => { if (!done) resolve(false); }, ${PAINT_WAIT_MS});
  });
  decorateSpread();
  return { ok: true, painted, fitZoom: zoom, status: status() };
})(${embed(options)})`;
}

export type PreviewNavigation =
  /** `documents`（PV-1d）: 並べた文書の数。あれば、最初・最後を文書の番号で判定する（無ければ単体の文書の今の判定）。 */
  | { kind: "page"; action: ExportPreviewPageAction; documents?: number }
  /** `spineIndex`（PV-1d）: その文書の中の id だけを探す（並べる形）。`null` は単体の文書（今のまま）。 */
  | { kind: "target"; documentPath: string; id: string; waitComplete: boolean; spineIndex?: number | null }
  | { kind: "position"; spineIndex: number; pageIndex: number }
  /**
   * PV-1b: 見ていたページの先頭の字（`text`）を含むページへ、今の表示から先へ移る（作り直した後に、見ていた位置へ戻る）。
   * 組んだページにあればその番号で移り、無ければ 1 ページずつ進めて組ませる（`maxSteps` まで）。見つからなければ
   * `landing: 'not-found'`（呼び出し側が見出しへ戻す）。
   */
  | { kind: "seek-text"; text: string; maxSteps: number; spineIndex?: number | null };

/**
 * 移動の式。`token` は移動ごとに増やす番号で、新しい移動が始まったら古い式は待つのをやめる（`superseded`）。
 * 結果の `landing`: `target`（目的の要素のページが表示された）・`corrected`（ページの番号で移り直した）・`moved`（ページの
 * 操作・位置の移動で表示が変わった）・`unchanged`（ページの操作で表示が変わらなかった。最初・最後のページ）。
 */
export function buildPreviewNavigateScript(options: { navigation: PreviewNavigation; token: number; timeoutMs: number }): string {
  return `(async (o) => {${HELPERS}
  window.__nyozePreviewNavToken = o.token;
  const superseded = () => window.__nyozePreviewNavToken !== o.token;
  const viewer = window.coreViewer;
  if (!viewer) return { ok: false, reason: 'no-viewer', status: status() };
  const deadline = performance.now() + o.timeoutMs;
  let navDone = false;
  const onNav = () => { navDone = true; };
  viewer.addListener('nav', onNav);
  const finish = (result) => { viewer.removeListener('nav', onNav); decorateSpread(); return { ...result, status: status() }; };
  // PV-1d 追記 11: 移動の命令は \`sendToCore\` で出す（Core が受けなければ、命令を 1 つ終えるのを待って出し直す。止める印・
  // ホストの失敗・上限まで）。受けるまでの間の 'nav' は前の命令のものなので、受けた後に印を戻す。受けられなかったら、その理由で返す。
  const giveUp = () => superseded() || !!window.__nyozePrintError || performance.now() > deadline;
  const move = async (call) => {
    const sent = await sendToCore(call, giveUp);
    if (sent) navDone = false;
    return sent;
  };
  const notSent = (extra) => finish({ ok: false, reason: superseded() ? 'superseded' : window.__nyozePrintError ? 'host-error' : 'timeout', ...extra });
  const key = (pages) => JSON.stringify(pages.map(pageRef));
  const nav = o.navigation;
  // PV-1d: 並べた文書の数（あれば、最初・最後を文書の番号で判定する）。
  const documents = nav.kind === 'page' && typeof nav.documents === 'number' ? nav.documents : 0;
  const multi = documents > 0;
  const atFirstMulti = () => shownPages().some((page) => { const ref = pageRef(page); return ref.spineIndex === 0 && ref.pageIndex === 0; });
  const atLastMulti = () => {
    const info = spineInfo();
    const last = info ? info[documents - 1] : null;
    if (!last || !last.complete || last.pages < 1) return false;
    return shownPages().some((page) => { const ref = pageRef(page); return ref.spineIndex === documents - 1 && ref.pageIndex === last.pages - 1; });
  };
  // PV-1d: 目的の id の要素（並べる形では、その文書の中だけ）。
  const spineOf = typeof nav.spineIndex === 'number' ? nav.spineIndex : null;
  const targetsOf = (id) => (spineOf === null ? elementsById(id) : elementsByIdIn(id, spineOf));
  try {
    if (nav.kind === 'page' || nav.kind === 'position') {
      let before = key(shownPages());
      // 端では Core は動かず、'nav' も出さない。最初のページでの「前・最初」、全部を組み終えて最後のページにいるときの
      // 「次・最後」は、移動を出さずに返す（待ち続けない）。
      if (nav.kind === 'page') {
        const shown = shownPages();
        const atFirst = multi ? atFirstMulti() : shown.some((page) => page === pageContainers()[0]);
        const all = pageContainers();
        const atLast = multi ? atLastMulti() : allLaidOut() && shown.some((page) => page === all[all.length - 1]);
        if (((nav.action === 'previous' || nav.action === 'first') && atFirst) || ((nav.action === 'next' || nav.action === 'last') && atLast)) {
          return finish({ ok: true, landing: 'unchanged' });
        }
      }
      const sent = nav.kind === 'page'
        ? await move(() => viewer.navigateToPage(nav.action))
        : await move(() => viewer.navigateToPosition({ spineIndex: nav.spineIndex, pageIndex: nav.pageIndex }));
      if (!sent) return notSent();
      // 受けるまで待った間に前の命令で表示が変わっていたら、受けた時点の表示から見る（待たずに受けたときは同じ値）。
      before = key(shownPages());
      for (;;) {
        if (superseded()) return finish({ ok: false, reason: 'superseded' });
        if (window.__nyozePrintError) return finish({ ok: false, reason: 'host-error' });
        const now = key(shownPages());
        if (now !== before && shownPages().length > 0) return finish({ ok: true, landing: 'moved' });
        if (nav.kind === 'page' && (nav.action === 'next' || nav.action === 'last') && multi) {
          // PV-1d: 最後の文書を組み終えて、その最後のページが表示されたまま: それ以上進めない。
          if (atLastMulti()) return finish({ ok: true, landing: 'unchanged' });
        } else if (nav.kind === 'page' && (nav.action === 'next' || nav.action === 'last') && allLaidOut()) {
          // 組み終えて、最後のページが表示されたまま: それ以上進めない（Core は 'nav' を出さない）。
          const all = pageContainers();
          if (shownPages().some((page) => page === all[all.length - 1])) return finish({ ok: true, landing: 'unchanged' });
        }
        if (navDone) {
          // 'nav' の後も表示が同じ: 最初・最後のページで、それ以上進めない。
          await sleep(${PAGE_POLL_MS});
          const after = key(shownPages());
          return finish({ ok: true, landing: after !== before ? 'moved' : 'unchanged' });
        }
        if (performance.now() > deadline) return finish({ ok: false, reason: 'timeout' });
        await sleep(${PAGE_POLL_MS});
      }
    }
    if (nav.kind === 'seek-text' && spineOf !== null) {
      // PV-1d: その文書の中だけで探す（別の章の同じ字へ飛ばない）。文書を出たら見つからない。見ていたページは目次の項目の
      // ページより後ろ（ページの差が 1 以上のときだけ呼ばれる）なので、探し始めたときに表示していたページより後ろだけを見る。
      const inSpine = (page) => pageRef(page).spineIndex === spineOf;
      const startShown = shownPages().filter(inSpine).map((page) => pageRef(page).pageIndex);
      const after = startShown.length > 0 ? Math.max(...startShown) : -1;
      const candidate = (page) => inSpine(page) && pageRef(page).pageIndex > after;
      for (let step = 0; step <= nav.maxSteps; step += 1) {
        if (superseded()) return finish({ ok: false, reason: 'superseded' });
        if (window.__nyozePrintError) return finish({ ok: false, reason: 'host-error' });
        const shown = shownPages().filter(inSpine);
        if (shown.length === 0) return finish({ ok: true, landing: 'not-found' });
        if (shown.some((page) => candidate(page) && pageBodyText(page).includes(nav.text))) return finish({ ok: true, landing: 'text' });
        const last = Math.max(after, ...shown.map((page) => pageRef(page).pageIndex));
        const later = spineContainers(spineOf).filter((page) => pageRef(page).pageIndex > last)
          .sort((a, b) => pageRef(a).pageIndex - pageRef(b).pageIndex);
        const found = later.find((page) => pageBodyText(page).includes(nav.text));
        if (found) {
          if (!(await move(() => viewer.navigateToPosition(pageRef(found))))) return notSent();
          const correctionDeadline = performance.now() + ${CORRECTION_WAIT_MS};
          while (!isShown(found) && performance.now() < correctionDeadline && !superseded()) await sleep(${PAGE_POLL_MS});
          return finish({ ok: true, landing: isShown(found) ? 'text' : 'off-target' });
        }
        const info = spineInfo();
        if (info && info[spineOf] && info[spineOf].complete) return finish({ ok: true, landing: 'not-found' });
        // まだ組んでいない先へ 1 つ進めて、Core に組ませる。
        const before = key(shownPages());
        navDone = false;
        if (!(await move(() => viewer.navigateToPage('next')))) return notSent();
        for (;;) {
          if (superseded()) return finish({ ok: false, reason: 'superseded' });
          if (key(shownPages()) !== before && shownPages().length > 0) break;
          if (navDone) {
            await sleep(${PAGE_POLL_MS});
            if (key(shownPages()) === before) return finish({ ok: true, landing: 'not-found' });
            break;
          }
          if (performance.now() > deadline) return finish({ ok: false, reason: 'timeout' });
          await sleep(${PAGE_POLL_MS});
        }
      }
      return finish({ ok: true, landing: 'not-found' });
    }
    if (nav.kind === 'seek-text') {
      const all = () => pageContainers();
      for (let step = 0; step <= nav.maxSteps; step += 1) {
        if (superseded()) return finish({ ok: false, reason: 'superseded' });
        if (window.__nyozePrintError) return finish({ ok: false, reason: 'host-error' });
        const shown = shownPages();
        if (shown.some((page) => pageBodyText(page).includes(nav.text))) return finish({ ok: true, landing: 'text' });
        const pages = all();
        const last = Math.max(-1, ...shown.map((page) => pages.indexOf(page)));
        const found = pages.slice(last + 1).find((page) => pageBodyText(page).includes(nav.text));
        if (found) {
          if (!(await move(() => viewer.navigateToPosition(pageRef(found))))) return notSent();
          const correctionDeadline = performance.now() + ${CORRECTION_WAIT_MS};
          while (!isShown(found) && performance.now() < correctionDeadline && !superseded()) await sleep(${PAGE_POLL_MS});
          return finish({ ok: true, landing: isShown(found) ? 'text' : 'off-target' });
        }
        if (allLaidOut()) return finish({ ok: true, landing: 'not-found' });
        // まだ組んでいない先へ 1 つ進めて、Core に組ませる。
        const before = key(shownPages());
        navDone = false;
        if (!(await move(() => viewer.navigateToPage('next')))) return notSent();
        for (;;) {
          if (superseded()) return finish({ ok: false, reason: 'superseded' });
          if (key(shownPages()) !== before && shownPages().length > 0) break;
          if (navDone) {
            await sleep(${PAGE_POLL_MS});
            if (key(shownPages()) === before) return finish({ ok: true, landing: 'not-found' });
            break;
          }
          if (performance.now() > deadline) return finish({ ok: false, reason: 'timeout' });
          await sleep(${PAGE_POLL_MS});
        }
      }
      return finish({ ok: true, landing: 'not-found' });
    }
    // 目次の項目・見ていた位置（id）への移動。
    if (nav.waitComplete) {
      while (viewer.readyState !== 'complete') {
        if (superseded()) return finish({ ok: false, reason: 'superseded' });
        if (window.__nyozePrintError) return finish({ ok: false, reason: 'host-error' });
        if (performance.now() > deadline) return finish({ ok: false, reason: 'timeout' });
        await sleep(${PAGE_POLL_MS});
      }
    }
    const url = new URL(nav.documentPath, location.href).href + '#' + nav.id;
    let navigations = 1;
    let lastNavigation = performance.now();
    if (!(await move(() => viewer.navigateToInternalUrl(url)))) return notSent({ navigations });
    for (;;) {
      if (superseded()) return finish({ ok: false, reason: 'superseded', navigations });
      if (window.__nyozePrintError) return finish({ ok: false, reason: 'host-error', navigations });
      const targets = targetsOf(nav.id);
      // 同じ id の要素が 2 ページ以上にあることがある（章の包みが前のページの終わりで始まる場合）。どれかが見えれば着いた。
      if (targets.some((element) => isShown(element.closest('[data-vivliostyle-page-container]')))) {
        return finish({ ok: true, landing: 'target', navigations });
      }
      if (navDone && targets.length > 0) {
        // Core が目的の要素の次の見開きを見せた。要素のページの番号で移り直す。
        const page = targets[0].closest('[data-vivliostyle-page-container]');
        if (page) {
          const ref = pageRef(page);
          if (!(await move(() => viewer.navigateToPosition({ spineIndex: ref.spineIndex, pageIndex: ref.pageIndex })))) return notSent({ navigations });
          const correctionDeadline = performance.now() + ${CORRECTION_WAIT_MS};
          while (!isShown(page) && performance.now() < correctionDeadline && !superseded()) await sleep(${PAGE_POLL_MS});
          return finish({ ok: true, landing: isShown(page) ? 'corrected' : 'off-target', navigations });
        }
      }
      // 組みの途中で見えないまま時間がたったら、移動を出し直す。
      if (viewer.readyState !== 'complete' && performance.now() - lastNavigation > ${RENAVIGATE_MS}) {
        navDone = false;
        if (!(await move(() => viewer.navigateToInternalUrl(url)))) return notSent({ navigations });
        navigations += 1;
        lastNavigation = performance.now();
      }
      if (performance.now() > deadline) return finish({ ok: false, reason: 'timeout', navigations });
      await sleep(${PAGE_POLL_MS});
    }
  } catch (error) {
    return finish({ ok: false, reason: 'exception' });
  }
})(${embed(options)})`;
}

/**
 * PV-1d 追記 11: 走っている移動の式を止める印だけを置く式（Core へ命令を出さない。順番待ちの外で走らせてよい）。今までは、新しい
 * 移動の式が走り始めたときに印が変わり、前の式が止まった。順番待ちでは、新しい式は前の式が返るまで走らないので、印だけを先に置く。
 */
export function buildPreviewNavSupersedeScript(token: number): string {
  return `((token) => { window.__nyozePreviewNavToken = token; return true; })(${embed(token)})`;
}

/** 表示の設定を当てる式。当てた拡大率（画面に合わせたときは計算した値）を `fitZoom` で返す。 */
export function buildPreviewViewOptionsScript(viewOptions: PreviewViewOptions): string {
  return `(async (o) => {${HELPERS}
  const viewer = window.coreViewer;
  if (!viewer) return { ok: false, status: status() };
  // PV-1d 追記 11: Core が設定を受けるのを待つのは CORE_COMMAND_WAIT_MS まで（順番待ちを止め続けない）。
  const commandDeadline = performance.now() + ${CORE_COMMAND_WAIT_MS};
  const giveUp = () => !!window.__nyozePrintError || performance.now() > commandDeadline;
  const zoom = await applyView(o, giveUp);
  await ensureZoomRendered(o, zoom, giveUp);
  // Core は設定の後に描き直す。表示中のページが 2 回続けて同じになるまで待つ（1 ページなら 1 つ。上限 VIEW_SETTLE_MS）。
  const deadline = performance.now() + ${VIEW_SETTLE_MS};
  let previous = '';
  for (;;) {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(true)));
    const shown = shownPages();
    const now = JSON.stringify(shown.map(pageRef));
    const settled = now === previous && shown.length > 0 && (o.pageViewMode !== 'singlePage' || shown.length === 1);
    if (settled || performance.now() > deadline) break;
    previous = now;
    await sleep(${PAGE_POLL_MS});
  }
  decorateSpread();
  return { ok: true, fitZoom: zoom, status: status() };
})(${embed(viewOptions)})`;
}

/**
 * PV-1b: 見ていた位置を読む式（読むだけ）。表示中の最初のページの番号（1 から）・そのページの本文の先頭の字・そのページ
 * 以前で最後に出てくる目次の項目の id（無ければ `null`）と、その項目のページからのページの差。
 */
export function buildPreviewAnchorScript(tocIds: readonly string[]): string {
  return `((ids) => {${HELPERS}
  const pages = pageContainers();
  const shown = shownPages();
  if (shown.length === 0) return null;
  const index = Math.min(...shown.map((page) => pages.indexOf(page)));
  if (index < 0) return null;
  let id = null;
  let idPage = -1;
  for (const candidate of ids) {
    for (const element of elementsById(candidate)) {
      const page = pages.indexOf(element.closest('[data-vivliostyle-page-container]'));
      if (page >= 0 && page <= index && page >= idPage) { id = candidate; idPage = page; }
    }
  }
  return { page: index + 1, id, offset: id === null ? index : index - idPage, headText: pageBodyText(pages[index]).slice(0, ${ANCHOR_TEXT_LENGTH}) };
})(${embed(tocIds)})`;
}

/** 見ていた位置の先頭の字の数（同じ字の並びが別のページにある見込みが小さく、ページの切れ目で途切れにくい長さ）。 */
export const ANCHOR_TEXT_LENGTH = 12;

/**
 * PV-1d: 並べる形の見ていた位置を読む式（読むだけ）。表示中のページのうち、文書の番号・文書の中のページの番号がいちばん前の
 * ページ（DOM の並びに頼らない）について、その文書の番号・文書の中のページの番号（1 から）・そのページ以前で最後に出てくる、
 * その文書の目次の項目の id（`idsBySpine[文書の番号]` の中から。同じ id のほかの文書の要素は見ない）とページの差・先頭の字。
 */
export function buildPreviewSpineAnchorScript(idsBySpine: readonly (readonly string[])[]): string {
  return `((ids) => {${HELPERS}
  const shown = shownPages().map((page) => ({ page, ref: pageRef(page) }))
    .filter((entry) => Number.isInteger(entry.ref.spineIndex) && Number.isInteger(entry.ref.pageIndex));
  if (shown.length === 0) return null;
  shown.sort((a, b) => a.ref.spineIndex - b.ref.spineIndex || a.ref.pageIndex - b.ref.pageIndex);
  const first = shown[0];
  const spine = first.ref.spineIndex;
  const index = first.ref.pageIndex;
  let id = null;
  let idPage = -1;
  for (const candidate of (Array.isArray(ids[spine]) ? ids[spine] : [])) {
    for (const element of elementsByIdIn(candidate, spine)) {
      const container = element.closest('[data-vivliostyle-page-container]');
      if (!container) continue;
      const page = pageRef(container).pageIndex;
      if (page >= 0 && page <= index && page >= idPage) { id = candidate; idPage = page; }
    }
  }
  return { spine, page: index + 1, id, offset: id === null ? index : index - idPage, headText: pageBodyText(first.page).slice(0, ${ANCHOR_TEXT_LENGTH}) };
})(${embed(idsBySpine)})`;
}

/** PV-1d: 並べる形の見ていた位置（`buildPreviewSpineAnchorScript` の返事）。`page` はその文書の中のページの番号（1 から）。 */
export type PreviewSpineAnchor = PreviewAnchor & { spine: number };

/** PV-1d: 並べる形の見ていた位置の返事を検査する。形が違えば `null`。 */
export function readPreviewSpineAnchor(value: unknown): PreviewSpineAnchor | null {
  if (!isRecord(value) || !isCount(value.spine) || value.spine > MAX_SPINES) return null;
  const anchor = readPreviewAnchor({ page: value.page, id: value.id, offset: value.offset, headText: value.headText });
  return anchor ? { ...anchor, spine: value.spine } : null;
}

/**
 * PV-1d: 目次の項目のページを読む式（読むだけ）。文書ごとに、目次の項目の id が、その文書の組んだページのどれにあるか
 * （文書の中のページの番号。0 から。いちばん前のページ）を返す。文書の中のページは前から順に組まれるので、見つかった項目の
 * ページは決まった値。見つからない（まだ組んでいない）項目は返さない。Core の状態（文書ごとの組み終えたか・ページ数）も返す。
 */
export function buildPreviewOutlineScript(requests: readonly { spine: number; ids: readonly string[] }[]): string {
  return `((requests) => {${HELPERS}
  const found = [];
  for (const request of requests) {
    const wanted = new Set(request.ids);
    const pages = new Map();
    for (const container of spineContainers(request.spine)) {
      const page = pageRef(container).pageIndex;
      if (!Number.isInteger(page) || page < 0) continue;
      for (const element of container.querySelectorAll('[id]')) {
        const id = originalId(element);
        if (id === null || !wanted.has(id)) continue;
        const known = pages.get(id);
        if (known === undefined || page < known) pages.set(id, page);
      }
    }
    found.push({ spine: request.spine, pages: Array.from(pages.entries()) });
  }
  return { spines: spineInfo(), found };
})(${embed(requests)})`;
}

/** PV-1d: 目次の項目のページ（`buildPreviewOutlineScript` の返事）。 */
export type PreviewOutlineReply = {
  spines: PreviewSpineInfo[] | null;
  found: { spine: number; pages: Map<string, number> }[];
};

/** PV-1d: 目次の項目のページの返事を検査する。形が違えば `null`。 */
export function readPreviewOutline(value: unknown): PreviewOutlineReply | null {
  if (!isRecord(value) || !Array.isArray(value.found) || value.found.length > MAX_SPINES) return null;
  const found: PreviewOutlineReply["found"] = [];
  for (const item of value.found) {
    if (!isRecord(item) || !isCount(item.spine) || item.spine > MAX_SPINES || !Array.isArray(item.pages) || item.pages.length > MAX_OUTLINE_IDS) return null;
    const pages = new Map<string, number>();
    for (const pair of item.pages) {
      if (!Array.isArray(pair) || pair.length !== 2) return null;
      const [id, page] = pair as unknown[];
      if (typeof id !== "string" || id.length === 0 || id.length > MAX_ANCHOR_ID_LENGTH || !isCount(page)) return null;
      pages.set(id, page);
    }
    found.push({ spine: item.spine, pages });
  }
  return { spines: readPreviewSpines(value.spines), found };
}

/** 見ていた位置（`buildPreviewAnchorScript` の返事）。 */
export type PreviewAnchor = { page: number; id: string | null; offset: number; headText: string };

const MAX_ANCHOR_ID_LENGTH = 1024;

/** 見ていた位置の返事を検査する。形が違えば `null`。 */
export function readPreviewAnchor(value: unknown): PreviewAnchor | null {
  if (!isRecord(value)) return null;
  const { page, id, offset, headText } = value;
  if (!isCount(page) || page < 1 || !isCount(offset)) return null;
  if (id !== null && (typeof id !== "string" || id.length === 0 || id.length > MAX_ANCHOR_ID_LENGTH)) return null;
  if (typeof headText !== "string") return null;
  return { page, id, offset, headText: headText.slice(0, ANCHOR_TEXT_LENGTH) };
}

/**
 * PV-1c: 押した位置（中身の view の座標。CSS px）にあるものを返す式（読むだけ。文書・Core の状態を書き換えない）。
 * 表示中のページの入れ物の矩形を見て、その中なら、余白の箱（`data-vivliostyle-page-margin-box`。大きさのあるもの）→ 版面
 * （`data-vivliostyle-page-area` の子の要素。版面の要素そのものは余白を透明な枠で持ち、ページと同じ大きさ）→ 紙面（どちらでも
 * ない）の順で決める。ページの左右（`data-vivliostyle-page-side`）も返す。
 * ページの外なら `outside`。引数は JSON で埋め込む。
 */
export function buildPreviewHitScript(point: { x: number; y: number }): string {
  return `((p) => {${HELPERS}
  const inside = (rect) => rect.width > 0 && rect.height > 0 && p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom;
  for (const page of shownPages()) {
    if (!inside(page.getBoundingClientRect())) continue;
    const sideValue = page.getAttribute('data-vivliostyle-page-side');
    const side = sideValue === 'left' || sideValue === 'right' ? sideValue : null;
    for (const box of page.querySelectorAll('[data-vivliostyle-page-margin-box]')) {
      if (inside(box.getBoundingClientRect())) return { kind: 'page', side, area: 'margin-box', box: String(box.getAttribute('data-vivliostyle-page-margin-box') || '') };
    }
    // 版面の要素は余白を透明な枠で持つ（大きさはページと同じ）。本文は、その子の要素（組んだ字の入れ物）の中。
    for (const area of page.querySelectorAll('[data-vivliostyle-page-area]')) {
      for (const child of area.children) {
        if (inside(child.getBoundingClientRect())) return { kind: 'page', side, area: 'page-area' };
      }
    }
    return { kind: 'page', side, area: 'paper' };
  }
  return { kind: 'outside' };
})(${embed(point)})`;
}

/** PV-1c: CSS の余白の箱の名前（Vivliostyle の `data-vivliostyle-page-margin-box` の値。これ以外は名前として受けない）。 */
export const PREVIEW_MARGIN_BOX_NAMES = [
  "top-left-corner", "top-left", "top-center", "top-right", "top-right-corner",
  "right-top", "right-middle", "right-bottom",
  "bottom-right-corner", "bottom-right", "bottom-center", "bottom-left", "bottom-left-corner",
  "left-bottom", "left-middle", "left-top",
] as const;

/** PV-1c: 押した位置にあるもの（`buildPreviewHitScript` の返事）。 */
export type PreviewHit =
  | { kind: "outside" }
  | { kind: "page"; side: "left" | "right" | null; area: "margin-box"; box: (typeof PREVIEW_MARGIN_BOX_NAMES)[number] }
  | { kind: "page"; side: "left" | "right" | null; area: "page-area" | "paper" };

/** PV-1c: 押した位置の返事を検査する。形が違えば `null`。知らない箱の名前は紙面として扱う。 */
export function readPreviewHit(value: unknown): PreviewHit | null {
  if (!isRecord(value)) return null;
  if (value.kind === "outside") return { kind: "outside" };
  if (value.kind !== "page") return null;
  const side = value.side === "left" || value.side === "right" ? value.side : value.side === null ? null : undefined;
  if (side === undefined) return null;
  if (value.area === "page-area" || value.area === "paper") return { kind: "page", side, area: value.area };
  if (value.area !== "margin-box") return null;
  const box = (PREVIEW_MARGIN_BOX_NAMES as readonly unknown[]).includes(value.box) ? value.box as (typeof PREVIEW_MARGIN_BOX_NAMES)[number] : null;
  return box ? { kind: "page", side, area: "margin-box", box } : { kind: "page", side, area: "paper" };
}

/** 画面に合わせたときの拡大率を読む式（読むだけ）。 */
export function buildPreviewFitZoomScript(pageViewMode: PreviewViewOptions["pageViewMode"]): string {
  return `((mode) => {${HELPERS}
  try {
    return window.coreViewer ? fitZoom(mode) : null;
  } catch (error) {
    return null;
  }
})(${embed(pageViewMode)})`;
}

// ─── 返事の検査 ──────────────────────────────────────────────────────────────────────

export type PreviewPageRef = { spineIndex: number; pageIndex: number };

/** PV-1d: 文書ごとの、組み終えたか・組んだページの数（Core の状態）。 */
export type PreviewSpineInfo = { complete: boolean; pages: number };

export type PreviewStatus = {
  readyState: "none" | "loading" | "interactive" | "complete";
  pages: number;
  fraction: number;
  error: string | null;
  shown: PreviewPageRef[];
  /** PV-1d: 文書ごとの、組み終えたか・組んだページの数（読めなければ `null`）。 */
  spines: PreviewSpineInfo[] | null;
  /**
   * PV-1d 追記 1: ホストの page counter の補いの状態（開始ページがあるときだけ。`installed` でなければ、番号を正確と出さない）。
   * 単体の文書・補いを入れない形では `null`。
   */
  continuity: "pending" | "installed" | "unavailable" | null;
};

/** PV-1d: 並べる文書の数の上限（返事の検査）。 */
const MAX_SPINES = 10_000;
/** PV-1d: 1 つの文書の目次の項目の数の上限（返事の検査）。 */
const MAX_OUTLINE_IDS = 100_000;

/** PV-1d: 文書ごとの状態を検査する。形が違えば `null`（状態のほかの値は使える）。 */
function readPreviewSpines(value: unknown): PreviewSpineInfo[] | null {
  if (!Array.isArray(value) || value.length > MAX_SPINES) return null;
  const spines: PreviewSpineInfo[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.complete !== "boolean" || !isCount(item.pages)) return null;
    spines.push({ complete: item.complete, pages: item.pages });
  }
  return spines;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

const MAX_SHOWN_PAGES = 4;
const MAX_ERROR_LENGTH = 500;

/** 状態の返事を検査する。形が違えば `null`。 */
export function readPreviewStatus(value: unknown): PreviewStatus | null {
  if (!isRecord(value)) return null;
  const { readyState, pages, fraction, error, shown } = value;
  if (readyState !== "none" && readyState !== "loading" && readyState !== "interactive" && readyState !== "complete") return null;
  if (!isCount(pages) || !Array.isArray(shown) || shown.length > MAX_SHOWN_PAGES) return null;
  const refs: PreviewPageRef[] = [];
  for (const item of shown) {
    if (!isRecord(item) || !isCount(item.spineIndex) || !isCount(item.pageIndex)) return null;
    refs.push({ spineIndex: item.spineIndex, pageIndex: item.pageIndex });
  }
  return {
    readyState,
    pages,
    fraction: typeof fraction === "number" && Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0,
    error: typeof error === "string" ? error.slice(0, MAX_ERROR_LENGTH) : null,
    shown: refs,
    spines: readPreviewSpines(value.spines),
    continuity: value.continuity === "pending" || value.continuity === "installed" || value.continuity === "unavailable" ? value.continuity : null,
  };
}

export type PreviewScriptReply =
  | { ok: true; landing: string | null; painted: boolean | null; fitZoom: number | null; status: PreviewStatus | null }
  | { ok: false; reason: string; status: PreviewStatus | null };

/** 待つ式・移動の式・表示の設定の式の返事を検査する。 */
export function readPreviewScriptReply(value: unknown): PreviewScriptReply {
  if (!isRecord(value)) return { ok: false, reason: "invalid-reply", status: null };
  const status = readPreviewStatus(value.status);
  if (value.ok !== true) {
    return { ok: false, reason: typeof value.reason === "string" ? value.reason.slice(0, 64) : "invalid-reply", status };
  }
  return {
    ok: true,
    landing: typeof value.landing === "string" ? value.landing.slice(0, 32) : null,
    painted: typeof value.painted === "boolean" ? value.painted : null,
    fitZoom: typeof value.fitZoom === "number" && Number.isFinite(value.fitZoom) && value.fitZoom > 0 ? value.fitZoom : null,
    status,
  };
}
