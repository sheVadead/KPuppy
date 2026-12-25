import { useState, useEffect, useCallback, useRef, useMemo } from 'preact/hooks'
import { getItems, getWatching, getGenres, getCountries, MovieItem, ItemsParams, ItemsResponse, Genre, Country } from '../api/kinopub'
import { MovieCard } from '../components/MovieCard'
import { GridScreen } from '../components/GridScreen'
import { GridMessage } from '../components/GridStates'
import { FilterBar, FilterDef, useFilterBar } from '../components/FilterBar'
import { KeyHint } from '../components/KeyHint'
import { TitleInfo } from '../components/TitleInfo'
import { useKeyboardNavigation, useGridLayout, createGridNavigationHandlers, KeyboardHandlers } from '../hooks'
import { useI18n } from '../i18n'
import '../styles/category.css'

export type CategorySortOption = NonNullable<ItemsParams['sort']>

export interface CategoryFilters {
  genreId: number | null
  countryId: number | null
  sort: CategorySortOption
  year: number | null
  only4k: boolean
  kpRatingFrom: number | null
  imdbRatingFrom: number | null
  finishedOnly: boolean
}

export const DEFAULT_CATEGORY_FILTERS: CategoryFilters = {
  genreId: null,
  countryId: null,
  sort: 'created-',
  year: null,
  only4k: false,
  kpRatingFrom: null,
  imdbRatingFrom: null,
  finishedOnly: false
}

interface CategoryScreenProps {
  categoryId: string
  title: string
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onNavigateToMenu: () => void
  /** Back outside a dropdown; defaults to opening the menu. */
  onBack?: () => void
  isActive: boolean
  initialFocusIndex?: number
  onFocusChange?: (index: number) => void
  initialGenreId?: number | null
  initialFilters?: CategoryFilters | null
  onFiltersChange?: (filters: CategoryFilters) => void
}

const CATEGORY_PARAMS: Record<string, ItemsParams> = {
  movies: { type: 'movie' },
  series: { type: 'serial' },
  concerts: { type: 'concert' },
  '3d': { type: '3D' },
  docs: { type: 'documovie' },
  tvshows: { type: 'tvshow' },
}

const ITEMS_PER_PAGE = 48
const RESTORE_CONCURRENCY = 3
const CURRENT_YEAR = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: CURRENT_YEAR - 1969 }, (_, i) => CURRENT_YEAR - i)
const RATING_OPTIONS = [6, 7, 8] as const
const SERIES_TYPES = new Set(['serial', 'docuserial', 'tvshow'])
/** Kinopub groups genres by its own types, not by catalogue section. */
const GENRE_TYPES: Record<string, string> = {
  movie: 'movie',
  serial: 'movie',
  concert: 'music',
  '3D': 'movie',
  documovie: 'docu',
  tvshow: 'tvshow'
}
const MIN_CARD_WIDTH = 190

type FocusArea = 'filter' | 'grid'
type Status = 'loading' | 'ready' | 'error'

function resolveInitialFilters(
  initialFilters?: CategoryFilters | null,
  initialGenreId?: number | null
): CategoryFilters {
  if (initialFilters) {
    return {
      ...DEFAULT_CATEGORY_FILTERS,
      ...initialFilters,
      genreId: initialFilters.genreId ?? initialGenreId ?? null
    }
  }
  return {
    ...DEFAULT_CATEGORY_FILTERS,
    genreId: initialGenreId ?? null
  }
}

const SORT_OPTIONS: { id: CategorySortOption; labelKey: 'sortNewest' | 'sortRating' | 'sortViews' | 'sortYear' | 'sortTitle' }[] = [
  { id: 'created-', labelKey: 'sortNewest' },
  { id: 'rating-', labelKey: 'sortRating' },
  { id: 'views-', labelKey: 'sortViews' },
  { id: 'year-', labelKey: 'sortYear' },
  { id: 'title', labelKey: 'sortTitle' },
]

