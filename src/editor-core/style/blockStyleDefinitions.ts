import { isValidStyleId } from '../io/customBlockDirective'

export const BLOCK_STYLE_FILE_VERSION = 1

export type BlockStyleColor =
  | { token: 'text' | 'secondary' | 'muted' | 'heading' }  // 出力先ごとに決まる色
  | { hex: string }                                         // #rrggbb

export type BlockStyleProps = {
  fontSizeEm?: number                        // 0.5〜3（本文比）
  fontWeight?: 'normal' | 'bold' | number    // 数は 100〜900 の 100 刻み
  fontFamily?: 'inherit' | 'mincho' | 'gothic'
  color?: BlockStyleColor
  lineHeight?: number                        // 1〜3（単位なし）
  letterSpacingEm?: number                   // -0.05〜0.5
  textAlign?: 'start' | 'center' | 'end'
  textIndentEm?: number                      // 0〜4
  marginBlockStartEm?: number                // 0〜4
  marginBlockEndEm?: number                  // 0〜4
  paddingBlockEm?: number                    // 0〜4（前後とも）
  paddingInlineStartEm?: number              // 0〜10
  paddingInlineEndEm?: number                // 0〜10
}

export type BlockStyleDefinition = {
  /** :::style-<id> の id。customBlockDirective.ts の STYLE_ID_REGEX（:93）と同じ規則。 */
  id: string
  label?: { ja?: string; en?: string }
  props: BlockStyleProps
}

export type BlockStyleFile = {
  version: typeof BLOCK_STYLE_FILE_VERSION
  styles: BlockStyleDefinition[]
}

export const BUILTIN_BLOCK_STYLE_DEFINITIONS: readonly BlockStyleDefinition[] = [
  { id: 'letter',  props: { paddingBlockEm: 0.3, paddingInlineStartEm: 0.6, paddingInlineEndEm: 0.6,
                            color: { token: 'secondary' }, lineHeight: 1.9 } },
  { id: 'muted',   props: { color: { token: 'muted' }, fontSizeEm: 0.92 } },
  { id: 'heading', props: { color: { token: 'heading' }, fontSizeEm: 1.15, fontWeight: 600,
                            letterSpacingEm: 0.05 } },
]

export type BlockStyleWarning = {
  path: string
  reason: 'not-plain-object' | 'forbidden-key' | 'accessor-property' | 'unknown-key' |
    'invalid-value' | 'invalid-version' | 'invalid-id' | 'duplicate-id' | 'too-many-styles'
}

const NUMBER_RANGES: Partial<Record<keyof BlockStyleProps, readonly [number, number]>> = {
  fontSizeEm: [0.5, 3], lineHeight: [1, 3], letterSpacingEm: [-0.05, 0.5],
  textIndentEm: [0, 4], marginBlockStartEm: [0, 4], marginBlockEndEm: [0, 4],
  paddingBlockEm: [0, 4], paddingInlineStartEm: [0, 10], paddingInlineEndEm: [0, 10],
}
const ENUM_VALUES: Record<string, readonly string[]> = {
  fontFamily: ['inherit', 'mincho', 'gothic'],
  textAlign: ['start', 'center', 'end'],
}

/** data descriptor だけをコピーする。拒否した object の getter は呼ばない。 */
function readRecord(raw: unknown, path: string, warnings: BlockStyleWarning[]): Record<string, unknown> | null {
  if (typeof raw !== 'object' || raw === null ||
      (Object.getPrototypeOf(raw) !== Object.prototype && Object.getPrototypeOf(raw) !== null)) {
    warnings.push({ path, reason: 'not-plain-object' })
    return null
  }
  const descriptors = Object.getOwnPropertyDescriptors(raw)
  for (const key of Reflect.ownKeys(descriptors)) {
    if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key)) {
      warnings.push({ path, reason: 'forbidden-key' })
      return null
    }
    if (!('value' in descriptors[key])) {
      warnings.push({ path: path + '.' + key, reason: 'accessor-property' })
      return null
    }
  }
  return Object.fromEntries(Object.entries(descriptors).map(([key, descriptor]) => [key, descriptor.value]))
}

function checkKeys(record: Record<string, unknown>, keys: readonly string[], path: string, warnings: BlockStyleWarning[]): void {
  for (const key of Object.keys(record)) {
    if (!keys.includes(key)) warnings.push({ path: path + '.' + key, reason: 'unknown-key' })
  }
}

function normalizeColor(raw: unknown, path: string, warnings: BlockStyleWarning[]): BlockStyleColor | undefined {
  const record = readRecord(raw, path, warnings)
  if (!record) return undefined
  checkKeys(record, ['token', 'hex'], path, warnings)
  if (Object.prototype.hasOwnProperty.call(record, 'token') && !Object.prototype.hasOwnProperty.call(record, 'hex') &&
      ['text', 'secondary', 'muted', 'heading'].includes(record.token as string)) {
    return { token: record.token as 'text' | 'secondary' | 'muted' | 'heading' }
  }
  if (Object.prototype.hasOwnProperty.call(record, 'hex') && !Object.prototype.hasOwnProperty.call(record, 'token') &&
      typeof record.hex === 'string' && /^#[0-9a-f]{6}$/i.test(record.hex)) {
    return { hex: record.hex.toLowerCase() }
  }
  warnings.push({ path, reason: 'invalid-value' })
  return undefined
}

