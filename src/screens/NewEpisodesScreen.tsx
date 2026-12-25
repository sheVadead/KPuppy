import { useState, useEffect, useCallback, useRef } from 'preact/hooks'
import { getWatchingSerials, enrichMovieItemsMeta, WatchingItem, MovieItem } from '../api/kinopub'
import { MovieCard } from '../components/MovieCard'
import { GridScreen } from '../components/GridScreen'
import { GridMessage } from '../components/GridStates'
import { useKeyboardNavigation, useGridLayout, createGridNavigationHandlers, KeyboardHandlers } from '../hooks'
import { useI18n } from '../i18n'
import '../styles/category.css'

interface NewEpisodesScreenProps {
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onNavigateToMenu: () => void
  isActive: boolean
  initialFocusIndex?: number
  onFocusChange?: (index: number) => void
}

function watchingToMovieItem(item: WatchingItem): MovieItem {
  return {
    id: item.id,
    title: item.title,
    type: item.type,
    posters: item.posters,
    year: item.year,
    plot: '',
    rating: 0,
    imdbRating: 0,
    kinopoiskRating: 0,
    ratingPercentage: 0,
    quality: 0,
    views: 0
  }
}

/** «Я смотрю» — serials with new/unwatched episodes from /v1/watching/serials */
export function NewEpisodesScreen({
  onSelectItem,
  onNavigateToMenu,
  isActive,
  initialFocusIndex = 0,
  onFocusChange
}: NewEpisodesScreenProps) {
  const { t } = useI18n()
  const [items, setItems] = useState<WatchingItem[]>([])
  const [movies, setMovies] = useState<Map<number, MovieItem>>(new Map())
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [focusedIndex, setFocusedIndex] = useState(initialFocusIndex)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const containerRef = useRef<HTMLDivElement>(null)
  const requestRef = useRef(0)
  const onFocusChangeRef = useRef(onFocusChange)
  onFocusChangeRef.current = onFocusChange
  const { itemsPerRow, cardWidth } = useGridLayout('.category-grid', 190, [items.length, status])

  const load = useCallback(async () => {
    const request = ++requestRef.current
    setStatus('loading')
    try {
      const list = (await getWatchingSerials()).filter(item => item.new > 0)
      if (request !== requestRef.current) return
      const base = list.map(watchingToMovieItem)
      setItems(list)
      setMovies(new Map(base.map(movie => [movie.id, movie])))
      setFocusedIndex(prev => Math.max(0, Math.min(prev, list.length - 1)))
      setStatus('ready')
      const enriched = await enrichMovieItemsMeta(base, 3).catch(err => {
        if (import.meta.env.DEV) console.error('Failed to enrich watching list:', err)
        return base
      })
      if (request === requestRef.current) setMovies(new Map(enriched.map(movie => [movie.id, movie])))
    } catch (err) {
      if (request !== requestRef.current) return
      if (import.meta.env.DEV) console.error('Failed to load watching list:', err)
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    void load()
    return () => { requestRef.current += 1 }
  }, [load])

  useEffect(() => {
    if (status === 'ready') onFocusChangeRef.current?.(focusedIndex)
  }, [focusedIndex, status])

  const select = (item: WatchingItem) => onSelectItem(item.id, movies.get(item.id) || watchingToMovieItem(item))
  const isEmpty = status === 'ready' && items.length === 0
  const runMessageAction = () => {
    if (status === 'error') void load()
    else onNavigateToMenu()
  }

  const moveFocus = (index: number) => {
    setScrollWithFocus(true)
    setFocusedIndex(index)
  }

  const getHandlers = (): KeyboardHandlers => {
    if (status !== 'ready' || isEmpty) {
      return {
        onLeft: onNavigateToMenu,
        onBack: onNavigateToMenu,
        onEnter: status === 'loading' ? undefined : runMessageAction
      }
    }
    return {
      ...createGridNavigationHandlers({
        itemCount: items.length,
        itemsPerRow,
        focusedIndex,
        setFocusedIndex: moveFocus,
        onSelect: index => select(items[index]),
        onLeftEdge: onNavigateToMenu,
        onTopEdge: () => {}
      }),
      onBack: focusedIndex >= itemsPerRow ? () => moveFocus(0) : onNavigateToMenu
    }
  }

  useKeyboardNavigation(getHandlers(), isActive)

  return (
    <GridScreen
      title={t.menuWatching}
      count={items.length > 0 ? `${t.catalogTotal}: ${items.length}` : undefined}
      loading={status === 'loading'}
      items={items}
      focusedIndex={focusedIndex}
      itemsPerRow={itemsPerRow}
      scrollToFocused={scrollWithFocus}
      renderItem={(item, index, focused) => (
        <MovieCard
          movie={movies.get(item.id) || watchingToMovieItem(item)}
          focused={focused}
          onHover={() => {
            setScrollWithFocus(false)
            setFocusedIndex(index)
          }}
          onSelect={() => select(item)}
          badge={`${item.new} ${t.newEpisodesCount}`}
        />
      )}
      getItemKey={item => item.id}
      message={(status === 'error' || isEmpty) && (
        <GridMessage
          message={status === 'error' ? t.errorLoading : t.catalogNoNewEpisodes}
          action={status === 'error' ? t.retry : t.catalogOpenMenu}
          focused
          onAction={runMessageAction}
        />
      )}
      containerRef={containerRef}
      cardWidth={cardWidth}
    />
  )
}
