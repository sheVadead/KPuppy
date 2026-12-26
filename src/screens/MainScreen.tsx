import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'preact/hooks'
import { getItems, getFreshItems, getWatching, monthAgoUnix, MovieItem, ItemsParams } from '../api/kinopub'
import { getLocalSettings, getTokens } from '../storage'
import { useCalmValue } from '../hooks/useCalmValue'
import { MovieRow } from '../components/MovieRow'
import { Stage } from '../components/Stage'
import { useKeyboardNavigation, useScrollToFocused, useWheelScroll, KEY_CODES } from '../hooks'
import { LoadingState } from '../components/LoadingSpinner'
import { FocusPlate, hidePlate, placePlate } from '../components/FocusPlate'
import { isScrolling, offsetWithin, restingPosition } from '../utils/glide'
import { isPointerActive } from '../utils/pointerActivity'
import { useI18n } from '../i18n'
import { Translations } from '../i18n/translations'
import '../styles/main.css'

interface MainScreenProps {
  onBack: () => void
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  /** OK on a "Continue watching" card: play right away. */
  onContinue?: (itemId: number, preview?: MovieItem) => void
  onNavigateToMenu: () => void
  isActive: boolean
  initialFocusRow?: number
  initialFocusCol?: number
  onFocusChange?: (row: number, col: number) => void
}

type FeedSource = 'items' | 'fresh'

interface ContentRow {
  id: string
  titleKey: keyof Translations
  params?: ItemsParams
  feed?: FeedSource
  isWatching?: boolean
  items: MovieItem[]
  loading: boolean
  loadingMore: boolean
  /** The first page could not be loaded. */
  failed: boolean
  page: number
  hasMore: boolean
  /** Titles in the whole shelf; 0 when the API does not say. */
  total: number
}

interface RowConfig {
  id: string
  titleKey: keyof Translations
  params?: ItemsParams
  feed?: FeedSource
  isWatching?: boolean
}

const HOME_PER_PAGE = 20
/** Ask for the next page while the loaded cards still fill the screen. */
const LOAD_AHEAD = 10
/** Height of .home-shelf. */
const SHELF_HEIGHT = 430

function createHomeRowConfigs(): RowConfig[] {
  const lastMonth = monthAgoUnix()

  return [
    { id: 'watching', titleKey: 'categoryContinueWatching', isWatching: true },
    {
      id: 'popular-movies',
      titleKey: 'popularMovies',
      params: {
        type: 'movie',
        sort: 'views-',
        page: 0,
        perpage: HOME_PER_PAGE,
        conditions: [`created>=${lastMonth}`]
      }
    },
    {
      id: 'fresh-movies',
      titleKey: 'freshMovies',
      feed: 'fresh',
      params: { type: 'movie', page: 0, perpage: HOME_PER_PAGE }
    },
    {
      id: 'popular-series',
      titleKey: 'popularSeries',
      params: { type: 'serial', sort: 'watchers-', page: 0, perpage: HOME_PER_PAGE }
    },
    {
      id: 'fresh-series',
      titleKey: 'freshSeries',
      feed: 'fresh',
      params: { type: 'serial', page: 0, perpage: HOME_PER_PAGE }
    },
    {
      id: 'new-concerts',
      titleKey: 'newConcerts',
      params: { type: 'concert', sort: 'created-', page: 0, perpage: HOME_PER_PAGE }
    },
    {
      id: 'new-docs',
      titleKey: 'newDocs',
      params: { type: 'documovie', sort: 'created-', page: 0, perpage: HOME_PER_PAGE }
    },
    {
      id: 'new-docuseries',
      titleKey: 'newDocuseries',
      params: { type: 'docuserial', sort: 'created-', page: 0, perpage: HOME_PER_PAGE }
    },
    {
      id: 'new-tvshows',
      titleKey: 'newTvShows',
      params: { type: 'tvshow', sort: 'created-', page: 0, perpage: HOME_PER_PAGE }
    },
  ]
}

interface FocusRequest {
  row: number
  col: number
  /** Title that had focus: found again if the shelf changes underneath. */
  id?: number
}

interface FocusPosition {
  row: number
  col: number
}

