import { readStorage, writeStorage } from '../storage'

const STORAGE_KEY = 'kpuppy_recent_searches'
const MAX_RECENT = 8

export interface RecentSearch {
  query: string
  field?: 'title' | 'director' | 'actor'
}

function isSame(a: RecentSearch, b: RecentSearch): boolean {
  return a.query.toLowerCase() === b.query.toLowerCase() && a.field === b.field
}

/** Queries that led somewhere, newest first. */
export function getRecentSearches(): RecentSearch[] {
  try {
    const parsed: unknown = JSON.parse(readStorage(STORAGE_KEY) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((entry): entry is RecentSearch => Boolean(entry) && typeof entry.query === 'string' && entry.query !== '')
      .slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

function save(list: RecentSearch[]): RecentSearch[] {
  try {
    writeStorage(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // Remembering a query must never stop a title from opening.
  }
  return list
}

export function addRecentSearch(entry: RecentSearch): RecentSearch[] {
  const query = entry.query.trim()
  if (query.length < 2) return getRecentSearches()
  const next: RecentSearch = entry.field ? { query, field: entry.field } : { query }
  return save([next, ...getRecentSearches().filter(old => !isSame(old, next))].slice(0, MAX_RECENT))
}

export function removeRecentSearch(entry: RecentSearch): RecentSearch[] {
  return save(getRecentSearches().filter(old => !isSame(old, entry)))
}
