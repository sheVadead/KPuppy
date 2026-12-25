import { describe, it, expect, vi, afterEach } from 'vitest'
import { subtitleLanguageLabel, summarizeSubtitleTracks, sortSubtitleTracks, subtitleTrackLabels, describeSubtitleTrack, findSubtitleTrack, fetchSubtitleCues, parseSubtitleCues, subtitleTextAt } from '../../src/utils/subtitles'

describe('subtitleLanguageLabel', () => {
  it('maps ISO codes from Kinopub to readable names', () => {
    expect(subtitleLanguageLabel('ron')).toBe('Română')
    expect(subtitleLanguageLabel('CHI')).toBe('Chinese')
    expect(subtitleLanguageLabel('spa')).toBe('Español')
    expect(subtitleLanguageLabel('FRE')).toBe('Français')
    expect(subtitleLanguageLabel('dut')).toBe('Nederlands')
    expect(subtitleLanguageLabel('tha')).toBe('Thai')
  })

  it('keeps forced tracks distinct', () => {
    expect(subtitleLanguageLabel('eng', true)).toBe('English Forced')
    expect(subtitleLanguageLabel('rus-forced')).toBe('Русский Forced')
  })
})

describe('sortSubtitleTracks', () => {
  it('puts Russian, Ukrainian and English first, then A–Z', () => {
    const sorted = sortSubtitleTracks([
      { lang: 'spa', forced: false },
      { lang: 'eng', forced: true },
      { lang: 'ron', forced: false },
      { lang: 'ukr', forced: false },
      { lang: 'rus', forced: false },
      { lang: 'deu', forced: false },
      { lang: 'rus', forced: true },
    ])
    expect(sorted.map(sub => `${sub.lang}${sub.forced ? '-forced' : ''}`)).toEqual([
      'rus',
      'rus-forced',
      'ukr',
      'eng-forced',
      'deu',
      'spa',
      'ron',
    ])
  })
})

describe('summarizeSubtitleTracks', () => {
  it('collapses duplicate languages', () => {
    expect(summarizeSubtitleTracks([
      { lang: 'rus', shift: 0, embed: false, forced: false, file: 'a', url: 'a' },
      { lang: 'RUS', shift: 0, embed: false, forced: false, file: 'b', url: 'b' },
      { lang: 'eng', shift: 0, embed: false, forced: true, file: 'c', url: 'c' },
    ])).toBe('Русский ×2 · English Forced')
  })
})

describe('remembered tracks', () => {
  const tracks = [{ lang: 'rus' }, { lang: 'rus' }, { lang: 'rus', forced: true }, { lang: 'eng' }]

  it('numbers same-language tracks', () => {
    expect(subtitleTrackLabels(tracks)).toEqual(['Русский 1', 'Русский 2', 'Русский Forced', 'English'])
  })

  it('finds a track again by language, forced flag and position', () => {
    tracks.forEach((_, index) => {
      expect(findSubtitleTrack(tracks, describeSubtitleTrack(tracks, index))).toBe(index)
    })
    const second = describeSubtitleTrack(tracks, 1)
    expect(findSubtitleTrack([{ lang: 'eng' }, { lang: 'ru' }], second)).toBe(1)
    expect(findSubtitleTrack([{ lang: 'eng' }, { lang: 'rus', forced: true }], second)).toBe(-1)
    expect(findSubtitleTrack(tracks, null)).toBe(-1)
    expect(describeSubtitleTrack(tracks, -1)).toBeNull()
  })
})

describe('subtitle cues', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stub(body: Uint8Array) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: () => Promise.resolve(body) }))
  }

  it('parses SRT with BOM, CRLF and markup', () => {
    expect(parseSubtitleCues('\uFEFF1\r\n00:00:01,500 --> 00:00:02,000\r\n<i>Привет</i>\r\n{\\an8}a &amp; b < c\r\n\r\n2\r\n01:00:00,000 --> 01:00:01,000\r\n42\r\n')).toEqual([
      { start: 1.5, end: 2, text: 'Привет\na & b < c' },
      { start: 3600, end: 3601, text: '42' }
    ])
  })

  it('parses WebVTT with short timestamps and cue settings', () => {
    expect(parseSubtitleCues('WEBVTT\n\nNOTE x\n\n00:01.000 --> 00:02.000 line:80%\nHi\n')).toEqual([
      { start: 1, end: 2, text: 'Hi' }
    ])
  })

  it('returns the active text, joining overlapping cues', () => {
    const cues = [{ start: 1, end: 5, text: 'a' }, { start: 2, end: 3, text: 'b' }]
    expect(subtitleTextAt(cues, 0.5)).toBe('')
    expect(subtitleTextAt(cues, 2.5)).toBe('a\nb')
    expect(subtitleTextAt(cues, 3)).toBe('a')
    expect(subtitleTextAt(cues, 5)).toBe('')
  })

  it('matches a plain scan at any moment, in any order', () => {
    const cues = Array.from({ length: 300 }, (_, i) => ({
      start: i * 2, end: i * 2 + 1 + (i % 7), text: `${i}`
    }))
    cues.unshift({ start: 0, end: 500, text: 'sign' })
    const scan = (time: number) => cues.filter(cue => cue.start <= time && time < cue.end).map(cue => cue.text).join('\n')
    for (let time = 620; time >= -1; time -= 0.5) expect(subtitleTextAt(cues, time)).toBe(scan(time))
  })

  it('falls back to windows-1251', async () => {
    const head = new TextEncoder().encode('1\n00:00:01,000 --> 00:00:02,000\n')
    stub(new Uint8Array([...head, 0xcf, 0xf0, 0xe8]))
    expect((await fetchSubtitleCues('https://example.com/a.srt'))?.[0].text).toBe('При')
  })

  it('returns null for a response without cues', async () => {
    stub(new TextEncoder().encode('<html>expired link</html>'))
    expect(await fetchSubtitleCues('https://example.com/a.srt')).toBeNull()
  })
})
