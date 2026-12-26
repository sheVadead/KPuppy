import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { MovieItem } from '../api/kinopub'
import { MovieCard } from './MovieCard'
import { useScrollToFocused, useWheelScroll } from '../hooks'
import { useI18n } from '../i18n'
import { memo } from '../utils/memo'

interface EpisodeInfo {
  season: number
  episode: number
  title: string
  thumbnail?: string
}

interface MovieWithEpisode extends MovieItem {
  episodeInfo?: EpisodeInfo
}

interface MovieRowProps {
  title: string
  movies: MovieWithEpisode[]
  loading?: boolean
  focusedIndex: number | null
  /** Auto-scroll row to focused card (keyboard/D-pad only; not pointer hover). */
  scrollToFocused?: boolean
  onSelect?: (index: number) => void
  onActivate?: (index: number) => void
  /**
   * When false no poster in this row is requested yet (row is far below the
   * viewport). Once a row has been enabled it should stay enabled.
   */
  loadImages?: boolean
  /** Draw a same-sized placeholder instead of the cards (row far off screen). */
  deferred?: boolean
  /** Length of the whole shelf, also the part not loaded yet; shown beside the title. */
  total?: number
}

interface MovieRowViewProps {
  title: string
  movies: MovieWithEpisode[]
  focusedIndex: number | null
  scrollToFocused: boolean
  loadImages: boolean
  total?: number
  /** Latest wrapper props; callbacks are read at event time. */
  latest: { current: MovieRowProps }
}

/**
 * The focused card always sits at this offset from the left edge of the shelf
 * and the shelf scrolls underneath it, so Up/Down move straight down the
 * screen while every shelf keeps its own position. Equal to the place of the
 * first card (--edge minus the card border), so the focus plate never moves.
 */
const FOCUS_SLOT_OFFSET = 38

/** Cards kept mounted beyond the visible ones, so D-pad steps find them ready. */
const WINDOW_AHEAD = 6
const WINDOW_BEHIND = 4

interface CardWindow {
  start: number
  end: number
  /** Distance between two neighbouring cards in px. */
  step: number
  endPadding: number
}

/** Shelf cards have one fixed size, so the last measurement seeds new rows. */
let knownStep = 0
let knownWidth = 0

/** Room after the last card of an overflowing shelf, so that it can reach the focus slot too. */
function endPaddingFor(count: number, step: number, width: number): number {
  return count * step > width ? Math.max(0, width - FOCUS_SLOT_OFFSET - step) : 0
}

function measureStep(track: Element | null | undefined): number {
  if (!track) return 0
  const cards = track.querySelectorAll('.movie-card')
  if (cards.length < 2) return 0
  const step = (cards[1] as HTMLElement).offsetLeft - (cards[0] as HTMLElement).offsetLeft
  return step > 0 ? step : 0
}

/**
 * Which cards of a shelf are mounted. A long shelf (it grows by 20 cards per
 * page) used to keep every card, poster and compositor tile alive; the home
 * screen therefore got slower the more the user browsed, unlike the already
 * windowed category grid. Returns null ("mount everything") whenever the row
 * cannot be measured, which is also what tests in jsdom get.
 */
function computeWindow(
  grid: HTMLElement | null,
  count: number,
  focusedIndex: number | null,
  current: CardWindow | null,
  /** The row is about to scroll to a focused card outside the current window. */
  focusJumped = false
): CardWindow | null {
  if (!grid) return null
  // Card size is fixed, so measure once per row instead of on every scroll frame.
  const step = current?.step || measureStep(grid.firstElementChild) || knownStep
  const width = grid.clientWidth
  if (!(step > 0) || !(width > 0)) return null
  knownStep = step
  knownWidth = width
  const left = focusJumped && focusedIndex !== null ? focusedIndex * step : grid.scrollLeft
  let start = Math.max(0, Math.floor(left / step) - WINDOW_BEHIND)
  let end = Math.min(count, Math.ceil((left + width) / step) + WINDOW_AHEAD)
  // The focused card must exist for scroll-into-view even before the row scrolled to it.
  if (focusedIndex !== null) {
    start = Math.min(start, Math.max(0, focusedIndex - 2))
    end = Math.max(end, Math.min(count, focusedIndex + 3))
  }
  // Move the window in steps of two cards to halve mount/unmount churn.
  start -= start % 2
  end = Math.min(count, end + (end % 2))
  const endPadding = endPaddingFor(count, step, width)
  if (current && current.endPadding === endPadding && current.start === start && current.end === end && current.step === step) return current
  return { start, end, step, endPadding }
}

function initialWindow(count: number, focusedIndex: number | null): CardWindow | null {
  if (!(knownStep > 0)) return null
  const visible = Math.ceil(1920 / knownStep)
  const start = focusedIndex !== null ? Math.max(0, focusedIndex - visible) : 0
  const end = Math.min(count, (focusedIndex ?? 0) + visible + WINDOW_AHEAD)
  return { start: start - (start % 2), end, step: knownStep, endPadding: endPaddingFor(count, knownStep, knownWidth || 1920) }
}

function RowTitle({ title, position, total }: { title: string; position?: number; total?: number }) {
  const { t } = useI18n()
  return (
    <h2 class="row-title">
      {title}
      {position !== undefined && Boolean(total) && (
        <span class="ui-count">
          {t.homeShelfCount.replace('{n}', String(position)).replace('{total}', String(total))}
        </span>
      )}
    </h2>
  )
}

