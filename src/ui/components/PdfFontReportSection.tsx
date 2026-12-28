import type { createUiTextGetter } from '../i18n/uiText'
import type { PdfFontReportDisplay } from '../utils/mapPdfExportResultToDisplay'

type TextGetter = ReturnType<typeof createUiTextGetter>

function fill(template: string, values: Record<string, string | number>): string {
  let text = template
  for (const [key, value] of Object.entries(values)) text = text.split('{' + key + '}').join(String(value))
  return text
}

/**
 * PUBLICATION-EXPORT-S5b: 結果の詳細の「書体の検査（情報）」の節（警告にしない。毎回の警告として出さない）。
 *
 * - Type3 のフォントの数、コピー・検索の文字を直した字の数（TOUNICODE1）、直した後もコピー・検索で別の文字になる字
 *   （数と例。原稿の字は字形の比べで分かったものだけ）、PDF の中の書体の一覧（指定の並びに無い
 *   書体・名前を判別できない書体に印）、使えない名前のため使わなかった書体。
 * - **登録した書体がこの PC に無いと判定したとき**（印刷用の窓の中で文字の幅を測る。S5b 追記 2）は、「登録した書体
 *   （名前）は、この PC に見つかりませんでした。代わりの書体で書き出しました。」と 1 文で見せる。判定できなかったときは
 *   何も言わない。登録した書体と同じと判定した PDF の中の書体には、「別の書体」の印を付けない。
 * - 一覧の種類（「Type3 ×10」など）は、警告の色で出さない（情報）。
 * - 検査できなかったときは、その旨だけ。
 */
export function PdfFontReportSection({ report, t }: { report: PdfFontReportDisplay; t: TextGetter }) {
  return (
    <div className='book-export-result-details-section pdf-font-report-section' data-testid='pdf-font-report'>
      <h3 className='book-export-result-details-section-title'>{t('export.pdfFontSectionTitle')}</h3>
      <p className='book-export-result-details-summary'>{t('export.pdfFontSectionNote')}</p>
      {report.kind === 'unavailable' ? (
        <p className='book-export-result-details-summary' data-testid='pdf-font-report-unavailable'>
          {t('export.pdfFontUnavailable')}
        </p>
      ) : (
        <>
          {report.absentCustomFontNames.map((name) => (
            <p key={name} className='book-export-result-details-summary' data-testid='pdf-font-report-absent'>
              {fill(t('export.pdfFontAbsentCustom'), { name })}
            </p>
          ))}
          <ul className='book-export-result-details-list'>
            <li className='book-export-result-details-item' data-testid='pdf-font-report-type3'>
              <span className='book-export-result-details-item-detail'>
                {fill(t('export.pdfFontType3'), { count: report.type3FontCount })}
              </span>
            </li>
            {report.copyFixedCount !== null && (
              <li className='book-export-result-details-item' data-testid='pdf-font-report-copy-fixed'>
                <span className='book-export-result-details-item-detail'>
                  {fill(t('export.pdfFontCopyFixed'), { count: report.copyFixedCount })}
                </span>
              </li>
            )}
            <li className='book-export-result-details-item' data-testid='pdf-font-report-suspicious'>
              <span className='book-export-result-details-item-detail'>
                {report.suspiciousCount > 0
                  ? fill(t('export.pdfFontSuspicious'), {
                    count: report.suspiciousCount,
                    examples: report.suspiciousExamples.join('、'),
                  })
                  : t('export.pdfFontSuspiciousNone')}
              </span>
            </li>
          </ul>
          <h4 className='book-export-result-details-section-title'>{t('export.pdfFontListTitle')}</h4>
          <ul className='book-export-result-details-list' data-testid='pdf-font-report-fonts'>
            {report.fonts.map((font, index) => (
              <li key={index} className='book-export-result-details-item' data-font-match={font.match}>
                <span className='book-export-result-details-item-title'>{font.family ?? font.name ?? '?'}</span>
                <span className='book-export-result-details-item-kind'>
                  {font.subtype}{font.count > 1 ? ' ×' + font.count : ''}
                </span>
                {font.family && font.name && <span className='book-export-result-details-item-path'>{font.name}</span>}
                {font.match !== 'expected' && (
                  <span className='book-export-result-details-item-detail'>
                    {t(font.match === 'different' ? 'export.pdfFontMatchDifferent' : 'export.pdfFontMatchUnknown')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {report.unusedFontNames.length > 0 && (
        <p className='book-export-result-details-summary' data-testid='pdf-font-report-unused'>
          {fill(t('export.pdfFontUnused'), { names: report.unusedFontNames.join('、') })}
        </p>
      )}
    </div>
  )
}
