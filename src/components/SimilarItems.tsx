import { MovieItem } from '../api/kinopub'
import { MovieCard } from './MovieCard'

interface SimilarItemsProps {
  title: string
  /** Tells apart several lists on one page when scrolling to the focused card. */
  area: string
  items: MovieItem[]
  focusedIndex: number
  isFocused: boolean
  cardWidth?: number
  onHoverItem?: (index: number) => void
  onSelectItem: (id: number, preview?: MovieItem) => void
}

export function SimilarItems({
  title,
  area,
  items,
  focusedIndex,
  isFocused,
  cardWidth,
  onHoverItem,
  onSelectItem
}: SimilarItemsProps) {
  if (items.length === 0) return null

  return (
    <div class={`item-similar ${isFocused ? 'active' : ''}`} data-similar-area={area}>
      <h3 class="item-similar-title">{title}</h3>
      <div
        class="item-similar-grid"
        style={cardWidth ? { '--card-width': `${cardWidth}px` } as Record<string, string> : undefined}
      >
        {items.map((similar, idx) => (
          <div key={similar.id} data-similar-index={idx}>
            <MovieCard
              movie={similar}
              focused={isFocused && focusedIndex === idx}
              onHover={() => onHoverItem?.(idx)}
              onSelect={() => onSelectItem(similar.id, similar)}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
