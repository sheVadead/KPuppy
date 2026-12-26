import { useState, useEffect, useCallback, useRef, useMemo } from 'preact/hooks'
import { FocusPlate } from '../components/FocusPlate'
import { getCollections, getCollectionItems, Collection, MovieItem } from '../api/kinopub'
import { CollectionCard } from '../components/CollectionCard'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { PosterGrid, usePosterColumns } from '../components/PosterGrid'
import { RemoteKeyDots } from '../components/RemoteKeyDots'
import { ScreenMessage } from '../components/ScreenMessage'
import { VirtualGrid } from '../components/VirtualGrid'
import { useKeyboardNavigation, createGridNavigationHandlers, KeyboardHandlers } from '../hooks'
import { forwardKeys } from '../hooks/forwardKeys'
import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import { MovieSortMode, sortMovieItems } from '../utils/sortMovies'
import '../styles/sections.css'
import '../styles/collections.css'

const COLLECTIONS_PER_PAGE = 40
const COLUMNS = 3
const ROW_HEIGHT = 236

type CollectionOrder = 'default' | 'az' | 'shuffle'

/** Everything needed to come back to the same place after the player. */
export interface CollectionsState {
  collections: Collection[]
  page: number
  hasMore: boolean
  order: CollectionOrder
  /** Ids in shuffled order. */
  shuffled: number[]
  listIndex: number
  selected: Collection | null
  itemIndex: number
  itemSort: MovieSortMode
}

interface CollectionsScreenProps {
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onNavigateToMenu: () => void
  isActive: boolean
  initialState?: CollectionsState | null
  /** Called on every focus move: keep the value in a ref, not in state. */
  onStateChange?: (state: CollectionsState) => void
}

type Status = 'loading' | 'ready' | 'error'
type FocusArea = 'tools' | 'grid'

interface Tool {
  id: string
  color: 'red' | 'green' | 'yellow' | 'blue'
  label: string
  active: boolean
  run: () => void
}

const EMPTY_STATE: CollectionsState = {
  collections: [], page: 0, hasMore: true, order: 'default', shuffled: [],
  listIndex: 0, selected: null, itemIndex: 0, itemSort: 'default'
}

function shuffleIds(items: Collection[]): number[] {
  const ids = items.map(item => item.id)
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const swapped = ids[i]
    ids[i] = ids[j]
    ids[j] = swapped
  }
  return ids
}

function orderCollections({ collections, order, shuffled }: CollectionsState, language: string): Collection[] {
  if (order === 'az') {
    return collections.slice().sort((a, b) => a.title.localeCompare(b.title, language, { sensitivity: 'base' }))
  }
  if (order === 'shuffle') {
    const byId = new Map(collections.map(item => [item.id, item] as const))
    const known = new Set(shuffled)
    return [
      ...shuffled.map(id => byId.get(id)).filter((item): item is Collection => item !== undefined),
      ...collections.filter(item => !known.has(item.id))
    ]
  }
  return collections
}