/**
 * Shelves and focus of the last visit, kept while the player or another section
 * replaces this screen. Without it a card beyond the first page is not there to
 * return to.
 */
interface HomeSnapshot {
  rows: ContentRow[]
  rowId: string
  itemId?: number
  position: FocusPosition
  colMemory: Record<string, number>
}

let snapshot: HomeSnapshot | null = null

/** Shelves loaded from the initial position after a restart of the app. */
const MAX_RESTORE_PAGES = 6

/** A held Up must stop at the first shelf instead of opening the title. */
const HELD_KEY_MS = 700

function canHoldFocus(row: ContentRow): boolean {
  return row.loading || row.items.length > 0
}

function findRow(rows: ContentRow[], from: number, step: 1 | -1): number {
  for (let index = from; index >= 0 && index < rows.length; index += step) {
    if (canHoldFocus(rows[index])) return index
  }
  return -1
}

/** Where focus really is: never on a shelf that turned out empty or on a missing card. */
function resolveFocus(rows: ContentRow[], focus: FocusRequest): FocusPosition {
  const wanted = Math.max(0, Math.min(rows.length - 1, focus.row))
  let row = findRow(rows, wanted, 1)
  if (row < 0) row = findRow(rows, wanted, -1)
  if (row < 0) return { row: wanted, col: 0 }
  if (row !== focus.row) return { row, col: 0 }

  const { items } = rows[row]
  if (items.length === 0) return { row, col: focus.col }
  if (focus.id !== undefined && items[focus.col]?.id !== focus.id) {
    const found = items.findIndex(item => item.id === focus.id)
    if (found >= 0) return { row, col: found }
  }
  return { row, col: Math.max(0, Math.min(focus.col, items.length - 1)) }
}

function emptyRow(config: RowConfig): ContentRow {
  return {
    ...config,
    items: [],
    loading: true,
    loadingMore: false,
    failed: false,
    page: config.params?.page ?? 0,
    hasMore: !config.isWatching,
    total: 0
  }
}

function initialRows(configs: RowConfig[]): ContentRow[] {
  return configs.map(config => {
    const kept = snapshot?.rows.find(row => row.id === config.id && row.items.length > 0)
    return kept ? { ...kept, ...config, loading: false, loadingMore: false } : emptyRow(config)
  })
}

interface RowPage {
  items: MovieItem[]
  page: number
  hasMore: boolean
  total: number
}

async function fetchRowPage(config: RowConfig, page: number): Promise<RowPage> {
  const response = config.feed === 'fresh'
    ? await getFreshItems(config.params?.type, config.params?.perpage ?? HOME_PER_PAGE, page)
    : await getItems({ ...config.params!, page })
  return {
    items: response.items,
    page,
    hasMore: page + 1 < response.pagination.total,
    total: response.pagination.totalItems || 0
  }
}

function appendItems(items: MovieItem[], more: MovieItem[]): MovieItem[] {
  const seen = new Set(items.map(item => item.id))
  return [...items, ...more.filter(item => !seen.has(item.id))]
}

/** Puts a freshly loaded first page into a shelf that may still show the last visit. */
function mergeFirstPage(row: ContentRow, fresh: RowPage, focusedId?: number): ContentRow {
  const next: ContentRow = { ...row, ...fresh, loading: false, failed: false }
  if (row.items.length === 0) return next
  if (row.isWatching) {
    // Known progress stays visible until the new one has been read.
    const known = new Map(row.items.map(item => [item.id, item] as [number, MovieItem]))
    return { ...next, items: fresh.items.map(item => (item.resume ? item : known.get(item.id) || item)) }
  }
  const unchanged = fresh.items.every((item, index) => row.items[index]?.id === item.id)
  const losesFocus = focusedId !== undefined
    && row.items.some(item => item.id === focusedId)
    && !fresh.items.some(item => item.id === focusedId)
  return unchanged || losesFocus ? row : next
}

/** Pause after the last key before a distant shelf is built. */
const PREPARE_AFTER_MS = 400