function isNarrowed(filters: CategoryFilters, supportsFinished: boolean): boolean {
  return filters.genreId !== null || filters.countryId !== null || filters.year !== null || filters.only4k
    || filters.kpRatingFrom !== null || filters.imdbRatingFrom !== null || (supportsFinished && filters.finishedOnly)
}

function buildItemsParams(base: ItemsParams, filters: CategoryFilters, supportsFinished: boolean): ItemsParams {
  const conditions: string[] = []
  if (filters.kpRatingFrom) conditions.push(`kinopoisk_rating>=${filters.kpRatingFrom}`)
  if (filters.imdbRatingFrom) conditions.push(`imdb_rating>=${filters.imdbRatingFrom}`)
  return {
    ...base,
    perpage: ITEMS_PER_PAGE,
    sort: filters.sort,
    ...(filters.genreId && { genre: filters.genreId }),
    ...(filters.countryId && { country: filters.countryId }),
    ...(filters.year && { year: String(filters.year) }),
    ...(filters.only4k && { quality: '4k' }),
    ...(supportsFinished && filters.finishedOnly && { finished: 1 }),
    ...(conditions.length > 0 && { conditions })
  }
}

/** Pages shift while titles are being added, so a title can come twice. */
function appendUnique(items: MovieItem[], next: MovieItem[]): MovieItem[] {
  const seen = new Set(items.map(item => item.id))
  return items.concat(next.filter(item => !seen.has(item.id) && Boolean(seen.add(item.id))))
}

