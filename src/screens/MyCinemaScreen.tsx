import { useState, useEffect, useCallback, useRef, useMemo } from 'preact/hooks'
import { getCountries, getGenres, getItem, Country, Genre, ItemDetails, MovieItem } from '../api/kinopub'
import {
  CinemaFilters, CinemaMark, CinemaPaging, RATING_CHOICES, YEAR_RANGES,
  drawCinemaItems, getCinemaFilters, hasMorePages, newPaging, saveCinemaFilters, setCinemaMark
} from '../api/myCinema'
import { ErrorState } from '../components/ErrorState'
import { LoadingState } from '../components/LoadingSpinner'
import { MovieCard, cardTitleForLanguage } from '../components/MovieCard'
import { PosterImage } from '../components/PosterImage'
import { VirtualGrid } from '../components/VirtualGrid'
import { createGridNavigationHandlers, useGridLayout, useKeyboardNavigation } from '../hooks'
import { useI18n } from '../i18n'
import '../styles/category.css'
import '../styles/item.css'
import '../styles/my-cinema.css'

interface MyCinemaScreenProps {
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onPlay: (itemId: number) => void
  onNavigateToMenu: () => void
  isActive: boolean
}

type FocusArea = 'filter' | 'ticket' | 'grid'
type FilterKind = 'type' | 'genre' | 'country' | 'years' | 'rating'
type TicketAction = 'watch' | 'details' | 'next' | 'seen' | 'hide' | 'undo'

const FILTER_KINDS: FilterKind[] = ['type', 'genre', 'country', 'years', 'rating']
/** Draw more in the background when this few titles have not been on the ticket. */
const LOW_POOL = 4

interface Session {
  filters: CinemaFilters
  pool: MovieItem[]
  current: MovieItem | null
  /** Ids that were already on the ticket. */
  shown: number[]
  paging: CinemaPaging
}

/** The player unmounts this screen; keep the same ticket when it closes. */
let savedSession: Session | null = null

export function resetMyCinemaSession(): void {
  savedSession = null
}

function pickTicket(pool: MovieItem[], shown: number[]): MovieItem | null {
  const fresh = pool.filter(item => shown.indexOf(item.id) < 0)
  return fresh[Math.floor(Math.random() * fresh.length)] || null
}

