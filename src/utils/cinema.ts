import type { Genre } from '../api/kinopub'
import type { CinemaFilters } from '../api/myCinema'
import type { Translations } from '../i18n'

export interface Mood {
  name: string
  personal?: boolean
  rule: string
  patch: Partial<CinemaFilters>
}

export function moods(genres: Genre[], t: Translations): Mood[] {
  const result: Mood[] = []
  const patterns: [string, RegExp][] = [
    [t.cinLight, /^(комедия|комедии|комедія|comedy|komödie)$/i],
    [t.cinTense, /^(триллер|триллеры|трилер|thriller)$/i],
    [t.cinMystery, /^(детектив|детективы|mystery|detective|krimi)$/i]
  ]
  patterns.forEach(([name, pattern]) => {
    const genre = genres.find(g => pattern.test(g.title.trim()))
    if (genre) result.push({ name, rule: genre.title, patch: { genreId: genre.id } })
  })
  result.push({ name: t.cinPast, rule: '1990–2009', patch: { years: 5 } })
  return result
}