function MovieRowPlaceholder({ title }: { title: string }) {
  return (
    <div class="movie-row">
      <RowTitle title={title} />
      <div class="movie-row-placeholder" />
    </div>
  )
}

function isOutside(cardWindow: CardWindow, focusedIndex: number | null): boolean {
  return focusedIndex !== null && (focusedIndex < cardWindow.start || focusedIndex >= cardWindow.end)
}

function MovieRowView({
  title,
  movies,
  focusedIndex,
  scrollToFocused,
  loadImages,
  total,
  latest
}: MovieRowViewProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [measuredWindow, setCardWindow] = useState<CardWindow | null>(() => initialWindow(movies.length, focusedIndex))
  // After a long jump (Back to the start of a shelf) the focused card has to be
  // mounted in this very render: the scroll effect looks for it right after.
  const cardWindow = measuredWindow && isOutside(measuredWindow, focusedIndex)
    ? initialWindow(movies.length, focusedIndex)
    : measuredWindow
  const focusedIndexRef = useRef(focusedIndex)
  focusedIndexRef.current = focusedIndex
  const countRef = useRef(movies.length)
  countRef.current = movies.length

  const windowStart = cardWindow ? Math.min(cardWindow.start, movies.length) : 0
  const windowEnd = cardWindow ? Math.min(Math.max(cardWindow.end, windowStart), movies.length) : movies.length
  const windowStartRef = useRef(windowStart)
  windowStartRef.current = windowStart

  useLayoutEffect(() => {
    setCardWindow(prev => computeWindow(
      gridRef.current, movies.length, focusedIndex, prev, Boolean(prev && isOutside(prev, focusedIndex))
    ))
  }, [movies.length, focusedIndex])

  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    let frame = 0
    const sync = () => {
      frame = 0
      setCardWindow(prev => computeWindow(grid, countRef.current, focusedIndexRef.current, prev))
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(sync)
    }
    grid.addEventListener('scroll', onScroll)
    window.addEventListener('kpuppy-content-resize', onScroll)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      grid.removeEventListener('scroll', onScroll)
      window.removeEventListener('kpuppy-content-resize', onScroll)
    }
  }, [])

  useScrollToFocused({
    containerRef: gridRef,
    focusedIndex,
    itemSelector: '.movie-grid-track > *',
    // Track children are [leading spacer, mounted cards..., trailing spacer].
    getItem: (container, index) =>
      (container.firstElementChild?.children[index - windowStartRef.current + 1] as HTMLElement | undefined) || null,
    direction: 'horizontal',
    // The padding belongs to the scroll range: align again once it is known.
    itemCount: movies.length + (cardWindow?.endPadding || 0),
    enabled: scrollToFocused,
    smooth: true,
    anchorOffset: FOCUS_SLOT_OFFSET
  })

  useWheelScroll({
    containerRef: gridRef,
    direction: 'horizontal'
  })

  return (
    <div class="movie-row">
      <RowTitle
        title={title}
        position={focusedIndex === null ? undefined : focusedIndex + 1}
        total={total}
      />
      <div class={`movie-grid${cardWindow && cardWindow.endPadding > 0 ? ' late-ink' : ''}`} ref={gridRef}>
        {/* Own compositor layer: scrolling moves it instead of repainting posters. */}
        <div class="movie-grid-track">
          <div class="movie-grid-spacer" style={{ width: `${windowStart * (cardWindow?.step || 0)}px` }} />
          {movies.slice(windowStart, windowEnd).map((movie, offset) => {
            const index = windowStart + offset
            return (
              <MovieCard
                key={movie.id}
                movie={movie}
                focused={index === focusedIndex}
                onHover={() => latest.current.onSelect?.(index)}
                onSelect={() => (latest.current.onActivate || latest.current.onSelect)?.(index)}
                episodeInfo={movie.episodeInfo}
                badge={movie.resume?.season !== undefined ? `S${movie.resume.season}E${movie.resume.episode}` : undefined}
                progress={movie.resume?.progress}
                loadImage={loadImages}
              />
            )
          })}
          <div
            class="movie-grid-spacer"
            style={{ width: `${Math.max(0, movies.length - windowEnd) * (cardWindow?.step || 0) + (cardWindow?.endPadding || 0)}px` }}
          />
        </div>
      </div>
    </div>
  )
}

const MemoMovieRowView = memo(MovieRowView, (prev, next) =>
  prev.title === next.title &&
  prev.movies === next.movies &&
  prev.focusedIndex === next.focusedIndex &&
  prev.scrollToFocused === next.scrollToFocused &&
  prev.loadImages === next.loadImages &&
  prev.total === next.total
)

/**
 * Rows that did not change (other shelves while the user moves inside one)
 * skip rendering entirely. Callbacks go through a ref, so inline closures
 * from the parent neither break the comparison nor go stale.
 */
export function MovieRow(props: MovieRowProps) {
  const latest = useRef(props)
  latest.current = props
  if (props.loading || props.deferred) return <MovieRowPlaceholder title={props.title} />
  if (props.movies.length === 0) return null
  return (
    <MemoMovieRowView
      title={props.title}
      movies={props.movies}
      focusedIndex={props.focusedIndex}
      scrollToFocused={props.scrollToFocused !== false}
      loadImages={props.loadImages !== false}
      total={props.total}
      latest={latest}
    />
  )
}
