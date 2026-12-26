import { CinemaPair } from '../components/CinemaPair'
import { CinemaRatings } from '../components/CinemaRatings'
import { Limit, clock, deadlines, fitsTime, durationMinutes, checkTimes } from '../utils/cinemaTime'
import { CinemaDialog, CinemaMenu } from '../components/CinemaDialog'
import { moods, Mood } from '../utils/cinema'
import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from 'preact/hooks'
import { getCountries, getGenres, getItem, Country, Genre, ItemDetails, MovieItem } from '../api/kinopub'
import {
  CinemaFilters, CinemaMark, CinemaPaging, RATING_CHOICES, YEAR_RANGES,
  drawCinemaItems, getCinemaFilters, hasMorePages, newPaging, saveCinemaFilters, setCinemaMark
} from '../api/myCinema'
import { cardTitleForLanguage } from '../components/MovieCard'
import { PosterGrid, usePosterColumns } from '../components/PosterGrid'
import { PosterImage } from '../components/PosterImage'
import { ScreenMessage } from '../components/ScreenMessage'
import { createGridNavigationHandlers, useDecodedImage, useKeyboardNavigation, KeyboardHandlers } from '../hooks'
import { forwardKeys } from '../hooks/forwardKeys'
import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import imdbIcon from '../assets/imdb.svg'
import kinopoiskIcon from '../assets/kinopoisk.svg'
import thumbUpIcon from '../assets/thumb-up.svg'
import '../styles/sections.css'
import '../styles/my-cinema.css'

interface MyCinemaScreenProps {
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onPlay: (itemId: number) => void
  onNavigateToMenu: () => void
  isActive: boolean
}

type FocusArea = 'filter' | 'ticket' | 'grid'
type FilterKind = 'type' | 'genre' | 'country' | 'years' | 'rating'
type TicketAction = 'watch' | 'details' | 'next' | 'previous' | 'more' | 'pair' | 'undo'

const FILTER_KINDS: FilterKind[] = ['type', 'genre', 'country', 'years', 'rating']
/** Draw more in the background when this few titles have not been on the ticket. */
const LOW_POOL = 4
/** Art and extra facts wait until the user stops drawing tickets. */
const SETTLE_MS = 300
const ANY_FILTERS: Partial<CinemaFilters> = { genreId: null, countryId: null, years: 0, imdbFrom: null }

interface Session {
  filters: CinemaFilters
  mood: Mood | null
  limit: Limit | null
  candidates: MovieItem[]
  durations: Record<number, number>
  trail: number[]
  cursor: number
  pool: MovieItem[]
  current: MovieItem | null
  /** Ids that were already on the ticket. */
  shown: number[]
  paging: CinemaPaging
}

/** The player unmounts this screen; keep the same ticket when it closes. */
let savedSession: Session | null = null

interface SavedFocus {
  area: FocusArea
  actionIndex: number
  gridIndex: number
}

const INITIAL_FOCUS: SavedFocus = { area: 'ticket', actionIndex: 0, gridIndex: 0 }
let savedFocus = INITIAL_FOCUS

export function resetMyCinemaSession(): void {
  savedSession = null
  savedFocus = INITIAL_FOCUS
}

function pickTicket(pool: MovieItem[], shown: number[]): MovieItem | null {
  const fresh = pool.filter(item => shown.indexOf(item.id) < 0)
  return fresh[Math.floor(Math.random() * fresh.length)] || null
}

function drawArt(canvas: HTMLCanvasElement, image: HTMLImageElement): void {
  const width = canvas.clientWidth || 800
  const height = canvas.clientHeight || 520
  canvas.width = width
  canvas.height = height
  let context: CanvasRenderingContext2D | null = null
  try {
    context = canvas.getContext('2d')
  } catch {
    return
  }
  if (!context || !image.naturalWidth || !image.naturalHeight) return
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const sourceWidth = width / scale
  const sourceHeight = height / scale
  context.drawImage(
    image,
    (image.naturalWidth - sourceWidth) / 2, (image.naturalHeight - sourceHeight) * 0.18, sourceWidth, sourceHeight,
    0, 0, width, height
  )
}