export function MainScreen({
  onBack,
  onSelectItem,
  onContinue,
  onNavigateToMenu,
  isActive,
  initialFocusRow = 0,
  initialFocusCol = 0,
  onFocusChange
}: MainScreenProps) {
  const { t } = useI18n()
  const [rowConfigs] = useState<RowConfig[]>(() => {
    const configs = createHomeRowConfigs()
    return getLocalSettings().showContinueWatching
      ? configs
      : configs.filter(config => !config.isWatching)
  })
  const [rows, setRows] = useState<ContentRow[]>(() => initialRows(rowConfigs))
  const [focus, setFocus] = useState<FocusRequest>(() => {
    const row = rowConfigs.findIndex(config => config.id === snapshot?.rowId)
    if (snapshot && row >= 0
      && snapshot.position.row === initialFocusRow && snapshot.position.col === initialFocusCol) {
      return { row, col: initialFocusCol, id: snapshot.itemId }
    }
    return { row: initialFocusRow, col: initialFocusCol }
  })
  const [attempt, setAttempt] = useState(0)
  /** Pointer hover must not auto-scroll (webOS edge cascade); keyboard/D-pad may. */
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const rowsContainerRef = useRef<HTMLDivElement>(null)
  /** Last focused column per shelf, so Up/Down returns to where the user was in it. */
  const colMemory = useRef<Record<string, number>>(snapshot ? { ...snapshot.colMemory } : {})
  const onFocusChangeRef = useRef(onFocusChange)
  onFocusChangeRef.current = onFocusChange
  const loadingMoreRef = useRef<Record<string, boolean>>({})

  // Key handlers read these, so repeated keys never act on an outdated render.
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  const focusRef = useRef(focus)

  const { row: focusedRow, col: focusedCol } = resolveFocus(rows, focus)
  const activeRow = rows[focusedRow]
  const focusedItem = activeRow?.items[focusedCol] || null
  const stage = useMemo(
    () => ({ item: focusedItem, continuing: Boolean(activeRow?.isWatching) }),
    [focusedItem, activeRow?.isWatching]
  )
  const calmStage = useCalmValue(stage)

  useEffect(() => {
    if (activeRow) colMemory.current[activeRow.id] = focusedCol
    onFocusChangeRef.current?.(focusedRow, focusedCol)
  }, [focusedRow, focusedCol])

  useEffect(() => () => {
    // Without tokens the user has logged out: the next one must not see this.
    if (!getTokens()) {
      snapshot = null
      return
    }
    const position = resolveFocus(rowsRef.current, focusRef.current)
    const row = rowsRef.current[position.row]
    snapshot = {
      rows: rowsRef.current,
      rowId: row.id,
      itemId: row.items[position.col]?.id,
      position,
      colMemory: colMemory.current
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const updateRow = (index: number, update: (row: ContentRow) => ContentRow) => {
      if (cancelled) return
      setRows(prev => prev.map((row, i) => (i === index ? update(row) : row)))
    }

    async function loadRow(index: number) {
      const config = rowConfigs[index]
      try {
        if (config.isWatching) {
          // Paint the row after the two lightweight watching requests. Missing
          // ratings, quality and progress are filled in the background with
          // bounded fan-out.
          const items = await getWatching({ enrich: false })
          updateRow(index, row => mergeFirstPage(row, { items, page: 0, hasMore: false, total: items.length }))
          void getWatching({ concurrency: 3 }).then(enriched => {
            updateRow(index, row => ({ ...row, items: enriched, total: enriched.length }))
          }).catch(err => {
            if (import.meta.env.DEV) console.error('Failed to enrich continue watching:', err)
          })
          return
        }

        let loaded = await fetchRowPage(config, config.params?.page ?? 0)
        const reach = index === initialFocusRow && rowsRef.current[index].items.length === 0 ? initialFocusCol : 0
        for (let i = 1; i < MAX_RESTORE_PAGES && loaded.hasMore && loaded.items.length <= reach && !cancelled; i++) {
          const more = await fetchRowPage(config, loaded.page + 1).catch(() => null)
          if (!more) break
          loaded = { ...more, items: appendItems(loaded.items, more.items) }
        }
        updateRow(index, row => {
          const position = resolveFocus(rowsRef.current, focusRef.current)
          return mergeFirstPage(row, loaded, position.row === index ? row.items[position.col]?.id : undefined)
        })
      } catch (err) {
        if (import.meta.env.DEV) console.error(`Failed to load ${config.titleKey}:`, err)
        updateRow(index, row => (row.items.length > 0
          ? row
          : { ...row, loading: false, failed: true, hasMore: false }))
      }
    }

    async function loadRowsWithConcurrency(limit = 3) {
      let next = 0
      async function worker() {
        while (next < rowConfigs.length && !cancelled) {
          const index = next
          next += 1
          await loadRow(index)
        }
      }
      const workers = Array.from({ length: Math.min(limit, rowConfigs.length) }, () => worker())
      await Promise.all(workers)
    }

    loadRowsWithConcurrency()
    return () => {
      cancelled = true
    }
  }, [rowConfigs, attempt])

  const loadMoreForRow = useCallback(async (rowIndex: number) => {
    const row = rowsRef.current[rowIndex]
    if (!row || row.isWatching || !row.hasMore || loadingMoreRef.current[row.id]) return
    loadingMoreRef.current[row.id] = true
    setRows(prev => prev.map((r, i) => i === rowIndex ? { ...r, loadingMore: true } : r))

    try {
      const more = await fetchRowPage(row, row.page + 1)
      setRows(prev => prev.map((r, i) => i === rowIndex
        ? { ...r, ...more, items: appendItems(r.items, more.items), loadingMore: false }
        : r))
    } catch (err) {
      if (import.meta.env.DEV) console.error(`Failed to load more ${row.titleKey}:`, err)
      setRows(prev => prev.map((r, i) => i === rowIndex ? { ...r, loadingMore: false, hasMore: false } : r))
    } finally {
      loadingMoreRef.current[row.id] = false
    }
  }, [])

  /** The wheel moved the shelves off their line: the next key has to bring them back. */
  const wheeledRef = useRef(false)
  const [realigned, setRealigned] = useState(0)

  const moveFocus = useCallback((row: number, col: number, byKeyboard: boolean) => {
    if (byKeyboard && wheeledRef.current) {
      wheeledRef.current = false
      setRealigned(prev => prev + 1)
    }
    const next = { row, col, id: rowsRef.current[row]?.items[col]?.id }
    focusRef.current = next
    setScrollWithFocus(byKeyboard)
    setFocus(next)
  }, [])

  const anyReady = rows.some(row => row.items.length > 0)
  const nothingToShow = !anyReady && rows.every(row => !row.loading)

  const retry = useCallback(() => {
    const first = { row: 0, col: 0 }
    focusRef.current = first
    setFocus(first)
    setRows(rowConfigs.map(emptyRow))
    setAttempt(prev => prev + 1)
  }, [rowConfigs])

  const openItem = useCallback((row: ContentRow | undefined, movie: MovieItem | undefined) => {
    if (!row || !movie) return
    if (row.isWatching && onContinue) onContinue(movie.id, movie)
    else onSelectItem(movie.id, movie)
  }, [onContinue, onSelectItem])

  const heldUpSince = useRef(0)
  useEffect(() => {
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.keyCode === KEY_CODES.UP) heldUpSince.current = 0
    }
    document.addEventListener('keyup', onKeyUp)
    return () => document.removeEventListener('keyup', onKeyUp)
  }, [])

  const handlers = useMemo(() => {
    const current = () => {
      const position = resolveFocus(rowsRef.current, focusRef.current)
      return { ...position, data: rowsRef.current[position.row] }
    }
    const goToRow = (from: number, step: 1 | -1): boolean => {
      const target = findRow(rowsRef.current, from + step, step)
      if (target < 0) return false
      const row = rowsRef.current[target]
      const remembered = colMemory.current[row.id] ?? 0
      moveFocus(target, Math.min(remembered, Math.max(0, row.items.length - 1)), true)
      return true
    }

    if (nothingToShow) {
      return { onLeft: onNavigateToMenu, onEnter: retry, onBack }
    }

    return {
      onLeft: () => {
        const { row, col } = current()
        if (col > 0) moveFocus(row, col - 1, true)
        else onNavigateToMenu()
      },
      onRight: () => {
        const { row, col, data } = current()
        const count = data.items.length
        if (col < count - 1) moveFocus(row, col + 1, true)
        if (data.hasMore && !data.loading && col >= count - LOAD_AHEAD) void loadMoreForRow(row)
      },
      onUp: () => {
        const now = Date.now()
        const held = now - heldUpSince.current < HELD_KEY_MS
        heldUpSince.current = now
        const { row, col, data } = current()
        if (goToRow(row, -1)) return
        const movie = data.items[col]
        if (data.isWatching && movie && !held) onSelectItem(movie.id, movie)
      },
      onDown: () => {
        goToRow(current().row, 1)
      },
      onEnter: () => {
        const { col, data } = current()
        openItem(data, data.items[col])
      },
      onBack: () => {
        const { row, col } = current()
        const first = findRow(rowsRef.current, 0, 1)
        if (col > 0) moveFocus(row, 0, true)
        else if (first >= 0 && row !== first) moveFocus(first, 0, true)
        else onBack()
      }
    }
  }, [nothingToShow, onBack, onSelectItem, onNavigateToMenu, openItem, retry, moveFocus, loadMoreForRow])

  useKeyboardNavigation(handlers, isActive)

  useScrollToFocused({
    containerRef: rowsContainerRef,
    focusedIndex: focusedRow,
    itemSelector: '[data-row]',
    // Changes when the focused shelf has to be re-aligned although it stays the same:
    // one above it disappeared, or the wheel moved them.
    itemCount: anyReady ? rows.filter(canHoldFocus).length + realigned * rows.length : 0,
    enabled: scrollWithFocus && anyReady,
    smooth: true,
    anchorOffset: 0
  })

  useWheelScroll({
    containerRef: rowsContainerRef,
    direction: 'vertical',
    enabled: anyReady
  })

  /**
   * With the keys the plate stands on the resting place of the focused card while the
   * shelves glide. After the wheel or under the pointer the card draws its own plate.
   */
  const plateRef = useRef<HTMLDivElement>(null)
  const scrollWithFocusRef = useRef(scrollWithFocus)
  scrollWithFocusRef.current = scrollWithFocus
  const updatePlate = useCallback(() => {
    const plate = plateRef.current
    const container = rowsContainerRef.current
    if (!plate || !container) return
    const card = scrollWithFocusRef.current && !wheeledRef.current
      ? container.querySelector<HTMLElement>('.home-shelf.active .movie-card.focused')
      : null
    const shelf = card && card.closest<HTMLElement>('.movie-grid')
    if (!card || !shelf) {
      hidePlate(plate, plateRef)
      return
    }
    const inShelf = offsetWithin(card, shelf)
    const inRows = offsetWithin(shelf, container)
    placePlate(
      plate,
      card,
      container.offsetLeft + inRows.left + inShelf.left - restingPosition(shelf, true),
      container.offsetTop + inRows.top + inShelf.top - restingPosition(container, false),
      plateRef
    )
  }, [])
  useLayoutEffect(updatePlate)

  // Shelves that have their posters: from one screen above the viewport to one
  // below. Grows only; all of them if nothing is measurable.
  const [liveRows, setLiveRows] = useState({ from: focusedRow - 1, to: focusedRow + 2 })
  const focusedRowRef = useRef(focusedRow)
  focusedRowRef.current = focusedRow

  const measureLiveRows = useCallback(() => {
    const container = rowsContainerRef.current
    if (!container) return
    const height = container.clientHeight
    let from = 0
    let to = Infinity
    if (height > 0) {
      const { top } = container.getBoundingClientRect()
      const rowNodes = container.querySelectorAll('[data-row]')
      from = focusedRowRef.current - 1
      to = focusedRowRef.current + 1
      for (let i = 0; i < rowNodes.length; i++) {
        const offset = rowNodes[i].getBoundingClientRect().top - top
        if (offset > -height && offset < height * 2) {
          from = Math.min(from, i)
          to = Math.max(to, i)
        }
      }
    }
    setLiveRows(prev => (from < prev.from || to > prev.to
      ? { from: Math.min(from, prev.from), to: Math.max(to, prev.to) }
      : prev))
  }, [])

  useLayoutEffect(() => {
    if (anyReady) measureLiveRows()
  }, [anyReady, rows, focusedRow, measureLiveRows])

  useEffect(() => {
    const container = rowsContainerRef.current
    if (!container || !anyReady) return
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        measureLiveRows()
        // Shelves resting between two lines would cover the bottom of the art.
        container.parentElement?.classList.toggle(
          'free-scroll',
          isPointerActive() && container.scrollTop % SHELF_HEIGHT > 1
        )
      })
    }
    const onWheel = () => {
      wheeledRef.current = true
      updatePlate()
    }
    // A shelf can also move by itself, e.g. once the room after its last card is known.
    const onAnyScroll = (event: Event) => {
      if (!isScrolling(event.target as HTMLElement)) updatePlate()
    }
    container.addEventListener('scroll', onAnyScroll, true)
    container.addEventListener('scroll', onScroll)
    container.addEventListener('wheel', onWheel)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      container.removeEventListener('scroll', onScroll)
      container.removeEventListener('wheel', onWheel)
      container.removeEventListener('scroll', onAnyScroll, true)
    }
  }, [anyReady, measureLiveRows, updatePlate])

  // Build the remaining shelves one by one while no key is pressed (posters
  // still wait for liveRows), so that scrolling down does not have to.
  const [prepared, setPrepared] = useState<Record<string, true>>({})
  const isDistant = (row: ContentRow, index: number) =>
    row.items.length > 0 && (index < liveRows.from || index > liveRows.to)
  const nextToPrepare = rows.find((row, index) => isDistant(row, index) && !prepared[row.id])?.id
  useEffect(() => {
    if (!nextToPrepare || !isActive) return
    const timer = window.setTimeout(() => {
      setPrepared(prev => ({ ...prev, [nextToPrepare]: true }))
    }, PREPARE_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [nextToPrepare, isActive, focusedRow, focusedCol])

  /** The wheel scrolls the shelves also while the cursor is on the stage. */
  const onStageWheel = (event: WheelEvent) => {
    rowsContainerRef.current?.dispatchEvent(new WheelEvent('wheel', {
      deltaX: 0,
      deltaY: event.deltaY,
      cancelable: true
    }))
  }

  return (
    <div class="main-screen">
      {anyReady && (
        <div onWheel={onStageWheel}>
          <Stage
            item={calmStage.item}
            isActive={isActive}
            continueHint={calmStage.continuing ? t.homeContinueHint : undefined}
            onOpen={() => {
              if (focusedItem) onSelectItem(focusedItem.id, focusedItem)
            }}
          />
        </div>
      )}
      <FocusPlate plateRef={plateRef} />
      <div class="rows-container" ref={rowsContainerRef}>
        {anyReady && (
          <div class="rows-track">
            {rows.map((row, rowIndex) => (
              <div
                key={row.id}
                data-row={rowIndex}
                class={`home-shelf${rowIndex === focusedRow ? ' active' : ''}${canHoldFocus(row) ? '' : ' vacant'}`}
              >
                <MovieRow
                  title={t[row.titleKey]}
                  movies={row.items}
                  loading={row.loading}
                  deferred={isDistant(row, rowIndex) && !prepared[row.id]}
                  loadImages={!isDistant(row, rowIndex)}
                  focusedIndex={rowIndex === focusedRow ? focusedCol : null}
                  scrollToFocused={scrollWithFocus && rowIndex === focusedRow}
                  total={row.total || (row.hasMore ? 0 : row.items.length)}
                  onSelect={(colIndex) => moveFocus(rowIndex, colIndex, false)}
                  onActivate={(colIndex) => {
                    moveFocus(rowIndex, colIndex, false)
                    openItem(row, row.items[colIndex])
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      {!anyReady && (nothingToShow ? (
        <div class="home-message">
          <span>{rows.some(row => row.failed) ? t.errorLoading : t.errorNoItems}</span>
          <button type="button" class={`ui-button ${isActive ? 'focused' : ''}`} onClick={retry}>{t.retry}</button>
        </div>
      ) : (
        <div class="home-message">
          <LoadingState message={t.loadingContent} />
        </div>
      ))}
    </div>
  )
}
