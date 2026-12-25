import type { MovieItem } from '../api/kinopub'

/** A title known from outside Kinopub: localized name first, then other names. */
export interface KnownTitle {
  imdbId: number
  year: number
  series: boolean
  titles: string[]
}

/** Case, accents (including ё/е), spaces and punctuation do not matter. */
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s!-/:-@[-`{-~\u00a0-\u00bf\u2000-\u206f\u2116]/g, '')
}

export type Candidate = Pick<MovieItem, 'title' | 'type' | 'year' | 'imdbId'>

/** 0 = a different title; higher = more certain. */
export function matchScore(item: Candidate, entry: KnownTitle): number {
  if (item.imdbId && entry.imdbId) return item.imdbId === entry.imdbId ? 10 : 0

  const series = item.type === 'serial' || item.type === 'docuserial' || item.type === 'tvshow'
  if (series !== entry.series) return 0
  const yearGap = Math.abs(item.year - entry.year)
  if (yearGap > 1) return 0

  // Kinopub titles are usually "Localized / Original".
  const names = [item.title, ...item.title.split(' / ')].map(normalizeTitle).filter(Boolean)
  const known = entry.titles.map(normalizeTitle).filter(Boolean)
  const local = known.length > 0 && names.indexOf(known[0]) >= 0
  const original = known.slice(1).some(name => names.indexOf(name) >= 0)

  // Release years differ by one between sources; a shared translated title
  // alone is too weak then ("Игра" exists almost every year).
  if (yearGap === 1) return original || (local && known.length === 1) ? 1 : 0
  return (local ? 2 : 0) + (original ? 3 : 0)
}
