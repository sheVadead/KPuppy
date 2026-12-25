import { Audio, Subtitle, Person } from '../api/kinopub'
import { getAudioTrackName } from '../storage'
import { useI18n } from '../i18n'
import { summarizeSubtitleTracks } from '../utils/subtitles'

interface ItemDetailsProps {
  className?: string
  maxActors?: number
  maxAudios?: number
  countries?: string
  directors?: Person[]
  actors?: Person[]
  audios?: Audio[]
  subtitles?: Subtitle[]
  /** Pointer shortcuts; the remote reaches people on the "More" page. */
  onSelectActor?: (name: string) => void
  onSelectDirector?: (name: string) => void
}

/** Labelled facts about a title. */
export function ItemDetails({
  className,
  maxActors,
  maxAudios = 6,
  countries,
  directors,
  actors,
  audios = [],
  subtitles = [],
  onSelectActor,
  onSelectDirector
}: ItemDetailsProps) {
  const { t } = useI18n()
  const visibleActors = maxActors === undefined ? (actors || []) : (actors?.slice(0, maxActors) || [])
  const visibleDirectors = directors?.slice(0, 3) || []
  const visibleAudios = audios.slice(0, maxAudios)

  return (
    <div class={`item-details-content ${className || ''}`}>
      {(countries || visibleDirectors.length > 0) && (
        <div class="item-detail item-detail-topline">
          {countries && (
            <span class="item-detail-country">
              <span class="item-detail-label">{t.country}:</span>
              <span class="item-detail-value">{countries}</span>
            </span>
          )}
          {visibleDirectors.length > 0 && (
            <span class="item-detail-director">
              <span class="item-detail-label">{t.director}:</span>
              {visibleDirectors.map(director => (
                <span
                  key={`${director.id}-${director.name}`}
                  class="item-detail-name"
                  onClick={() => onSelectDirector?.(director.name)}
                >
                  {director.name}
                </span>
              ))}
            </span>
          )}
        </div>
      )}
      {visibleActors.length > 0 && (
        <div class="item-detail item-detail-cast">
          <span class="item-detail-label">{t.cast}:</span>
          {visibleActors.map(actor => (
            <span
              key={`${actor.id}-${actor.name}`}
              class="item-detail-name item-person-chip"
              onClick={() => onSelectActor?.(actor.name)}
            >
              {actor.name}
            </span>
          ))}
        </div>
      )}
      {visibleAudios.length > 0 && (
        <div class="item-detail item-detail-audios">
          <span class="item-detail-label">{t.audio}:</span>
          <div class="item-detail-list">
            {visibleAudios.map((audio, index) => (
              <span key={audio.id} class="item-detail-list-item">
                {getAudioTrackName(audio)}
                {index === visibleAudios.length - 1 && audios.length > visibleAudios.length && (
                  <span class="item-detail-more">+{audios.length - visibleAudios.length}</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
      {subtitles.length > 0 && (
        <div class="item-detail">
          <span class="item-detail-label">{t.subtitles}:</span>
          <span class="item-detail-value">{summarizeSubtitleTracks(subtitles)}</span>
        </div>
      )}
    </div>
  )
}