function normalizeProps(raw: unknown, path: string, warnings: BlockStyleWarning[]): BlockStyleProps {
  const record = readRecord(raw, path, warnings)
  if (!record) return {}
  const props: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(record)) {
    const range = Object.prototype.hasOwnProperty.call(NUMBER_RANGES, key)
      ? NUMBER_RANGES[key as keyof BlockStyleProps] : undefined
    if (key === 'color') {
      const color = normalizeColor(value, path + '.color', warnings)
      if (color) props.color = color
      continue
    }
    let valid = false
    if (range) valid = typeof value === 'number' && Number.isFinite(value) && value >= range[0] && value <= range[1]
    else if (key === 'fontWeight') valid = value === 'normal' || value === 'bold' ||
      (typeof value === 'number' && value >= 100 && value <= 900 && value % 100 === 0)
    else if (Object.prototype.hasOwnProperty.call(ENUM_VALUES, key)) valid = ENUM_VALUES[key].includes(value as string)
    else {
      warnings.push({ path: path + '.' + key, reason: 'unknown-key' })
      continue
    }
    if (valid) props[key] = value
    else warnings.push({ path: path + '.' + key, reason: 'invalid-value' })
  }
  return props as BlockStyleProps
}

export function normalizeBlockStyleFile(raw: unknown): { file: BlockStyleFile; warnings: BlockStyleWarning[] } {
  const warnings: BlockStyleWarning[] = []
  const file: BlockStyleFile = { version: BLOCK_STYLE_FILE_VERSION, styles: [] }
  const root = readRecord(raw, '$', warnings)
  if (!root) return { file, warnings }
  checkKeys(root, ['version', 'styles'], '$', warnings)
  if (root.version !== BLOCK_STYLE_FILE_VERSION) {
    warnings.push({ path: '$.version', reason: 'invalid-version' })
    return { file, warnings }
  }
  if (!Array.isArray(root.styles) || Object.getPrototypeOf(root.styles) !== Array.prototype) {
    warnings.push({ path: '$.styles', reason: 'invalid-value' })
    return { file, warnings }
  }
  const descriptors = Object.getOwnPropertyDescriptors(root.styles)
  for (const key of Reflect.ownKeys(descriptors)) {
    if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key)) {
      warnings.push({ path: '$.styles', reason: 'forbidden-key' })
      return { file, warnings }
    }
    if (!('value' in descriptors[key])) {
      warnings.push({ path: '$.styles.' + key, reason: 'accessor-property' })
      return { file, warnings }
    }
    if (key !== 'length' && !/^(0|[1-9][0-9]*)$/.test(key)) {
      warnings.push({ path: '$.styles.' + key, reason: 'unknown-key' })
    }
  }
  const seen = new Set<string>()
  for (let index = 0; index < root.styles.length; index += 1) {
    const path = '$.styles[' + index + ']'
    if (index >= 64) {
      warnings.push({ path, reason: 'too-many-styles' })
      continue
    }
    const definition = readRecord(descriptors[String(index)]?.value, path, warnings)
    if (!definition) continue
    checkKeys(definition, ['id', 'label', 'props'], path, warnings)
    if (typeof definition.id !== 'string' || !isValidStyleId(definition.id)) {
      warnings.push({ path: path + '.id', reason: 'invalid-id' })
      continue
    }
    if (seen.has(definition.id)) {
      warnings.push({ path: path + '.id', reason: 'duplicate-id' })
      continue
    }
    seen.add(definition.id)
    const normalized: BlockStyleDefinition = {
      id: definition.id,
      props: normalizeProps(definition.props, path + '.props', warnings),
    }
    if (Object.prototype.hasOwnProperty.call(definition, 'label')) {
      const label = readRecord(definition.label, path + '.label', warnings)
      if (label) {
        checkKeys(label, ['ja', 'en'], path + '.label', warnings)
        normalized.label = {}
        for (const language of ['ja', 'en'] as const) {
          if (!Object.prototype.hasOwnProperty.call(label, language)) continue
          if (typeof label[language] === 'string') normalized.label[language] = label[language]
          else warnings.push({ path: path + '.label.' + language, reason: 'invalid-value' })
        }
      }
    }
    file.styles.push(normalized)
  }
  return { file, warnings }
}

/** 組み込みの順を保ち、app、project の新しい id を入力順に加える。上書きしても位置は保つ。 */
export function resolveBlockStyles({ project, app }: { project?: BlockStyleFile; app?: BlockStyleFile }): readonly BlockStyleDefinition[] {
  const definitions = new Map<string, BlockStyleDefinition>()
  for (const definition of [...BUILTIN_BLOCK_STYLE_DEFINITIONS, ...(app?.styles ?? []), ...(project?.styles ?? [])]) {
    definitions.set(definition.id, {
      ...definition,
      ...(definition.label ? { label: { ...definition.label } } : {}),
      props: { ...definition.props, ...(definition.props.color ? { color: { ...definition.props.color } } : {}) },
    })
  }
  return [...definitions.values()]
}
