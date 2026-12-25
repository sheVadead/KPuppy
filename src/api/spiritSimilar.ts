import { getCached, setCache, createCacheKey } from './cache'
import { MovieItem, searchItems } from './kinopub'
import { loadLocalScript } from '../utils/localScript'
import { Candidate, KnownTitle, matchScore } from '../utils/titleMatch'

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

function loadDb() {
  if (!dbPromise) {
    dbPromise = loadLocalScript(DB_URL, () => window.__KPUPPY_SIMILAR_DB__)
      .then(db => ({ db, rows: db.rows.split('\n') }))
    dbPromise.catch(() => { dbPromise = null })
  }
  return dbPromise
}

function parseRow(row: string): KnownTitle {
  const [imdb, year, kind, ...titles] = row.split('\t')
  return { imdbId: Number(imdb), year: Number(year), series: kind === 's', titles }
}

function findNeighbours(source: Candidate, db: SimilarDb, rows: string[]): KnownTitle[] {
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

  const result: KnownTitle[] = []
  for (let k = 0; k < db.per; k += 1) {
    const at = (best * db.per + k) * 3
    const index = ALPHABET.indexOf(db.near[at]) * 4096
      + ALPHABET.indexOf(db.near[at + 1]) * 64
      + ALPHABET.indexOf(db.near[at + 2])
    if (rows[index]) result.push(parseRow(rows[index]))
  }
  return result
}

function pickMatch(items: MovieItem[], entry: KnownTitle): MovieItem | null {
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

async function findInKinopub(entry: KnownTitle, known: MovieItem[]): Promise<MovieItem | null> {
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
