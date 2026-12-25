import { Collection } from '../api/kinopub'
import { isPointerActive } from '../utils/pointerActivity'
import { FilmIcon } from './Icons'
import { PosterImage } from './PosterImage'
import '../styles/collection-card.css'

interface CollectionCardProps {
  collection: Collection
  focused: boolean
  onSelect?: () => void
  onHover?: () => void
}

/** One small poster: the API sends a single set of sizes, sometimes a list of them. */
export function collectionPosterUrl(posters: Collection['posters'] | unknown): string | null {
  if (!posters || typeof posters !== 'object') return null
  const record = posters as Record<string, unknown>
  const size = record.medium || record.small || record.big
  if (typeof size === 'string') return size
  const first = record['0']
  if (typeof first === 'string') return first || null
  return first ? collectionPosterUrl(first) : null
}

export function CollectionCard({ collection, focused, onSelect, onHover }: CollectionCardProps) {
  const poster = collectionPosterUrl(collection.posters)

  return (
    <div
      class={`collections-item ${focused ? 'focused' : ''}`}
      onMouseEnter={() => { if (isPointerActive()) onHover?.() }}
      onClick={onSelect}
    >
      <div class="collections-item-poster">
        {poster && <PosterImage src={poster} alt="" />}
      </div>
      <div class="collections-item-text">
        <h3 class="collections-item-title">{collection.title}</h3>
        {collection.count > 0 && (
          <div class="collections-item-count">
            <FilmIcon size={24} />
            <span>{collection.count}</span>
          </div>
        )}
      </div>
    </div>
  )
}
