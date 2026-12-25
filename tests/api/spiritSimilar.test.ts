import { describe, it, expect, vi, beforeEach } from 'vitest'
import { invalidateCache } from '../../src/api/cache'
import type { MovieItem } from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', () => ({ searchItems: vi.fn() }))

import { searchItems } from '../../src/api/kinopub'
import { loadSpiritItems } from '../../src/api/spiritSimilar'
import { matchScore, normalizeTitle } from '../../src/utils/titleMatch'

const movie = (id: number, title: string, year: number, extra: Partial<MovieItem> = {}): MovieItem => ({
  id, title, year, type: 'movie', plot: '', posters: { small: '', medium: '', big: '' },
  rating: 0, imdbRating: 0, kinopoiskRating: 0, ratingPercentage: 0, quality: 0, views: 0, ...extra
})
const response = (items: MovieItem[]) => ({ items, pagination: { current: 1, total: 1, totalItems: items.length, perpage: 20 } })

// 0 Мементо, 1 Начало-A, 2 Начало-B (same year), 3 Престиж -> [0, 4, 5, 3-self-like], 4 Транс, 5 Игра
const row = (...cells: (string | number)[]) => cells.join('\t')
const NEAR: Record<number, number[]> = { 3: [0, 4, 5, 1] }
const encode = (n: number) => 'AA' + 'ABCDEFGH'[n]
window.__KPUPPY_SIMILAR_DB__ = {
  per: 4,
  years: [[2000, 0], [2006, 1], [2013, 4], [2015, 5]],
  rows: [
    row(209144, 2000, 'f', 'Мементо', 'Memento'),
    row(1, 2006, 'f', 'Начало', 'First'),
    row(2, 2006, 'f', 'Начало', 'Second'),
    row(482571, 2006, 'f', 'Престиж', 'The Prestige'),
    row(1924429, 2013, 'f', 'Транс', 'Trance'),
    row(3, 2015, 's', 'Игра', 'Game')
  ].join('\n'),
  near: [0, 1, 2, 3, 4, 5].map(n => (NEAR[n] || [4, 4, 4, 4]).map(encode).join('')).join('')
}

const prestige = movie(100, 'Престиж / The Prestige', 2006)
const run = async (source: MovieItem, known: MovieItem[] = [], isCancelled = () => false) => {
  const onProgress = vi.fn()
  await loadSpiritItems(source, known, onProgress, isCancelled)
  return onProgress.mock.calls.map(([items]) => items.map((item: MovieItem) => item.id))
}

describe('normalizeTitle', () => {
  it('ignores ё, accents, case and punctuation', () => {
    expect(normalizeTitle('Твоё имя.')).toBe(normalizeTitle('ТВОЕ  ИМЯ'))
    expect(normalizeTitle('Амели — «Amélie»')).toBe('амелиamelie')
  })
})

describe('matchScore', () => {
  const entry = { imdbId: 5, year: 2010, series: false, titles: ['Игра', 'The Game'] }

  it('trusts the IMDb id over titles', () => {
    expect(matchScore(movie(1, 'Другое', 1990, { imdbId: 5 }), entry)).toBeGreaterThan(0)
    expect(matchScore(movie(1, 'Игра / The Game', 2010, { imdbId: 6 }), entry)).toBe(0)
  })

  it('needs the original title when years differ by one', () => {
    expect(matchScore(movie(1, 'Игра / Another', 2011), entry)).toBe(0)
    expect(matchScore(movie(1, 'Игра / The Game', 2011), entry)).toBeGreaterThan(0)
    expect(matchScore(movie(1, 'Игра / The Game', 2012), entry)).toBe(0)
  })

  it('does not mix films and series', () => {
    expect(matchScore(movie(1, 'Игра / The Game', 2010, { type: 'serial' }), entry)).toBe(0)
  })
})

describe('loadSpiritItems', () => {
  beforeEach(() => {
    invalidateCache()
    vi.mocked(searchItems).mockReset()
    vi.mocked(searchItems).mockResolvedValue(response([]))
  })

  it('keeps the base order, skips titles missing in Kinopub, reuses known items', async () => {
    vi.mocked(searchItems).mockImplementation(async ({ q }) => response(
      q === 'Мементо' ? [movie(7, 'Мементо / Memento', 1950), movie(8, 'Мементо / Memento', 2000)]
        : q === 'First' ? [movie(9, 'Старт / First', 2006)] : []
    ))
    const calls = await run(prestige, [movie(50, 'Транс / Trance', 2013)])
    expect(calls).toEqual([[8, 50], [8, 50, 9]])
    expect(vi.mocked(searchItems).mock.calls.some(([params]) => params.q === 'Транс')).toBe(false)
  })

  it('serves a repeated visit from cache', async () => {
    const known = [movie(50, 'Транс / Trance', 2013)]
    await run(prestige, known)
    vi.mocked(searchItems).mockClear()
    expect(await run(prestige, known)).toEqual([[50]])
    expect(searchItems).not.toHaveBeenCalled()
  })

  it('shows nothing for unknown or ambiguous titles', async () => {
    expect(await run(movie(1, 'Неизвестный', 2006))).toEqual([])
    expect(await run(movie(2, 'Начало', 2006))).toEqual([])
    expect(searchItems).not.toHaveBeenCalled()
  })

  it('stops after a batch where every search failed and does not cache it', async () => {
    vi.mocked(searchItems).mockRejectedValue(new Error('429'))
    expect(await run(prestige)).toEqual([])
    expect(searchItems).toHaveBeenCalledTimes(3)
    await run(prestige)
    expect(searchItems).toHaveBeenCalledTimes(6)
  })

  it('does nothing once cancelled', async () => {
    expect(await run(prestige, [], () => true)).toEqual([])
    expect(searchItems).not.toHaveBeenCalled()
  })
})
