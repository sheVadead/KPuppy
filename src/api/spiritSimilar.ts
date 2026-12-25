import { getCached, setCache, createCacheKey } from './cache'
import { MovieItem, searchItems } from './kinopub'

/**
 * "Similar in spirit": neighbours come from an offline base (public/similar-db.js,
 * built by scripts/build-similar-db.py) and are then looked up in Kinopub.
 */
interface SimilarDb {
  /** Neighbours stored per title. */
  per: number
  /** [year, index of its first row], ascending. */
  years: Array<[number, number]>
  /** One row per title: imdb \t year \t f|s \t title [\t original [\t english]] */
  rows: string
  /** `per` row indexes per title, 3 base64url characters each. */
  near: string
}

export interface SpiritTitle {
  imdbId: number
  year: number
  series: boolean
  titles: string[]
}

declare global {
  interface Window {
    __KPUPPY_SIMILAR_DB__?: SimilarDb
  }
}

const DB_URL = './similar-db.js'
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const SEARCH_CONCURRENCY = 3
const MAX_RESULTS = 10
const RESULT_TTL = 60 * 60 * 1000

let dbPromise: Promise<{ db: SimilarDb; rows: string[] }> | null = null

/** A script tag works from file:// on webOS, where fetch() of a local file does not. */
function loadDb() {
  if (!dbPromise) {
    dbPromise = new Promise<{ db: SimilarDb; rows: string[] }>((resolve, reject) => {
      const finish = () => {
        const db = window.__KPUPPY_SIMILAR_DB__
        if (db) resolve({ db, rows: db.rows.split('\n') })
        else reject(new Error('Similar base is empty'))
      }
      if (window.__KPUPPY_SIMILAR_DB__) {
        finish()
        return
      }
      const script = document.createElement('script')
      script.src = DB_URL
      script.onload = () => {
        script.remove()
        finish()
      }
      script.onerror = () => {
        script.remove()
        reject(new Error('Failed to load the similar base'))
      }
      document.head.appendChild(script)
    })
    dbPromise.catch(() => { dbPromise = null })
  }
  return dbPromise
}

function parseRow(row: string): SpiritTitle {
  const [imdb, year, kind, ...titles] = row.split('\t')
  return { imdbId: Number(imdb), year: Number(year), series: kind === 's', titles }
}

/** Case, accents (including ё/е), spaces and punctuation do not matter. */
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s!-/:-@[-`{-~\u00a0-\u00bf\u2000-\u206f\u2116]/g, '')
}

type Candidate = Pick<MovieItem, 'title' | 'type' | 'year' | 'imdbId'>

/** 0 = a different title; higher = more certain. */
export function matchScore(item: Candidate, entry: SpiritTitle): number {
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

function findNeighbours(source: Candidate, db: SimilarDb, rows: string[]): SpiritTitle[] {
  let best = -1
  let bestScore = 0
  let tied = false
  db.years.forEach(([year, start], i) => {
    if (Math.abs(year - source.year) > 1) return
    const end = i + 1 < db.years.length ? db.years[i + 1][1] : rows.length
    for (let n = start; n < end; n += 1) {
      const score = matchScore(source, parseRow(rows[n]))
      if (score > bestScore) {
        best = n
        bestScore = score
        tied = false
      } else if (score > 0 && score === bestScore) {
        tied = true
      }
    }
  })
  // Two equally good titles: showing nothing beats neighbours of a wrong film.
  if (best < 0 || tied) return []

  const result: SpiritTitle[] = []
  for (let k = 0; k < db.per; k += 1) {
    const at = (best * db.per + k) * 3
    const index = ALPHABET.indexOf(db.near[at]) * 4096
      + ALPHABET.indexOf(db.near[at + 1]) * 64
      + ALPHABET.indexOf(db.near[at + 2])
    if (rows[index]) result.push(parseRow(rows[index]))
  }
  return result
}

function pickMatch(items: MovieItem[], entry: SpiritTitle): MovieItem | null {
  let best: MovieItem | null = null
  let bestScore = 0
  items.forEach(item => {
    // The same film may also be listed as a separate 3D item; prefer the regular one.
    const score = matchScore(item, entry) - (item.type === '3D' ? 0.5 : 0)
    if (score > bestScore) {
      best = item
      bestScore = score
    }
  })
  return best
}

async function findInKinopub(entry: SpiritTitle, known: MovieItem[]): Promise<MovieItem | null> {
  const ready = pickMatch(known, entry)
  if (ready) return ready
  // Translations differ between sources, so fall back to the original title.
  for (const q of entry.titles.slice(0, 2)) {
    const { items } = await searchItems({ q, field: 'title', perpage: 20 })
    const match = pickMatch(items, entry)
    if (match) return match
  }
  return null
}

/**
 * Resolves neighbours in order, three at a time. `onProgress` gets the growing
 * list after each batch; items already in it never move.
 */
export async function loadSpiritItems(
  source: Candidate & { id: number },
  known: MovieItem[],
  onProgress: (items: MovieItem[]) => void,
  isCancelled: () => boolean
): Promise<void> {
  const cacheKey = createCacheKey('spirit', source.id)
  const cached = getCached<MovieItem[]>(cacheKey, RESULT_TTL)
  if (cached) {
    onProgress(cached)
    return
  }

  const { db, rows } = await loadDb()
  if (isCancelled()) return
  const entries = findNeighbours(source, db, rows)

  let found: MovieItem[] = []
  let complete = true
  for (let i = 0; i < entries.length && found.length < MAX_RESULTS; i += SEARCH_CONCURRENCY) {
    let failures = 0
    const batch = entries.slice(i, i + SEARCH_CONCURRENCY)
    const matches = await Promise.all(batch.map(entry => (
      findInKinopub(entry, known).catch(() => {
        failures += 1
        return null
      })
    )))
    if (isCancelled()) return
    if (failures > 0) complete = false

    const next = found.slice()
    matches.forEach(match => {
      if (!match || match.id === source.id || next.length >= MAX_RESULTS) return
      if (next.some(item => item.id === match.id)) return
      next.push(match)
    })
    if (next.length > found.length) {
      found = next
      onProgress(found)
    }
    // Kinopub is unreachable or throttling: do not keep hammering it.
    if (failures === batch.length) break
  }
  if (complete) setCache(cacheKey, found)
}
