import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react'
import {
  IconChevronDown,
  IconChevronUp,
  IconLetterCase,
  IconReplace,
  IconReplaceFilled,
  IconSearch,
  IconX,
} from '@tabler/icons-react'
import { canPressReplace } from '../utils/searchReplaceAction'
import { fillUiText } from '../i18n/currentUiText'
import { useCurrentUiText } from '../i18n/useCurrentUiText'

type SearchBarProps = {
  open: boolean
  replaceOpen: boolean
  /** Read-only internal docs: hide replace affordances (search navigation stays enabled). */
  replaceDisabled?: boolean
  /** 段落プレーン編集・Source Mode の間に置換できない理由（無ければ置換できる）。検索と移動は止めない。 */
  replaceBlockedReason?: string | null
  /** 検索欄が、最後に検索した文字と違う（置換は、先に検索し直す）。 */
  queryDirty?: boolean
  query: string
  replacement: string
  caseSensitive: boolean
  matchCount: number
  currentIndex: number
  searchInputRef: RefObject<HTMLInputElement>
  onQueryChange: (query: string) => void
  onReplacementChange: (replacement: string) => void
  onToggleCaseSensitive: () => void
  onToggleReplace: () => void
  onExecuteSearch: () => void
  onNext: () => void
  onPrev: () => void
  onReplaceOne: () => void
  onReplaceAll: () => void
  onClose: () => void
}

function isImeComposingEnter(event: ReactKeyboardEvent<HTMLInputElement>): boolean {
  if (event.key !== 'Enter') return false
  const native = event.nativeEvent as KeyboardEvent
  return native.isComposing || native.keyCode === 229
}

export function SearchBar({
  open,
  replaceOpen,
  replaceDisabled = false,
  replaceBlockedReason = null,
  queryDirty = false,
  query,
  replacement,
  caseSensitive,
  matchCount,
  currentIndex,
  searchInputRef,
  onQueryChange,
  onReplacementChange,
  onToggleCaseSensitive,
  onToggleReplace,
  onExecuteSearch,
  onNext,
  onPrev,
  onReplaceOne,
  onReplaceAll,
  onClose,
}: SearchBarProps) {
  const t = useCurrentUiText()
  if (!open) return null

  const countLabel =
    matchCount === 0
      ? query
        ? t('search.noResults')
        : ''
      : fillUiText(t('search.count'), { current: currentIndex + 1, total: matchCount })
  const replacePressable = canPressReplace({ query, matchCount, queryDirty, blocked: replaceBlockedReason !== null })

  return (
    <div className='search-bar'>
      <div className='search-bar-row'>
        <button
          className='search-bar-btn search-bar-toggle-replace'
          type='button'
          disabled={replaceDisabled}
          onClick={() => {
            if (replaceDisabled) return
            onToggleReplace()
          }}
          title={
            replaceDisabled
              ? t('search.replaceUnavailable')
              : replaceOpen
                ? t('search.closeReplace')
                : t('search.openReplace')
          }
        >
          {replaceOpen ? (
            <IconChevronUp size={14} />
          ) : (
            <IconChevronDown size={14} />
          )}
        </button>

        <div className='search-bar-input-wrap'>
          <input
            ref={searchInputRef}
            className='search-bar-input'
            type='text'
            value={query}
            placeholder={t('search.placeholder')}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (isImeComposingEnter(e)) {
                return
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                if (e.shiftKey) {
                  onPrev()
                } else {
                  onNext()
                }
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              }
            }}
          />
          <button
            className={`search-bar-btn search-bar-case-btn${caseSensitive ? ' active' : ''}`}
            type='button'
            onClick={onToggleCaseSensitive}
            title={t('search.caseSensitive')}
          >
            <IconLetterCase size={16} />
          </button>
        </div>

        <button
          className='search-bar-btn'
          type='button'
          onClick={onExecuteSearch}
          disabled={!query}
          title={t('search.run')}
        >
          <IconSearch size={16} />
        </button>
        <span className='search-bar-count'>{countLabel}</span>

        <button
          className='search-bar-btn'
          type='button'
          onClick={onPrev}
          disabled={matchCount === 0}
          title={t('search.previous')}
        >
          <IconChevronUp size={16} />
        </button>
        <button
          className='search-bar-btn'
          type='button'
          onClick={onNext}
          disabled={matchCount === 0}
          title={t('search.next')}
        >
          <IconChevronDown size={16} />
        </button>
        <button
          className='search-bar-btn search-bar-close'
          type='button'
          onClick={onClose}
          title={t('search.close')}
        >
          <IconX size={16} />
        </button>
      </div>

      {replaceOpen && !replaceDisabled && (
        <div className='search-bar-row search-bar-replace-row'>
          <div className='search-bar-spacer' />
          <input
            className='search-bar-input search-bar-replace-input'
            type='text'
            value={replacement}
            placeholder={t('search.replacePlaceholder')}
            onChange={(e) => onReplacementChange(e.target.value)}
            onKeyDown={(e) => {
              if (isImeComposingEnter(e)) {
                return
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                onReplaceOne()
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              }
            }}
          />
          <button
            className='search-bar-btn'
            type='button'
            onClick={onReplaceOne}
            disabled={!replacePressable}
            title={replaceBlockedReason ?? t('search.replace')}
          >
            <IconReplace size={16} />
          </button>
          <button
            className='search-bar-btn'
            type='button'
            onClick={onReplaceAll}
            disabled={!replacePressable}
            title={replaceBlockedReason ?? t('search.replaceAll')}
          >
            <IconReplaceFilled size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