export function CategoryScreen({
  categoryId,
  title,
  onSelectItem,
  onNavigateToMenu,
  onBack = onNavigateToMenu,
  isActive,
  initialFocusIndex = 0,
  onFocusChange,
  initialGenreId = null,
  initialFilters = null,
  onFiltersChange
}: CategoryScreenProps) {
  const { t } = useI18n()
  const [items, setItems] = useState<MovieItem[]>([])
  const [total, setTotal] = useState(0)
  const [status, setStatus] = useState<Status>('loading')
  const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle')
  const [focusedIndex, setFocusedIndex] = useState(initialFocusIndex)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const [focusArea, setFocusArea] = useState<FocusArea>('grid')
  const [filters, setFilters] = useState(() => resolveInitialFilters(initialFilters, initialGenreId))
  const [genres, setGenres] = useState<Genre[]>([])
  const [countries, setCountries] = useState<Country[]>([])
  const containerRef = useRef<HTMLDivElement>(null)
  const { itemsPerRow, cardWidth } = useGridLayout('.category-grid', MIN_CARD_WIDTH, [items.length, status])

  const baseParams = CATEGORY_PARAMS[categoryId] as ItemsParams | undefined
  const showFilters = Boolean(baseParams)
  const supportsFinished = SERIES_TYPES.has(baseParams?.type || '')
  const narrowed = showFilters && isNarrowed(filters, supportsFinished)

  /** Bumped by every new list; answers of an older one are dropped. */
  const requestRef = useRef(0)
  const pagesRef = useRef({ loaded: 0, total: 0, busy: false })
  const restoreIndexRef = useRef(initialFocusIndex)
  const loadedCategoryRef = useRef(categoryId)
  const onFocusChangeRef = useRef(onFocusChange)
  onFocusChangeRef.current = onFocusChange
  const onFiltersChangeRef = useRef(onFiltersChange)
  onFiltersChangeRef.current = onFiltersChange

  useEffect(() => {
    if (status === 'ready') onFocusChangeRef.current?.(focusedIndex)
  }, [focusedIndex, status])

  useEffect(() => {
    onFiltersChangeRef.current?.({ ...filters, finishedOnly: supportsFinished && filters.finishedOnly })
  }, [filters, supportsFinished])

  useEffect(() => {
    if (!baseParams?.type) return
    let current = true
    const genreType = GENRE_TYPES[baseParams.type]
    getGenres().then(all => {
      if (current) setGenres(genreType ? all.filter(genre => genre.type === genreType) : all)
    }).catch(err => {
      if (import.meta.env.DEV) console.error('getGenres failed:', err)
    })
    getCountries().then(all => {
      if (current) setCountries(all)
    }).catch(err => {
      if (import.meta.env.DEV) console.error('getCountries failed:', err)
    })
    return () => { current = false }
  }, [baseParams])

  /** Retry after an error still returns to the title the user came back for. */
  const wantedIndexRef = useRef(0)
  const loadList = useCallback(async (restoreIndex: number) => {
    const request = ++requestRef.current
    wantedIndexRef.current = restoreIndex
    pagesRef.current = { loaded: 0, total: 0, busy: false }
    setStatus('loading')
    setMore('idle')
    setItems([])
    setTotal(0)
    setScrollWithFocus(true)

    try {
      let list: MovieItem[] = []
      let count = 0
      if (baseParams) {
        const params = buildItemsParams(baseParams, filters, supportsFinished)
        const first = await getItems({ ...params, page: 1 })
        // Coming back from the player: reload the pages up to the title the user
        // left from (normally still cached), a few at a time. Whatever loaded
        // before a failure is kept; the rest comes by scrolling.
        const pages = Math.max(1, Math.min(Math.floor(restoreIndex / ITEMS_PER_PAGE) + 1, first.pagination.total))
        const rest: ItemsResponse[] = []
        while (rest.length < pages - 1 && request === requestRef.current) {
          const batch = await Promise.all(
            Array.from({ length: Math.min(RESTORE_CONCURRENCY, pages - 1 - rest.length) }, (_, i) => (
              getItems({ ...params, page: rest.length + i + 2 }).catch(() => null)
            ))
          )
          const failedAt = batch.indexOf(null)
          rest.push(...(failedAt < 0 ? batch : batch.slice(0, failedAt)) as ItemsResponse[])
          if (failedAt >= 0) break
        }
        if (request !== requestRef.current) return
        list = rest.reduce((acc, next) => appendUnique(acc, next.items), appendUnique([], first.items))
        count = first.pagination.totalItems
        pagesRef.current = { loaded: rest.length + 1, total: first.pagination.total, busy: false }
      } else if (categoryId === 'watching') {
        list = await getWatching({ enrich: false })
        if (request !== requestRef.current) return
        void getWatching({ concurrency: 3 }).then(enriched => {
          if (request === requestRef.current) setItems(enriched)
        }).catch(err => {
          if (import.meta.env.DEV) console.error('Failed to enrich continue watching:', err)
        })
      }
      setItems(list)
      setTotal(count)
      setFocusedIndex(Math.max(0, Math.min(restoreIndex, list.length - 1)))
      setStatus('ready')
    } catch (err) {
      if (request !== requestRef.current) return
      if (import.meta.env.DEV) console.error('Failed to load category:', err)
      setStatus('error')
    }
  }, [baseParams, categoryId, filters, supportsFinished])

  useEffect(() => {
    if (loadedCategoryRef.current !== categoryId) {
      loadedCategoryRef.current = categoryId
      restoreIndexRef.current = 0
      setFocusArea('grid')
      // The new filters object runs this effect again and loads the list.
      setFilters(resolveInitialFilters(initialFilters, initialGenreId))
      return
    }
    const restoreIndex = restoreIndexRef.current
    restoreIndexRef.current = 0
    void loadList(restoreIndex)
    // initialFilters / initialGenreId are only applied when the category changes;
    // otherwise filters stay in local state and are reported via onFiltersChange.
  }, [categoryId, loadList])

  useEffect(() => () => { requestRef.current += 1 }, [])

  const loadMore = useCallback(async () => {
    const pages = pagesRef.current
    if (!baseParams || pages.busy || pages.loaded === 0 || pages.loaded >= pages.total) return
    const request = requestRef.current
    pages.busy = true
    setMore('loading')
    try {
      const response = await getItems({
        ...buildItemsParams(baseParams, filters, supportsFinished),
        page: pages.loaded + 1
      })
      if (request !== requestRef.current) return
      pages.loaded += 1
      setItems(prev => appendUnique(prev, response.items))
      setMore('idle')
    } catch (err) {
      if (request !== requestRef.current) return
      if (import.meta.env.DEV) console.error('Failed to load more:', err)
      setMore('failed')
    } finally {
      pages.busy = false
    }
  }, [baseParams, filters, supportsFinished])

  const resetFilters = useCallback(() => {
    setFilters(prev => ({ ...DEFAULT_CATEGORY_FILTERS, sort: prev.sort }))
  }, [])

  const filterDefs = useMemo((): FilterDef[] => {
    const patch = (change: Partial<CategoryFilters>) => {
      setFilters(prev => {
        const same = (Object.keys(change) as (keyof CategoryFilters)[]).every(key => prev[key] === change[key])
        return same ? prev : { ...prev, ...change }
      })
    }
    const ratingOptions = [t.ratingAny, t.ratingFrom6, t.ratingFrom7, t.ratingFrom8]
    const rating = (id: string, label: string, value: number | null, apply: (value: number | null) => void): FilterDef => {
      const selected = RATING_OPTIONS.indexOf(value as typeof RATING_OPTIONS[number]) + 1
      return {
        id,
        label,
        value: selected > 0 ? `${label} ${ratingOptions[selected]}` : undefined,
        active: selected > 0,
        options: ratingOptions,
        selected,
        onSelect: index => apply(index === 0 ? null : RATING_OPTIONS[index - 1])
      }
    }
    const genre = genres.find(entry => entry.id === filters.genreId)
    const country = countries.find(entry => entry.id === filters.countryId)
    const sortIndex = Math.max(0, SORT_OPTIONS.findIndex(option => option.id === filters.sort))
    const defs: FilterDef[] = [
      {
        id: 'genre',
        label: t.genre,
        value: genre?.title,
        active: filters.genreId !== null,
        options: [t.allGenres, ...genres.map(entry => entry.title)],
        selected: genre ? genres.indexOf(genre) + 1 : 0,
        columns: genres.length > 8 ? 3 : 1,
        onSelect: index => patch({ genreId: index === 0 ? null : genres[index - 1].id })
      },
      {
        id: 'country',
        label: t.country,
        value: country?.title,
        active: filters.countryId !== null,
        options: [t.allCountries, ...countries.map(entry => entry.title)],
        selected: country ? countries.indexOf(country) + 1 : 0,
        columns: countries.length > 8 ? 4 : 1,
        onSelect: index => patch({ countryId: index === 0 ? null : countries[index - 1].id })
      },
      {
        id: 'year',
        label: t.year,
        value: filters.year ? String(filters.year) : undefined,
        active: filters.year !== null,
        options: [t.allYears, ...YEAR_OPTIONS.map(String)],
        selected: filters.year ? YEAR_OPTIONS.indexOf(filters.year) + 1 : 0,
        columns: 6,
        onSelect: index => patch({ year: index === 0 ? null : YEAR_OPTIONS[index - 1] })
      },
      {
        id: 'quality',
        label: t.catalogQuality,
        value: filters.only4k ? t.filter4k : undefined,
        active: filters.only4k,
        options: [t.allQualities, t.filter4k],
        selected: filters.only4k ? 1 : 0,
        onSelect: index => patch({ only4k: index === 1 })
      },
      rating('kp', t.filterKp, filters.kpRatingFrom, kpRatingFrom => patch({ kpRatingFrom })),
      rating('imdb', t.filterImdb, filters.imdbRatingFrom, imdbRatingFrom => patch({ imdbRatingFrom }))
    ]
    if (supportsFinished) {
      defs.push({
        id: 'finished',
        label: t.filterFinished,
        value: filters.finishedOnly ? t.finishedOnly : undefined,
        active: filters.finishedOnly,
        options: [t.finishedAny, t.finishedOnly],
        selected: filters.finishedOnly ? 1 : 0,
        onSelect: index => patch({ finishedOnly: index === 1 })
      })
    }
    defs.push({
      id: 'sort',
      label: t.sort,
      value: `${t.sort}: ${t[SORT_OPTIONS[sortIndex].labelKey]}`,
      active: filters.sort !== DEFAULT_CATEGORY_FILTERS.sort,
      options: SORT_OPTIONS.map(option => t[option.labelKey]),
      selected: sortIndex,
      onSelect: index => patch({ sort: SORT_OPTIONS[index].id })
    })
    if (narrowed) defs.push({ id: 'reset', label: t.catalogReset, onSelect: resetFilters })
    return defs
  }, [filters, genres, countries, supportsFinished, narrowed, resetFilters, t])

  const bar = useFilterBar(filterDefs)

  const isEmpty = status === 'ready' && items.length === 0
  const runMessageAction = () => {
    if (isEmpty && narrowed) resetFilters()
    else void loadList(wantedIndexRef.current)
  }

  const moveFocus = (index: number) => {
    setScrollWithFocus(true)
    setFocusedIndex(index)
  }

  const getHandlers = (): KeyboardHandlers => {
    const toFilters = showFilters ? () => setFocusArea('filter') : undefined

    if (focusArea === 'filter') {
      return {
        ...bar.getHandlers({
          onLeft: onNavigateToMenu,
          onDown: () => setFocusArea('grid'),
          onBack
        }),
        onYellow: () => {
          bar.setOptionIndex(null)
          setFocusArea('grid')
        }
      }
    }

    if (status !== 'ready' || isEmpty) {
      return {
        onLeft: onNavigateToMenu,
        onUp: toFilters,
        onBack,
        onYellow: toFilters,
        onEnter: status === 'loading' ? undefined : runMessageAction
      }
    }

    return {
      ...createGridNavigationHandlers({
        itemCount: items.length,
        itemsPerRow,
        focusedIndex,
        setFocusedIndex: moveFocus,
        onSelect: index => onSelectItem(items[index].id, items[index]),
        onLeftEdge: onNavigateToMenu,
        onTopEdge: toFilters,
        onBottomEdge: () => { void loadMore() }
      }),
      onYellow: toFilters,
      onBack: focusedIndex >= itemsPerRow ? () => moveFocus(0) : onBack
    }
  }

  useKeyboardNavigation(getHandlers(), isActive)

  const gridFocused = focusArea === 'grid'
  const focusedItem = status === 'ready' ? items[focusedIndex] : undefined

  return (
    <GridScreen
      title={title}
      count={total > 0 && items.length > 0 ? `${t.catalogTotal}: ${total}` : undefined}
      loading={status === 'loading'}
      items={items}
      focusedIndex={focusedIndex}
      gridFocused={gridFocused}
      itemsPerRow={itemsPerRow}
      scrollToFocused={scrollWithFocus}
      onEndReached={() => { if (more === 'idle') void loadMore() }}
      renderItem={(item, index, focused) => (
        <MovieCard
          movie={item}
          focused={focused}
          onHover={() => {
            setScrollWithFocus(false)
            setFocusArea('grid')
            setFocusedIndex(index)
          }}
          onSelect={() => onSelectItem(item.id, item)}
        />
      )}
      getItemKey={item => item.id}
      message={(status === 'error' || isEmpty) && (
        <GridMessage
          message={status === 'error' ? t.errorLoading : narrowed ? t.catalogEmpty : t.errorNoItems}
          action={isEmpty && narrowed ? t.catalogResetFilters : t.retry}
          focused={gridFocused}
          onAction={runMessageAction}
          onHover={() => setFocusArea('grid')}
        />
      )}
      containerRef={containerRef}
      cardWidth={cardWidth}
      trailing={showFilters && <KeyHint color="yellow" label={t.catalogFilters} />}
      header={showFilters && (
        <FilterBar
          filters={filterDefs}
          bar={bar}
          focused={focusArea === 'filter'}
          onFocus={() => setFocusArea('filter')}
        />
      )}
      footer={more !== 'idle' && (
        <div class="category-loading-more" role="status">
          {more === 'loading' && <div class="category-spinner-small" />}
          <span>{more === 'loading' ? t.loadingMore : t.catalogMoreFailed}</span>
        </div>
      )}
      aside={showFilters && (
        <div class="category-aside">{focusedItem && <TitleInfo item={focusedItem} />}</div>
      )}
    />
  )
}
