import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { MovieItem } from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', () => ({ getItems: vi.fn() }))

import { getItems } from '../../src/api/kinopub'
import {
  DEFAULT_CINEMA_FILTERS, buildSkipCheck, drawCinemaItems, getCinemaFilters, getCinemaMarks,
  hasMorePages, newPaging, saveCinemaFilters, setCinemaMark
} from '../../src/api/myCinema'

const movie = (id: number, extra: Partial<MovieItem> = {}): MovieItem => ({
  id, title: `Film ${id}`, year: 2020, type: 'movie', plot: '', posters: { small: '', medium: '', big: '' },
  rating: 0, imdbRating: 7.5, kinopoiskRating: 0, ratingPercentage: 0, quality: 0, views: 0, ...extra
})
/** Page p holds ids p*100 … p*100+9. */
const catalog = (total: number, make = (id: number) => movie(id)) => {
  vi.mocked(getItems).mockImplementation(async ({ page = 1 }) => ({
    items: Array.from({ length: 10 }, (_, i) => make(page * 100 + i)),
    pagination: { current: page, total, totalItems: total * 10, perpage: 10 }
  }))
}

// Assigned before the module first looks for the optional personal file.
window.__KPUPPY_MY_CINEMA__ = {
  beforeYear: 1990,
  skip: [[111, 2010, 'f', 'Начало', 'Inception'], [222, 2015, 's', 'Игра', 'Game'], [333, 0, 's', 'Без года']]
}

describe('buildSkipCheck', () => {
  const skipped = buildSkipCheck(window.__KPUPPY_MY_CINEMA__!)

  it('matches by IMDb id or by title and year', () => {
    expect(skipped(movie(1, { title: 'Other', imdbId: 111 }))).toBe(true)
    expect(skipped(movie(1, { title: 'Начало / Inception', year: 2010 }))).toBe(true)
    expect(skipped(movie(1, { title: 'Начало / The Beginning', year: 1998 }))).toBe(false)
    expect(skipped(movie(1, { title: 'Начало / Inception', year: 2010, imdbId: 999 }))).toBe(false)
  })

  it('does not mix films and series and applies the year rule', () => {
    expect(skipped(movie(1, { title: 'Игра / Game', year: 2015 }))).toBe(false)
    expect(skipped(movie(1, { title: 'Игра / Game', year: 2015, type: 'serial' }))).toBe(true)
    expect(skipped(movie(1, { year: 1989 }))).toBe(true)
    expect(skipped(movie(1, { year: 1990 }))).toBe(false)
  })
})

describe('drawCinemaItems', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(getItems).mockReset()
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('sends the filters to Kinopub', async () => {
    catalog(5)
    await drawCinemaItems({ type: 'serial', genreId: 3, countryId: 4, years: 2, imdbFrom: 8 }, newPaging(), [])
    expect(vi.mocked(getItems).mock.calls[0][0]).toMatchObject({
      type: 'serial', genre: 3, country: 4, conditions: ['year>=2015', 'year<=2023', 'imdb_rating>=8']
    })
  })

  it('draws different pages, never repeats them, and stops at the end', async () => {
    catalog(3)
    const paging = newPaging()
    const first = await drawCinemaItems(DEFAULT_CINEMA_FILTERS, paging, [])
    expect(first).toHaveLength(20)
    expect(hasMorePages(paging)).toBe(true)
    const second = await drawCinemaItems(DEFAULT_CINEMA_FILTERS, paging, first)
    expect(second).toHaveLength(10)
    expect(new Set([...first, ...second].map(item => item.id)).size).toBe(30)
    expect(hasMorePages(paging)).toBe(false)
    expect(await drawCinemaItems(DEFAULT_CINEMA_FILTERS, paging, [])).toEqual([])
  })

  it('drops marked, excluded and unsuitable titles even if Kinopub returns them', async () => {
    setCinemaMark(100, 'seen')
    setCinemaMark(101, 'hidden')
    catalog(1, id => movie(id, id === 102 ? { imdbId: 111 } : id === 103 ? { imdbRating: 5 } : id === 104 ? { year: 1980 } : {}))
    const items = await drawCinemaItems(DEFAULT_CINEMA_FILTERS, newPaging(), [])
    expect(items.map(item => item.id).sort()).toEqual([105, 106, 107, 108, 109])
  })

  it('limits requests when almost nothing fits', async () => {
    catalog(40, id => movie(id, { imdbRating: 1 }))
    expect(await drawCinemaItems(DEFAULT_CINEMA_FILTERS, newPaging(), [])).toEqual([])
    expect(getItems).toHaveBeenCalledTimes(5)
  })

  it('reports a failure only when nothing was loaded', async () => {
    vi.mocked(getItems).mockRejectedValue(new Error('down'))
    await expect(drawCinemaItems(DEFAULT_CINEMA_FILTERS, newPaging(), [])).rejects.toThrow('down')
  })
})

describe('saved choices', () => {
  beforeEach(() => { localStorage.clear() })

  it('keeps filters and marks, and survives broken storage', () => {
    saveCinemaFilters({ ...DEFAULT_CINEMA_FILTERS, imdbFrom: null, genreId: 9 })
    expect(getCinemaFilters()).toMatchObject({ imdbFrom: null, genreId: 9 })
    setCinemaMark(5, 'seen')
    expect(getCinemaMarks()).toEqual({ 5: 'seen' })
    setCinemaMark(5, null)
    expect(getCinemaMarks()).toEqual({})
    localStorage.setItem('kpuppy_my_cinema_filters', '{broken')
    expect(getCinemaFilters()).toEqual(DEFAULT_CINEMA_FILTERS)
  })
})
