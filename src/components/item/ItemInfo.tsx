import { ItemDetails as ItemDetailsType } from '../../api/kinopub'
import { useI18n } from '../../i18n'
import { memo } from '../../utils/memo'
import { ItemDetails } from '../ItemDetails'
import imdbIcon from '../../assets/imdb.svg'
import kinopoiskIcon from '../../assets/kinopoisk.svg'
import thumbUpIcon from '../../assets/thumb-up.svg'

export interface ItemInfoLinks {
  onSelectGenre: (genreId: number) => void
  onSelectActor: (name: string) => void
  onSelectDirector: (name: string) => void
}

interface ItemInfoProps {
  item: ItemDetailsType
  title: string
  originalTitle: string | null
  /** Seconds of the chosen version, when known. */
  versionSeconds?: number
  series: boolean
  error: string | null
  /** Pointer shortcuts, read at click time. */
  links: { current: ItemInfoLinks }
}

function qualityTag(quality?: number): string | null {
  if (!quality || quality <= 0) return null
  if (quality >= 2160) return '4K'
  if (quality >= 1080) return 'Full HD'
  if (quality >= 720) return 'HD'
  return null
}

function titleSize(title: string): string {
  if (title.length <= 22) return ''
  return title.length <= 44 ? 'medium' : 'small'
}

function ItemInfoView({ item, title, originalTitle, versionSeconds, series, error, links }: ItemInfoProps) {
  const { t } = useI18n()

  const average = item.duration?.average
  const minutes = versionSeconds && versionSeconds > 0
    ? Math.floor(versionSeconds / 60)
    // Kinopub sends seconds for most titles and minutes for some.
    : average ? (average > 300 ? Math.floor(average / 60) : average) : 0
  const duration = minutes >= 60
    ? `${Math.floor(minutes / 60)} ${t.hourShort}${minutes % 60 ? ` ${minutes % 60} ${t.minuteShort}` : ''}`
    : minutes > 0 ? `${minutes} ${t.minuteShort}` : null

  const typeLabels: Record<string, string> = {
    movie: t.typeMovie,
    serial: t.typeSeries,
    documovie: t.typeDocumentary,
    docuserial: t.typeDocuseries,
    tvshow: t.typeTvShow,
    concert: t.typeConcert,
    '3D': t.type3D
  }
  const tag = qualityTag(item.quality)
  const kinopoisk = Number(item.kinopoiskRating) || 0
  const imdb = Number(item.imdbRating) || 0
  const likes = Number(item.ratingPercentage) || 0
  const countries = item.countries.slice(0, 3).map(country => country.title).join(', ')

  return (
    <div class={`item-info ${series ? 'item-info-series' : ''}`}>
      <h1 class={`ui-title item-title ${titleSize(title)}`}>{title}</h1>
      {originalTitle && <div class="item-original-title">{originalTitle}</div>}

      <div class="item-facts">
        {item.year > 0 && <span class="item-fact">{item.year}</span>}
        {duration && <span class="item-fact">{duration}</span>}
        {series && Boolean(item.seasons?.length) && (
          <span class="item-fact">{t.seasons}: {item.seasons?.length}</span>
        )}
        <span class="item-fact">{typeLabels[item.type] || item.type}</span>
        {tag && <span class="item-quality-tag">{tag}</span>}
      </div>
      {item.genres.length > 0 && (
        <div class="item-genres">
          {item.genres.map(genre => (
            <span key={genre.id} class="item-detail-name" onClick={() => links.current.onSelectGenre(genre.id)}>
              {genre.title}
            </span>
          ))}
        </div>
      )}

      {(kinopoisk > 0 || imdb > 0 || likes > 0) && (
        <div class="item-ratings">
          {imdb > 0 && (
            <span class="item-rating item-rating-imdb">
              <img src={imdbIcon} alt="" class="item-rating-icon" />
              <b>{imdb.toFixed(1)}</b> {t.filterImdb}
            </span>
          )}
          {kinopoisk > 0 && (
            <span class="item-rating item-rating-kp">
              <img src={kinopoiskIcon} alt="" class="item-rating-icon" />
              <b>{kinopoisk.toFixed(1)}</b> {t.filterKp}
            </span>
          )}
          {likes > 0 && (
            <span class="item-rating item-rating-kinopub">
              <img src={thumbUpIcon} alt="" class="item-rating-icon" />
              <b>{likes}%</b>
            </span>
          )}
        </div>
      )}

      {item.plot && <p class="item-plot-preview">{item.plot}</p>}
      <ItemDetails
        className="item-summary-details"
        countries={countries}
        directors={item.directors}
        actors={item.actors}
        maxActors={6}
        onSelectActor={name => links.current.onSelectActor(name)}
        onSelectDirector={name => links.current.onSelectDirector(name)}
      />
      {error && <p class="item-load-error" role="alert">{error}</p>}
    </div>
  )
}

/** Text block of a title page; does not re-render while focus moves. */
export const ItemInfo = memo(ItemInfoView, (prev, next) =>
  prev.item === next.item &&
  prev.title === next.title &&
  prev.originalTitle === next.originalTitle &&
  prev.versionSeconds === next.versionSeconds &&
  prev.series === next.series &&
  prev.error === next.error
)
