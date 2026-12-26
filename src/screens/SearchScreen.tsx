import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from 'preact/hooks'
import { FocusPlate } from '../components/FocusPlate'
import { searchItems, getContentTypes, MovieItem, ContentType } from '../api/kinopub'
import { getContentTypesCache, saveContentTypesCache } from '../storage'
import { MovieCard } from '../components/MovieCard'
import { VirtualGrid } from '../components/VirtualGrid'
import { GridPlaceholder } from '../components/GridStates'
import { FilterBar, FilterDef, useFilterBar } from '../components/FilterBar'
import { KeyHint } from '../components/KeyHint'
import { useKeyboardNavigation, useGridLayout, createGridNavigationHandlers, KeyboardHandlers } from '../hooks'
import { useI18n } from '../i18n'
import { MovieSortMode, sortMovieItems } from '../utils/sortMovies'
import { addRecentSearch, getRecentSearches, RecentSearch, removeRecentSearch } from '../utils/recentSearches'
import { isPointerActive } from '../utils/pointerActivity'
import '../styles/category.css'
import '../styles/search.css'

export type SearchField = 'title' | 'director' | 'actor' | undefined

export interface SearchScreenState {
  query: string
  field: SearchField
  type: string | null
  sort?: MovieSortMode
}

export const DEFAULT_SEARCH_STATE: SearchScreenState = {
  query: '',
  field: undefined,
  type: null
}

interface SearchScreenProps {
  onBack: () => void
  exitDirectlyOnBack?: boolean
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onNavigateToMenu: () => void
  isActive: boolean
  initialQuery?: string
  initialField?: 'title' | 'director' | 'actor'
  initialState?: SearchScreenState | null
  initialFocusIndex?: number
  onStateChange?: (state: SearchScreenState) => void
  onFocusChange?: (index: number) => void
}

type FocusArea = 'query' | 'filters' | 'retry' | 'results' | 'recent'

const RESULTS_PER_PAGE = 48
const SORT_MODES: MovieSortMode[] = ['default', 'year', 'rating']
/** Time for the system keyboard to deliver text after a key press, see onQueryKeyDown. */
const ENTER_SETTLE_MS = 250

const SEARCH_FIELDS: { id: SearchField; labelKey: 'searchFieldAny' | 'searchFieldTitle' | 'searchFieldActor' | 'searchFieldDirector' }[] = [
  { id: undefined, labelKey: 'searchFieldAny' },
  { id: 'title', labelKey: 'searchFieldTitle' },
  { id: 'actor', labelKey: 'searchFieldActor' },
  { id: 'director', labelKey: 'searchFieldDirector' },
]

function resolveInitialState(
  initialState?: SearchScreenState | null,
  initialQuery?: string,
  initialField?: 'title' | 'director' | 'actor'
): SearchScreenState {
  if (initialState) {
    return {
      ...DEFAULT_SEARCH_STATE,
      ...initialState,
      query: initialState.query || initialQuery || '',
      field: initialState.field ?? initialField
    }
  }
  return {
    ...DEFAULT_SEARCH_STATE,
    query: initialQuery || '',
    field: initialField
  }
}

