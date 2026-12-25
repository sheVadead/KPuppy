import { useState, useEffect, useCallback, useRef, useMemo } from 'preact/hooks'
import { getHistory, clearHistoryForItem, HistoryItem, MovieItem } from '../api/kinopub'
import { MovieCard, cardTitleForLanguage } from '../components/MovieCard'
import { VirtualGrid } from '../components/VirtualGrid'
import { GridMessage, GridPlaceholder } from '../components/GridStates'
import { KeyHint } from '../components/KeyHint'
import { useKeyboardNavigation, useGridLayout, createGridNavigationHandlers, KeyboardHandlers } from '../hooks'
import { useGlideScroll } from '../hooks/useGlideScroll'
import { useI18n } from '../i18n'
import { isHistorySeriesType, splitHistoryItems } from '../utils/history'
import { isPointerActive } from '../utils/pointerActivity'
import '../styles/category.css'

type HistoryView = 'hub' | 'series' | 'movies'
type HistoryZone = 'actions' | 'series-all' | 'series' | 'movies-all' | 'movies' | 'list'

/** Where the viewer is; the app keeps it while the player replaces the screen. */
export interface HistoryScreenState {
  view: HistoryView
  zone: HistoryZone
  index: number
}

interface HistoryScreenProps {
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onNavigateToMenu: () => void
  isActive: boolean
  initialState?: HistoryScreenState | null
  onStateChange?: (state: HistoryScreenState) => void
}

interface HistoryList {
  items: HistoryItem[]
  page: number
  hasMore: boolean
}

const HISTORY_PER_PAGE = 50
const HUB_MAX_PAGES = 4
const PREVIEW_ROWS = 2
/** Wide enough for TV layouts so hub fetch does not restart after measure. */
const HUB_FETCH_TARGET = PREVIEW_ROWS * 8
const LIST_FETCH_TARGET = 32
const MIN_POSTER_WIDTH = 190
/** Series show 16:9 episode frames. */
const MIN_FRAME_WIDTH = 290
/** Keeps the section heading visible above the focused row of the hub. */
const HUB_ANCHOR = 78
const LIST_ANCHOR = 16
const EMPTY_LIST: HistoryList = { items: [], page: 0, hasMore: true }
const DEFAULT_STATE: HistoryScreenState = { view: 'hub', zone: 'series', index: 0 }

/** Reads pages after `list` until it holds `target` titles of one kind. */
async function readList(view: HistoryView, list: HistoryList, target: number): Promise<HistoryList> {
  const items = list.items.slice()
  const seen = new Set(items.map(item => item.id))
  let { page, hasMore } = list
  while (hasMore && items.length < target) {
    page += 1
    const response = await getHistory(page, HISTORY_PER_PAGE)
    hasMore = page < response.pagination.total
    for (const item of response.items) {
      if (isHistorySeriesType(item.type) !== (view === 'series') || seen.has(item.id)) continue
      seen.add(item.id)
      items.push(item)
    }
  }
  return { items, page, hasMore }
}

