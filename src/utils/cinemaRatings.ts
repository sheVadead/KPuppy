import { readStorage, writeStorage } from '../storage'

export interface FilmRating {
  id: number
  title: string
  genres: number[]
  score: -1 | 1 | 2
}

function key(username: string) {
  return 'kpuppy_cinema_ratings_v1_' + username
}

export function readRatings(username: string): FilmRating[] {
  if (!username) return []
  try {
    const rows = JSON.parse(readStorage(key(username)) || '[]')
    if (!Array.isArray(rows)) return []
    return rows.filter(row => row && Number.isInteger(row.id) && typeof row.title === 'string'
      && [-1, 1, 2].includes(row.score) && Array.isArray(row.genres) && row.genres.every(Number.isInteger))
  } catch {
    return []
  }
}

export function saveRatings(username: string, rows: FilmRating[]): boolean {
  if (!username) return false
  const value = JSON.stringify(rows)
  writeStorage(key(username), value)
  return readStorage(key(username)) === value
}

export function favouriteGenre(rows: FilmRating[]): number | null {
  const scores = new Map<number, number>()
  rows.forEach(row => row.genres.forEach(id => scores.set(id, (scores.get(id) || 0) + row.score)))
  let best = 0
  let genre = null
  scores.forEach((value, id) => {
    if (value > best) {
      best = value
      genre = id
    }
  })
  return genre
}
