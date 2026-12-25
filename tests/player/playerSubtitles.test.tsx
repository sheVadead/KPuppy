import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent, act } from '@testing-library/preact'
import { h } from 'preact'
import { PlayerScreen, type PlayerProps } from '../../src/screens/PlayerScreen'
import { I18nProvider } from '../../src/i18n/context'
import { getSubtitlePreference } from '../../src/storage'

const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, YELLOW: 405 }
const PREVIEW_MS = 600

const track = (lang: string, name: string, forced = false) => ({
  lang, forced, shift: 0, embed: false, file: '', url: `https://example.com/${name}`
})
const cueFile = (text: string) => `1\n00:00:00,000 --> 00:10:00,000\n${text}\n`

const pending = new Map<string, (ok: boolean) => void>()
let slow: string[] = []
let broken: string[] = []

function stubFetch() {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const name = url.split('/').pop()!
    const answer = (ok: boolean) => ({
      ok, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(cueFile(name)))
    })
    if (slow.includes(name)) return new Promise(resolve => pending.set(name, ok => resolve(answer(ok))))
    return Promise.resolve(answer(!broken.includes(name)))
  }))
}

const requests = (name: string) => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls
  .filter(([url]) => String(url).endsWith(`/${name}`)).length

const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

async function press(...keys: number[]) {
  for (const keyCode of keys) {
    fireEvent.keyDown(document, { keyCode })
    fireEvent.keyUp(document, { keyCode })
    await wait()
  }
}

const mainText = () => document.querySelector('.player-subtitles-main')?.textContent ?? ''
const additionalText = () => document.querySelector('.player-subtitles-additional')?.textContent ?? ''
const options = () => Array.from(document.querySelectorAll('.player-panel-item'), el => el.textContent)
const focused = () => document.querySelector('.player-panel-item.focused')?.textContent
const checked = () => document.querySelector('.player-panel-item.checked')?.textContent

