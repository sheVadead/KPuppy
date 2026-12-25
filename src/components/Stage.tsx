import { useMemo, useRef } from 'preact/hooks'
import { MovieItem } from '../api/kinopub'
import { useI18n, Language } from '../i18n'
import { Translations } from '../i18n/translations'
import { useStageDetails } from '../hooks/useStageDetails'
import { averageDurationSeconds } from '../utils/resume'
import { cardTitleForLanguage } from './MovieCard'
import { ArtSource, StageArt } from './StageArt'
import imdbIcon from '../assets/imdb.svg'
import kinopoiskIcon from '../assets/kinopoisk.svg'
import thumbUpIcon from '../assets/thumb-up.svg'
import '../styles/stage.css'

interface StageProps {
  /** The focused title; null while its shelf is loading. */
  item: MovieItem | null
  isActive: boolean
  /** Set on the "Continue watching" shelf: what the keys do there. Reserves the progress line. */
  continueHint?: string
  /** Pointer click on the stage. */
  onOpen?: () => void
}

const TYPE_LABELS: Record<string, keyof Translations> = {
  movie: 'typeMovie',
  serial: 'typeSeries',
  documovie: 'typeDocumentary',
  docuserial: 'typeDocuseries',
  tvshow: 'typeTvShow',
  concert: 'typeConcert',
  '3d': 'type3D'
}

/** More than three lines ever hold; laying out the rest would cost time on every key press. */
const PLOT_CHARS = 260

/** "Local / Original" → the title to print large and the other one, if different. */
export function splitStageTitle(title: string, language: Language): { main: string; second: string } {
  const main = cardTitleForLanguage(title, language)
  const slash = title.indexOf('/')
  if (slash < 0) return { main, second: '' }
  const local = title.slice(0, slash).trim()
  const original = title.slice(slash + 1).trim()
  const second = main === local ? original : local
  return { main, second: second === main ? '' : second }
}