export function MyCinemaScreen({ onSelectItem, onPlay, onNavigateToMenu, isActive }: MyCinemaScreenProps) {
  const { t, language } = useI18n()
  const [session, setSession] = useState<Session>(() => savedSession || {
    filters: getCinemaFilters(), pool: [], current: null, shown: [], paging: newPaging()
  })
  const { filters, pool, current } = session
  const sessionRef = useRef(session)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(session.current ? 'ready' : 'loading')
  const requestRef = useRef<symbol | null>(null)
  const [details, setDetails] = useState<ItemDetails | null>(null)
  const [lastMarked, setLastMarked] = useState<{ item: MovieItem; mark: CinemaMark } | null>(null)
  const [genres, setGenres] = useState<Genre[]>([])
  const [countries, setCountries] = useState<Country[]>([])
  const [focusArea, setFocusArea] = useState<FocusArea>('ticket')
  const [filterIndex, setFilterIndex] = useState(0)
  const [dropdownIndex, setDropdownIndex] = useState<number | null>(null)
  const [actionIndex, setActionIndex] = useState(0)
  const [gridIndex, setGridIndex] = useState(0)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)

  const update = useCallback((patch: Partial<Session>) => {
    const next = { ...sessionRef.current, ...patch }
    sessionRef.current = next
    savedSession = next
    setSession(next)
  }, [])

  const showTicket = useCallback((item: MovieItem | null) => {
    const { shown } = sessionRef.current
    update({ current: item, shown: item && shown.indexOf(item.id) < 0 ? [...shown, item.id] : shown })
  }, [update])

  /** Adds newly drawn titles to the pool; puts one on the ticket if it is empty. */
  const draw = useCallback(async () => {
    if (requestRef.current) return
    const request = Symbol()
    requestRef.current = request
    const { filters: wanted, paging } = sessionRef.current
    if (!sessionRef.current.current) setStatus('loading')
    try {
      const found = await drawCinemaItems(wanted, paging, sessionRef.current.pool, () => requestRef.current !== request)
      if (requestRef.current !== request) return
      update({ pool: [...sessionRef.current.pool, ...found] })
      if (!sessionRef.current.current) showTicket(pickTicket(sessionRef.current.pool, sessionRef.current.shown))
      setStatus('ready')
    } catch (err) {
      if (requestRef.current !== request) return
      if (import.meta.env.DEV) console.error('drawCinemaItems failed:', err)
      // A failed background draw must not hide the ticket on screen.
      setStatus(sessionRef.current.current ? 'ready' : 'error')
    } finally {
      if (requestRef.current === request) requestRef.current = null
    }
  }, [update, showTicket])

  useEffect(() => {
    if (!sessionRef.current.current) void draw()
    return () => { requestRef.current = null }
  }, [draw])

  useEffect(() => {
    getGenres().then(all => setGenres(all.filter(genre => genre.type === 'movie'))).catch(err => {
      if (import.meta.env.DEV) console.error('getGenres failed:', err)
    })
    getCountries().then(setCountries).catch(err => {
      if (import.meta.env.DEV) console.error('getCountries failed:', err)
    })
  }, [])

  // Genres, director and running time are not in catalog lists. The ticket is
  // shown at once and completed when they arrive.
  const currentId = current?.id
  useEffect(() => {
    setDetails(null)
    if (!currentId) return
    let cancelled = false
    // Skipping quickly through tickets should not request every one of them.
    const timer = window.setTimeout(() => {
      getItem(currentId).then(item => {
        if (!cancelled) setDetails(item)
      }).catch(err => {
        if (import.meta.env.DEV) console.error('getItem failed:', err)
      })
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [currentId])

  const nextTicket = useCallback(() => {
    const { pool: titles, shown, paging, current: previous } = sessionRef.current
    const next = pickTicket(titles, shown)
    if (next) {
      showTicket(next)
      const left = titles.filter(item => sessionRef.current.shown.indexOf(item.id) < 0).length
      if (left < LOW_POOL && hasMorePages(paging)) void draw()
    } else if (hasMorePages(paging)) {
      update({ current: null })
      setStatus('loading')
      void draw()
    } else {
      // Everything was shown: start over, but not with the same title.
      const others = titles.filter(item => item.id !== previous?.id)
      update({ shown: previous ? [previous.id] : [] })
      showTicket(pickTicket(others, []) || titles[0] || null)
    }
  }, [draw, showTicket, update])

  const markCurrent = useCallback((mark: CinemaMark) => {
    const item = sessionRef.current.current
    if (!item) return
    setCinemaMark(item.id, mark)
    setLastMarked({ item, mark })
    update({ pool: sessionRef.current.pool.filter(other => other.id !== item.id) })
    setActionIndex(0)
    nextTicket()
  }, [nextTicket, update])

  const undoMark = useCallback(() => {
    if (!lastMarked) return
    setCinemaMark(lastMarked.item.id, null)
    update({ pool: [lastMarked.item, ...sessionRef.current.pool] })
    showTicket(lastMarked.item)
    setStatus('ready')
    setLastMarked(null)
    setActionIndex(0)
  }, [lastMarked, showTicket, update])

  const applyFilters = useCallback((patch: Partial<CinemaFilters>) => {
    setDropdownIndex(null)
    const next = { ...sessionRef.current.filters, ...patch }
    if (JSON.stringify(next) === JSON.stringify(sessionRef.current.filters)) return
    saveCinemaFilters(next)
    requestRef.current = null
    update({ filters: next, pool: [], current: null, shown: [], paging: newPaging() })
    setLastMarked(null)
    setGridIndex(0)
    setActionIndex(0)
    void draw()
  }, [draw, update])

  const options = useMemo(() => {
    const yearLabel = (range: readonly [number, number] | null) => {
      if (!range) return t.allYears
      return range[1] >= 9999 ? `${range[0]}+` : `${range[0]}–${range[1]}`
    }
    const result: Record<FilterKind, { label: string; patch: Partial<CinemaFilters>; selected: boolean }[]> = {
      type: [
        { label: t.menuMovies, patch: { type: 'movie' }, selected: filters.type === 'movie' },
        { label: t.menuSeries, patch: { type: 'serial' }, selected: filters.type === 'serial' }
      ],
      genre: [
        { label: t.allGenres, patch: { genreId: null }, selected: !filters.genreId },
        ...genres.map(genre => ({ label: genre.title, patch: { genreId: genre.id }, selected: filters.genreId === genre.id }))
      ],
      country: [
        { label: t.allCountries, patch: { countryId: null }, selected: !filters.countryId },
        ...countries.map(country => ({ label: country.title, patch: { countryId: country.id }, selected: filters.countryId === country.id }))
      ],
      years: YEAR_RANGES.map((range, years) => ({ label: yearLabel(range), patch: { years }, selected: filters.years === years })),
      rating: [
        { label: t.ratingAny, patch: { imdbFrom: null }, selected: !filters.imdbFrom },
        ...RATING_CHOICES.map(from => ({ label: `${from}+`, patch: { imdbFrom: from }, selected: filters.imdbFrom === from }))
      ]
    }
    return result
  }, [filters, genres, countries, t])

  const filterLabels: Record<FilterKind, string> = {
    type: t.cinemaType, genre: t.genre, country: t.country, years: t.year, rating: t.filterImdb
  }

  const openDropdown = useCallback((index: number) => {
    const selected = options[FILTER_KINDS[index]].findIndex(option => option.selected)
    setFocusArea('filter')
    setFilterIndex(index)
    setDropdownIndex(Math.max(0, selected))
  }, [options])

  const isSeries = filters.type === 'serial'
  const actions = useMemo(() => {
    const list: { id: TicketAction; label: string }[] = []
    if (current) {
      // An episode has to be chosen first, so a series opens its page.
      if (isSeries) list.push({ id: 'details', label: t.cinemaOpen })
      else list.push({ id: 'watch', label: t.play }, { id: 'details', label: t.cinemaDetails })
      list.push(
        { id: 'next', label: t.cinemaNext },
        { id: 'seen', label: t.cinemaSeen },
        { id: 'hide', label: t.cinemaHide }
      )
    }
    if (lastMarked) list.push({ id: 'undo', label: t.cinemaUndo })
    return list
  }, [current, isSeries, lastMarked, t])
  const focusedAction = Math.min(actionIndex, Math.max(0, actions.length - 1))

  const runAction = useCallback((id: TicketAction | undefined) => {
    const item = sessionRef.current.current
    if (id === 'undo') undoMark()
    if (!item) return
    if (id === 'watch') onPlay(item.id)
    if (id === 'details') onSelectItem(item.id, item)
    if (id === 'next') nextTicket()
    if (id === 'seen') markCurrent('seen')
    if (id === 'hide') markCurrent('hidden')
  }, [markCurrent, nextTicket, onPlay, onSelectItem, undoMark])

  const others = useMemo(() => pool.filter(item => item.id !== currentId), [pool, currentId])
  const focusedCard = Math.min(gridIndex, Math.max(0, others.length - 1))
  const { itemsPerRow, cardWidth } = useGridLayout('.my-cinema-screen .category-grid', 240, [others.length, status])

  useEffect(() => {
    if (focusArea !== 'grid' && scrollRef.current) scrollRef.current.scrollTop = 0
  }, [focusArea])

  useEffect(() => {
    if (dropdownIndex === null) return
    const option = document.querySelector('.my-cinema-screen .category-filter-option.focused') as HTMLElement | null
    const dropdown = option?.parentElement
    if (!option || !dropdown) return
    if (option.offsetTop < dropdown.scrollTop) {
      dropdown.scrollTop = option.offsetTop
    } else if (option.offsetTop + option.offsetHeight > dropdown.scrollTop + dropdown.clientHeight) {
      dropdown.scrollTop = option.offsetTop + option.offsetHeight - dropdown.clientHeight
    }
  }, [dropdownIndex])

  const handlers = useMemo(() => {
    if (focusArea === 'filter' && dropdownIndex !== null) {
      const list = options[FILTER_KINDS[filterIndex]]
      return {
        onUp: () => setDropdownIndex(Math.max(0, dropdownIndex - 1)),
        onDown: () => setDropdownIndex(Math.min(list.length - 1, dropdownIndex + 1)),
        onBack: () => setDropdownIndex(null),
        onEnter: () => applyFilters(list[dropdownIndex].patch)
      }
    }
    if (focusArea === 'filter') {
      return {
        onLeft: () => (filterIndex > 0 ? setFilterIndex(filterIndex - 1) : onNavigateToMenu()),
        onRight: () => setFilterIndex(Math.min(FILTER_KINDS.length - 1, filterIndex + 1)),
        onDown: () => { if (status !== 'loading') setFocusArea('ticket') },
        onEnter: () => openDropdown(filterIndex)
      }
    }
    if (focusArea === 'ticket' || others.length === 0) {
      return {
        onLeft: () => (focusedAction > 0 ? setActionIndex(focusedAction - 1) : onNavigateToMenu()),
        onRight: () => setActionIndex(Math.min(Math.max(0, actions.length - 1), focusedAction + 1)),
        onUp: () => setFocusArea('filter'),
        onDown: () => {
          if (others.length === 0) return
          setScrollWithFocus(true)
          setGridIndex(0)
          setFocusArea('grid')
        },
        onEnter: () => {
          if (status === 'error') void draw()
          else if (status === 'ready') runAction(actions[focusedAction]?.id)
        }
      }
    }
    const grid = createGridNavigationHandlers({
      itemCount: others.length,
      itemsPerRow,
      focusedIndex: focusedCard,
      setFocusedIndex: index => {
        setScrollWithFocus(true)
        setGridIndex(index)
      },
      onSelect: index => {
        const item = others[index]
        if (item) onSelectItem(item.id, item)
      },
      onLeftEdge: onNavigateToMenu,
      onTopEdge: () => setFocusArea('ticket')
    })
    return {
      ...grid,
      onDown: () => {
        grid.onDown?.()
        if (focusedCard + itemsPerRow * 2 >= others.length && hasMorePages(sessionRef.current.paging)) void draw()
      }
    }
  }, [focusArea, dropdownIndex, options, filterIndex, others, status, focusedAction, actions, focusedCard, itemsPerRow, applyFilters, openDropdown, runAction, draw, onNavigateToMenu, onSelectItem])

  useKeyboardNavigation(handlers, isActive)

  const renderCard = (item: MovieItem, index: number, focused: boolean) => (
    <MovieCard
      movie={item}
      focused={focused && focusArea === 'grid'}
      onHover={() => {
        setScrollWithFocus(false)
        setFocusArea('grid')
        setGridIndex(index)
      }}
      onSelect={() => onSelectItem(item.id, item)}
    />
  )

  const ready = details && details.id === currentId ? details : null
  // Same rule as ItemScreen: small values are already minutes.
  const average = (!isSeries && ready?.duration?.average) || 0
  const minutes = average > 300 ? Math.floor(average / 60) : average
  const facts = current ? [
    current.year > 0 ? String(current.year) : '',
    ready ? ready.countries.slice(0, 2).map(country => country.title).join(', ') : '',
    ready ? ready.genres.slice(0, 3).map(genre => genre.title).join(', ') : '',
    minutes > 0 ? `${minutes} ${t.minuteShort}` : ''
  ].filter(Boolean) : []
  const ratings = current ? [
    current.imdbRating > 0 ? `${t.filterImdb} ${current.imdbRating.toFixed(1)}` : '',
    current.kinopoiskRating > 0 ? `${t.filterKp} ${current.kinopoiskRating.toFixed(1)}` : ''
  ].filter(Boolean) : []

  return (
    <div class="category-screen category-screen--chrome my-cinema-screen">
      <div class="category-chrome">
        <div class="category-chrome-bar">
          <h1 class="category-title">{t.menuMyCinema}</h1>
        </div>
        <div class="category-filters">
          {FILTER_KINDS.map((kind, index) => (
            <div
              key={kind}
              class={`category-filter ${focusArea === 'filter' && filterIndex === index ? 'focused' : ''}`}
              onMouseEnter={() => {
                if (dropdownIndex !== null) return
                setFocusArea('filter')
                setFilterIndex(index)
              }}
              onClick={() => openDropdown(index)}
            >
              <span class="category-filter-label">{filterLabels[kind]}:</span>
              <span class="category-filter-value">
                {(options[kind].find(option => option.selected) || options[kind][0]).label}
              </span>
              {focusArea === 'filter' && filterIndex === index && dropdownIndex !== null && (
                <div class="category-filter-dropdown" onClick={event => event.stopPropagation()}>
                  {options[kind].map((option, position) => (
                    <div
                      key={position}
                      class={`category-filter-option ${dropdownIndex === position ? 'focused' : ''}`}
                      onMouseEnter={() => setDropdownIndex(position)}
                      onClick={() => applyFilters(option.patch)}
                    >
                      {option.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div class="category-scroll" ref={scrollRef}>
        {status === 'loading' && <LoadingState />}
        {status === 'error' && <ErrorState onRetry={() => { void draw() }} />}
        {status === 'ready' && (
          <div class="cinema-ticket">
            {current && (
              <div class="cinema-ticket-poster">
                <PosterImage key={current.id} src={current.posters.medium || current.posters.big} alt="" loading="eager" />
              </div>
            )}
            <div class="cinema-ticket-body">
              {current ? (
                <>
                  <h2 class="cinema-ticket-title">{cardTitleForLanguage(current.title, language)}</h2>
                  <p class="cinema-ticket-facts">{facts.join(' · ')}</p>
                  <p class="cinema-ticket-ratings">{ratings.join('   ')}</p>
                  {ready && ready.directors.length > 0 && (
                    <p class="cinema-ticket-facts">
                      {t.director}: {ready.directors.slice(0, 2).map(person => person.name).join(', ')}
                    </p>
                  )}
                  <p class="cinema-ticket-plot">{current.plot || ready?.plot}</p>
                </>
              ) : (
                <p class="cinema-ticket-plot">{t.cinemaEmpty}</p>
              )}
              <div class="cinema-ticket-actions">
                {actions.map((action, index) => (
                  <button
                    key={action.id}
                    type="button"
                    class={`item-button ${index === 0 && action.id !== 'undo' ? 'item-button-primary' : 'item-button-secondary'} ${focusArea === 'ticket' && focusedAction === index ? 'focused' : ''}`}
                    onMouseEnter={() => {
                      setFocusArea('ticket')
                      setActionIndex(index)
                    }}
                    onClick={() => runAction(action.id)}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
              {lastMarked && (
                <p class="cinema-ticket-note">
                  {cardTitleForLanguage(lastMarked.item.title, language)}: {lastMarked.mark === 'seen' ? t.cinemaMarkedSeen : t.cinemaMarkedHidden}
                </p>
              )}
            </div>
          </div>
        )}
        {status === 'ready' && others.length > 0 && (
          <>
            <h3 class="cinema-more-title">{t.cinemaMore}</h3>
            <VirtualGrid
              items={others}
              focusedIndex={focusedCard}
              itemsPerRow={itemsPerRow}
              renderItem={renderCard}
              getItemKey={item => item.id}
              cardWidth={cardWidth}
              scrollContainerRef={scrollRef}
              scrollToFocused={scrollWithFocus && focusArea === 'grid'}
            />
          </>
        )}
      </div>
    </div>
  )
}
