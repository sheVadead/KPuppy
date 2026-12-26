import { getItems, ItemsParams, MovieItem } from './kinopub'
import { readStorage, writeStorage } from '../storage'
import { loadLocalScript } from '../utils/localScript'
import { KnownTitle, matchScore, normalizeTitle } from '../utils/titleMatch'

/**
 * "My cinema": suggestions drawn live from the Kinopub catalog by the user's
 * filters. There is no stored list of films to suggest. The optional personal
 * file (public/my-cinema.js, gitignored) only says what NOT to suggest.
 */
export interface CinemaFilters {
  type: 'movie' | 'serial'
  genreId: number | null
  countryId: number | null
  /** Index in YEAR_RANGES. */
  years: number
  imdbFrom: number | null
}

export type CinemaMark = 'seen' | 'hidden'

interface PersonalData {
  /** Titles released earlier are not suggested. */
  beforeYear?: number
  /** Rated or excluded titles: [imdb, year, 'f' | 's', ...titles] */
  skip: Array<[number, number, 'f' | 's', ...string[]]>
}

declare global {
  interface Window {
    __KPUPPY_MY_CINEMA__?: PersonalData
  }
}

export const NOSTALGIA_YEARS = [1990, 2009] as const
export const YEAR_RANGES: ReadonlyArray<readonly [number, number] | null> = [
  null, [2024, 9999], [2015, 2023], [2000, 2014], [1990, 1999], NOSTALGIA_YEARS
]
export const RATING_CHOICES = [6, 7, 8] as const

export const DEFAULT_CINEMA_FILTERS: CinemaFilters = {
  type: 'movie', genreId: null, countryId: null, years: 0, imdbFrom: 7
}

const FILTERS_KEY = 'kpuppy_my_cinema_filters'
const MARKS_KEY = 'kpuppy_my_cinema_marks'
const PER_PAGE = 48
/** Pages are ordered by views; further ones are mostly obscure titles. */
const MAX_PAGE = 40
/** A batch stops once it has this many new titles… */
const ENOUGH = 18
/** …or after this many catalog requests. */
const MAX_REQUESTS = 4

function readJson<T extends object>(key: string): Partial<T> {
  try {
    const value = JSON.parse(readStorage(key) || '{}')
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

export function getCinemaFilters(): CinemaFilters {
  const filters = { ...DEFAULT_CINEMA_FILTERS, ...readJson<CinemaFilters>(FILTERS_KEY) }
  return YEAR_RANGES[filters.years] === undefined ? { ...filters, years: 0 } : filters
}

export function saveCinemaFilters(filters: CinemaFilters): void {
  writeStorage(FILTERS_KEY, JSON.stringify(filters))
}

export function getCinemaMarks(): Record<string, CinemaMark> {
  return readJson<Record<string, CinemaMark>>(MARKS_KEY) as Record<string, CinemaMark>
}

export function setCinemaMark(id: number, mark: CinemaMark | null): void {
  const marks = getCinemaMarks()
  if (mark) marks[id] = mark
  else delete marks[id]
  writeStorage(MARKS_KEY, JSON.stringify(marks))
}

type SkipCheck = (item: MovieItem) => boolean

let skipPromise: Promise<SkipCheck> | null = null

export function buildSkipCheck(data: PersonalData): SkipCheck {
  const byImdb: Record<number, true> = {}
  const byTitle = new Map<string, KnownTitle[]>()
  data.skip.forEach(([imdbId, year, kind, ...titles]) => {
    if (imdbId) byImdb[imdbId] = true
    const entry: KnownTitle = { imdbId, year, series: kind === 's', titles }
    titles.map(normalizeTitle).filter(Boolean).forEach(name => {
      const list = byTitle.get(name)
      if (list) list.push(entry)
      else byTitle.set(name, [entry])
    })
  })
  return item => {
    if (data.beforeYear && item.year > 0 && item.year < data.beforeYear) return true
    if (item.imdbId && byImdb[item.imdbId]) return true
    return [item.title, ...item.title.split(' / ')].some(name => (
      (byTitle.get(normalizeTitle(name)) || []).some(entry => matchScore(item, entry) > 0)
    ))
  }
}

function loadSkipCheck(): Promise<SkipCheck> {
  if (!skipPromise) {
    skipPromise = loadLocalScript('./my-cinema.js', () => window.__KPUPPY_MY_CINEMA__)
      .then(buildSkipCheck)
      // Public builds have no personal file: nothing to skip.
      .catch(() => () => false)
  }
  return skipPromise
}

/** Which catalog pages were already drawn for the current filters. */
export interface CinemaPaging {
  total: number | null
  used: number[]
}

export function newPaging(): CinemaPaging {
  return { total: null, used: [] }
}

export function hasMorePages(paging: CinemaPaging): boolean {
  return paging.total === null || paging.used.length < Math.min(paging.total, MAX_PAGE)
}

function buildParams(filters: CinemaFilters, page: number): ItemsParams {
  const conditions: string[] = []
  const years = YEAR_RANGES[filters.years]
  if (years) {
    conditions.push(`year>=${years[0]}`)
    if (years[1] < 9999) conditions.push(`year<=${years[1]}`)
  }
  if (filters.imdbFrom) conditions.push(`imdb_rating>=${filters.imdbFrom}`)
  return {
    type: filters.type,
    sort: 'views-',
    page,
    perpage: PER_PAGE,
    ...(filters.genreId && { genre: filters.genreId }),
    ...(filters.countryId && { country: filters.countryId }),
    ...(conditions.length > 0 && { conditions })
  }
}

function fits(item: MovieItem, filters: CinemaFilters): boolean {
  const years = YEAR_RANGES[filters.years]
  if (years && (item.year < years[0] || item.year > years[1])) return false
  return !filters.imdbFrom || item.imdbRating >= filters.imdbFrom
}

/**
 * Draws random catalog pages, better known titles more often, and returns new
 * suggestions. Advances `paging`. Throws only when nothing could be loaded.
 */
export async function drawCinemaItems(
  filters: CinemaFilters,
  paging: CinemaPaging,
  known: MovieItem[],
  isCancelled: () => boolean = () => false
): Promise<MovieItem[]> {
  const isSkipped = await loadSkipCheck()
  if (paging.total === null) {
    // Only tells how many pages there are; using it would repeat the same top.
    const first = await getItems(buildParams(filters, 1))
    paging.total = first.pagination.total
  }

  const taken = new Set(known.map(item => item.id))
  const found: MovieItem[] = []
  for (let request = 0; request < MAX_REQUESTS && found.length < ENOUGH; request += 1) {
    if (isCancelled()) return []
    const free: number[] = []
    for (let page = 1; page <= Math.min(paging.total, MAX_PAGE); page += 1) {
      if (paging.used.indexOf(page) < 0) free.push(page)
    }
    if (free.length === 0) break
    const page = free[Math.floor(Math.pow(Math.random(), 1.5) * free.length)]

    let items: MovieItem[]
    try {
      items = (await getItems(buildParams(filters, page))).items
    } catch (err) {
      if (found.length === 0) throw err
      break
    }
    paging.used.push(page)
    const marks = getCinemaMarks()
    items.forEach(item => {
      if (taken.has(item.id) || marks[item.id] || !fits(item, filters) || isSkipped(item)) return
      taken.add(item.id)
      found.push(item)
    })
  }
  return found.sort((a, b) => b.imdbRating - a.imdbRating)
}
