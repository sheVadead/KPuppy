import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent, act } from '@testing-library/preact'
import { h } from 'preact'
import { PlayerScreen, type PlayerProps } from '../../src/screens/PlayerScreen'
import { I18nProvider } from '../../src/i18n/context'
import { getSavedAudioPreference } from '../../src/storage'
import { formatTime } from '../../src/player/formatTime'
import { seekStep } from '../../src/player/useKeySeek'

const KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, STOP: 413, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406
}
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const down = (keyCode: number, repeat = false) => fireEvent.keyDown(document, { keyCode, repeat })
const up = (keyCode: number) => fireEvent.keyUp(document, { keyCode })
const press = (...keys: number[]) => keys.forEach(key => { down(key); up(key) })
const $ = (selector: string) => document.querySelector(selector)
const focusedButton = () => $('.player-screen button.focused')

const audios = ['Dub', 'Original'].map((title, index) => ({
  id: index + 1, index, codec: 'aac', channels: 2, lang: 'eng', type: { id: index, title, short_title: title }, author: null
}))
const files = [
  { quality: '1080p', url: { hls: 'https://example.com/master-v1a1.m3u8?q=1080' } },
  { quality: '720p', url: { hls: 'https://example.com/master-v1a1.m3u8?q=720' } }
]
const props: PlayerProps = {
  url: files[0].url.hls,
  title: 'T',
  itemId: 5,
  files,
  audios,
  initialQuality: '1080p',
  subtitles: [{ lang: 'eng', forced: false, shift: 0, embed: false, file: '', url: 'https://example.com/en' }],
  season: 1,
  episode: 2,
  seasonsSummary: [{ number: 1, episodes: [1, 2, 3].map(number => ({ number, title: `E${number}` })) }],
  previousEpisode: { season: 1, episode: 1 },
  nextEpisode: { season: 1, episode: 3 },
  onBack: vi.fn(),
  onPlayPreviousEpisode: vi.fn(),
  onPlayNextEpisode: vi.fn(),
  onPlayEpisode: vi.fn()
}

function setup(change: Partial<PlayerProps> = {}, duration = 7200) {
  render(<I18nProvider><PlayerScreen {...props} {...change} /></I18nProvider>)
  const video = document.querySelector('video')!
  let time = 100
  const seeks: number[] = []
  let paused = true
  Object.defineProperty(video, 'duration', { configurable: true, get: () => duration })
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => time,
    set: (value: number) => { time = value; seeks.push(value) }
  })
  Object.defineProperty(video, 'paused', { configurable: true, get: () => paused })
  const play = () => { paused = false; fireEvent.play(video); fireEvent.playing(video) }
  const moveTo = (value: number) => { time = value; fireEvent.timeUpdate(video) }
  fireEvent.durationChange(video)
  fireEvent.timeUpdate(video)
  return { video, seeks, play, moveTo }
}