/**
 * Wide art never becomes an <img>: the webOS compositor stalls on large bitmaps
 * (see webos-image-rendering.mdc). Mount with a key per title.
 */
function TicketArt({ item }: { item: MovieItem }) {
  const wide = item.posters.wide || null
  const [settled, setSettled] = useState(false)
  const { image, ready } = useDecodedImage(settled ? wide : null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const poster = item.posters.medium || item.posters.big

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), SETTLE_MS)
    return () => window.clearTimeout(timer)
  }, [])

  useLayoutEffect(() => {
    if (image && canvasRef.current) drawArt(canvasRef.current, image)
  }, [image])

  return (
    <div class="cinema-ticket-art">
      {image
        ? <canvas ref={canvasRef} class="cinema-ticket-canvas" aria-hidden="true" />
        : (!wide || ready) && <PosterImage src={poster} alt="" class="cinema-ticket-poster" loading="eager" />}
    </div>
  )
}

export function MyCinemaScreen({ onSelectItem, onPlay, onNavigateToMenu, isActive }: MyCinemaScreenProps) {
  const { t, language } = useI18n()
  const [session, setSession] = useState<Session>(() => savedSession || {
    filters: getCinemaFilters(), mood: null, limit: null, candidates: [], durations: {}, trail: [], cursor: -1, pool: [], current: null, shown: [], paging: newPaging()
  })
  const { pool, current, mood, limit } = session
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!isActive || !current || current.type !== 'movie') return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [isActive, current?.id])
  const filters = useMemo(() => ({ ...session.filters, ...mood?.patch }), [session.filters, mood])
  const [pair, setPair] = useState(false)
  const [rating, setRating] = useState<{ item: MovieItem | null } | null>(null)
  const [menu, setMenu] = useState<CinemaMenu | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const sessionRef = useRef(session)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(session.current ? 'ready' : 'loading')
  const requestRef = useRef<symbol | null>(null)
  const [details, setDetails] = useState<ItemDetails | null>(null)
  const [lastMarked, setLastMarked] = useState<{ item: MovieItem; mark: CinemaMark; trail: number[]; cursor: number } | null>(null)
  const [genres, setGenres] = useState<Genre[]>([])
  const [countries, setCountries] = useState<Country[]>([])
  const [focusArea, setFocusArea] = useState<FocusArea>(savedFocus.area)
  const [filterIndex, setFilterIndex] = useState(0)
  const [dropdownIndex, setDropdownIndex] = useState<number | null>(null)
  const [actionIndex, setActionIndex] = useState(savedFocus.actionIndex)
  const [gridIndex, setGridIndex] = useState(savedFocus.gridIndex)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const dialogKeys = useRef<KeyboardHandlers>({})
  const messageKeys = useRef<KeyboardHandlers>({})

  useEffect(() => {
    savedFocus = { area: focusArea, actionIndex, gridIndex }
  }, [focusArea, actionIndex, gridIndex])

  const update = useCallback((patch: Partial<Session>) => {
    const next = { ...sessionRef.current, ...patch }
    sessionRef.current = next
    savedSession = next
    setSession(next)
  }, [])

  const showTicket = useCallback((item: MovieItem | null) => {
    const { shown, trail, cursor } = sessionRef.current
    const history = item && item.id !== trail[cursor]
      ? [...trail.slice(0, cursor + 1), item.id].slice(-20)
      : trail
    update({
      current: item,
      trail: history,
      cursor: history.length - 1,
      shown: item && shown.indexOf(item.id) < 0 ? [...shown, item.id] : shown
    })
  }, [update])

  /** Adds newly drawn titles to the pool; puts one on the ticket if it is empty. */
  const draw = useCallback(async () => {
    if (requestRef.current) return
    const request = Symbol()
    requestRef.current = request
    const { filters: base, mood, paging } = sessionRef.current
    const wanted = { ...base, ...mood?.patch }
    if (!sessionRef.current.current) setStatus('loading')
    try {
      const { limit, candidates } = sessionRef.current
      const found = candidates.length ? candidates : await drawCinemaItems(wanted, paging, sessionRef.current.pool, () => requestRef.current !== request)
      if (requestRef.current !== request) return
      if (limit) {
        update({ candidates: found })
        const result = await checkTimes(found, limit, getItem, () => requestRef.current !== request)
        if (requestRef.current !== request) return
        const { item, minutes, remaining, details } = result
        const { durations, pool } = sessionRef.current
        update({ candidates: remaining, pool: item ? [...pool, item] : pool,
          durations: item ? { ...durations, [item.id]: minutes } : durations })
        if (item) {
          showTicket(item)
          setDetails(details)
        }
        setStatus('ready')
        return
      }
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
    if (!currentId || details?.id === currentId) return
    setDetails(null)
    let cancelled = false
    // Skipping quickly through tickets should not request every one of them.
    const timer = window.setTimeout(() => {
      getItem(currentId).then(item => {
        if (!cancelled) setDetails(item)
      }).catch(err => {
        if (import.meta.env.DEV) console.error('getItem failed:', err)
      })
    }, SETTLE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [currentId])

  const nextTicket = useCallback(() => {
    const { pool: titles, shown, paging, current: previous } = sessionRef.current
    const { trail, cursor } = sessionRef.current
    const forward = titles.find(item => item.id === trail[cursor + 1])
    if (forward) {
      update({ current: forward, cursor: cursor + 1 })
      return
    }
    if (sessionRef.current.limit) {
      update({ current: null })
      void draw()
      return
    }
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
    const { trail, cursor } = sessionRef.current
    setLastMarked({ item, mark, trail, cursor })
    update({
      pool: sessionRef.current.pool.filter(other => other.id !== item.id),
      trail: trail.filter(id => id !== item.id),
      cursor: trail.slice(0, cursor).filter(id => id !== item.id).length - 1
    })
    nextTicket()
  }, [nextTicket, update])

  const undoMark = useCallback(() => {
    if (!lastMarked) return
    setCinemaMark(lastMarked.item.id, null)
    const { item, trail, cursor } = lastMarked
    update({ current: item, pool: [item, ...sessionRef.current.pool], trail, cursor })
    setStatus('ready')
    setLastMarked(null)
    setActionIndex(0)
  }, [lastMarked, update])

  const restart = useCallback((next: CinemaFilters, mood: Mood | null, limit = sessionRef.current.limit) => {
    closeMenu()
    requestRef.current = null
    update({
      filters: next, mood, limit: next.type === 'movie' ? limit : null,
      candidates: [], durations: {}, trail: [], cursor: -1,
      pool: [], current: null, shown: [], paging: newPaging()
    })
    setLastMarked(null)
    setGridIndex(0)
    setActionIndex(0)
    setFilterIndex(index => next.type === 'serial' && index >= FILTER_KINDS.length ? 0 : index)
    void draw()
  }, [draw, update, closeMenu])

  const confirm = useCallback((title: string, hint: string, run: () => void, back = closeMenu) => {
    setMenu({ title, hint, back, options: [
      { label: t.sectionsCancel, run: back },
      { label: t.cinApply, run: () => { closeMenu(); run() } }
    ] })
  }, [closeMenu, t])

  const applyFilters = useCallback((patch: Partial<CinemaFilters>) => {
    setDropdownIndex(null)
    const next = { ...session.filters, ...patch }
    const conflict = mood && (patch.type === 'serial' ||
      (patch.genreId !== undefined && mood.patch.genreId !== undefined) ||
      (patch.years !== undefined && mood.patch.years !== undefined))
    const apply = () => {
      saveCinemaFilters(next)
      restart(next, conflict ? null : mood)
    }
    if (conflict) confirm(t.cinReplace, mood.name + ' → ' + t.cinAny, apply)
    else if (JSON.stringify(next) !== JSON.stringify(session.filters)) apply()
  }, [restart, confirm, session.filters, mood, t])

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

  const isLoose = !filters.genreId && !filters.countryId && !filters.years && !filters.imdbFrom
  const filterLabels = useMemo<Record<FilterKind, string>>(() => ({
    type: t.cinemaType, genre: t.genre, country: t.country, years: t.year, rating: t.filterImdb
  }), [t])

  const isSeries = filters.type === 'serial'
  const filterCount = FILTER_KINDS.length + (isSeries ? 0 : 2)
  const timeLabel = limit ? ('until' in limit ? t.cinUntil + ' ' + clock(limit.until, now, t.cinTomorrow)
    : '≤ ' + limit.minutes + ' ' + t.minuteShort) : t.cinTime
  const openTime = useCallback(() => {
    const apply = (value: Limit | null) => restart(session.filters, mood, value)
    const start = Date.now()
    const chooseDeadline = () => setMenu({
      title: t.cinUntil, back: openTime,
      options: deadlines(start).map(until => ({
        label: clock(until, start, t.cinTomorrow), run: () => apply({ until }),
        checked: !!limit && 'until' in limit && limit.until === until
      }))
    })
    setMenu({ title: t.cinTime, back: closeMenu, options: [
      { label: t.cinUnlimited, checked: !limit, run: () => apply(null) },
      ...[90, 120].map(minutes => ({
        label: '≤ ' + minutes + ' ' + t.minuteShort, run: () => apply({ minutes }),
        checked: !!limit && 'minutes' in limit && limit.minutes === minutes
      })),
      { label: t.cinUntil + '…', checked: !!limit && 'until' in limit, run: chooseDeadline }
    ] })
  }, [t, restart, session.filters, mood, limit, closeMenu])
  const openMoods = useCallback(() => {
    const base = session.filters
    setMenu({ title: t.cinMood, back: closeMenu, options: [
      { label: t.cinAny, checked: !mood, run: () => restart(base, null) },
      { label: t.cinTaste + ' · ' + t.cinRatings, checked: mood?.personal, run: () => setRating({ item: null }) },
      ...moods(genres, t).map(choice => ({
        label: choice.name + ' · ' + choice.rule, checked: choice.name === mood?.name,
        run: () => {
          const kind = choice.patch.years ? 'years' : 'genre'
          const old = options[kind].find(option => option.selected)?.label || filterLabels[kind]
          const apply = () => restart(base, choice)
          if (kind === 'years' ? filters.years && filters.years !== choice.patch.years
            : filters.genreId && filters.genreId !== choice.patch.genreId) {
            confirm(t.cinReplace, old + ' → ' + choice.rule, apply, openMoods)
          } else apply()
        }
      }))
    ] })
  }, [session.filters, mood, closeMenu, t, genres, options, filters, filterLabels, restart, confirm])

  const openDropdown = useCallback((index: number) => {
    if (index >= FILTER_KINDS.length) {
      setFocusArea('filter')
      setFilterIndex(index)
      setDropdownIndex(null)
      if (index === FILTER_KINDS.length) openMoods()
      else openTime()
      return
    }
    const selected = options[FILTER_KINDS[index]].findIndex(option => option.selected)
    setFocusArea('filter')
    setFilterIndex(index)
    setDropdownIndex(Math.max(0, selected))
  }, [options, openMoods, openTime])
  const actions = useMemo(() => {
    const list: { id: TicketAction; label: string }[] = []
    if (current) {
      // An episode has to be chosen first, so a series opens its page.
      if (isSeries) list.push({ id: 'details', label: t.cinemaOpen })
      else list.push({ id: 'watch', label: t.play })
      list.push({ id: 'next', label: t.cinemaNext })
      if (session.cursor > 0) list.push({ id: 'previous', label: t.cinPrev })
      list.push({ id: 'more', label: t.cinOptions })
      if (!isSeries) list.push({ id: 'pair', label: t.cinPair })
    }
    if (current && lastMarked) list.push({ id: 'undo', label: t.cinemaUndo })
    return list
  }, [current, isSeries, lastMarked, t, session.cursor])
  const focusedAction = Math.min(actionIndex, Math.max(0, actions.length - 1))

  const runAction = useCallback((id: TicketAction | undefined) => {
    const item = sessionRef.current.current
    if (id === 'undo') undoMark()
    if (!item) return
    if (id === 'watch') {
      if (limit && !fitsTime(details?.id === item.id ? durationMinutes(details) : session.durations[item.id], limit, Date.now())) {
        confirm(t.cinOver, timeLabel, () => onPlay(item.id))
      } else onPlay(item.id)
    }
    if (id === 'details') onSelectItem(item.id, item)
    if (id === 'next') nextTicket()
    if (id === 'previous') {
      const cursor = session.cursor - 1
      const previous = pool.find(entry => entry.id === session.trail[cursor])
      if (previous) {
        update({ current: previous, cursor })
        if (!cursor) setActionIndex(1)
      }
    }
    if (id === 'pair') {
      if (limit && !fitsTime(details?.id === item.id ? durationMinutes(details) : session.durations[item.id], limit, Date.now())) {
        confirm(t.cinLate, timeLabel, openTime)
      } else setPair(true)
    }
    if (id === 'more') {
      setMenu({ title: cardTitleForLanguage(item.title, language), back: closeMenu, options: [
        ...(!isSeries ? [{ label: t.cinemaDetails, run: () => { closeMenu(); onSelectItem(item.id, item) } }] : []),
        { label: t.cinemaSeen, run: () => { closeMenu(); markCurrent('seen') } },
        ...(!isSeries ? [{ label: t.cinRate, run: () => setRating({ item }) }] : []),
        { label: t.cinemaHide, run: () => { closeMenu(); markCurrent('hidden') } }
      ] })
    }
  }, [markCurrent, nextTicket, onPlay, onSelectItem, undoMark, session, pool, update, details, limit, timeLabel, confirm, openTime, language, closeMenu, isSeries, t])

  const useTaste = (genre: Genre | null) => {
    setRating(null)
    restart(session.filters, genre ? {
      personal: true, name: t.cinTaste, rule: genre.title, patch: { genreId: genre.id }
    } : null)
  }

  const others = useMemo(() => pool.filter(item => item.id !== currentId &&
    (!limit || fitsTime(session.durations[item.id], limit, now))), [pool, currentId, limit, session.durations, now])
  const focusedCard = Math.min(gridIndex, Math.max(0, others.length - 1))
  const itemsPerRow = usePosterColumns([others.length, status])

  // Only for keys: under a pointer the content must not jump.
  useEffect(() => {
    if (scrollWithFocus && focusArea !== 'grid' && scrollRef.current) scrollRef.current.scrollTop = 0
  }, [focusArea, actionIndex, filterIndex, scrollWithFocus])

  useEffect(() => {
    if (dropdownIndex === null) return
    const option = document.querySelector('.cinema-filter-panel .ui-option.focused') as HTMLElement | null
    const dropdown = option?.parentElement
    if (!option || !dropdown) return
    const pad = 10
    if (option.offsetTop - pad < dropdown.scrollTop) {
      dropdown.scrollTop = option.offsetTop - pad
    } else if (option.offsetTop + option.offsetHeight + pad > dropdown.scrollTop + dropdown.clientHeight) {
      dropdown.scrollTop = option.offsetTop + option.offsetHeight + pad - dropdown.clientHeight
    }
  }, [dropdownIndex])

  const onTicket = focusArea === 'ticket' || (focusArea === 'grid' && others.length === 0)
  const hasTicket = status === 'ready' && current !== null
  /** Loading, error and "nothing fits" bring their own buttons and keys. */
  const messageActive = focusArea !== 'filter' && !hasTicket
  const toFilters = useCallback(() => {
    setScrollWithFocus(true)
    setFocusArea('filter')
  }, [])

  const handlers = useMemo(() => {
    if (focusArea === 'filter' && dropdownIndex !== null) {
      const list = options[FILTER_KINDS[filterIndex]]
      const toFilter = (index: number) => {
        setDropdownIndex(null)
        setFilterIndex(Math.max(0, Math.min(filterCount - 1, index)))
      }
      return {
        onUp: () => setDropdownIndex(Math.max(0, dropdownIndex - 1)),
        onDown: () => setDropdownIndex(Math.min(list.length - 1, dropdownIndex + 1)),
        onLeft: () => toFilter(filterIndex - 1),
        onRight: () => toFilter(filterIndex + 1),
        onBack: () => setDropdownIndex(null),
        onEnter: () => { if (list[dropdownIndex]) applyFilters(list[dropdownIndex].patch) }
      }
    }
    if (focusArea === 'filter') {
      return {
        onLeft: () => (filterIndex > 0 ? setFilterIndex(filterIndex - 1) : onNavigateToMenu()),
        onRight: () => setFilterIndex(Math.min(filterCount - 1, filterIndex + 1)),
        onDown: () => {
          if (status === 'loading') return
          setScrollWithFocus(true)
          setFocusArea('ticket')
        },
        onEnter: () => openDropdown(filterIndex),
        onBack: onNavigateToMenu
      }
    }
    if (onTicket) {
      const toAction = (index: number) => {
        setScrollWithFocus(true)
        setActionIndex(index)
      }
      return {
        onLeft: () => (focusedAction > 0 ? toAction(focusedAction - 1) : onNavigateToMenu()),
        onRight: () => toAction(Math.min(Math.max(0, actions.length - 1), focusedAction + 1)),
        onUp: toFilters,
        onDown: () => {
          if (others.length === 0) return
          setScrollWithFocus(true)
          setGridIndex(0)
          setFocusArea('grid')
        },
        onEnter: () => runAction(actions[focusedAction]?.id),
        onBack: onNavigateToMenu
      }
    }
    const toTicket = () => {
      setScrollWithFocus(true)
      setFocusArea('ticket')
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
      onTopEdge: toTicket
    })
    return {
      ...grid,
      onBack: toTicket,
      onDown: () => {
        grid.onDown?.()
        if (!sessionRef.current.limit && focusedCard + itemsPerRow * 2 >= others.length && hasMorePages(sessionRef.current.paging)) void draw()
      }
    }
  }, [filterCount, focusArea, onTicket, dropdownIndex, options, filterIndex, others, status, focusedAction, actions, focusedCard, itemsPerRow, applyFilters, openDropdown, runAction, draw, toFilters, onNavigateToMenu, onSelectItem])

  useKeyboardNavigation(menu || pair ? forwardKeys(dialogKeys) : messageActive ? forwardKeys(messageKeys) : handlers, isActive)

  const ready = details && details.id === currentId ? details : null
  const minutes = isSeries ? 0 : ready ? durationMinutes(ready) : current ? session.durations[current.id] || 0 : 0
  const endTime = minutes ? clock(now + minutes * 60000, now, t.cinTomorrow) : ''
  const spare = minutes && limit && 'until' in limit ? Math.floor((limit.until - now) / 60000) - minutes : null
  const facts = ready ? [
    minutes >= 60 ? `${Math.floor(minutes / 60)} ${t.hourShort} ${minutes % 60} ${t.minuteShort}` : minutes > 0 ? `${minutes} ${t.minuteShort}` : '',
    ready.countries.slice(0, 2).map(country => country.title).join(', '),
    ready.genres.slice(0, 3).map(genre => genre.title).join(', ')
  ].filter(Boolean) : []
  const title = current ? cardTitleForLanguage(current.title, language) : ''
  const otherTitle = current
    ? current.title.split('/').map(part => part.trim()).filter(part => part && title.indexOf(part) < 0).join(' / ')
    : ''
  const titleSize = title.length <= 13 ? 'is-short' : title.length > 44 ? 'is-long' : ''
  const directors = ready ? ready.directors.slice(0, 2).map(person => person.name).join(', ') : ''
  const ratings = current ? [
    { icon: imdbIcon, alt: 'IMDb', value: current.imdbRating > 0 ? current.imdbRating.toFixed(1) : '' },
    { icon: kinopoiskIcon, alt: 'KP', value: current.kinopoiskRating > 0 ? current.kinopoiskRating.toFixed(1) : '' },
    { icon: thumbUpIcon, alt: '', value: current.ratingPercentage > 0 ? `${current.ratingPercentage}%` : '' }
  ].filter(rating => rating.value) : []

  const previousTicket = !current && pool.find(item => item.id === session.trail[session.cursor])
  const ticketNumber = Math.max(1, session.shown.length - (session.trail.length - 1 - session.cursor))
  const messageActions = status === 'error'
    ? [
        { label: t.retry, onSelect: () => { void draw() } },
        ...(limit ? [{ label: t.cinUnlimited, onSelect: () => restart(session.filters, mood, null) }] : []),
        ...(lastMarked ? [{ label: t.cinemaUndo, onSelect: undoMark }] : [])
      ]
    : status === 'ready'
      ? [
          ...(limit ? [
            ...(session.candidates.length || hasMorePages(session.paging)
              ? [{ label: t.cinCheck, onSelect: () => { void draw() } }] : []),
            { label: t.cinUnlimited, onSelect: () => restart(session.filters, mood, null) },
            ...(previousTicket ? [{ label: t.cinPrev, onSelect: () => {
              update({ current: previousTicket })
            } }] : [])
          ] : []),
          ...(mood ? [{ label: t.cinAny, onSelect: () => restart(session.filters, null) }] : []),
          ...(!limit && previousTicket ? [{ label: t.cinPrev, onSelect: () => update({ current: previousTicket }) }] : []),
          ...(isLoose || limit || mood ? [] : [{
            label: t.cinemaLoosen,
            onSelect: () => {
              setFocusArea('ticket')
              applyFilters(ANY_FILTERS)
            }
          }]),
          ...(lastMarked ? [{ label: t.cinemaUndo, onSelect: undoMark }] : [])
        ]
      : []

  return (
    <div class="section-screen my-cinema-screen">
      {pair && current && (
        <CinemaPair keys={dialogKeys} films={[current, ...others]}
          close={() => setPair(false)}
          filters={() => { setPair(false); toFilters() }}
          select={film => {
            setPair(false)
            if (film.id !== current.id) showTicket(film)
            setActionIndex(0)
            setScrollWithFocus(true)
          }}
        />
      )}
      {rating && (
        <CinemaRatings item={rating.item} keys={dialogKeys} genres={genres}
          explicitGenre={session.filters.genreId} back={() => setRating(null)} apply={useTaste}
          changed={genre => {
            if (mood?.personal) useTaste(genre && (!session.filters.genreId || session.filters.genreId === genre.id) ? genre : null)
            else { setRating(null); closeMenu() }
          }}
        />
      )}
      {menu && !rating && <CinemaDialog key={menu.title} menu={menu} keys={dialogKeys} />}
      <div class="section-head">
        <h1 class="ui-title">{t.menuMyCinema}</h1>
        <div class="cinema-filters">
          {FILTER_KINDS.map((kind, index) => {
            const focused = focusArea === 'filter' && filterIndex === index
            const chosen = options[kind].find(option => option.selected)
            // The first option of every filter but the type means "any".
            const isSet = kind === 'type' || (chosen !== undefined && chosen !== options[kind][0])
            return (
              <div
                key={kind}
                class={`ui-pill cinema-filter ${isSet && kind !== 'type' ? 'active' : ''} ${focused ? 'focused' : ''}`}
                onMouseEnter={() => {
                  if (dropdownIndex !== null || !isPointerActive()) return
                  setScrollWithFocus(false)
                  setFocusArea('filter')
                  setFilterIndex(index)
                }}
                onClick={() => {
                  if (focused && dropdownIndex !== null) setDropdownIndex(null)
                  else openDropdown(index)
                }}
              >
                <span class="cinema-filter-value">
                  {!isSet ? filterLabels[kind] : kind === 'rating' ? `${filterLabels[kind]} ${chosen!.label}` : chosen!.label}
                </span>
                {focused && dropdownIndex !== null && (
                  <div class="ui-panel cinema-filter-panel" onClick={event => event.stopPropagation()}>
                    {options[kind].map((option, position) => (
                      <div
                        key={position}
                        class={`ui-option ${option.selected ? 'checked' : ''} ${dropdownIndex === position ? 'focused' : ''}`}
                        onMouseEnter={() => { if (isPointerActive()) setDropdownIndex(position) }}
                        onClick={() => applyFilters(option.patch)}
                      >
                        {option.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          {!isSeries && [mood?.name || t.cinMood, timeLabel].map((label, offset) => {
            const index = FILTER_KINDS.length + offset
            const active = offset === 0 ? mood : limit
            return (
              <button type="button" key={index}
                class={`ui-pill cinema-filter ${active ? 'active' : ''} ${focusArea === 'filter' && filterIndex === index ? 'focused' : ''}`}
                onMouseEnter={() => {
                  if (dropdownIndex === null && isPointerActive()) {
                    setFocusArea('filter')
                    setFilterIndex(index)
                  }
                }}
                onClick={() => openDropdown(index)}>{label}</button>
            )
          })}
        </div>
      </div>

      <div class="section-scroll" ref={scrollRef}>
        {!hasTicket && (
          <ScreenMessage
            key={status}
            loading={status === 'loading'}
            text={status === 'loading' ? t.cinemaDrawing : status === 'error' ? t.errorLoading : limit ? t.cinNoTime : t.cinemaEmpty}
            hint={messageActions.length === 0 ? t.sectionsBackHint : undefined}
            actions={messageActions}
            keys={messageKeys}
            hasFocus={messageActive}
            onBack={onNavigateToMenu}
            onLeftEdge={onNavigateToMenu}
            onTopEdge={toFilters}
          />
        )}
        {status === 'ready' && current && (
          <>
            <div class="cinema-ticket" key={current.id}>
              <TicketArt item={current} />
              <div class="cinema-ticket-body">
                <h2 class={`cinema-ticket-title ${titleSize}`}>{title}</h2>
                {otherTitle && <p class="cinema-ticket-original">{otherTitle}</p>}
                <p class="cinema-ticket-facts">{facts.join(' · ')}</p>
                <p class="cinema-ticket-director">{directors && `${t.director}: ${directors}`}</p>
                <p class="cinema-ticket-plot">{current.plot || ready?.plot}</p>
              </div>
              <div class="cinema-ticket-stub">
                <div class="cinema-ticket-number">{t.cinemaTicket} № {ticketNumber}</div>
                {mood?.personal && <p class="cinema-end">{t.cinReason} · {mood.rule}</p>}
                {endTime && <p class="cinema-end">{t.cinEnds} {endTime}</p>}
                {spare !== null && <p class="cinema-end">
                  {spare < 0 ? t.cinLate : `${t.cinSpare} ${spare} ${t.minuteShort}`}
                </p>}
                {ratings.map(rating => (
                  <div class="cinema-ticket-rating" key={rating.icon}>
                    <img src={rating.icon} alt={rating.alt} />
                    {rating.value}
                  </div>
                ))}
                <div class="cinema-ticket-foot">
                  {current.year > 0 && <span>{current.year}</span>}
                  {current.quality >= 720 && (
                    <span class="cinema-ticket-quality">{current.quality >= 2160 ? '4K' : 'HD'}</span>
                  )}
                </div>
              </div>
            </div>
            <div class="cinema-actions">
              {actions.map((action, index) => (
                <button
                  key={action.id}
                  type="button"
                  class={`ui-button ${onTicket && focusedAction === index ? 'focused' : ''}`}
                  onMouseEnter={() => {
                    if (!isPointerActive()) return
                    setScrollWithFocus(false)
                    setFocusArea('ticket')
                    setActionIndex(index)
                  }}
                  onClick={() => {
                    setFocusArea('ticket')
                    setActionIndex(index)
                    runAction(action.id)
                  }}
                >
                  {action.label}
                </button>
              ))}
              {lastMarked && (
                <div class="ui-hint cinema-ticket-note">
                  <p>{cardTitleForLanguage(lastMarked.item.title, language)}</p>
                  <p>{lastMarked.mark === 'seen' ? t.cinemaMarkedSeen : t.cinemaMarkedHidden}</p>
                </div>
              )}
            </div>
          </>
        )}
        {hasTicket && others.length > 0 && (
          <>
            <h3 class="ui-heading cinema-more-title">{t.cinemaMore}</h3>
            <PosterGrid
              items={others}
              focusedIndex={focusedCard}
              hasFocus={focusArea === 'grid'}
              itemsPerRow={itemsPerRow}
              scrollRef={scrollRef}
              scrollToFocused={scrollWithFocus && focusArea === 'grid'}
              onHover={index => {
                setScrollWithFocus(false)
                setFocusArea('grid')
                setGridIndex(index)
              }}
              onSelect={(item, index) => {
                setFocusArea('grid')
                setGridIndex(index)
                onSelectItem(item.id, item)
              }}
            />
          </>
        )}
      </div>
    </div>
  )
}
