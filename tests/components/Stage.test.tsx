import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, act, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { Stage, splitStageTitle, formatMinutes } from '../../src/components/Stage'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'
import type { ItemDetails, MovieItem } from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', async () => {
  const actual = await vi.importActual<typeof import('../../src/api/kinopub')>('../../src/api/kinopub')
  return { ...actual, getItem: vi.fn() }
})

class FakeImage {
  static all: FakeImage[] = []
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  naturalWidth = 1920
  naturalHeight = 1080
  src = ''
  constructor() { FakeImage.all.push(this) }
}

function movie(id: number, extra: Partial<MovieItem> = {}): MovieItem {
  return {
    id,
    title: `Фильм ${id} / Movie ${id}`,
    type: 'movie',
    year: 2024,
    plot: `Plot ${id}`,
    posters: { small: '', medium: '', big: `big-${id}.jpg`, wide: `wide-${id}.jpg` },
    rating: 0,
    imdbRating: 7.5,
    kinopoiskRating: 0,
    ratingPercentage: 91,
    quality: 2160,
    views: 0,
    ...extra
  }
}

const details = (id: number, extra: object = {}) => ({
  ...movie(id),
  directors: [{ id: 1, name: 'Director' }],
  actors: [{ id: 1, name: 'Actor' }],
  countries: [{ id: 1, title: 'France' }],
  genres: [{ id: 1, title: 'Drama', type: '' }],
  duration: { average: 5400, total: 5400 },
  ...extra
}) as ItemDetails

const ui = (item: MovieItem | null, props: object = {}) => (
  <I18nProvider><Stage item={item} isActive {...props} /></I18nProvider>
)
const text = (selector: string) => document.querySelector(selector)?.textContent
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const requested = () => FakeImage.all.map(image => image.src)
const load = (index: number) => act(async () => { FakeImage.all[index].onload?.() })

