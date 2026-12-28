import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { EditorCoreHandle, SearchState } from '../../editor-core/types'
import { runReplaceAll, runReplaceOne } from '../utils/searchReplaceAction'

type UseSearchUiStateOptions = {
  coreRef: RefObject<EditorCoreHandle | null>
  /** 段落プレーン編集・Source Mode の間は true（置換を断る。検索と移動は今までどおり）。 */
  replaceBlocked: boolean
}

type SearchUiState = {
  /** Whether the search bar is visible */
  open: boolean
  /** Whether the replace section is expanded */
  replaceOpen: boolean
  /** Current search query */
  query: string
  /** Replacement text */
  replacement: string
  /** Case-sensitive toggle */
  caseSensitive: boolean
  /** Search results from the plugin */
  searchState: SearchState
  /** 検索欄の文字・大文字小文字の指定が、最後に検索したものと違う */
  queryDirty: boolean
}

const EMPTY_SEARCH_STATE: SearchState = {
  query: '',
  caseSensitive: false,
  matchCount: 0,
  currentIndex: -1,
}

export function useSearchUiState({ coreRef, replaceBlocked }: UseSearchUiStateOptions) {
  const [open, setOpen] = useState(false)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [searchState, setSearchState] = useState<SearchState>(EMPTY_SEARCH_STATE)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const pendingSearchCloseRestoreCoreRef = useRef<EditorCoreHandle | null>(null)
  // Track the last query/case that was actually submitted to the plugin
  const committedRef = useRef<{ query: string; caseSensitive: boolean }>({
    query: '',
    caseSensitive: false,
  })

  // Subscribe to search state changes from EditorCore.
  // Depend on `open` so that we (re-)subscribe when the search bar opens —
  // at that point `coreRef.current` is guaranteed to be initialized.
  useEffect(() => {
    if (!open) return
    const core = coreRef.current
    if (!core) return
    return core.onSearchStateChange((state) => {
      setSearchState(state)
    })
  }, [coreRef, open])

  const cancelPendingSearchCloseRestore = useCallback(() => {
    const pending = pendingSearchCloseRestoreCoreRef.current
    pending?.cancelSearchCloseFocusRestore()
    pendingSearchCloseRestoreCoreRef.current = null
    const current = coreRef.current
    if (current && current !== pending) current.cancelSearchCloseFocusRestore()
  }, [coreRef])

  const openSearch = useCallback(() => {
    cancelPendingSearchCloseRestore()
    setOpen(true)
    // Select all text in search input when opening
    setTimeout(() => {
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    }, 0)
  }, [cancelPendingSearchCloseRestore])

  const openSearchReplace = useCallback(() => {
    cancelPendingSearchCloseRestore()
    setOpen(true)
    setReplaceOpen(true)
    setTimeout(() => {
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    }, 0)
  }, [cancelPendingSearchCloseRestore])

  const closeSearch = useCallback(() => {
    const core = coreRef.current
    const token = core?.captureSearchCloseFocusRestore()
    pendingSearchCloseRestoreCoreRef.current = core
    setOpen(false)
    setReplaceOpen(false)
    core?.closeSearch()
    setSearchState(EMPTY_SEARCH_STATE)
    committedRef.current = { query: '', caseSensitive: false }
    // 既存 BETA-A11Y1 の unmount 後 macrotask 1 回だけ。新しい delay は足さない。
    // 後刻の coreRef.current ではなく capture 元 Core へ適用する。
    setTimeout(() => {
      if (pendingSearchCloseRestoreCoreRef.current === core) {
        pendingSearchCloseRestoreCoreRef.current = null
      }
      if (token) core?.applySearchCloseFocusRestore(token)
      else core?.focusEditor()
    }, 0)
  }, [coreRef])

  // Only updates local state — does NOT trigger a search
  const updateQuery = useCallback((newQuery: string) => {
    setQuery(newQuery)
  }, [])

  /** Execute search with the current query. Called on Enter / search button. */
  const executeSearch = useCallback(() => {
    coreRef.current?.setSearchQuery(query, caseSensitive)
    committedRef.current = { query, caseSensitive }
    // Restore focus to the search input after the editor command
    setTimeout(() => searchInputRef.current?.focus(), 0)
  }, [coreRef, query, caseSensitive])

  const toggleCaseSensitive = useCallback(() => {
    const next = !caseSensitive
    setCaseSensitive(next)
    // Re-execute search immediately with the new case setting
    coreRef.current?.setSearchQuery(query, next)
    committedRef.current = { query, caseSensitive: next }
    setTimeout(() => searchInputRef.current?.focus(), 0)
  }, [coreRef, caseSensitive, query])

  /** Returns true if the current input differs from the last executed search */
  const isQueryDirty = useCallback(() => {
    return (
      query !== committedRef.current.query ||
      caseSensitive !== committedRef.current.caseSensitive
    )
  }, [query, caseSensitive])

  const searchNext = useCallback(() => {
    // If query changed since last search, re-execute first
    if (isQueryDirty()) {
      coreRef.current?.setSearchQuery(query, caseSensitive)
      committedRef.current = { query, caseSensitive }
    } else {
      coreRef.current?.searchNext()
    }
    setTimeout(() => searchInputRef.current?.focus(), 0)
  }, [coreRef, query, caseSensitive, isQueryDirty])

  const searchPrev = useCallback(() => {
    if (isQueryDirty()) {
      coreRef.current?.setSearchQuery(query, caseSensitive)
      committedRef.current = { query, caseSensitive }
    } else {
      coreRef.current?.searchPrev()
    }
    setTimeout(() => searchInputRef.current?.focus(), 0)
  }, [coreRef, query, caseSensitive, isQueryDirty])

  const replaceOne = useCallback(() => {
    const outcome = runReplaceOne({ core: coreRef.current, query, caseSensitive, replacement, queryDirty: isQueryDirty(), blocked: replaceBlocked })
    if (outcome.searched) committedRef.current = { query, caseSensitive }
    setTimeout(() => searchInputRef.current?.focus(), 0)
  }, [coreRef, query, caseSensitive, replacement, replaceBlocked, isQueryDirty])

  const replaceAll = useCallback(() => {
    const outcome = runReplaceAll({ core: coreRef.current, query, caseSensitive, replacement, queryDirty: isQueryDirty(), blocked: replaceBlocked })
    if (outcome.searched) committedRef.current = { query, caseSensitive }
    setTimeout(() => searchInputRef.current?.focus(), 0)
  }, [coreRef, query, caseSensitive, replacement, replaceBlocked, isQueryDirty])

  const state: SearchUiState = {
    open,
    replaceOpen,
    query,
    replacement,
    caseSensitive,
    searchState,
    queryDirty: query !== searchState.query || caseSensitive !== searchState.caseSensitive,
  }

  return {
    state,
    searchInputRef,
    openSearch,
    openSearchReplace,
    closeSearch,
    updateQuery,
    executeSearch,
    setReplacement,
    toggleCaseSensitive,
    setReplaceOpen,
    searchNext,
    searchPrev,
    replaceOne,
    replaceAll,
  }
}
