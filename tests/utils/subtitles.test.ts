import { describe, it, expect, vi, afterEach } from 'vitest'
import { subtitleLanguageLabel, summarizeSubtitleTracks, sortSubtitleTracks, convertSubtitleUrlToVtt } from '../../src/utils/subtitles'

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

describe('convertSubtitleUrlToVtt', () => {
  const originalCreate = URL.createObjectURL
  afterEach(() => {
    vi.unstubAllGlobals()
    URL.createObjectURL = originalCreate
  })

  function stub(body: string) {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:sub')
    URL.createObjectURL = createObjectURL as typeof URL.createObjectURL
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(new TextEncoder().encode(body))
    }))
    return createObjectURL
  }

  it('converts SRT and passes WebVTT through regardless of the URL', async () => {
    stub('1\r\n00:00:01,000 --> 00:00:02,000\r\nПривет\r\n')
    expect(await convertSubtitleUrlToVtt('https://example.com/sub?id=1')).toBe('blob:sub')
    stub('WEBVTT\n\n00:01.000 --> 00:02.000\nHi\n')
    expect(await convertSubtitleUrlToVtt('https://example.com/a.vtt')).toBe('blob:sub')
  })

  it('returns null for a response without cues', async () => {
    const createObjectURL = stub('<html>expired link</html>')
    expect(await convertSubtitleUrlToVtt('https://example.com/a.srt')).toBeNull()
    expect(createObjectURL).not.toHaveBeenCalled()
  })
})
