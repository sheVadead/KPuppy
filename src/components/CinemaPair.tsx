import type { KeysRef } from '../hooks/forwardKeys'
import { useState } from 'preact/hooks'
import type { MovieItem } from '../api/kinopub'
import { useI18n } from '../i18n'
import { CinemaDialog, CinemaMenu } from './CinemaDialog'
import { cardTitleForLanguage } from './MovieCard'
import { PosterImage } from './PosterImage'

interface Props {
  keys: KeysRef
  films: MovieItem[]
  close: () => void
  filters: () => void
  select: (film: MovieItem) => void
}

// Freeze the same ballot for both viewers, even if a background draw completes.
function ballot(films: MovieItem[]) {
  const copy = films.slice()
  const count = Math.min(10, copy.length)
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (copy.length - i))
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy.slice(0, count)
}

export function CinemaPair({ keys, films, close, filters, select }: Props) {
  const { t, language } = useI18n()
  const [choices, setChoices] = useState(() => ballot(films))
  const [phase, setPhase] = useState<'first' | 'handoff' | 'second' | 'results'>('first')
  const [first, setFirst] = useState<number[]>([])
  const [matches, setMatches] = useState<MovieItem[]>([])
  const [index, setIndex] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const film = choices[index]
  const title = (item: MovieItem) => cardTitleForLanguage(item.title, language)
  const leave = () => setLeaving(true)
  const again = () => {
    setFirst([])
    setMatches([])
    setChoices(ballot(films))
    setPhase('first')
    setIndex(0)
  }
  const vote = (want: boolean) => {
    if (want && phase === 'first') setFirst([...first, film.id])
    if (want && phase === 'second' && first.includes(film.id)) setMatches([...matches, film])
    if (index + 1 < choices.length) setIndex(index + 1)
    else {
      setPhase(phase === 'first' ? 'handoff' : 'results')
      setIndex(0)
    }
  }

  let menu: CinemaMenu
  if (leaving) {
    const back = () => setLeaving(false)
    menu = { title: t.cinLeave, back, options: [
      { label: t.sectionsCancel, run: back },
      { label: t.cinExit, run: close }
    ] }
  } else if (phase === 'handoff') {
    menu = { title: t.cinPass, hint: t.cinViewer + ' 2', back: leave, options: [
      { label: t.cinReady, run: () => setPhase('second') }
    ] }
  } else if (phase === 'results') {
    menu = { title: matches.length ? t.cinMatches + ' · ' + matches.length : t.cinNone, back: close, options: [
      ...matches.map(item => ({ label: title(item) + ' · ' + item.year, run: () => select(item) })),
      ...(matches.length > 1 ? [{
        label: t.cinRandom, run: () => select(matches[Math.floor(Math.random() * matches.length)])
      }] : []),
      ...(films.length ? [{ label: t.cinAgain, run: again }] : []),
      { label: t.catalogFilters, run: filters },
      { label: t.cinExit, run: close }
    ] }
  } else {
    menu = {
      title: t.cinViewer + (phase === 'first' ? ' 1' : ' 2') + ' · ' + (index + 1) + ' / ' + choices.length,
      back: leave,
      content: (
        <div class="cinema-ballot">
          <PosterImage src={film.posters.medium || film.posters.small} alt="" loading="eager" />
          <div>
            <h3>{title(film)}</h3>
            <p class="ui-hint">{[film.year || '', film.imdbRating ? 'IMDb ' + film.imdbRating : ''].filter(Boolean).join(' · ')}</p>
            <p class="cinema-ballot-plot">{film.plot}</p>
          </div>
        </div>
      ),
      options: [
        { label: t.cinYes, run: () => vote(true) },
        { label: t.cinSkip, run: () => vote(false) }
      ]
    }
  }
  return <CinemaDialog key={menu.title} menu={menu} keys={keys} />
}
