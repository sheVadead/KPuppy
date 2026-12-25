import { useRef } from 'preact/hooks'
import { Season } from '../../api/kinopub'
import { useScrollToFocused } from '../../hooks'
import { useI18n } from '../../i18n'
import { isEpisodeWatched } from '../../utils/episodes'
import { isPointerActive } from '../../utils/pointerActivity'

interface SeasonTabsProps {
  seasons: Season[]
  currentIndex: number
  focusedIndex: number | null
  onHover: (index: number) => void
  onSelect: (index: number) => void
}

export function SeasonTabs({ seasons, currentIndex, focusedIndex, onHover, onSelect }: SeasonTabsProps) {
  const { t } = useI18n()
  const listRef = useRef<HTMLDivElement>(null)

  useScrollToFocused({
    containerRef: listRef,
    focusedIndex: currentIndex,
    itemSelector: '.season-tab',
    direction: 'horizontal',
    itemCount: seasons.length,
    smooth: true
  })

  return (
    <div
      class="season-tabs"
      ref={listRef}
      onWheel={event => {
        const list = listRef.current
        const delta = event.deltaY || event.deltaX
        if (!list || list.scrollWidth <= list.clientWidth || !delta) return
        event.preventDefault()
        event.stopPropagation()
        list.scrollLeft += delta > 0 ? 300 : -300
      }}
    >
      {seasons.map((season, index) => {
        const watched = season.watching?.status === 1
          ? season.episodes.length
          : season.episodes.filter(isEpisodeWatched).length
        const state = `${index === currentIndex ? 'active' : ''} ${index === focusedIndex ? 'focused' : ''}`
        const content = (
          <>
            <span>{t.season} {season.number}</span>
            <span class="season-tab-count">{watched}/{season.episodes.length}</span>
          </>
        )
        // A single season is a heading, there is nothing to choose.
        if (seasons.length === 1) return <div key={season.number} class="season-heading">{content}</div>
        return (
          <button
            key={season.number}
            type="button"
            class={`ui-pill season-tab ${state}`}
            onMouseEnter={() => { if (isPointerActive()) onHover(index) }}
            onClick={() => onSelect(index)}
          >
            {content}
          </button>
        )
      })}
    </div>
  )
}
