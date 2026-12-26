import { expect, it } from 'vitest'
import { favouriteGenre, readRatings, saveRatings } from '../../src/utils/cinemaRatings'

it('isolates ratings by account and chooses only positive genres', () => {
  const row = { id: 1, title: 'One', genres: [5], score: 1 as const }
  expect(saveRatings('alice', [row])).toBe(true)
  expect(readRatings('bob')).toEqual([])
  expect(favouriteGenre(readRatings('alice'))).toBe(5)
  expect(favouriteGenre([row, { ...row, id: 2, score: -1 }])).toBeNull()
  expect(favouriteGenre([row, { ...row, id: 3, score: 2, genres: [7] }])).toBe(7)
  expect(saveRatings('alice', [])).toBe(true)
  expect(readRatings('alice')).toEqual([])
})
