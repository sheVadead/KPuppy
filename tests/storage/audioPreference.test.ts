import { describe, it, expect, beforeEach } from 'vitest'
import { getAudioTrackName, saveAudioPreference, getSavedAudioPreference, findAudioIndex, matchDefaultAudio, getLocalSettings } from '../../src/storage'

describe('audio preference', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('formats audio labels like ValeraGin', () => {
    expect(getAudioTrackName({
      lang: 'rus',
      type: { title: 'Многоголосый' },
      author: { title: 'Jask' }
    })).toBe('Многоголосый, Jask (RUS)')

    expect(getAudioTrackName({
      lang: 'eng',
      type: { title: 'Оригинал' },
      author: null
    })).toBe('Оригинал (ENG)')
  })

  it('appends non-default codecs only (hide AAC like Kinopub web)', () => {
    expect(getAudioTrackName({
      lang: 'rus',
      codec: 'aac',
      type: { title: 'Дубляж' },
      author: null
    })).toBe('Дубляж (RUS)')

    expect(getAudioTrackName({
      lang: 'rus',
      codec: 'ac3',
      type: { title: 'Дубляж' },
      author: null
    })).toBe('Дубляж (RUS) AC3')
  })

  it('matches prefs saved with an AAC suffix from older builds', () => {
    const audios = [
      { id: 1, lang: 'eng', codec: 'aac', type: { title: 'Original' }, author: null },
      { id: 7, lang: 'rus', codec: 'aac', type: { title: 'Дубляж' }, author: null }
    ]
    expect(findAudioIndex(audios, { id: 999, name: 'Дубляж (RUS) AAC' })).toBe(1)
  })

  it('saves and restores audio preference by item id', () => {
    saveAudioPreference(42, {
      id: 7,
      lang: 'rus',
      type: { title: 'Дубляж' },
      author: { title: 'LostFilm' }
    })

    const saved = getSavedAudioPreference(42)
    expect(saved?.id).toBe(7)
    expect(saved?.name).toContain('LostFilm')
  })

  it('finds audio index by saved id or name', () => {
    const audios = [
      { id: 1, lang: 'eng', type: { title: 'Original' }, author: null },
      { id: 7, lang: 'rus', type: { title: 'Дубляж' }, author: { title: 'LostFilm' } }
    ]
    expect(findAudioIndex(audios, { id: 7, name: getAudioTrackName(audios[1]) })).toBe(1)
    expect(findAudioIndex(audios, { id: 999, name: getAudioTrackName(audios[1]) })).toBe(1)
    expect(findAudioIndex(audios, null)).toBe(0)
  })

  it('matches the same track name across episodes with different track ids', () => {
    saveAudioPreference(100, {
      id: 11,
      lang: 'rus',
      type: { title: 'Дубляж' },
      author: { title: 'LostFilm' }
    })
    const saved = getSavedAudioPreference(100)
    const nextEpisodeAudios = [
      { id: 50, lang: 'eng', type: { title: 'Original' }, author: null },
      { id: 99, lang: 'rus', type: { title: 'Дубляж' }, author: { title: 'LostFilm' } }
    ]
    expect(findAudioIndex(nextEpisodeAudios, saved)).toBe(1)
  })

  describe('default for all titles', () => {
    const track = (id: number, type: string, author: string | null, lang = 'rus', codec = 'aac') => ({
      id, lang, codec, type: { title: type }, author: author ? { title: author } : null
    })
    const audios = [
      track(1, 'Дубляж', null), track(2, 'Многоголосый', 'LostFilm'),
      track(3, 'Многоголосый', 'LostFilm', 'rus', 'ac3'), track(4, 'Дубляж', null, 'ukr'), track(5, 'Оригинал', null, 'kor')
    ]
    const wanted = (type: string, author: string | null, lang = 'rus', codec: string | null = null) => ({
      lang, codec, type: { title: type }, author: author ? { title: author } : null
    })

    it('finds a studio, preferring the same codec', () => {
      expect(matchDefaultAudio(audios, wanted('Многоголосый', 'lostfilm'))).toBe(1)
      expect(matchDefaultAudio(audios, wanted('Многоголосый', 'LostFilm', 'rus', 'AC3'))).toBe(2)
    })

    it('does not put another studio in its place', () => {
      expect(matchDefaultAudio(audios, wanted('Многоголосый', 'HDrezka'))).toBe(-1)
      expect(findAudioIndex(audios, null, wanted('Многоголосый', 'HDrezka'))).toBe(0)
    })

    it('keeps the language of a dub, but takes the original in any language', () => {
      expect(matchDefaultAudio(audios, wanted('Дубляж', null, 'ukr'))).toBe(3)
      expect(matchDefaultAudio(audios, wanted('Дубляж', null, 'eng'))).toBe(-1)
      expect(matchDefaultAudio(audios, wanted('Оригинал', null, 'eng'))).toBe(4)
    })

    it('comes after the choice of the title, and helps when an episode lacks that', () => {
      const lost = wanted('Многоголосый', 'LostFilm')
      expect(findAudioIndex(audios, { id: 1, name: 'Дубляж (RUS)' }, lost)).toBe(0)
      expect(findAudioIndex(audios, { id: 99, name: 'Многоголосый, Jask (RUS)' }, lost)).toBe(1)
    })
  })

  it('ignores broken subtitle styles', () => {
    localStorage.setItem('kpuppy_settings', JSON.stringify({ subtitleStyle: { size: 'giant', color: 'yellow' } }))
    expect(getLocalSettings().subtitleStyle).toEqual({ size: 'normal', color: 'yellow', background: 'normal', position: 'normal' })
  })
})
