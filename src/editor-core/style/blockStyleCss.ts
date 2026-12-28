import { INDENT_STEP_EM } from '../io/customBlockDirective'
import type { BlockStyleDefinition, BlockStyleColor } from './blockStyleDefinitions'

export type BlockStyleCssTarget = 'screen' | 'paged' | 'reflow'
type ColorToken = Extract<BlockStyleColor, { token: string }>['token']
export type BlockStyleCssSelectors = {
  style: (id: string) => string
  indent: string
  align: (name: 'center' | 'end') => string
  indentLevelVar: string
  screenColor: (token: ColorToken) => string
  fontFamily: (family: 'mincho' | 'gothic', target: 'screen' | 'paged') => string
  blockMarginEm?: number
  block?: string
  /** コメントは呼び出し側が所有する。改行を含む完成済みの CSS コメント。 */
  indentComment?: string
  stylesComment?: string
}

const PAGED_COLORS: Record<ColorToken, string> = {
  text: '#000', secondary: '#333', muted: '#555', heading: '#000',
}

const REFLOW_OPACITY: Partial<Record<ColorToken, number>> = { secondary: 0.85, muted: 0.7 }

/** EPUB の本文・見出し・スタイルで共用する書体の並び。 */
export function epubGenericFontFamily(kind: 'mincho' | 'gothic' | 'custom' | 'same-as-body'): string | undefined {
  if (kind === 'mincho') return 'serif-ja, serif'
  if (kind === 'gothic') return 'sans-serif-ja, sans-serif'
  return undefined
}

export function buildBlockDecorationCss(
  definitions: readonly BlockStyleDefinition[],
  target: BlockStyleCssTarget,
  selectors: BlockStyleCssSelectors,
): string {
  const rules: string[] = []
  if (target === 'screen' && selectors.blockMarginEm !== undefined && selectors.block) {
    rules.push(selectors.block + ' { margin-block: ' + selectors.blockMarginEm + 'em; }')
  }
  for (const alignment of ['center', 'end'] as const) {
    rules.push(selectors.align(alignment) + ' { text-align: ' + alignment + '; }')
  }
  if (selectors.indentComment) rules.push(selectors.indentComment)
  rules.push(selectors.indent + ' {',
    '  padding-inline-start: calc(' + INDENT_STEP_EM + 'em * var(' + selectors.indentLevelVar + ', 1));', '}')
  if (selectors.stylesComment) rules.push(selectors.stylesComment)
  for (const { id, props } of definitions) {
    const declarations: string[] = []
    const add = (property: string, value: string | number | undefined, unit = ''): void => {
      if (value !== undefined) declarations.push('  ' + property + ': ' + value + unit + ';')
    }
    add('padding-block', props.paddingBlockEm, 'em')
    if (props.paddingInlineStartEm !== undefined && props.paddingInlineStartEm === props.paddingInlineEndEm) {
      add('padding-inline', props.paddingInlineStartEm, 'em')
    } else {
      add('padding-inline-start', props.paddingInlineStartEm, 'em')
      add('padding-inline-end', props.paddingInlineEndEm, 'em')
    }
    if (props.color) {
      if ('hex' in props.color) add('color', props.color.hex)
      else if (target === 'screen') add('color', selectors.screenColor(props.color.token))
      else if (target === 'paged') add('color', PAGED_COLORS[props.color.token])
      else add('opacity', REFLOW_OPACITY[props.color.token])
    }
    add('font-size', props.fontSizeEm, 'em')
    add('font-weight', props.fontWeight)
    if (props.fontFamily) {
      let family: string | undefined = props.fontFamily
      if (props.fontFamily !== 'inherit') family = target === 'reflow'
        ? epubGenericFontFamily(props.fontFamily)
        : selectors.fontFamily(props.fontFamily, target)
      add('font-family', family)
    }
    add('line-height', props.lineHeight)
    add('letter-spacing', props.letterSpacingEm, 'em')
    add('text-align', props.textAlign)
    add('text-indent', props.textIndentEm, 'em')
    add('margin-block-start', props.marginBlockStartEm, 'em')
    add('margin-block-end', props.marginBlockEndEm, 'em')
    if (declarations.length) rules.push(selectors.style(id) + ' {', ...declarations, '}')
  }
  return rules.join('\n')
}