export function formatMinutes(minutes: number, t: Pick<Translations, 'hourShort' | 'minuteShort'>): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} ${t.minuteShort}`
  return `${hours} ${t.hourShort}${rest ? ` ${rest} ${t.minuteShort}` : ''}`
}

/** Sizes are chosen by length: measuring the text would force a layout per key press. */
function titleSize(title: string): string {
  let length = 0
  // CJK glyphs are about twice as wide as the condensed letters.
  for (let i = 0; i < title.length; i++) length += title.charCodeAt(i) >= 0x2e80 ? 2.2 : 1
  if (length <= 19) return 'xl'
  if (length <= 25) return 'l'
  if (length <= 54) return 'm'
  return 's'
}

function qualityTag(quality: number): string {
  if (quality >= 2160) return '4K'
  return quality > 0 ? `${quality}p` : ''
}

function names(list: Array<{ name: string }> | undefined, limit: number): string {
  return (list || []).slice(0, limit).map(person => person.name).join(', ')
}

function titles(list: Array<{ title: string }> | undefined, limit: number): string {
  return (list || []).slice(0, limit).map(entry => entry.title).join(', ')
}

function rating(value: number): string {
  return value > 0 ? value.toFixed(1) : '—'
}

export function Stage({ item, isActive, continueHint, onOpen }: StageProps) {
  const { t, language } = useI18n()
  const rootRef = useRef<HTMLDivElement>(null)
  const loaded = useStageDetails(item, isActive, rootRef)
  const details = loaded ? loaded.details : null

  const wide = item?.posters?.wide || details?.posters?.wide || ''
  const poster = item?.posters?.big || item?.posters?.medium || details?.posters?.big || ''
  const artKnown = Boolean(loaded && (wide || loaded.done))
  const sources = useMemo<ArtSource[] | null>(() => {
    if (!artKnown) return null
    const list: ArtSource[] = []
    if (wide) list.push({ url: wide })
    if (poster) list.push({ url: poster, portrait: true })
    return list
  }, [artKnown, wide, poster])

  const renderInfo = (movie: MovieItem) => {
    const title = splitStageTitle(movie.title, language)
    const size = titleSize(title.main)
    const quality = qualityTag(movie.quality || details?.quality || 0)
    const year = movie.year || details?.year || 0
    const typeKey = TYPE_LABELS[(movie.type || '').toLowerCase()]
    const minutes = Math.floor(averageDurationSeconds(details?.duration) / 60)
    // Late facts are appended, so the ones already shown stay where they are.
    const facts = [
      year > 0 ? String(year) : '',
      typeKey ? t[typeKey] : '',
      minutes > 0 ? formatMinutes(minutes, t) : '',
      titles(details?.countries, 2)
    ].filter(Boolean)
    const imdb = movie.imdbRating || details?.imdbRating || 0
    const kinopoisk = movie.kinopoiskRating || details?.kinopoiskRating || 0
    const likes = movie.ratingPercentage || details?.ratingPercentage || 0
    const continuing = continueHint !== undefined
    const resume = continuing ? movie.resume : undefined
    const started = Boolean(resume && resume.progress > 0)
    const plotLines = continuing && (size === 'm' || size === 's') ? 2 : 3
    const directors = names(details?.directors, continuing ? 1 : 3)
    const actors = names(details?.actors, 6)

    const directorLine = directors && <span><span class="stage-label">{t.director}:</span> {directors}</span>
    const castLine = actors && <span><span class="stage-label">{t.cast}:</span> {actors}</span>

    return (
      <div class="stage-info">
        <h1 class={`stage-title ${size}`}>{title.main}</h1>
        <div class="stage-original">{title.second}</div>
        <div class="stage-facts">
          {quality && <span class="stage-quality">{quality}</span>}
          {facts.map((fact, index) => (
            <span key={index}>{index > 0 && <span class="stage-dot">·</span>}{fact}</span>
          ))}
        </div>
        <div class="stage-genres">{titles(details?.genres, 4)}</div>
        <div class="stage-ratings">
          {(imdb > 0 || kinopoisk > 0 || likes > 0) && [
            <span key="imdb" class="stage-rating">
              <img src={imdbIcon} alt="" /><b>{rating(imdb)}</b>IMDb
            </span>,
            <span key="kp" class="stage-rating">
              <img src={kinopoiskIcon} alt="" /><b>{rating(kinopoisk)}</b>{t.homeKinopoisk}
            </span>,
            <span key="likes" class="stage-rating">
              <img src={thumbUpIcon} alt="" /><b>{likes > 0 ? `${likes}%` : '—'}</b>{t.homeLikes}
            </span>
          ]}
        </div>
        {continuing && (
          <div class="stage-resume">
            {resume?.season !== undefined && (
              <span class="stage-episode">{`S${resume.season}E${resume.episode}`}</span>
            )}
            {resume && started && (
              <span class="stage-progress">
                <span class="stage-progress-fill" style={{ width: `${Math.round(resume.progress * 100)}%` }} />
              </span>
            )}
            {resume && resume.minutesLeft !== null && (started || resume.season !== undefined) && (
              <span>
                {started
                  ? t.homeTimeLeft.replace('{time}', formatMinutes(resume.minutesLeft, t))
                  : formatMinutes(resume.minutesLeft, t)}
              </span>
            )}
          </div>
        )}
        <p class={`stage-plot lines-${plotLines}`}>{(movie.plot || details?.plot || '').slice(0, PLOT_CHARS)}</p>
        {continuing ? (
          <div class="stage-people">
            {directorLine}
            {directors && actors && <span class="stage-dot">·</span>}
            {castLine}
          </div>
        ) : [
          <div key="director" class="stage-people">{directorLine}</div>,
          <div key="cast" class="stage-people">{castLine}</div>
        ]}
        {continuing && <div class="ui-hint stage-hint">{continueHint}</div>}
      </div>
    )
  }

  return (
    <div class="stage" ref={rootRef} onClick={item ? onOpen : undefined}>
      <StageArt id={item ? item.id : null} sources={sources} />
      {item && renderInfo(item)}
    </div>
  )
}
