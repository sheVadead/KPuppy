import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { getSubtitlePreference, saveSubtitlePreference, saveLocalPlaybackProgress, getLocalPlaybackProgress } from '../../src/storage'

const rus = { lang: 'rus', forced: false, position: 0 }

describe('subtitle preference', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('changes one track without touching the other', () => {
    expect(getSubtitlePreference(1)).toBeNull()
    saveSubtitlePreference(1, { main: rus })
    saveSubtitlePreference(1, { additional: { ...rus, lang: 'eng' } })
    saveSubtitlePreference(1, { main: null })
    expect(getSubtitlePreference(1)).toEqual({ main: null, additional: { lang: 'eng', forced: false, position: 0 } })
  })

  it('keeps the 200 most recent titles', () => {
    vi.useFakeTimers()
    for (let id = 1; id <= 205; id++) {
      vi.setSystemTime(id * 1000)
      saveSubtitlePreference(id, { main: rus })
    }
    expect(getSubtitlePreference(5)).toBeNull()
    expect(getSubtitlePreference(6)).not.toBeNull()
    expect(getSubtitlePreference(205)).not.toBeNull()
  })

  it('survives damaged data and a storage that throws', () => {
    localStorage.setItem('kpuppy_subtitle_prefs', '{"1":null,"2":{"main":5}}')
    expect(getSubtitlePreference(1)).toBeNull()
    expect(getSubtitlePreference(2)).toEqual({ main: null, additional: null })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
    expect(() => saveSubtitlePreference(1, { main: rus })).not.toThrow()
    expect(getSubtitlePreference(1)).toBeNull()
  })
})

it('keeps the 40 most recent playback positions', () => {
  localStorage.clear()
  vi.useFakeTimers()
  for (let id = 1; id <= 42; id++) {
    vi.setSystemTime(id * 1000)
    saveLocalPlaybackProgress(id, 60)
  }
  vi.useRealTimers()
  expect(getLocalPlaybackProgress(2)).toBe(0)
  expect(getLocalPlaybackProgress(3)).toBe(60)
})
