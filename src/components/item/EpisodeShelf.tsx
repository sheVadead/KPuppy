import { Episode } from '../../api/kinopub'
import { EpisodeCard, EpisodeCardLabels } from '../EpisodeCard'

/** Card pitch and visible width in px; keep in step with `.episode-shelf` in item.css. */
export const EPISODE_STEP = 328
const SHELF_WIDTH = 1816
const SHELF_EDGE = 40

/** Cards mounted around the visible ones. Behind covers a scroll still gliding. */
const WINDOW_BEHIND = 3
const WINDOW_AHEAD = 2

const VISIBLE_CARDS = Math.ceil((SHELF_WIDTH - SHELF_EDGE) / EPISODE_STEP)

/** Short seasons fit whole and never scroll. */
export function episodeShelfScrolls(count: number): boolean {
  return count * EPISODE_STEP > SHELF_WIDTH - SHELF_EDGE
}

interface EpisodeShelfProps {
  episodes: Episode[]
  seasonNumber: number
  seriesPoster?: string
  /** Index of the card standing in the focus slot. */
  scrollIndex: number
  focusedIndex: number | null
  labels: EpisodeCardLabels
  onHover: (index: number) => void
  onActivate: (index: number) => void
  /** Wheel over the shelf: move everything by this many cards. */
  onShift: (delta: number) => void
}

/** One season as a shelf of episodes that slides under a fixed focus slot. */
export function EpisodeShelf({
  episodes,
  seasonNumber,
  seriesPoster,
  scrollIndex,
  focusedIndex,
  labels,
  onHover,
  onActivate,
  onShift
}: EpisodeShelfProps) {
  const scrolls = episodeShelfScrolls(episodes.length)
  const first = scrolls ? Math.min(scrollIndex, episodes.length - 1) : 0
  const start = Math.max(0, first - WINDOW_BEHIND)
  const end = Math.min(episodes.length, first + VISIBLE_CARDS + WINDOW_AHEAD)

  return (
    <div
      class="episode-shelf"
      onWheel={event => {
        const delta = event.deltaY || event.deltaX
        if (!scrolls || Math.abs(delta) < 24) return
        event.preventDefault()
        event.stopPropagation()
        onShift(delta > 0 ? 1 : -1)
      }}
    >
      {/* A new season is a new track: it appears in place instead of gliding. */}
      <div
        key={seasonNumber}
        class="episode-shelf-track"
        style={{ transform: `translateX(${-first * EPISODE_STEP}px)` }}
      >
        {episodes.slice(start, end).map((episode, offset) => {
          const index = start + offset
          return (
            <div key={episode.number} class="episode-shelf-cell" style={{ left: `${index * EPISODE_STEP}px` }}>
              <EpisodeCard
                episode={episode}
                seriesPoster={seriesPoster}
                focused={index === focusedIndex}
                labels={labels}
                onHover={() => onHover(index)}
                onSelect={() => onActivate(index)}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