describe('dual subtitles', () => {
  const subtitles = [track('rus', 'ru'), track('ukr', 'uk'), track('eng', 'en')]
  const base: PlayerProps = { url: 'https://example.com/1.mp4', title: 'T', itemId: 7, subtitles, onBack: vi.fn() }
  const player = (props: Partial<PlayerProps> = {}) => (
    <I18nProvider><PlayerScreen {...base} {...props} /></I18nProvider>
  )

  beforeEach(() => {
    localStorage.clear()
    pending.clear()
    slow = []
    broken = []
    stubFetch()
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const chooseRussianAndEnglish = () => press(
    KEY.YELLOW, KEY.DOWN, KEY.RIGHT, KEY.DOWN, KEY.DOWN, KEY.OK
  )

  it('starts with subtitles off when the title has no preference', async () => {
    render(player())
    await wait(500)
    expect(fetch).not.toHaveBeenCalled()
    expect(document.querySelector('.player-subtitles')).toBeNull()
  })

  it('shows both tracks, the additional one above the main one', async () => {
    render(player())
    await chooseRussianAndEnglish()
    await wait(200)

    expect(mainText()).toBe('ru')
    expect(additionalText()).toBe('en')
    expect(document.querySelector('.player-subtitles')!.lastElementChild!.className).toContain('player-subtitles-main')
    expect(document.querySelector('.player-panel')).toBeNull()
  })

  it('gives the additional track the main place while main is off', async () => {
    render(player())
    await press(KEY.YELLOW, KEY.RIGHT, KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.OK)
    await wait(200)
    expect(mainText()).toBe('en')
    expect(additionalText()).toBe('')
  })

  it('previews on pause and restores the previous choice on Back', async () => {
    render(player())
    await press(KEY.YELLOW, KEY.DOWN)
    expect(focused()).toBe('Русский')
    expect(checked()).toBe('Off')
    await wait(PREVIEW_MS)
    await wait(200)
    expect(mainText()).toBe('ru')

    await press(KEY.BACK)
    await wait(200)
    expect(document.querySelector('.player-panel')).toBeNull()
    expect(document.querySelector('.player-subtitles')).toBeNull()
    expect(getSubtitlePreference(7)).toBeNull()
    expect(base.onBack).not.toHaveBeenCalled()
  })

  it('drops a preview that has not started when Back is pressed', async () => {
    render(player())
    await press(KEY.YELLOW, KEY.DOWN, KEY.BACK)
    await wait(PREVIEW_MS)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not offer the main track as additional', async () => {
    render(player())
    await press(KEY.YELLOW, KEY.DOWN, KEY.RIGHT)
    expect(options()).toEqual(['Off', 'Українська', 'English'])
  })

  it('swaps the tracks when the additional one becomes main', async () => {
    render(player())
    await chooseRussianAndEnglish()
    await press(KEY.YELLOW, KEY.DOWN)
    await wait(PREVIEW_MS)
    await wait(200)
    // Passing over other options must not disturb the pair.
    expect(mainText()).toBe('uk')
    expect(additionalText()).toBe('en')
    await press(KEY.DOWN, KEY.OK)
    await wait(200)
    expect(mainText()).toBe('en')
    expect(additionalText()).toBe('ru')
  })

  it('hides the tabs when there is one track', async () => {
    render(player({ subtitles: [track('eng', 'en')] }))
    await press(KEY.YELLOW)
    expect(document.querySelector('.player-panel-tabs')).toBeNull()
    await press(KEY.RIGHT, KEY.DOWN, KEY.OK)
    await wait(200)
    expect(mainText()).toBe('en')
  })

  it('numbers tracks of the same language', async () => {
    render(player({ subtitles: [track('rus', 'a'), track('rus', 'b'), track('rus', 'f', true)] }))
    await press(KEY.YELLOW)
    expect(options()).toEqual(['Off', 'Русский 1', 'Русский 2', 'Русский Forced'])
  })

  it('restores the pair in the next episode and after a remount', async () => {
    const { rerender, unmount } = render(player())
    await chooseRussianAndEnglish()
    const next = { url: 'https://example.com/2.mp4', subtitles: [track('en', 'en2'), track('ru', 'ru2')] }
    rerender(player(next))
    await wait(200)
    expect(mainText()).toBe('ru2')
    expect(additionalText()).toBe('en2')

    unmount()
    render(player())
    await wait(200)
    expect(mainText()).toBe('ru')
    expect(additionalText()).toBe('en')
  })

  it('shows nothing for a missing language but keeps the preference', async () => {
    const { rerender } = render(player())
    await chooseRussianAndEnglish()
    rerender(player({ url: 'https://example.com/2.mp4', subtitles: [track('ukr', 'uk2'), track('eng', 'en2')] }))
    await wait(200)
    expect(mainText()).toBe('en2')
    expect(getSubtitlePreference(7)?.main?.lang).toBe('rus')

    // Changing the other track must not forget it either.
    await press(KEY.YELLOW, KEY.RIGHT, KEY.UP, KEY.OK)
    expect(getSubtitlePreference(7)?.main?.lang).toBe('rus')
    expect(getSubtitlePreference(7)?.additional?.lang).toBe('ukr')

    rerender(player({ url: 'https://example.com/3.mp4' }))
    await wait(200)
    expect(mainText()).toBe('ru')
    expect(additionalText()).toBe('uk')
  })

  it('remembers "off"', async () => {
    const { unmount } = render(player())
    await press(KEY.YELLOW, KEY.DOWN, KEY.OK)
    await press(KEY.YELLOW, KEY.UP, KEY.OK)
    unmount()
    render(player())
    await wait(200)
    expect(getSubtitlePreference(7)).toEqual({ main: null, additional: null })
    expect(document.querySelector('.player-subtitles')).toBeNull()
  })

  it('remembers nothing for streams without an item', async () => {
    render(player({ itemId: 0 }))
    await press(KEY.YELLOW, KEY.DOWN, KEY.OK)
    expect(localStorage.getItem('kpuppy_subtitle_prefs')).toBeNull()
  })

  it('loads and fails each track on its own', async () => {
    broken = ['en']
    render(player())
    await chooseRussianAndEnglish()
    await wait(200)
    expect(mainText()).toBe('ru')

    await press(KEY.YELLOW, KEY.RIGHT)
    expect(focused()).toContain('Loading')
    await wait(2000)
    expect(requests('en')).toBe(2)
    expect(focused()).toContain('failed to load')
    expect(mainText()).toBe('ru')

    broken = []
    await press(KEY.OK)
    expect(document.querySelector('.player-panel')).not.toBeNull()
    await wait(200)
    expect(focused()).toBe('English')
    expect(additionalText()).toBe('en')
    expect(requests('ru')).toBe(1)
  })

  it('ignores a slow answer for a track that is no longer chosen', async () => {
    slow = ['ru']
    render(player())
    await press(KEY.YELLOW, KEY.DOWN)
    await wait(PREVIEW_MS)
    await press(KEY.DOWN, KEY.OK)
    await wait(200)
    expect(mainText()).toBe('uk')
    pending.get('ru')!(true)
    await wait(200)
    expect(mainText()).toBe('uk')
  })

  it('switches off with the pointer and stays open', async () => {
    render(player())
    await chooseRussianAndEnglish()
    fireEvent.click(document.querySelector('.player-hint-subtitles')!)
    fireEvent.click(document.querySelectorAll('.player-panel-tab')[1])
    fireEvent.click(document.querySelectorAll('.player-panel-item')[0])
    await wait(200)
    expect(document.querySelector('.player-panel')).not.toBeNull()
    expect(checked()).toBe('Off')
    expect(additionalText()).toBe('')
    expect(getSubtitlePreference(7)?.additional).toBeNull()
  })

  it('uses one polling timer for both tracks and none when off', async () => {
    const interval = vi.spyOn(window, 'setInterval')
    render(player())
    await wait(200)
    const before = interval.mock.calls.filter(call => call[1] === 100).length
    await chooseRussianAndEnglish()
    await wait(200)
    interval.mockClear()
    const cleared = vi.spyOn(window, 'clearInterval')
    await wait(1000)
    expect(before).toBe(0)
    expect(interval).not.toHaveBeenCalled()
    await press(KEY.YELLOW, KEY.UP, KEY.RIGHT, KEY.UP, KEY.UP, KEY.UP, KEY.OK)
    await wait(200)
    expect(document.querySelector('.player-subtitles')).toBeNull()
    expect(cleared).toHaveBeenCalled()
    interval.mockRestore()
    cleared.mockRestore()
  })
})
