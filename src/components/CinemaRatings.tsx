import type { KeysRef } from '../hooks/forwardKeys'
import { useEffect, useState } from 'preact/hooks'
import { getUser, getItem, Genre, MovieItem } from '../api/kinopub'
import { useI18n } from '../i18n'
import { favouriteGenre, FilmRating, readRatings, saveRatings } from '../utils/cinemaRatings'
import { CinemaDialog, CinemaMenu } from './CinemaDialog'
import { cardTitleForLanguage } from './MovieCard'

interface Props {
  item: MovieItem | null
  keys: KeysRef
  genres: Genre[]
  explicitGenre: number | null
  back: () => void
  apply: (genre: Genre | null) => void
  changed: (genre: Genre | null) => void
}

type Entry = Omit<FilmRating, 'score'>
const PAGE = 8

export function CinemaRatings({ item, genres, keys, back, apply, changed, explicitGenre }: Props) {
  const { t, language } = useI18n()
  const [user, setUser] = useState('')
  const [rows, setRows] = useState<FilmRating[]>([])
  const [edit, setEdit] = useState<Entry | null>(null)
  const [reset, setReset] = useState(false)
  const [error, setError] = useState(false)
  const [page, setPage] = useState(0)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [{ username }, details] = await Promise.all([getUser(), item ? getItem(item.id) : null])
      if (cancelled) return
      if (!username) throw new Error('Missing account')
      setRows(readRatings(username))
      if (details) setEdit({ id: details.id, title: details.title, genres: details.genres.map(g => g.id) })
      setUser(username)
    }
    void load().catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true }
  }, [item, retry])

  const labels = { '-1': t.cinDislike, 1: t.cinLike, 2: t.cinLove }
  const favourite = favouriteGenre(rows)
  const genre = genres.find(g => g.id === favourite) || null
  const save = (next: FilmRating[]) => {
    const id = favouriteGenre(next)
    if (saveRatings(user, next)) changed(genres.find(g => g.id === id) || null)
    else setError(true)
  }
  let menu: CinemaMenu
  if (error || !user) {
    menu = { title: error ? t.sectionsActionFailed : t.loading, back, options: [
      { label: t.sectionsCancel, run: back },
      ...(error ? [{ label: t.retry, run: () => { setError(false); setRetry(retry + 1) } }] : [])
    ] }
  } else if (edit) {
    const previous = rows.find(row => row.id === edit.id)
    const rest = rows.filter(row => row.id !== edit.id)
    menu = {
      title: cardTitleForLanguage(edit.title, language), back: item ? back : () => setEdit(null),
      options: [
        ...([2, 1, -1] as const).map(score => ({
          label: labels[score], checked: previous?.score === score,
          run: () => save([{ ...edit, score }, ...rest])
        })),
        ...(previous ? [{ label: t.cinRemove, run: () => save(rest) }] : [])
      ]
    }
  } else if (reset) {
    const cancel = () => setReset(false)
    menu = { title: t.cinReset, back: cancel, options: [
      { label: t.sectionsCancel, run: cancel },
      { label: t.catalogDelete, run: () => save([]) }
    ] }
  } else {
    const conflict = explicitGenre && explicitGenre !== genre?.id
    const hint = !genre ? t.cinNoTaste : conflict ? t.cinGenreFirst : t.cinReason + ' · ' + genre.title
    menu = { title: t.cinRatings + ' · ' + rows.length, hint, back, options: [
      ...(genre && !conflict ? [{ label: t.cinTaste + ' · ' + genre.title, run: () => apply(genre) }] : []),
      { label: t.cinAny, run: () => apply(null) },
      ...rows.slice(page, page + PAGE).map(row => ({
        label: labels[row.score] + ' · ' + cardTitleForLanguage(row.title, language), run: () => setEdit(row)
      })),
      ...(page ? [{ label: '← ' + t.cinRatings, run: () => setPage(page - PAGE) }] : []),
      ...(page + PAGE < rows.length ? [{ label: t.cinRatings + ' →', run: () => setPage(page + PAGE) }] : []),
      ...(rows.length ? [{ label: t.cinReset, run: () => setReset(true) }] : [])
    ] }
  }
  return <CinemaDialog key={menu.title + page} menu={menu} keys={keys} />
}