export function CollectionsScreen({
  onSelectItem, onNavigateToMenu, isActive, initialState, onStateChange
}: CollectionsScreenProps) {
  const { t, language } = useI18n()
  const [state, setState] = useState<CollectionsState>(() => initialState || EMPTY_STATE)
  const stateRef = useRef(state)
  const [listStatus, setListStatus] = useState<Status>(state.collections.length > 0 ? 'ready' : 'loading')
  const [items, setItems] = useState<MovieItem[]>([])
  const [itemsStatus, setItemsStatus] = useState<Status>('loading')
  const [loadingMore, setLoadingMore] = useState(false)
  const [area, setArea] = useState<FocusArea>('grid')
  const [toolIndex, setToolIndex] = useState(0)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const messageKeys = useRef<KeyboardHandlers>({})
  const pageRequestRef = useRef<Promise<boolean> | null>(null)
  const itemsRequestRef = useRef<symbol | null>(null)
  const orderRequestRef = useRef<symbol | null>(null)
  const { selected, listIndex, itemIndex, itemSort, order } = state

  const update = useCallback((patch: Partial<CollectionsState>) => {
    stateRef.current = { ...stateRef.current, ...patch }
    setState(stateRef.current)
  }, [])

  const onStateChangeRef = useRef(onStateChange)
  onStateChangeRef.current = onStateChange
  useEffect(() => {
    onStateChangeRef.current?.(state)
  }, [state])

  /** Resolves to false when the page could not be loaded. One request at a time. */
  const loadNextPage = useCallback((): Promise<boolean> => {
    if (pageRequestRef.current) return pageRequestRef.current
    if (!stateRef.current.hasMore) return Promise.resolve(true)
    const page = stateRef.current.page + 1
    const isFirst = stateRef.current.collections.length === 0
    if (isFirst) setListStatus('loading')
    else setLoadingMore(true)
    const request = getCollections(page, COLLECTIONS_PER_PAGE).then(response => {
      const known = new Set(stateRef.current.collections.map(item => item.id))
      update({
        collections: [...stateRef.current.collections, ...response.items.filter(item => !known.has(item.id))],
        page,
        hasMore: page < response.pagination.total
      })
      setListStatus('ready')
      return true
    }).catch(err => {
      if (import.meta.env.DEV) console.error('Failed to load collections:', err)
      if (isFirst) setListStatus('error')
      return false
    }).then(loaded => {
      pageRequestRef.current = null
      setLoadingMore(false)
      return loaded
    })
    pageRequestRef.current = request
    return request
  }, [update])

  const loadItems = useCallback(async (collection: Collection) => {
    const request = Symbol()
    itemsRequestRef.current = request
    setItems([])
    setItemsStatus('loading')
    try {
      const loaded = await getCollectionItems(collection.id)
      if (itemsRequestRef.current !== request) return
      setItems(loaded)
      setItemsStatus('ready')
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load collection items:', err)
      if (itemsRequestRef.current === request) setItemsStatus('error')
    }
  }, [])

  useEffect(() => {
    if (stateRef.current.selected) void loadItems(stateRef.current.selected)
    if (stateRef.current.collections.length === 0) void loadNextPage()
    return () => {
      itemsRequestRef.current = null
      orderRequestRef.current = null
    }
  }, [loadItems, loadNextPage])

  const displayed = useMemo(
    () => orderCollections(state, language),
    // Focus moves change `state` too; sorting on each of them would be wasted.
    [state.collections, state.order, state.shuffled, language]
  )
  const displayedItems = useMemo(() => sortMovieItems(items, itemSort), [items, itemSort])
  const itemsPerRow = usePosterColumns([items.length, selected])

  const focusCollection = useCallback((index: number) => {
    setScrollWithFocus(true)
    update({ listIndex: index })
  }, [update])

  /** Shuffle and A–Z need the full catalogue, so the remaining pages load first. */
  const applyOrder = useCallback(async (next: CollectionOrder) => {
    const request = Symbol()
    orderRequestRef.current = request
    if (next !== 'default') {
      while (stateRef.current.hasMore && orderRequestRef.current === request) {
        if (!await loadNextPage()) break
      }
    }
    if (orderRequestRef.current !== request) return
    orderRequestRef.current = null
    setScrollWithFocus(true)
    update({
      order: next,
      shuffled: next === 'shuffle' ? shuffleIds(stateRef.current.collections) : [],
      listIndex: 0
    })
  }, [loadNextPage, update])

  const pageDown = useCallback(() => {
    const rows = Math.max(1, Math.floor((scrollRef.current?.clientHeight || 0) / ROW_HEIGHT))
    const { collections, listIndex: from, hasMore } = stateRef.current
    const next = Math.max(0, Math.min(collections.length - 1, from + rows * COLUMNS))
    focusCollection(next)
    if (hasMore && next + rows * COLUMNS >= collections.length) void loadNextPage()
  }, [focusCollection, loadNextPage])

  const openCollection = useCallback((collection: Collection, index: number) => {
    orderRequestRef.current = null
    setArea('grid')
    setScrollWithFocus(true)
    update({ selected: collection, listIndex: index, itemIndex: 0, itemSort: 'default' })
    void loadItems(collection)
  }, [loadItems, update])

  const backToList = useCallback(() => {
    itemsRequestRef.current = null
    setItems([])
    setArea('grid')
    setScrollWithFocus(true)
    update({ selected: null, itemIndex: 0, itemSort: 'default' })
  }, [update])

  const toggleItemSort = useCallback((mode: MovieSortMode) => {
    setScrollWithFocus(true)
    update({ itemSort: stateRef.current.itemSort === mode ? 'default' : mode, itemIndex: 0 })
  }, [update])

  const status = selected ? itemsStatus : listStatus
  const count = selected ? displayedItems.length : displayed.length
  const hasGrid = status === 'ready' && count > 0

  const tools: Tool[] = selected
    ? [
        { id: 'year', color: 'yellow', label: t.sortYear, active: itemSort === 'year', run: () => toggleItemSort('year') },
        { id: 'rating', color: 'blue', label: t.sortRating, active: itemSort === 'rating', run: () => toggleItemSort('rating') }
      ]
    : [
        { id: 'sort', color: 'red', label: t.collectionsSortAz, active: order === 'az', run: () => { void applyOrder(order === 'az' ? 'default' : 'az') } },
        { id: 'shuffle', color: 'green', label: t.collectionsShuffle, active: order === 'shuffle', run: () => { void applyOrder('shuffle') } },
        { id: 'page', color: 'yellow', label: t.collectionsPageDown, active: false, run: pageDown },
        { id: 'top', color: 'blue', label: t.collectionsJumpTop, active: false, run: () => focusCollection(0) }
      ]
  const focusedTool = Math.min(toolIndex, tools.length - 1)
  const runColor = (color: Tool['color']) => () => {
    tools.find(tool => tool.color === color)?.run()
  }

  const goBack = selected ? backToList : onNavigateToMenu
  const grid = createGridNavigationHandlers({
    itemCount: count,
    itemsPerRow: selected ? itemsPerRow : COLUMNS,
    focusedIndex: selected ? itemIndex : listIndex,
    setFocusedIndex: selected
      ? index => {
          setScrollWithFocus(true)
          update({ itemIndex: index })
        }
      : focusCollection,
    onSelect: index => {
      if (selected) {
        const item = displayedItems[index]
        if (item) onSelectItem(item.id, item)
      } else if (displayed[index]) {
        openCollection(displayed[index], index)
      }
    },
    onLeftEdge: onNavigateToMenu,
    onTopEdge: () => setArea('tools')
  })

  useKeyboardNavigation(!hasGrid ? forwardKeys(messageKeys) : {
    ...(area === 'tools'
      ? {
          onLeft: () => (focusedTool > 0 ? setToolIndex(focusedTool - 1) : onNavigateToMenu()),
          onRight: () => setToolIndex(Math.min(tools.length - 1, focusedTool + 1)),
          onDown: () => {
            setScrollWithFocus(true)
            setArea('grid')
          },
          onEnter: tools[focusedTool].run
        }
      : {
          ...grid,
          onDown: () => {
            grid.onDown?.()
            if (!selected && state.hasMore && listIndex + COLUMNS * 5 >= count) void loadNextPage()
          }
        }),
    onBack: goBack,
    onRed: runColor('red'),
    onGreen: runColor('green'),
    onYellow: runColor('yellow'),
    onBlue: runColor('blue')
  }, isActive)

  const message = () => {
    if (status === 'loading') return { loading: true, text: t.loading, hint: selected ? undefined : t.sectionsBackHint }
    const back = selected ? [{ label: t.collectionsBack, onSelect: backToList }] : []
    if (status === 'error') {
      const retry = { label: t.retry, onSelect: () => { void (selected ? loadItems(selected) : loadNextPage()) } }
      return { text: t.errorLoading, actions: [retry, ...back] }
    }
    return { text: t.errorNoItems, actions: back, hint: selected ? undefined : t.sectionsBackHint }
  }

  return (
    <div class="section-screen collections-screen">
      <div class="section-head">
        <h1 class="ui-title">{selected ? selected.title : t.menuCollections}</h1>
        {selected && hasGrid && <span class="ui-count">{count}</span>}
        {hasGrid && (
          <div class="section-tools collections-toolbar">
            {loadingMore && <LoadingSpinner size="sm" />}
            {tools.map((tool, index) => (
              <button
                key={tool.id}
                type="button"
                class={`ui-pill collections-hint-${tool.id} ${tool.active ? 'active' : ''} ${area === 'tools' && focusedTool === index ? 'focused' : ''}`}
                onMouseEnter={() => {
                  if (!isPointerActive()) return
                  setArea('tools')
                  setToolIndex(index)
                }}
                onClick={tool.run}
              >
                <RemoteKeyDots color={tool.color} />
                {tool.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {!hasGrid && (
        <ScreenMessage
          key={`${selected ? selected.id : 'list'}-${status}`}
          {...message()}
          keys={messageKeys}
          onBack={goBack}
          onLeftEdge={onNavigateToMenu}
        />
      )}
      {hasGrid && (
        <div class="section-scroll" key={selected ? `items-${selected.id}` : 'list'} ref={scrollRef}>
          <FocusPlate />
          {selected ? (
            <PosterGrid
              items={displayedItems}
              focusedIndex={itemIndex}
              hasFocus={area === 'grid'}
              itemsPerRow={itemsPerRow}
              scrollRef={scrollRef}
              scrollToFocused={scrollWithFocus}
              onHover={index => {
                setScrollWithFocus(false)
                setArea('grid')
                update({ itemIndex: index })
              }}
              onSelect={(item, index) => {
                setArea('grid')
                update({ itemIndex: index })
                onSelectItem(item.id, item)
              }}
            />
          ) : (
            <VirtualGrid
              items={displayed}
              focusedIndex={listIndex}
              itemsPerRow={COLUMNS}
              itemHeight={ROW_HEIGHT}
              renderBuffer={12}
              containerClass="collections-list"
              getItemKey={collection => collection.id}
              renderItem={(collection, index, focused) => (
                <CollectionCard
                  collection={collection}
                  focused={focused && area === 'grid'}
                  onHover={() => {
                    setScrollWithFocus(false)
                    setArea('grid')
                    update({ listIndex: index })
                  }}
                  onSelect={() => openCollection(collection, index)}
                />
              )}
              scrollContainerRef={scrollRef}
              scrollToFocused={scrollWithFocus}
            />
          )}
        </div>
      )}
    </div>
  )
}