describe('player controls', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reaches every option in one row and shows its value', () => {
    setup()
    const row = Array.from(document.querySelectorAll('.player-control'))
    expect(row.map(el => el.querySelector('.player-hint-value')?.textContent)).toEqual(
      [undefined, undefined, undefined, '1080p', 'Dub', 'Off', 'S1E2']
    )
    press(KEY.DOWN)
    expect(focusedButton()).toBe(row[1])
    for (const button of row.slice(2)) {
      press(KEY.RIGHT)
      expect(focusedButton()).toBe(button)
    }
    press(KEY.RIGHT)
    expect(focusedButton()).toBe(row[6])

    press(KEY.OK)
    expect($('.player-panel-episodes')).not.toBeNull()
    press(KEY.BACK)
    expect($('.player-panel')).toBeNull()
    expect(focusedButton()).toBe(document.querySelector('.player-hint-episodes'))
  })

  it.each([
    [KEY.RED, 'Video Quality'], [KEY.GREEN, 'Audio'], [KEY.YELLOW, 'Subtitles'], [KEY.BLUE, 'Episodes']
  ])('colour key %i opens and closes its panel', (key, title) => {
    setup()
    press(key)
    expect($('.player-panel-title')?.textContent).toBe(title)
    press(key)
    expect($('.player-panel')).toBeNull()
  })

  it('goes back from panel to row, then hides the controls, then exits', () => {
    setup()
    press(KEY.DOWN, KEY.RIGHT, KEY.RIGHT, KEY.OK)
    expect($('.player-panel')).not.toBeNull()
    press(KEY.BACK)
    expect($('.player-panel')).toBeNull()
    expect($('.player-overlay')).not.toBeNull()
    press(KEY.BACK)
    expect($('.player-overlay')).toBeNull()
    expect(props.onBack).not.toHaveBeenCalled()
    press(KEY.BACK)
    expect(props.onBack).toHaveBeenCalledTimes(1)
  })

  it('exits on Stop from anywhere', () => {
    setup()
    press(KEY.GREEN, KEY.STOP)
    expect(props.onBack).toHaveBeenCalledTimes(1)
  })

  it('ignores the repeats of a held OK', () => {
    const { video } = setup()
    down(KEY.OK, true)
    down(KEY.OK, true)
    expect(video.play).not.toHaveBeenCalled()
  })

  describe('auto-hide', () => {
    it('hides after five idle seconds and starts again on a key', async () => {
      setup().play()
      await wait(4000)
      press(KEY.UP)
      await wait(4000)
      expect($('.player-overlay')).not.toBeNull()
      await wait(1100)
      expect($('.player-overlay')).toBeNull()
      press(KEY.DOWN)
      expect(focusedButton()?.className).toContain('player-state-button')
    })

    it('stays while paused in the row and while a panel is open', async () => {
      const { play } = setup()
      press(KEY.DOWN)
      await wait(6000)
      expect($('.player-overlay')).not.toBeNull()
      play()
      press(KEY.GREEN)
      await wait(6000)
      expect($('.player-panel')).not.toBeNull()
      press(KEY.BACK)
      await wait(5100)
      expect($('.player-overlay')).toBeNull()
    })
  })

  describe('seeking', () => {
    it('seeks once, after a pause, for several quick presses', async () => {
      const { seeks } = setup()
      press(KEY.RIGHT, KEY.RIGHT, KEY.RIGHT, KEY.LEFT)
      expect(seeks).toEqual([])
      expect($('.player-progress-preview')?.textContent).toBe('2:00')
      await wait(350)
      expect(seeks).toEqual([120])
      expect($('.player-progress-preview')).toBeNull()
    })

    it('speeds up while held and seeks on release', () => {
      const { seeks } = setup()
      for (let i = 0; i < 15; i++) down(KEY.RIGHT, i > 0)
      expect(seeks).toEqual([])
      up(KEY.RIGHT)
      expect(seeks).toEqual([100 + 4 * 10 + 8 * 30 + 3 * 60])
    })

    it('seeks without a keyup event too', async () => {
      const { seeks } = setup()
      down(KEY.LEFT)
      await wait(900)
      expect(seeks).toEqual([90])
    })

    it('does not run past the end', () => {
      const { seeks } = setup({}, 110)
      for (let i = 0; i < 9; i++) down(KEY.RIGHT, i > 0)
      up(KEY.RIGHT)
      expect(seeks).toEqual([107])
    })

    it('uses small steps in short videos', () => {
      expect(seekStep(20, 7200)).toBe(60)
      expect(seekStep(20, 1500)).toBe(25)
      expect(seekStep(20, 60)).toBe(10)
    })

    it('still works after the pointer rested on a button', async () => {
      const { seeks } = setup()
      fireEvent.mouseMove(document, { screenX: 1, screenY: 1 })
      fireEvent.mouseMove(document, { screenX: 2, screenY: 2 })
      fireEvent.mouseEnter($('.player-state-button')!)
      expect(focusedButton()).toBe($('.player-state-button'))
      press(KEY.RIGHT)
      await wait(350)
      expect(seeks).toEqual([110])
      // A resting cursor must not take the focus back.
      fireEvent.mouseEnter($('.player-state-button')!)
      expect(focusedButton()).toBeNull()
    })
  })

  describe('audio panel', () => {
    it('previews, restores on Back and remembers only on OK', async () => {
      const { video } = setup()
      press(KEY.GREEN, KEY.DOWN)
      expect($('.player-panel-item.focused')?.textContent).toContain('Original')
      expect($('.player-panel-item.checked')?.textContent).toContain('Dub')
      await wait(600)
      expect(video.src).toContain('master-v1a2')
      press(KEY.BACK)
      expect(video.src).toContain('master-v1a1')
      expect(getSavedAudioPreference(5)).toBeNull()

      press(KEY.GREEN, KEY.DOWN, KEY.OK)
      expect(video.src).toContain('master-v1a2')
      expect(getSavedAudioPreference(5)?.id).toBe(2)
      expect($('.player-panel')).toBeNull()
    })

    it('keeps the position when the stream is swapped again before it loaded', async () => {
      const { video, seeks, moveTo } = setup()
      press(KEY.GREEN, KEY.DOWN)
      await wait(600)
      moveTo(0)
      press(KEY.BACK)
      fireEvent.loadedMetadata(video)
      expect(seeks).toEqual([100])
    })
  })

  describe('next episode offer', () => {
    it('appears in the last seconds without taking focus or keys', async () => {
      const { moveTo, seeks } = setup()
      moveTo(7100)
      expect($('.player-next-offer')).toBeNull()
      moveTo(7175)
      expect($('.player-next-offer')).not.toBeNull()
      expect($('.player-next-offer.focused')).toBeNull()
      press(KEY.LEFT)
      await wait(350)
      expect(seeks).toEqual([7165])
      moveTo(7176)
      press(KEY.OK)
      expect(props.onPlayNextEpisode).not.toHaveBeenCalled()

      press(KEY.UP)
      expect($('.player-next-offer.focused')).not.toBeNull()
      press(KEY.OK)
      expect(props.onPlayNextEpisode).toHaveBeenCalledTimes(1)
    })

    it('is not shown without a next episode', () => {
      const { moveTo } = setup({ nextEpisode: undefined, onPlayNextEpisode: undefined })
      moveTo(7190)
      expect($('.player-next-offer')).toBeNull()
    })
  })

  describe('credits', () => {
    // Dialogue until 2400 s of 2520, then a song and a signature.
    const stamp = (s: number) => new Date(s * 1000).toISOString().slice(11, 23)
    const cue = (from: number, to: number, text: string) => `${stamp(from)} --> ${stamp(to)}\n${text}\n`
    const file = [
      ...Array.from({ length: 40 }, (_, i) => cue(i * 60 + 55, i * 60 + 60, `Line ${i}`)),
      cue(2410, 2420, '♪ La la ♪'),
      cue(2500, 2510, 'Subtitles by someone')
    ].join('\n')

    const start = async (change: Partial<PlayerProps> = {}) => {
      vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
        ok: true, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(file))
      })))
      const player = setup(change, 2520)
      player.play()
      expect(fetch).not.toHaveBeenCalled()
      player.moveTo(2000)
      await wait()
      expect(fetch).toHaveBeenCalledTimes(1)
      return player
    }

    it('counts down after the last line, then plays the next episode and saves this one as watched', async () => {
      const onTimeUpdate = vi.fn()
      const { video, moveTo } = await start({ onTimeUpdate })
      moveTo(2404)
      expect($('.player-next-offer')).toBeNull()
      moveTo(2405)
      await wait()
      expect($('.player-next-countdown')?.textContent).toBe('15')
      moveTo(2419)
      await wait()
      expect($('.player-next-countdown')?.textContent).toBe('1')
      expect(props.onPlayNextEpisode).not.toHaveBeenCalled()
      moveTo(2420)
      await wait()
      fireEvent.pause(video)
      moveTo(2421)
      await wait()
      expect(props.onPlayNextEpisode).toHaveBeenCalledTimes(1)
      expect(onTimeUpdate).toHaveBeenLastCalledWith(2520)
    })

    it('Back cancels the countdown without leaving the player', async () => {
      const { video, moveTo } = await start()
      moveTo(2405)
      await wait()
      press(KEY.BACK)
      expect(props.onBack).not.toHaveBeenCalled()
      expect($('.player-next-offer')).toBeNull()
      moveTo(2450)
      await wait()
      expect(props.onPlayNextEpisode).not.toHaveBeenCalled()
      fireEvent.ended(video)
      expect(props.onPlayNextEpisode).toHaveBeenCalledTimes(1)
    })

    it('starts the countdown over after a seek', async () => {
      const { moveTo } = await start()
      moveTo(2405)
      await wait()
      press(KEY.RIGHT, KEY.RIGHT)
      await wait(350)
      expect($('.player-next-countdown')?.textContent).toBe('15')
      expect(props.onPlayNextEpisode).not.toHaveBeenCalled()
    })

    it('does nothing in the last episode', async () => {
      vi.stubGlobal('fetch', vi.fn())
      const { moveTo } = setup({ nextEpisode: undefined, onPlayNextEpisode: undefined }, 2520)
      moveTo(2450)
      await wait()
      expect(fetch).not.toHaveBeenCalled()
      expect($('.player-next-offer')).toBeNull()
    })
  })

  it('shows buffering while waiting for data', () => {
    const { video, play } = setup()
    play()
    expect($('.player-buffering')).toBeNull()
    fireEvent.waiting(video)
    expect($('.player-buffering')).not.toBeNull()
    fireEvent.playing(video)
    expect($('.player-buffering')).toBeNull()
  })

  describe('playback error', () => {
    const fail = (video: HTMLVideoElement, code: number) => {
      Object.defineProperty(video, 'error', { configurable: true, value: { code, message: 'boom' } })
      fireEvent.error(video)
    }

    it('explains the problem and retries from the same place', () => {
      const { video, seeks } = setup()
      fail(video, 2)
      expect($('.player-error-message')?.textContent).toContain('No connection')
      expect($('.player-error-details')?.textContent).toContain('MEDIA_ERR_NETWORK')
      expect(focusedButton()?.textContent).toBe('Retry')

      press(KEY.OK)
      expect($('.player-error')).toBeNull()
      expect(video.play).toHaveBeenCalled()
      fireEvent.loadedMetadata(video)
      expect(seeks).toEqual([100])
    })

    it('starts at the saved position when the very first load failed', () => {
      const { video, seeks, moveTo } = setup({ startTime: 900 })
      moveTo(0)
      fail(video, 4)
      press(KEY.OK)
      fireEvent.loadedMetadata(video)
      expect(seeks).toEqual([900])
    })

    it('offers another quality and a way out', () => {
      const { video } = setup()
      fail(video, 3)
      press(KEY.RIGHT, KEY.OK)
      expect($('.player-panel-title')?.textContent).toBe('Video Quality')
      press(KEY.DOWN, KEY.OK)
      expect(video.src).toContain('q=720')
      expect($('.player-error')).toBeNull()

      fail(video, 3)
      press(KEY.RIGHT, KEY.RIGHT, KEY.OK)
      expect(props.onBack).toHaveBeenCalledTimes(1)
    })

    it('exits on Back', () => {
      const { video } = setup()
      fail(video, 3)
      press(KEY.BACK)
      expect(props.onBack).toHaveBeenCalledTimes(1)
    })
  })

  it('saves nothing until playback has reached the resume position', async () => {
    const onTimeUpdate = vi.fn()
    const { video, seeks, play, moveTo } = setup({ startTime: 1200, onTimeUpdate })
    fireEvent.loadedMetadata(video)
    expect(seeks).toEqual([1200])

    // The stream ignored the seek and plays from the beginning.
    play()
    moveTo(0)
    expect(seeks.slice(-1)).toEqual([1200])
    moveTo(30)
    await wait(20_000)
    expect(onTimeUpdate).not.toHaveBeenCalled()

    moveTo(1201)
    moveTo(1212)
    expect(onTimeUpdate).toHaveBeenLastCalledWith(1212)
  })

  it('offers the next episode again on OK instead of replaying the finished one', () => {
    const onPlayNextEpisode = vi.fn()
    const onTimeUpdate = vi.fn()
    const { video } = setup({ onPlayNextEpisode, onTimeUpdate })
    fireEvent.ended(video)
    expect(onPlayNextEpisode).toHaveBeenCalledTimes(1)
    Object.defineProperty(video, 'ended', { configurable: true, value: true })
    vi.mocked(HTMLMediaElement.prototype.play).mockClear()

    press(KEY.OK)
    expect(onPlayNextEpisode).toHaveBeenCalledTimes(2)
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
  })
})

describe('formatTime', () => {
  it('pads minutes and seconds', () => {
    expect(formatTime(5)).toBe('0:05')
    expect(formatTime(3725)).toBe('1:02:05')
    expect(formatTime(NaN)).toBe('0:00')
  })
})
