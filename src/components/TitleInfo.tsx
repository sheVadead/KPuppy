import { useEffect, useRef, useState } from 'preact/hooks'
import { getItem, ItemDetails, MovieItem } from '../api/kinopub'
import { useDecodedImage } from '../hooks'
import { useCalmValue } from '../hooks/useCalmValue'
import { useI18n } from '../i18n'
import { memo } from '../utils/memo'
import { cardTitleForLanguage } from './MovieCard'
import imdbIcon from '../assets/imdb.svg'
import kinopoiskIcon from '../assets/kinopoisk.svg'
import thumbUpIcon from '../assets/thumb-up.svg'
import '../styles/category.css'

/** Focus has to rest this long before details and art are requested. */
const SETTLE_MS = 300
const ART_WIDTH = 484
const ART_HEIGHT = 242

/** Never mount the original bitmap: webOS stalls on it, see webos-image-rendering.mdc. */
function drawArt(canvas: HTMLCanvasElement, image: HTMLImageElement): void {
  const { naturalWidth, naturalHeight } = image
  let context: CanvasRenderingContext2D | null = null
  try {
    context = canvas.getContext('2d')
  } catch {
    return
  }
  if (!context || !naturalWidth || !naturalHeight) return
  const scale = Math.max(ART_WIDTH / naturalWidth, ART_HEIGHT / naturalHeight)
  const width = ART_WIDTH / scale
  const height = ART_HEIGHT / scale
  context.drawImage(
    image,
    (naturalWidth - width) / 2, (naturalHeight - height) * 0.18, width, height,
    0, 0, ART_WIDTH, ART_HEIGHT
  )
}

function TitleArt({ url }: { url: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { image } = useDecodedImage(url)

  useEffect(() => {
    if (canvasRef.current && image) drawArt(canvasRef.current, image)
  }, [image])

  return (
    <div class="title-info-art">
      {image && <canvas ref={canvasRef} width={ART_WIDTH} height={ART_HEIGHT} />}
    </div>
  )
}

function qualityText(quality: number): string {
  if (quality >= 2160) return '4K'
  if (quality >= 1080) return 'Full HD'
  return quality >= 720 ? 'HD' : ''
}

const names = (list: { name: string }[], max: number) => list.slice(0, max).map(person => person.name).join(', ')
const titles = (list: { title: string }[], max: number) => list.slice(0, max).map(entry => entry.title).join(', ')

/**
 * Side panel about the focused title. Text from the list shows at once; the
 * rest arrives after focus settles and re-renders this panel only.
 */
function TitleInfoView({ item }: { item: MovieItem }) {
  const { t, language } = useI18n()
  const rootRef = useRef<HTMLElement>(null)
  const [settledId, setSettledId] = useState<number | null>(null)
  const [loaded, setLoaded] = useState<ItemDetails | null>(null)

  useEffect(() => {
    let current = true
    const timer = window.setTimeout(async () => {
      // Hidden by CSS when the pinned menu leaves no room.
      if (rootRef.current && window.getComputedStyle(rootRef.current).display === 'none') return
      setSettledId(item.id)
      try {
        const data = await getItem(item.id)
        if (current) setLoaded(data)
      } catch (err) {
        if (import.meta.env.DEV) console.error('Failed to load title info:', err)
      }
    }, SETTLE_MS)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [item.id])

  const details = loaded && loaded.id === item.id ? loaded : null
  const title = cardTitleForLanguage(item.title, language)
  const original = item.title.split('/').map(part => part.trim()).filter(part => part && part !== title)[0]
  const artUrl = item.posters?.wide || null

  // Same rule as ItemScreen: small values are already minutes.
  const average = (!details?.seasons?.length && details?.duration?.average) || 0
  const minutes = average > 300 ? Math.floor(average / 60) : Math.floor(average)
  const hours = Math.floor(minutes / 60)
  const duration = minutes > 0
    ? [hours > 0 ? `${hours} ${t.hourShort}` : '', minutes % 60 ? `${minutes % 60} ${t.minuteShort}` : ''].filter(Boolean).join(' ')
    : ''
  const facts = [
    item.year > 0 ? String(item.year) : '',
    duration,
    details ? titles(details.countries, 2) : ''
  ].filter(Boolean)
  const quality = qualityText(item.quality)
  const plot = item.plot || details?.plot

  return (
    <aside class="title-info" ref={rootRef}>
      {artUrl && <TitleArt url={settledId === item.id ? artUrl : null} />}
      <h2 class={`title-info-name ${title.length > 36 ? 'long' : ''}`}>{title}</h2>
      <p class="title-info-original">{original}</p>
      <p class="title-info-facts">
        {quality && <span class="title-info-quality">{quality}</span>}
        {facts.join(' · ')}
      </p>
      <p class="title-info-genres">{details ? titles(details.genres, 4) : ''}</p>
      <div class="title-info-ratings">
        {item.imdbRating > 0 && <span><img src={imdbIcon} alt="IMDb" />{item.imdbRating.toFixed(1)}</span>}
        {item.kinopoiskRating > 0 && <span><img src={kinopoiskIcon} alt="KP" />{item.kinopoiskRating.toFixed(1)}</span>}
        {item.ratingPercentage > 0 && <span><img src={thumbUpIcon} alt="" />{item.ratingPercentage}%</span>}
      </div>
      <p class="title-info-plot">{plot}</p>
      {details && details.directors.length > 0 && (
        <p class="title-info-people one-line"><span>{t.director}:</span> {names(details.directors, 2)}</p>
      )}
      {details && details.actors.length > 0 && (
        <p class="title-info-people"><span>{t.cast}:</span> {names(details.actors, 6)}</p>
      )}
    </aside>
  )
}

const MemoTitleInfo = memo(TitleInfoView, (prev, next) => prev.item === next.item)

export function TitleInfo({ item }: { item: MovieItem }) {
  return <MemoTitleInfo item={useCalmValue(item)} />
}
