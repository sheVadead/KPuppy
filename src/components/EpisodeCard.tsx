import { useEffect, useRef, useState } from 'preact/hooks'
import { Episode } from '../api/kinopub'
import type { Translations } from '../i18n/translations'
import { isEpisodeWatched } from '../utils/episodes'
import { memo } from '../utils/memo'
import { isPointerActive, watchPointerActivity } from '../utils/pointerActivity'
import { PosterImage } from './PosterImage'

watchPointerActivity()

export interface EpisodeCardLabels {
  episode: string
  minuteShort: string
  watched: string
  /** Contains `{n}`. */
  minutesLeft: string
}

const DEFAULT_LABELS: EpisodeCardLabels = {
  episode: 'Episode',
  minuteShort: 'min',
  watched: 'watched',
  minutesLeft: '{n} min left'
}

export function getEpisodeCardLabels(t: Translations): EpisodeCardLabels {
  return { episode: t.episode, minuteShort: t.minuteShort, watched: t.itemWatched, minutesLeft: t.itemMinutesLeft }
}

interface EpisodeCardProps {
  episode: Episode
  seriesPoster?: string
  focused: boolean
  labels?: EpisodeCardLabels
  onSelect?: () => void
  onHover?: () => void
}

interface EpisodeCardViewProps {
  episode: Episode
  seriesPoster?: string
  focused: boolean
  labels: EpisodeCardLabels
  /** Latest props of the wrapper; read at event time so closures never go stale. */
  latest: { current: EpisodeCardProps }
}

function EpisodeCardView({ episode, seriesPoster, focused, labels, latest }: EpisodeCardViewProps) {
  const episodeThumbnail = episode.thumbnail?.trim() || ''
  const fallbackPoster = seriesPoster?.trim() || ''
  const primaryImage = episodeThumbnail || fallbackPoster
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    setImageFailed(false)
  }, [episodeThumbnail, fallbackPoster])

  const watched = isEpisodeWatched(episode)
  const duration = episode.duration || 0
  const time = episode.watching?.time || 0
  const progress = !watched && duration > 0 && time > 0 ? Math.min(1, time / duration) : 0
  const minutes = Math.floor(duration / 60)
  const minutesLeft = Math.min(minutes, Math.ceil((duration - time) / 60))
  const facts = [
    minutes > 0 ? `${minutes} ${labels.minuteShort}` : '',
    watched ? labels.watched : '',
    progress > 0 && minutesLeft > 0 ? labels.minutesLeft.replace('{n}', String(minutesLeft)) : ''
  ].filter(Boolean).join(' · ')

  return (
    <div
      class={`episode-card ${focused ? 'focused' : ''} ${watched ? 'watched' : ''}`}
      data-episode={episode.number}
      onMouseEnter={() => { if (isPointerActive()) latest.current.onHover?.() }}
      onClick={() => latest.current.onSelect?.()}
    >
      <div class="episode-thumbnail">
        {primaryImage && !imageFailed ? (
          <PosterImage
            src={primaryImage}
            fallbackSrc={episodeThumbnail ? fallbackPoster : undefined}
            alt={episode.title}
            onFailure={() => setImageFailed(true)}
          />
        ) : (
          <div class="episode-placeholder">
            <span class="episode-placeholder-number">{episode.number}</span>
          </div>
        )}
        {watched && <span class="episode-watched-badge" aria-hidden="true" />}
        {progress > 0 && (
          <div class="episode-progress">
            <div class="episode-progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
      </div>
      <div class="episode-info">
        <div class="episode-name">
          {episode.title && <span class="episode-number">{episode.number}.</span>}
          <span class="episode-title">{episode.title || `${labels.episode} ${episode.number}`}</span>
        </div>
        <div class="episode-facts">{facts}</div>
      </div>
    </div>
  )
}

const MemoEpisodeCardView = memo(EpisodeCardView, (prev, next) =>
  prev.episode === next.episode &&
  prev.seriesPoster === next.seriesPoster &&
  prev.focused === next.focused &&
  prev.labels === next.labels
)

export function EpisodeCard(props: EpisodeCardProps) {
  const latest = useRef(props)
  latest.current = props
  return (
    <MemoEpisodeCardView
      episode={props.episode}
      seriesPoster={props.seriesPoster}
      focused={props.focused}
      labels={props.labels || DEFAULT_LABELS}
      latest={latest}
    />
  )
}