export function SearchScreen({
  onBack,
  exitDirectlyOnBack = false,
  onSelectItem,
  onNavigateToMenu,
  isActive,
  initialQuery = '',
  initialField,
  initialState = null,
  initialFocusIndex = 0,
  onStateChange,
  onFocusChange
}: SearchScreenProps) {
  const { t } = useI18n()
  const [resolved] = useState(() => resolveInitialState(initialState, initialQuery, initialField))
  const startsWithQuery = resolved.query.trim().length >= 2
  const [query, setQuery] = useState(resolved.query)
  const [searchField, setSearchField] = useState<SearchField>(resolved.field)
  const [selectedType, setSelectedType] = useState<string | null>(resolved.type)
  const [contentTypes, setContentTypes] = useState<ContentType[]>([])
  /** One entry per loaded page: sorting never moves cards that are already shown. */
  const [pages, setPages] = useState<MovieItem[][]>([])
  const [total, setTotal] = useState(0)
  const [sortMode, setSortMode] = useState<MovieSortMode>(resolved.sort || 'default')
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [searchFailed, setSearchFailed] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [hasSearched, setHasSearched] = useState(false)
  const [focusArea, setFocusArea] = useState<FocusArea>(startsWithQuery ? 'results' : 'query')
  const [resultIndex, setResultIndex] = useState(initialFocusIndex)
  const [recent, setRecent] = useState(getRecentSearches)
  const [recentFocus, setRecentFocus] = useState({ index: 0, remove: false })
  /** Pointer hover must not auto-scroll — near the edge it cascades endlessly. */
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const skipDebounceRef = useRef(startsWithQuery)
  /** The viewer asked for the results before they arrived. */
  const goToResultsRef = useRef(startsWithQuery)
  const requestRef = useRef(0)
  const wantedIndexRef = useRef(initialFocusIndex)
  const pageRef = useRef({ loaded: 0, total: 0, busy: false })
  const enterTimerRef = useRef(0)
  const resultsContainerRef = useRef<HTMLDivElement>(null)
  const queryInputRef = useRef<HTMLInputElement>(null)
  const openKeyboardRef = useRef(!startsWithQuery)
  const onStateChangeRef = useRef(onStateChange)
  onStateChangeRef.current = onStateChange
  const onFocusChangeRef = useRef(onFocusChange)
  onFocusChangeRef.current = onFocusChange

  const results = useMemo(() => {
    const seen = new Set<number>()
    return pages.reduce<MovieItem[]>((all, page) => (
      all.concat(sortMovieItems(page, sortMode).filter(item => !seen.has(item.id) && Boolean(seen.add(item.id))))
    ), [])
  }, [pages, sortMode])
  const hasResults = results.length > 0
  const hasQuery = query.trim().length >= 2
  const showRecent = query.trim() === '' && recent.length > 0

  const { itemsPerRow, cardWidth } = useGridLayout('.search-results .category-grid', 190, [results.length, loading, hasSearched])

  useEffect(() => {
    onStateChangeRef.current?.({
      query,
      field: searchField,
      type: selectedType,
      ...(sortMode !== 'default' && { sort: sortMode })
    })
  }, [query, searchField, selectedType, sortMode])

  useEffect(() => {
    onFocusChangeRef.current?.(resultIndex)
  }, [resultIndex])

  useEffect(() => {
    const cached = getContentTypesCache()
    if (cached) {
      setContentTypes(cached)
      return
    }

    getContentTypes()
      .then(types => {
        setContentTypes(types)
        saveContentTypesCache(types)
      })
      .catch(err => {
        if (import.meta.env.DEV) console.error('getContentTypes failed:', err)
      })
  }, [])

  // An empty search opens with the system keyboard. Later only OK or a click on
  // the field opens it again, so Back and Up can pass over the field.
  useEffect(() => {
    if (!isActive) {
      queryInputRef.current?.blur()
      return
    }
    if (openKeyboardRef.current) {
      openKeyboardRef.current = false
      queryInputRef.current?.focus()
    }
  }, [isActive])

  useEffect(() => () => window.clearTimeout(enterTimerRef.current), [])

  const leaveQuery = useCallback((next: FocusArea) => {
    queryInputRef.current?.blur()
    setFocusArea(next)
  }, [])

  useLayoutEffect(() => {
    const request = ++requestRef.current
    pageRef.current = { loaded: 0, total: 0, busy: false }
    setSearchFailed(false)
    setLoadingMore(false)
    if (!hasQuery) {
      setPages([])
      setTotal(0)
      setHasSearched(false)
      setLoading(false)
      return
    }

    setLoading(true)
    const delay = skipDebounceRef.current ? 0 : 500
    skipDebounceRef.current = false
    const timeout = window.setTimeout(async () => {
      try {
        const response = await searchItems({
          q: query,
          perpage: RESULTS_PER_PAGE,
          type: selectedType || undefined,
          field: searchField
        })
        if (request !== requestRef.current) return
        const { items, pagination } = response
        const loadedPages = items.length > 0 ? [items] : []
        // Back from the player: also the pages up to the title it was started from.
        const wanted = Math.min(Math.floor(wantedIndexRef.current / RESULTS_PER_PAGE) + 1, pagination.total)
        wantedIndexRef.current = 0
        while (loadedPages.length > 0 && loadedPages.length < wanted) {
          const next = await searchItems({
            q: query,
            page: loadedPages.length + 1,
            perpage: RESULTS_PER_PAGE,
            type: selectedType || undefined,
            field: searchField
          }).catch(() => null)
          if (request !== requestRef.current) return
          if (!next || next.items.length === 0) break
          loadedPages.push(next.items)
        }
        const count = loadedPages.reduce((sum, page) => sum + page.length, 0)
        pageRef.current = { loaded: Math.max(1, loadedPages.length), total: pagination.total, busy: false }
        setPages(loadedPages)
        setTotal(pagination.totalItems)
        setHasSearched(true)
        const restore = goToResultsRef.current
        goToResultsRef.current = false
        setScrollWithFocus(true)
        setResultIndex(prev => Math.max(0, Math.min(prev, count - 1)))
        setFocusArea(prev => {
          if (items.length === 0) return prev === 'results' || prev === 'retry' ? 'query' : prev
          return restore || prev === 'retry' ? 'results' : prev
        })
      } catch (err) {
        if (request !== requestRef.current) return
        if (import.meta.env.DEV) console.error('Search failed:', err)
        setSearchFailed(true)
        setFocusArea(prev => (goToResultsRef.current || prev === 'results' ? 'retry' : prev))
      } finally {
        if (request === requestRef.current) setLoading(false)
      }
    }, delay)

    return () => {
      requestRef.current += 1
      window.clearTimeout(timeout)
    }
  }, [query, hasQuery, selectedType, searchField, retryCount])

  const loadMore = useCallback(async () => {
    const page = pageRef.current
    if (page.busy || page.loaded === 0 || page.loaded >= page.total) return
    const request = requestRef.current
    page.busy = true
    setLoadingMore(true)
    try {
      const response = await searchItems({
        q: query,
        page: page.loaded + 1,
        perpage: RESULTS_PER_PAGE,
        type: selectedType || undefined,
        field: searchField
      })
      if (request !== requestRef.current) return
      page.loaded += 1
      setPages(prev => [...prev, response.items])
    } catch (err) {
      // Down on the last row asks again.
      if (import.meta.env.DEV) console.error('Failed to load more results:', err)
    } finally {
      page.busy = false
      if (request === requestRef.current) setLoadingMore(false)
    }
  }, [query, selectedType, searchField])

  const retry = useCallback(() => {
    skipDebounceRef.current = true
    setRetryCount(count => count + 1)
  }, [])

  /** A different list starts from its first card. */
  const restartResults = useCallback(() => {
    setScrollWithFocus(true)
    setResultIndex(0)
    if (resultsContainerRef.current) resultsContainerRef.current.scrollTop = 0
  }, [])

  const toggleSort = (mode: MovieSortMode) => {
    setSortMode(prev => (prev === mode ? 'default' : mode))
    restartResults()
  }

  const rememberQuery = () => setRecent(addRecentSearch({ query, field: searchField }))

  const enterResults = () => {
    rememberQuery()
    setScrollWithFocus(true)
    leaveQuery('results')
  }

  const selectItem = (item: MovieItem) => {
    rememberQuery()
    onSelectItem(item.id, item)
  }

  const runRecent = (entry: RecentSearch) => {
    skipDebounceRef.current = true
    goToResultsRef.current = true
    setSearchField(entry.field)
    setQuery(entry.query)
    restartResults()
    leaveQuery('results')
  }

  const removeRecent = (entry: RecentSearch) => {
    const next = removeRecentSearch(entry)
    setRecent(next)
    if (next.length === 0) setFocusArea('query')
    else setRecentFocus(prev => ({ index: Math.min(prev.index, next.length - 1), remove: true }))
  }

  const filterDefs = useMemo((): FilterDef[] => {
    const defs: FilterDef[] = []
    if (contentTypes.length > 0) {
      const typeIndex = contentTypes.findIndex(type => type.id === selectedType)
      defs.push({
        id: 'type',
        label: t.type,
        value: contentTypes[typeIndex]?.title,
        active: selectedType !== null,
        options: [t.allTypes, ...contentTypes.map(type => type.title)],
        selected: typeIndex + 1,
        onSelect: index => {
          setSelectedType(index === 0 ? null : contentTypes[index - 1].id)
          restartResults()
        }
      })
    }
    const fieldIndex = Math.max(0, SEARCH_FIELDS.findIndex(field => field.id === searchField))
    defs.push({
      id: 'field',
      label: t.searchField,
      value: fieldIndex > 0 ? t[SEARCH_FIELDS[fieldIndex].labelKey] : undefined,
      active: fieldIndex > 0,
      options: SEARCH_FIELDS.map(field => t[field.labelKey]),
      selected: fieldIndex,
      onSelect: index => {
        setSearchField(SEARCH_FIELDS[index].id)
        restartResults()
      }
    })
    const sortLabels = [t.catalogBestMatch, t.sortYear, t.sortRating]
    const sortIndex = SORT_MODES.indexOf(sortMode)
    defs.push({
      id: 'sort',
      label: t.sort,
      value: sortIndex > 0 ? `${t.sort}: ${sortLabels[sortIndex]}` : undefined,
      active: sortIndex > 0,
      options: sortLabels,
      selected: sortIndex,
      onSelect: index => {
        setSortMode(SORT_MODES[index])
        restartResults()
      }
    })
    return defs
  }, [contentTypes, selectedType, searchField, sortMode, restartResults, t])

  const bar = useFilterBar(filterDefs)

  const isTyping = () => document.activeElement === queryInputRef.current

  /** Moves the caret; false at the edge of the text (or without a caret). */
  const moveCaret = (step: 1 | -1): boolean => {
    const input = queryInputRef.current
    if (!input || !isTyping() || !input.value) return false
    const caret = (step < 0 ? input.selectionStart : input.selectionEnd) ?? 0
    const next = caret + step
    if (next < 0 || next > input.value.length) return false
    input.setSelectionRange(next, next)
    return true
  }

  // "Done" on the system keyboard goes to the results. If a TV also reports OK
  // on a letter as Enter, the text that follows cancels it.
  const onQueryKeyDown = (event: KeyboardEvent) => {
    if (event.keyCode !== 13 || event.repeat || !hasQuery) return
    window.clearTimeout(enterTimerRef.current)
    enterTimerRef.current = window.setTimeout(() => {
      if (!isTyping()) return
      if (loading) {
        goToResultsRef.current = true
        queryInputRef.current?.blur()
      } else if (searchFailed) {
        leaveQuery('retry')
      } else if (hasResults) {
        enterResults()
      }
    }, ENTER_SETTLE_MS)
  }

  const goBelow = () => {
    if (showRecent) {
      setRecentFocus({ index: 0, remove: false })
      leaveQuery('recent')
    } else if (searchFailed) {
      leaveQuery('retry')
    } else if (hasResults) {
      enterResults()
    }
  }

  const goToQuery = () => setFocusArea('query')

  const getHandlers = (): KeyboardHandlers => {
    const sortKeys: KeyboardHandlers = hasResults
      ? { onYellow: () => toggleSort('year'), onBlue: () => toggleSort('rating') }
      : {}
    const stepBack = exitDirectlyOnBack ? onBack : goToQuery

    if (focusArea === 'filters') {
      return {
        ...sortKeys,
        ...bar.getHandlers({ onLeft: goToQuery, onDown: goBelow, onBack: stepBack })
      }
    }

    if (focusArea === 'recent' && showRecent) {
      const { index, remove } = recentFocus
      return {
        onLeft: () => (remove ? setRecentFocus({ index, remove: false }) : onNavigateToMenu()),
        onRight: () => setRecentFocus({ index, remove: true }),
        onUp: () => (index > 0 ? setRecentFocus({ index: index - 1, remove }) : goToQuery()),
        onDown: () => setRecentFocus({ index: Math.min(recent.length - 1, index + 1), remove }),
        onEnter: () => (remove ? removeRecent(recent[index]) : runRecent(recent[index])),
        onBack: stepBack
      }
    }

    if (focusArea === 'retry' && searchFailed) {
      return {
        ...sortKeys,
        onLeft: onNavigateToMenu,
        onBack: stepBack,
        onUp: goToQuery,
        onDown: () => { if (hasResults) enterResults() },
        onEnter: retry
      }
    }

    if (focusArea === 'results' || focusArea === 'retry') {
      const toTop = searchFailed ? () => setFocusArea('retry') : goToQuery
      if (!hasResults) {
        return { onLeft: onNavigateToMenu, onUp: toTop, onBack: stepBack }
      }
      const moveFocus = (index: number) => {
        setScrollWithFocus(true)
        setResultIndex(index)
      }
      return {
        ...createGridNavigationHandlers({
          itemCount: results.length,
          itemsPerRow,
          focusedIndex: resultIndex,
          setFocusedIndex: moveFocus,
          onSelect: index => selectItem(results[index]),
          onLeftEdge: onNavigateToMenu,
          onTopEdge: toTop,
          onBottomEdge: () => { void loadMore() }
        }),
        ...sortKeys,
        onBack: !exitDirectlyOnBack && resultIndex >= itemsPerRow ? () => moveFocus(0) : stepBack
      }
    }

    return {
      ...sortKeys,
      onBack: () => {
        // Remote Back while IME is open: dismiss input first, then leave search.
        if (!exitDirectlyOnBack && isTyping()) queryInputRef.current?.blur()
        else onBack()
      },
      onLeft: () => { if (!moveCaret(-1)) onNavigateToMenu() },
      onRight: () => { if (!moveCaret(1)) leaveQuery('filters') },
      onDown: goBelow,
      onEnter: () => queryInputRef.current?.focus()
    }
  }

  useKeyboardNavigation(getHandlers(), isActive)

  const queryFocused = focusArea === 'query'
    || (focusArea === 'recent' && !showRecent)
    || (focusArea === 'retry' && !searchFailed && !loading && !hasResults)
  const resultsFocused = focusArea === 'results' || (focusArea === 'retry' && !searchFailed)

  return (
    <div class="search-screen">
      <div class="search-header">
        <div
          class={`search-input-container ${queryFocused ? 'focused' : ''}`}
          onClick={() => {
            setFocusArea('query')
            queryInputRef.current?.focus()
          }}
        >
          <div class="search-icon" aria-hidden="true">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
              <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
            </svg>
          </div>
          <input
            ref={queryInputRef}
            class="search-query-input"
            type="text"
            value={query}
            placeholder={t.catalogSearchPlaceholder}
            autocomplete="off"
            autocorrect="off"
            spellcheck={false}
            onInput={(e) => {
              window.clearTimeout(enterTimerRef.current)
              const value = (e.currentTarget as HTMLInputElement).value
              setQuery(value)
              restartResults()
            }}
            onKeyDown={onQueryKeyDown}
            onFocus={() => setFocusArea('query')}
          />
          {loading && hasResults && (
            <span class="search-updating" role="status">{t.loading}</span>
          )}
        </div>
        <FilterBar
          filters={filterDefs}
          bar={bar}
          focused={focusArea === 'filters'}
          onFocus={() => {
            // Hovering a pill must not close the keyboard while typing.
            if (!isTyping()) setFocusArea('filters')
          }}
        />
      </div>

      <div class="search-status">
        <span class="ui-hint">{hasResults && total > 0 ? `${t.catalogFound}: ${total}` : ''}</span>
        {hasResults && (
          <span>
            <KeyHint color="yellow" label={t.sortYear} />
            <KeyHint color="blue" label={t.sortRating} />
          </span>
        )}
      </div>

      {searchFailed && (
        <div class="search-error">
          <span role="status">{t.errorLoading}</span>
          <button
            type="button"
            class={`ui-button ${focusArea === 'retry' ? 'focused' : ''}`}
            onMouseEnter={() => { if (isPointerActive() && !isTyping()) setFocusArea('retry') }}
            onClick={retry}
          >
            {t.retry}
          </button>
        </div>
      )}

      <div class="search-results category-scroll" ref={resultsContainerRef}>
        <FocusPlate />
        {loading && !hasResults && (
          <GridPlaceholder itemsPerRow={itemsPerRow} cardWidth={cardWidth} focused={resultsFocused} />
        )}

        {!loading && !searchFailed && hasSearched && !hasResults && (
          <div class="search-empty" role="status">{t.searchNoResults}</div>
        )}

        {hasResults && (
          <VirtualGrid
            items={results}
            focusedIndex={resultIndex}
            itemsPerRow={itemsPerRow}
            itemHeight={404}
            containerClass="category-grid search-results-grid"
            renderItem={(item, index, focused) => (
              <MovieCard
                movie={item}
                focused={focused && focusArea === 'results'}
                onHover={() => {
                  setScrollWithFocus(false)
                  // Keep IME open while typing — cards often appear under the pointer.
                  if (isTyping()) return
                  setFocusArea('results')
                  setResultIndex(index)
                }}
                onSelect={() => selectItem(item)}
              />
            )}
            getItemKey={item => item.id}
            cardWidth={cardWidth}
            scrollContainerRef={resultsContainerRef}
            scrollToFocused={scrollWithFocus}
            anchorOffset={16}
            onEndReached={() => { void loadMore() }}
          />
        )}
        {loadingMore && <div class="category-loading-more">{t.loadingMore}</div>}

        {showRecent && (
          <div class="search-recent">
            <h2 class="ui-heading search-recent-title">{t.catalogRecent}</h2>
            {recent.map((entry, index) => {
              const rowFocused = focusArea === 'recent' && recentFocus.index === index
              const field = SEARCH_FIELDS.find(option => option.id === entry.field)
              const hover = (remove: boolean) => {
                if (!isPointerActive() || isTyping()) return
                setFocusArea('recent')
                setRecentFocus({ index, remove })
              }
              return (
                <div class="search-recent-row" key={`${entry.field || ''}:${entry.query}`}>
                  <button
                    type="button"
                    class={`ui-option search-recent-query ${rowFocused && !recentFocus.remove ? 'focused' : ''}`}
                    onMouseEnter={() => hover(false)}
                    onClick={() => runRecent(entry)}
                  >
                    <span>{entry.query}</span>
                    {entry.field && field && <span class="search-recent-field">{t[field.labelKey]}</span>}
                  </button>
                  <button
                    type="button"
                    class={`ui-button search-recent-remove ${rowFocused && recentFocus.remove ? 'focused' : ''}`}
                    onMouseEnter={() => hover(true)}
                    onClick={() => removeRecent(entry)}
                  >
                    {t.catalogRemove}
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {!hasQuery && !showRecent && (
          <div class="search-hint">{t.searchHint}</div>
        )}
      </div>
    </div>
  )
}
