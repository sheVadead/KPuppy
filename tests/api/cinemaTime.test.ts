import { describe, it, expect, vi } from 'vitest'
import type { ItemDetails, MovieItem } from '../../src/api/kinopub'
import { checkTimes, fitsTime, clock, durationMinutes, deadlines } from '../../src/utils/cinemaTime'

describe('cinema time', () => {
  const now = new Date(2026, 11, 31, 21, 40).getTime()
  const until = new Date(2026, 11, 31, 23, 30).getTime()
  const queue = [1, 2, 3, 4].map(id => ({ id } as MovieItem))
  it('handles the deadline boundary and midnight', () => {
    expect(fitsTime(110, { until }, now)).toBe(true)
    expect(fitsTime(111, { until }, now)).toBe(false)
    expect(fitsTime(0, { until }, now)).toBe(false)
    expect(clock(deadlines(now)[9], now, 'tomorrow')).toBe('tomorrow 00:00')
  })
  it('prefers the resumed version and rounds up partial minutes', () => {
    expect(durationMinutes({ videos: [{ duration: 7200 }, { duration: 5401, watching: { time: 12 } }] } as ItemDetails)).toBe(91)
    expect(durationMinutes({ duration: { average: 95 } } as ItemDetails)).toBe(95)
  })
  it('caps work, skips unknown lengths, stops at a match and ignores stale requests', async () => {
    const load = vi.fn(async () => ({} as ItemDetails))
    const result = await checkTimes(queue, { minutes: 90 }, load, () => false)
    expect(result.remaining).toEqual([queue[3]])
    expect(load).toHaveBeenCalledTimes(3)
    load.mockResolvedValue({ duration: { average: 83 } } as ItemDetails)
    expect((await checkTimes(queue, { minutes: 90 }, load, () => false)).item?.id).toBe(1)
    await checkTimes(queue, { minutes: 90 }, load, () => true)
    expect(load).toHaveBeenCalledTimes(4)
  })
})