describe('Stage', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('Image', FakeImage)
    FakeImage.all = []
    localStorage.setItem('kpuppy_language', 'en')
    vi.mocked(kinopub.getItem).mockReset()
    vi.mocked(kinopub.getItem).mockImplementation(id => Promise.resolve(details(id)))
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
    localStorage.clear()
  })

  it('shows list data at once and asks for nothing yet', async () => {
    render(ui(movie(1)))
    expect(text('.stage-title')).toBe('Movie 1')
    expect(text('.stage-original')).toBe('Фильм 1')
    expect(text('.stage-facts')).toBe('4K2024·Movie')
    expect(text('.stage-ratings')).toContain('7.5')
    expect(text('.stage-ratings')).toContain('91%')
    expect(text('.stage-plot')).toBe('Plot 1')
    await wait(250)
    expect(kinopub.getItem).not.toHaveBeenCalled()
    expect(requested()).toEqual([])
  })

  it('adds the late facts and the art after focus settles', async () => {
    render(ui(movie(1)))
    await wait(350)
    expect(kinopub.getItem).toHaveBeenCalledTimes(1)
    expect(text('.stage-facts')).toBe('4K2024·Movie·1 h 30 min·France')
    expect(text('.stage-genres')).toBe('Drama')
    expect(text('.stage-info')).toContain('Director')
    expect(text('.stage-info')).toContain('Actor')
    expect(requested()).toEqual(['wide-1.jpg'])
    expect(document.querySelector('canvas')).toBeNull()
    await load(0)
    expect(document.querySelectorAll('canvas').length).toBe(1)
  })

  it('does nothing for titles passed on the way or while a key is held', async () => {
    const view = render(ui(movie(1)))
    await wait(200)
    view.rerender(ui(movie(2)))
    for (let i = 0; i < 8; i++) {
      await wait(100)
      fireEvent.keyDown(document, { keyCode: 39 })
    }
    expect(kinopub.getItem).not.toHaveBeenCalled()
    await wait(350)
    expect(vi.mocked(kinopub.getItem).mock.calls).toEqual([[2]])
  })

  it('keeps the old art until the new one is ready, then only one layer', async () => {
    const view = render(ui(movie(1)))
    await wait(350)
    await load(0)
    const first = document.querySelector('canvas')

    view.rerender(ui(movie(2)))
    await wait(350)
    expect(requested()).toEqual(['wide-1.jpg', 'wide-2.jpg'])
    expect(document.querySelector('canvas')).toBe(first)

    await load(1)
    expect(document.querySelectorAll('canvas').length).toBe(2)
    await wait(300)
    expect(document.querySelectorAll('canvas').length).toBe(1)
    expect(document.querySelector('canvas')).not.toBe(first)
  })

  it('takes the wide picture from the details when the list has none', async () => {
    const posters = { small: '', medium: '', big: 'big.jpg' }
    vi.mocked(kinopub.getItem).mockResolvedValue(details(1, { posters: { ...posters, wide: 'late.jpg' } }))
    render(ui(movie(1, { posters })))
    await wait(350)
    expect(requested()).toEqual(['late.jpg'])
  })

  it('falls back to the poster, and to no picture at all', async () => {
    render(ui(movie(1)))
    await wait(350)
    // The preload hook gives up after two retries.
    for (let i = 0; i < 3; i++) {
      await act(async () => { FakeImage.all[i].onerror?.() })
      await wait(1600)
    }
    expect(requested()[3]).toBe('big-1.jpg')
    for (let i = 3; i < 6; i++) {
      await act(async () => { FakeImage.all[i].onerror?.() })
      await wait(1600)
    }
    expect(document.querySelector('canvas')).toBeNull()
    expect(FakeImage.all.length).toBe(6)
    expect(text('.stage-title')).toBe('Movie 1')
  })

  it('still shows the art when details fail', async () => {
    vi.mocked(kinopub.getItem).mockRejectedValue(new Error('offline'))
    render(ui(movie(1)))
    await wait(350)
    expect(requested()).toEqual(['wide-1.jpg'])
  })

  it('does not load while hidden behind a title, and catches up on return', async () => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    box.style.visibility = 'hidden'
    const view = render(ui(movie(1), { isActive: false }), { container: box })
    await wait(500)
    expect(kinopub.getItem).not.toHaveBeenCalled()
    box.style.visibility = 'visible'
    view.rerender(ui(movie(1), { isActive: true }))
    await wait(350)
    expect(kinopub.getItem).toHaveBeenCalledTimes(1)
    box.remove()
  })

  it('shows episode, progress, time left and the key hint on Continue watching only', () => {
    const resume = { season: 2, episode: 4, progress: 0.4, minutesLeft: 87 }
    const view = render(ui(movie(1, { resume }), { continueHint: 'OK — resume' }))
    expect(text('.stage-resume')).toBe('S2E41 h 27 min left')
    expect(document.querySelector<HTMLElement>('.stage-progress-fill')?.style.width).toBe('40%')
    expect(text('.stage-hint')).toBe('OK — resume')

    view.rerender(ui(movie(1), { continueHint: 'OK — resume' }))
    expect(document.querySelector('.stage-resume')).not.toBeNull()

    view.rerender(ui(movie(1, { resume })))
    expect(document.querySelector('.stage-resume')).toBeNull()
    expect(document.querySelector('.stage-hint')).toBeNull()
  })

  it('opens the title on click', () => {
    const onOpen = vi.fn()
    render(ui(movie(1), { onOpen }))
    fireEvent.click(document.querySelector('.stage')!)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

describe('stage text helpers', () => {
  it('splits the title by interface language', () => {
    expect(splitStageTitle('Дюна / Dune', 'ru')).toEqual({ main: 'Дюна', second: 'Dune' })
    expect(splitStageTitle('Дюна / Dune', 'en')).toEqual({ main: 'Dune', second: 'Дюна' })
    expect(splitStageTitle('Dune', 'ru')).toEqual({ main: 'Dune', second: '' })
    expect(splitStageTitle('Dune / Dune', 'ru')).toEqual({ main: 'Dune', second: '' })
  })

  it('formats minutes', () => {
    const t = { hourShort: 'h', minuteShort: 'min' }
    expect(formatMinutes(45, t)).toBe('45 min')
    expect(formatMinutes(120, t)).toBe('2 h')
    expect(formatMinutes(125, t)).toBe('2 h 5 min')
  })
})
