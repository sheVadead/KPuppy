import { MovieItem } from '../api/kinopub'
import { MovieCard } from './MovieCard'

interface SimilarItemsProps {
  title: string
  /** Tells apart several lists on one page. */
  area: string
  items: MovieItem[]
  focusedIndex: number | null
  onHoverItem: (index: number) => void
  onSelectItem: (index: number) => void
}

export function SimilarItems({ title, area, items, focusedIndex, onHoverItem, onSelectItem }: SimilarItemsProps) {
  if (items.length === 0) return null

  return (
    <div class="item-similar" data-more-zone={area}>
      <h3 class="ui-heading item-similar-title">{title}</h3>
      <div class="item-similar-grid">
        {items.map((similar, index) => (
          <div key={similar.id} class="item-similar-cell" data-more-item>
            <MovieCard
              movie={similar}
              focused={focusedIndex === index}
              onHover={() => onHoverItem(index)}
              onSelect={() => onSelectItem(index)}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