export function HistoryScreen({
  onSelectItem,
  onNavigateToMenu,
  isActive,
  initialState = null,
  onStateChange
}: HistoryScreenProps) {
  const { t, language } = useI18n()
  const [{ view, zone: wantedZone, index: wantedIndex }, setPlace] = useState<HistoryScreenState>(initialState || DEFAULT_STATE)
  const [hubItems, setHubItems] = useState<HistoryItem[] | null>(null)
  const [hubApiHasMore, setHubApiHasMore] = useState(false)
  const [list, setList] = useState<HistoryList>(EMPTY_LIST)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadingMore, setLoadingMore] = useState(false)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  /** Entered by the button in the header: OK on a card asks to delete it. */
  const [deleteMode, setDeleteMode] = useState(false)
  const [confirm, setConfirm] = useState<{ item: HistoryItem; choice: 'cancel' | 'delete'; busy: boolean; failed: boolean } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const requestRef = useRef(0)
  const loadingMoreRef = useRef(false)
  /** Place in the hub to return to from a full list. */
  const hubPlaceRef = useRef<HistoryScreenState>(DEFAULT_STATE)
  const onStateChangeRef = useRef(onStateChange)
  onStateChangeRef.current = onStateChange
  const glideTo = useGlideScroll()

  const { series: hubSeries, movies: hubMovies } = useMemo(() => splitHistoryItems(hubItems || []), [hubItems])

  const seriesLayout = useGridLayout('.history-series-grid', MIN_FRAME_WIDTH, [hubSeries.length, list.items.length, view, status])
  const moviesLayout = useGridLayout('.history-movies-grid', MIN_POSTER_WIDTH, [hubMovies.length, list.items.length, view, status])

  const seriesCap = seriesLayout.itemsPerRow * PREVIEW_ROWS
  const moviesCap = moviesLayout.itemsPerRow * PREVIEW_ROWS
  const seriesPreview = useMemo(() => hubSeries.slice(0, seriesCap), [hubSeries, seriesCap])
  const moviesPreview = useMemo(() => hubMovies.slice(0, moviesCap), [hubMovies, moviesCap])
  const seriesShowAll = hubSeries.length > seriesCap || hubApiHasMore
  const moviesShowAll = hubMovies.length > moviesCap || hubApiHasMore

  const isEmpty = status === 'ready' && (view === 'hub'
    ? seriesPreview.length + moviesPreview.length === 0 && !hubApiHasMore
    : list.items.length === 0 && !list.hasMore)

  const itemsOf = (zone: HistoryZone): HistoryItem[] => {
    if (zone === 'list') return list.items
    if (zone === 'series') return seriesPreview
    return zone === 'movies' ? moviesPreview : []
  }
  const zones = (view === 'hub'
    ? ([
        !isEmpty && 'actions',
        seriesShowAll && 'series-all',
        seriesPreview.length > 0 && 'series',
        moviesShowAll && 'movies-all',
        moviesPreview.length > 0 && 'movies'
      ])
    : [!isEmpty && 'actions', list.items.length > 0 && 'list']
  ).filter(Boolean) as HistoryZone[]

  // Sections disappear when their last title is deleted or nothing is loaded yet.
  const zone = zones.indexOf(wantedZone) >= 0
    ? wantedZone
    : zones.filter(candidate => itemsOf(candidate).length > 0)[0] || zones[zones.length - 1] || wantedZone
  const zoneItems = itemsOf(zone)
  const focusedIndex = Math.max(0, Math.min(wantedIndex, zoneItems.length - 1))

  const focusZone = useCallback((next: HistoryZone, index = 0, scroll = true) => {
    setScrollWithFocus(scroll)
    setPlace(prev => (prev.zone === next && prev.index === index ? prev : { ...prev, zone: next, index }))
  }, [])

  useEffect(() => {
    if (status === 'ready') onStateChangeRef.current?.({ view, zone, index: focusedIndex })
  }, [status, view, zone, focusedIndex])

  const loadHub = useCallback(async () => {
    const request = ++requestRef.current
    setStatus('loading')
    try {
      let raw: HistoryItem[] = []
      let hasMore = true
      for (let page = 1; hasMore && page <= HUB_MAX_PAGES; page += 1) {
        const response = await getHistory(page, HISTORY_PER_PAGE)
        if (request !== requestRef.current) return
        raw = raw.concat(response.items)
        hasMore = page < response.pagination.total
        const { series, movies } = splitHistoryItems(raw)
        if (series.length >= HUB_FETCH_TARGET && movies.length >= HUB_FETCH_TARGET) break
      }
      setHubItems(raw)
      setHubApiHasMore(hasMore)
      setStatus('ready')
    } catch (err) {
      if (request !== requestRef.current) return
      if (import.meta.env.DEV) console.error('Failed to load history:', err)
      setStatus('error')
    }
  }, [])

  const loadList = useCallback(async (mode: HistoryView, index: number) => {
    const request = ++requestRef.current
    setStatus('loading')
    setList(EMPTY_LIST)
    try {
      const loaded = await readList(mode, EMPTY_LIST, Math.max(LIST_FETCH_TARGET, index + 1))
      if (request !== requestRef.current) return
      setList(loaded)
      setStatus('ready')
    } catch (err) {
      if (request !== requestRef.current) return
      if (import.meta.env.DEV) console.error('Failed to open history list:', err)
      setStatus('error')
    }
  }, [])

  const reload = () => {
    if (view === 'hub') void loadHub()
    else void loadList(view, focusedIndex)
  }

  useEffect(() => {
    const start = initialState || DEFAULT_STATE
    if (start.view === 'hub') void loadHub()
    else void loadList(start.view, start.index)
    return () => { requestRef.current += 1 }
    // Only the place at mount matters.
  }, [loadHub, loadList])

  const openFullList = (mode: 'series' | 'movies') => {
    hubPlaceRef.current = { view: 'hub', zone, index: focusedIndex }
    setScrollWithFocus(true)
    setPlace({ view: mode, zone: 'list', index: 0 })
    void loadList(mode, 0)
  }

  const backToHub = () => {
    requestRef.current += 1
    setScrollWithFocus(true)
    setPlace(hubPlaceRef.current.zone === 'series' && view === 'movies'
      ? { view: 'hub', zone: 'movies', index: 0 }
      : hubPlaceRef.current)
    setList(EMPTY_LIST)
    if (hubItems) setStatus('ready')
    else void loadHub()
  }

  const loadMoreList = useCallback(async () => {
    if (view === 'hub' || loadingMoreRef.current || !list.hasMore) return
    const request = requestRef.current
    loadingMoreRef.current = true
    setLoadingMore(true)
    try {
      const loaded = await readList(view, list, list.items.length + 1)
      if (request === requestRef.current) {
        // A title may have been deleted meanwhile.
        setList(prev => {
          const kept = new Set(prev.items.map(item => item.id))
          return { ...loaded, items: loaded.items.filter((item, i) => i >= list.items.length || kept.has(item.id)) }
        })
      }
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load more history:', err)
    } finally {
      loadingMoreRef.current = false
      setLoadingMore(false)
    }
  }, [view, list])

  // Buttons above the grids have no row to follow, so bring them into view here.
  useEffect(() => {
    const container = containerRef.current
    if (!container || !scrollWithFocus || status !== 'ready') return
    if (zone === 'actions') {
      glideTo(container, 0)
      return
    }
    if (zone !== 'series-all' && zone !== 'movies-all') return
    const header = container.querySelector(`[data-history-section="${zone}"]`)
    if (header) {
      glideTo(container, container.scrollTop + header.getBoundingClientRect().top - container.getBoundingClientRect().top)
    }
  }, [zone, status, scrollWithFocus, glideTo])

  const askDelete = (item: HistoryItem | undefined) => {
    if (item) setConfirm({ item, choice: 'cancel', busy: false, failed: false })
  }

  const closeConfirm = () => {
    if (!confirm?.busy) setConfirm(null)
  }

  const deleteConfirmed = async () => {
    if (!confirm || confirm.busy) return
    const { item } = confirm
    setConfirm({ ...confirm, choice: 'delete', busy: true, failed: false })
    try {
      await clearHistoryForItem(item.id)
      setHubItems(prev => prev && prev.filter(entry => entry.id !== item.id))
      setList(prev => ({ ...prev, items: prev.items.filter(entry => entry.id !== item.id) }))
      setConfirm(null)
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to clear history item:', err)
      setConfirm({ item, choice: 'cancel', busy: false, failed: true })
    }
  }

  const activateCard = (item: HistoryItem | undefined) => {
    if (!item) return
    if (deleteMode) askDelete(item)
    else onSelectItem(item.id, item)
  }

  const goBack = () => {
    if (deleteMode) setDeleteMode(false)
    else if (view === 'hub') onNavigateToMenu()
    else if (status === 'ready' && zone === 'list' && focusedIndex >= perRowOf('list')) focusZone('list', 0)
    else backToHub()
  }

  const perRowOf = (target: HistoryZone) => (
    target === 'series' || (target === 'list' && view === 'series') ? seriesLayout.itemsPerRow : moviesLayout.itemsPerRow
  )

  /** Steps to the section above or below, keeping the column where it can. */
  const stepZone = (step: 1 | -1) => {
    const next = zones[zones.indexOf(zone) + step]
    if (!next) return
    const count = itemsOf(next).length
    if (count === 0) {
      focusZone(next)
      return
    }
    const perRow = perRowOf(next)
    const column = zoneItems.length > 0 ? focusedIndex % perRowOf(zone) : 0
    const rowStart = step > 0 ? 0 : Math.floor((count - 1) / perRow) * perRow
    focusZone(next, Math.min(rowStart + Math.min(column, perRow - 1), count - 1))
  }

  const runMessageAction = () => {
    if (status === 'error') reload()
    else if (view === 'hub') onNavigateToMenu()
    else backToHub()
  }

  const getHandlers = (): KeyboardHandlers => {
    if (confirm) {
      const choose = (choice: 'cancel' | 'delete') => () => {
        if (!confirm.busy) setConfirm({ ...confirm, choice })
      }
      return {
        onLeft: choose('cancel'),
        onRight: choose('delete'),
        onEnter: () => {
          if (confirm.choice === 'delete') void deleteConfirmed()
          else closeConfirm()
        },
        onBack: closeConfirm
      }
    }

    if (status !== 'ready' || isEmpty) {
      return {
        onLeft: onNavigateToMenu,
        onBack: goBack,
        onEnter: status === 'loading' ? undefined : runMessageAction
      }
    }

    if (zoneItems.length === 0) {
      return {
        onLeft: onNavigateToMenu,
        onUp: () => stepZone(-1),
        onDown: () => stepZone(1),
        onEnter: () => {
          if (zone === 'series-all') openFullList('series')
          else if (zone === 'movies-all') openFullList('movies')
          else setDeleteMode(!deleteMode)
        },
        onBack: goBack
      }
    }

    return {
      ...createGridNavigationHandlers({
        itemCount: zoneItems.length,
        itemsPerRow: perRowOf(zone),
        focusedIndex,
        setFocusedIndex: index => focusZone(zone, index),
        onSelect: index => activateCard(zoneItems[index]),
        onLeftEdge: onNavigateToMenu,
        onTopEdge: () => stepZone(-1),
        onBottomEdge: () => {
          if (zone === 'list') void loadMoreList()
          else stepZone(1)
        }
      }),
      onRed: () => askDelete(zoneItems[focusedIndex]),
      onBack: goBack
    }
  }

  useKeyboardNavigation(getHandlers(), isActive)

  const renderCard = (cardZone: HistoryZone) => (item: HistoryItem, index: number, focused: boolean) => (
    <MovieCard
      movie={item}
      focused={focused}
      onHover={() => focusZone(cardZone, index, false)}
      onSelect={() => activateCard(item)}
      episodeInfo={isHistorySeriesType(item.type) ? item.episodeInfo : undefined}
    />
  )

  const renderGrid = (gridZone: 'series' | 'movies' | 'list') => {
    const isSeries = gridZone === 'series' || (gridZone === 'list' && view === 'series')
    const layout = isSeries ? seriesLayout : moviesLayout
    return (
      <VirtualGrid
        items={itemsOf(gridZone)}
        focusedIndex={zone === gridZone ? focusedIndex : -1}
        itemsPerRow={layout.itemsPerRow}
        itemHeight={isSeries ? 270 : 400}
        renderItem={renderCard(gridZone)}
        getItemKey={item => item.id}
        containerClass={`category-grid ${isSeries ? 'history-series-grid' : 'history-movies-grid'}`}
        cardWidth={layout.cardWidth}
        scrollContainerRef={containerRef}
        scrollToFocused={scrollWithFocus}
        anchorOffset={gridZone === 'list' ? LIST_ANCHOR : HUB_ANCHOR}
        onEndReached={gridZone === 'list' ? () => { void loadMoreList() } : undefined}
      />
    )
  }

  const renderSection = (section: 'series' | 'movies') => {
    const allZone: HistoryZone = section === 'series' ? 'series-all' : 'movies-all'
    const showAll = section === 'series' ? seriesShowAll : moviesShowAll
    const hasItems = itemsOf(section).length > 0
    if (!hasItems && !showAll) return null
    return (
      <section class="history-section" key={section}>
        <div class="history-section-header" data-history-section={allZone}>
          <h2 class="history-section-title">{section === 'series' ? t.categorySeries : t.categoryMovies}</h2>
          {showAll && (
            <button
              type="button"
              class={`ui-pill history-see-all ${zone === allZone ? 'focused' : ''}`}
              onMouseEnter={() => { if (isPointerActive()) focusZone(allZone, 0, false) }}
              onClick={() => openFullList(section)}
            >
              {t.seeAll}
            </button>
          )}
        </div>
        {hasItems && renderGrid(section)}
      </section>
    )
  }

  const renderBody = () => {
    if (status === 'loading') {
      const isSeries = view !== 'movies'
      const layout = isSeries ? seriesLayout : moviesLayout
      return (
        <GridPlaceholder
          key={view}
          itemsPerRow={layout.itemsPerRow}
          cardWidth={layout.cardWidth}
          containerClass={`category-grid ${isSeries ? 'history-series-grid' : 'history-movies-grid'}`}
        />
      )
    }
    if (status === 'error' || isEmpty) {
      return (
        <GridMessage
          message={status === 'error' ? t.errorLoading : t.catalogHistoryEmpty}
          action={status === 'error' ? t.retry : view === 'hub' ? t.catalogOpenMenu : t.menuHistory}
          focused
          onAction={runMessageAction}
        />
      )
    }
    if (view === 'hub') return [renderSection('series'), renderSection('movies')]
    return renderGrid('list')
  }

  const showActions = status === 'ready' && !isEmpty

  return (
    <div class="category-screen category-screen--chrome">
      <div class="category-chrome">
        <div class="category-chrome-bar">
          <h1 class="category-title">
            {t.menuHistory}{view !== 'hub' && ` · ${view === 'series' ? t.categorySeries : t.categoryMovies}`}
          </h1>
          {showActions && deleteMode && <span class="ui-hint" role="status">{t.catalogHistoryPick}</span>}
          {showActions && (
            <button
              type="button"
              class={`ui-pill history-delete-mode ${deleteMode ? 'active' : ''} ${zone === 'actions' ? 'focused' : ''}`}
              onMouseEnter={() => { if (isPointerActive()) focusZone('actions', 0, false) }}
              onClick={() => setDeleteMode(!deleteMode)}
            >
              {deleteMode ? t.catalogHistoryDone : <KeyHint color="red" label={t.catalogHistoryDelete} />}
            </button>
          )}
        </div>
      </div>
      <div class="category-scroll" ref={containerRef}>
        {renderBody()}
        {loadingMore && <div class="category-loading-more">{t.loadingMore}</div>}
      </div>

      {confirm && (
        <div class="ui-dim" onClick={closeConfirm}>
          <div class="ui-dialog" role="dialog" aria-modal="true" onClick={event => event.stopPropagation()}>
            <h2 class="ui-dialog-title">{t.catalogHistoryConfirm}</h2>
            <p>{cardTitleForLanguage(confirm.item.title, language)}</p>
            {confirm.failed && <p role="alert">{t.catalogDeleteFailed}</p>}
            <div class="ui-dialog-actions">
              <button
                type="button"
                class={`ui-button ${confirm.choice === 'cancel' ? 'focused' : ''}`}
                onMouseEnter={() => { if (!confirm.busy) setConfirm({ ...confirm, choice: 'cancel' }) }}
                onClick={closeConfirm}
              >
                {t.catalogCancel}
              </button>
              <button
                type="button"
                class={`ui-button ${confirm.choice === 'delete' ? 'focused' : ''}`}
                disabled={confirm.busy}
                onMouseEnter={() => { if (!confirm.busy) setConfirm({ ...confirm, choice: 'delete' }) }}
                onClick={() => { void deleteConfirmed() }}
              >
                {t.catalogDelete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
