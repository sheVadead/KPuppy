import { describe, it, expect } from 'vitest'
import { averageDurationSeconds, getResumeInfo } from '../../src/utils/resume'
import type { ItemDetails } from '../../src/api/kinopub'

const none = () => 0
const item = (extra: object) => ({ id: 7, title: 'T', ...extra }) as unknown as ItemDetails
const episode = (number: number, extra: object = {}) => ({ id: number, number, title: '', files: [], audios: [], watched: 0, duration: 3000, ...extra })

describe('getResumeInfo', () => {
  it('describes a started movie', () => {
    const movie = item({ videos: [{ number: 1, duration: 6000, watching: { status: 0, time: 1500 } }] })
    expect(getResumeInfo(movie, none)).toEqual({ progress: 0.25, minutesLeft: 75 })
  })

  it('takes the later local position, asked for with the keys playback uses', () => {
    const movie = item({ videos: [{ number: 1, duration: 6000, watching: { status: 0, time: 1500 } }] })
    const asked: unknown[][] = []
    const info = getResumeInfo(movie, (...args) => { asked.push(args); return 3000 })
    expect(info).toEqual({ progress: 0.5, minutesLeft: 50 })
    expect(asked).toEqual([[7, 1]])
  })

  it('picks the first unfinished episode', () => {
    const series = item({
      seasons: [
        { number: 2, episodes: [episode(1, { watching: { status: 0, time: 600 } }), episode(2)] },
        { number: 1, episodes: [episode(1, { watched: 1 })] }
      ]
    })
    expect(getResumeInfo(series, none)).toEqual({ season: 2, episode: 1, progress: 0.2, minutesLeft: 40 })
  })

  it('offers an unstarted next episode without progress', () => {
    const series = item({ seasons: [{ number: 1, episodes: [episode(1, { watched: 1 }), episode(2)] }] })
    expect(getResumeInfo(series, none)).toEqual({ season: 1, episode: 2, progress: 0, minutesLeft: 50 })
  })

  it('has nothing to resume when everything is watched or nothing is playable', () => {
    expect(getResumeInfo(item({ seasons: [{ number: 1, episodes: [episode(1, { watched: 1 })] }] }), none)).toBeUndefined()
    expect(getResumeInfo(item({}), none)).toBeUndefined()
  })

  it('survives an unknown length', () => {
    const movie = item({ videos: [{ number: 1, watching: { status: 0, time: 1500 } }] })
    expect(getResumeInfo(movie, none)).toEqual({ progress: 0, minutesLeft: null })
  })
})

describe('averageDurationSeconds', () => {
  it('accepts seconds and minutes', () => {
    expect(averageDurationSeconds({ average: 5400 })).toBe(5400)
    expect(averageDurationSeconds({ average: 90 })).toBe(5400)
    expect(averageDurationSeconds(undefined)).toBe(0)
  })
})
