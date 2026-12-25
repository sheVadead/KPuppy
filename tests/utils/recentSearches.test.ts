import { beforeEach, describe, expect, it } from 'vitest'
import { addRecentSearch, getRecentSearches, removeRecentSearch } from '../../src/utils/recentSearches'

describe('recent searches', () => {
  beforeEach(() => localStorage.clear())

  it('keeps the eight newest queries', () => {
    for (let i = 0; i < 10; i++) addRecentSearch({ query: `query ${i}` })
    expect(getRecentSearches().map(entry => entry.query)).toEqual([9, 8, 7, 6, 5, 4, 3, 2].map(i => `query ${i}`))
  })

  it('moves a repeated query to the top, telling search fields apart', () => {
    addRecentSearch({ query: 'Nolan' })
    addRecentSearch({ query: 'Dune' })
    addRecentSearch({ query: 'Nolan', field: 'director' })
    addRecentSearch({ query: ' nolan ' })
    expect(getRecentSearches()).toEqual([
      { query: 'nolan' }, { query: 'Nolan', field: 'director' }, { query: 'Dune' }
    ])
  })

  it('removes one entry and survives damaged data', () => {
    addRecentSearch({ query: 'Dune' })
    addRecentSearch({ query: 'Heat' })
    expect(removeRecentSearch({ query: 'Dune' })).toEqual([{ query: 'Heat' }])
    localStorage.setItem('kpuppy_recent_searches', '{broken')
    expect(getRecentSearches()).toEqual([])
    localStorage.setItem('kpuppy_recent_searches', '[null, 5, {"query": "Dune"}]')
    expect(getRecentSearches()).toEqual([{ query: 'Dune' }])
  })
})
