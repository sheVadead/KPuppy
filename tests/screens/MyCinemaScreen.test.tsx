import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { MyCinemaScreen, resetMyCinemaSession } from '../../src/screens/MyCinemaScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'
import * as cinema from '../../src/api/myCinema'

vi.mock('../../src/api/kinopub', () => ({
  getUser: vi.fn(), getItems: vi.fn(), getItem: vi.fn(), getGenres: vi.fn(), getCountries: vi.fn()
}))
vi.mock('../../src/api/myCinema', async importOriginal => ({
  ...(await importOriginal<typeof cinema>()),
  drawCinemaItems: vi.fn()
}))

const movie = (id: number) => ({
  id, title: `Film ${id}`, year: 2020, type: 'movie', plot: `Plot ${id}`, posters: { small: '', medium: '', big: '' },
  rating: 0, imdbRating: 7.5, kinopoiskRating: 7, ratingPercentage: 0, quality: 0, views: 0
})
const props = { onSelectItem: vi.fn(), onPlay: vi.fn(), onNavigateToMenu: vi.fn(), isActive: true }
const show = () => render(<I18nProvider><MyCinemaScreen {...props} /></I18nProvider>)
const title = () => document.querySelector('.cinema-ticket-title')?.textContent
const focused = () => document.querySelector('.ui-button.focused')?.textContent
const press = (keyCode: number) => fireEvent.keyDown(document, { keyCode })
const [LEFT, UP, RIGHT, DOWN, ENTER, BACK] = [37, 38, 39, 40, 13, 461]

describe('MyCinemaScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    resetMyCinemaSession()
    vi.mocked(kinopub.getGenres).mockResolvedValue([{ id: 7, title: 'Drama', type: 'movie' }, { id: 8, title: 'Rock', type: 'music' }])
    vi.mocked(kinopub.getCountries).mockResolvedValue([])
    vi.mocked(kinopub.getItem).mockRejectedValue(new Error('no details'))
    vi.mocked(cinema.drawCinemaItems).mockImplementation(async (_filters, paging) => {
      paging.total = 1
      paging.used = [1]
      return [movie(1), movie(2), movie(3)]
    })
  })
  afterEach(cleanup)

  it('shows a ticket and plays it', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    expect(focused()).toBe('Play')
    press(ENTER)
    expect(props.onPlay).toHaveBeenCalledWith(Number(title()!.slice(5)))
  })

  it('goes through every title before repeating one', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    const seen = [title()]
    for (let i = 0; i < 2; i += 1) {
      fireEvent.click(screen.getByText('Another ticket'))
      seen.push(title())
    }
    expect(seen.slice().sort()).toEqual(['Film 1', 'Film 2', 'Film 3'])
    fireEvent.click(screen.getByText('Another ticket'))
    expect(title()).not.toBe(seen[2])
  })

  it('marks a title as seen, removes it, and can undo', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    const marked = title()!
    const id = Number(marked.slice(5))
    fireEvent.click(screen.getByText('More'))
    fireEvent.click(screen.getByText('Seen it'))
    expect(cinema.getCinemaMarks()).toEqual({ [id]: 'seen' })
    expect(title()).not.toBe(marked)
    expect(document.querySelectorAll('.movie-card')).toHaveLength(1)
    fireEvent.click(screen.getByText('Undo'))
    expect(cinema.getCinemaMarks()).toEqual({})
    expect(title()).toBe(marked)
  })

  it('redraws when a filter changes and remembers it', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    press(UP)
    press(RIGHT)
    press(ENTER)
    await waitFor(() => expect(screen.getByText('Drama')).toBeDefined())
    expect(screen.queryByText('Rock')).toBeNull()
    press(DOWN)
    press(ENTER)
    await waitFor(() => expect(cinema.drawCinemaItems).toHaveBeenCalledTimes(2))
    expect(vi.mocked(cinema.drawCinemaItems).mock.calls[1][0].genreId).toBe(7)
    expect(cinema.getCinemaFilters().genreId).toBe(7)
  })

  it('ignores a slow answer for old filters', async () => {
    let finishOld: (items: ReturnType<typeof movie>[]) => void = () => {}
    vi.mocked(cinema.drawCinemaItems).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
    show()
    press(UP)
    press(ENTER)
    press(DOWN)
    press(ENTER)
    await waitFor(() => expect(title()).toMatch(/Film [123]$/))
    finishOld([movie(99)])
    await Promise.resolve()
    expect(screen.queryByText('Film 99')).toBeNull()
  })

  it('opens a series page instead of playing it', async () => {
    cinema.saveCinemaFilters({ ...cinema.DEFAULT_CINEMA_FILTERS, type: 'serial' })
    show()
    await waitFor(() => expect(focused()).toBe('Open'))
    press(ENTER)
    expect(props.onSelectItem).toHaveBeenCalled()
    expect(props.onPlay).not.toHaveBeenCalled()
  })

  it('keeps the ticket when the screen returns after playback', async () => {
    const first = show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    const before = title()
    first.unmount()
    show()
    expect(title()).toBe(before)
    expect(cinema.drawCinemaItems).toHaveBeenCalledTimes(1)
  })

  it('moves between ticket, grid and menu with the D-pad', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    press(DOWN)
    await waitFor(() => expect(document.querySelector('.movie-card.focused')).not.toBeNull())
    press(UP)
    await waitFor(() => expect(focused()).toBe('Play'))
    press(LEFT)
    expect(props.onNavigateToMenu).toHaveBeenCalled()
  })

  it('offers a retry after a failure', async () => {
    vi.mocked(cinema.drawCinemaItems).mockRejectedValueOnce(new Error('down'))
    show()
    await waitFor(() => expect(screen.getByText('Retry')).toBeDefined())
    press(ENTER)
    await waitFor(() => expect(title()).toMatch(/Film \d/))
  })

  it('says so when nothing fits', async () => {
    vi.mocked(cinema.drawCinemaItems).mockResolvedValue([])
    show()
    await waitFor(() => expect(screen.getByText(/Nothing left/)).toBeDefined())
  })

  it('opens the menu with Back from the ticket and the filters, and closes a dropdown first', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    press(BACK)
    expect(props.onNavigateToMenu).toHaveBeenCalledTimes(1)
    press(UP)
    press(ENTER)
    await waitFor(() => expect(document.querySelector('.cinema-filter-panel')).not.toBeNull())
    press(BACK)
    await waitFor(() => expect(document.querySelector('.cinema-filter-panel')).toBeNull())
    expect(props.onNavigateToMenu).toHaveBeenCalledTimes(1)
    press(BACK)
    expect(props.onNavigateToMenu).toHaveBeenCalledTimes(2)
  })

  it('goes from the grid to the ticket with Back', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    press(DOWN)
    await waitFor(() => expect(document.querySelector('.movie-card.focused')).not.toBeNull())
    press(BACK)
    await waitFor(() => expect(focused()).toBe('Play'))
    expect(props.onNavigateToMenu).not.toHaveBeenCalled()
  })

  it('answers keys while a ticket is being drawn', () => {
    vi.mocked(cinema.drawCinemaItems).mockImplementation(() => new Promise(() => {}))
    show()
    press(LEFT)
    press(BACK)
    expect(props.onNavigateToMenu).toHaveBeenCalledTimes(2)
  })

  it('focuses Retry after a failure', async () => {
    vi.mocked(cinema.drawCinemaItems).mockRejectedValueOnce(new Error('down'))
    show()
    await waitFor(() => expect(focused()).toBe('Retry'))
  })

  it('loosens the filters when nothing fits', async () => {
    vi.mocked(cinema.drawCinemaItems).mockResolvedValueOnce([])
    show()
    await waitFor(() => expect(focused()).toBe('Loosen filters'))
    press(ENTER)
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    expect(cinema.getCinemaFilters()).toMatchObject({ genreId: null, countryId: null, years: 0, imdbFrom: null })
    expect(focused()).toBe('Play')
  })

  it('returns to the same card after playback', async () => {
    const first = show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    press(DOWN)
    press(RIGHT)
    await waitFor(() => expect(document.querySelector('[data-category-index="1"] .movie-card.focused')).not.toBeNull())
    first.unmount()
    show()
    expect(document.querySelector('[data-category-index="1"] .movie-card.focused')).not.toBeNull()
  })

  it('opens More with the remote and returns to the ticket after marking', async () => {
    show()
    await waitFor(() => expect(title()).toMatch(/Film \d/))
    press(RIGHT)
    press(RIGHT)
    expect(focused()).toBe('More')
    press(ENTER)
    press(DOWN)
    press(ENTER)
    expect(Object.keys(cinema.getCinemaMarks())).toHaveLength(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(focused()).toBeTruthy()
  })

  it('walks back and forward without drawing again, then plays the right ticket', async () => {
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    const next = () => fireEvent.click(screen.getByText('Another ticket'))
    next()
    const second = title()!
    next()
    const third = title()
    fireEvent.click(screen.getByText('Previous ticket'))
    expect(title()).toBe(second)
    next()
    expect(title()).toBe(third)
    fireEvent.click(screen.getByText('Previous ticket'))
    fireEvent.click(screen.getByText('Play'))
    expect(props.onPlay).toHaveBeenCalledWith(Number(second.slice(5)))
    expect(cinema.drawCinemaItems).toHaveBeenCalledTimes(1)
  })

  it('confirms a conflicting mood and restores the saved genre', async () => {
    cinema.saveCinemaFilters({ ...cinema.DEFAULT_CINEMA_FILTERS, genreId: 7 })
    vi.mocked(kinopub.getGenres).mockResolvedValue([
      { id: 7, title: 'Drama', type: 'movie' }, { id: 8, title: 'Триллер', type: 'movie' }
    ])
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    fireEvent.click(screen.getByText('Mood'))
    expect(screen.queryByText(/Light-hearted/)).toBeNull()
    fireEvent.click(screen.getByText(/Suspense ·/))
    expect(cinema.drawCinemaItems).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('Apply'))
    await waitFor(() => expect(title()).toBeTruthy())
    expect(vi.mocked(cinema.drawCinemaItems).mock.calls[1][0].genreId).toBe(8)
    expect(cinema.getCinemaFilters().genreId).toBe(7)
    fireEvent.click(screen.getByText('Suspense'))
    fireEvent.click(screen.getByText('Any mood'))
    await waitFor(() => expect(vi.mocked(cinema.drawCinemaItems).mock.calls[2][0].genreId).toBe(7))
  })

  it('only shows films verified to fit and stops fetching after a match', async () => {
    vi.mocked(kinopub.getItem).mockImplementation(async id => ({
      ...movie(id), directors: [], genres: [], actors: [], countries: [], duration: { average: id === 1 ? 120 : 83, total: 0 }
    }))
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    fireEvent.click(screen.getByText('Time'))
    fireEvent.click(screen.getByText('≤ 90 min'))
    await waitFor(() => expect(title()).toBe('Film 2'))
    expect(kinopub.getItem).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/From start/)).toBeDefined()
    expect(document.querySelectorAll('.movie-card')).toHaveLength(0)
    fireEvent.click(screen.getByText('Another ticket'))
    await waitFor(() => expect(title()).toBe('Film 3'))
    expect(kinopub.getItem).toHaveBeenCalledTimes(3)
    expect(document.querySelectorAll('.movie-card')).toHaveLength(1)
  })

  it('rates locally, enables favourite genre and confirms a reset', async () => {
    vi.mocked(kinopub.getUser).mockResolvedValue({ username: 'alice' } as kinopub.User)
    vi.mocked(kinopub.getItem).mockImplementation(async id => ({
      ...movie(id), directors: [], genres: [{ id: 7, type: 'movie', title: 'Drama' }], actors: [], countries: []
    }))
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    fireEvent.click(screen.getByText('More'))
    fireEvent.click(screen.getByText('Rate film'))
    fireEvent.click(await screen.findByText('Love it'))
    expect(cinema.getCinemaMarks()).toEqual({})
    fireEvent.click(screen.getByText('Mood'))
    fireEvent.click(screen.getByText('My taste · My ratings'))
    fireEvent.click(await screen.findByText('My taste · Drama'))
    await waitFor(() => expect(title()).toBeTruthy())
    expect(vi.mocked(cinema.drawCinemaItems).mock.calls[1][0].genreId).toBe(7)
    expect(cinema.getCinemaFilters().genreId).toBeNull()
    fireEvent.click(screen.getByText('My taste'))
    fireEvent.click(screen.getByText('My taste · My ratings'))
    fireEvent.click(await screen.findByText('Clear all ratings?'))
    press(ENTER)
    expect(screen.getByText('My ratings · 1')).toBeDefined()
    fireEvent.click(screen.getByText('Clear all ratings?'))
    press(DOWN)
    press(ENTER)
    await waitFor(() => expect(vi.mocked(cinema.drawCinemaItems).mock.calls[2][0].genreId).toBeNull())
    expect(screen.getByText('Mood')).toBeDefined()
  })

  it('passes the remote and returns only a mutual choice without marking films', async () => {
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    fireEvent.click(screen.getByText('Choose together'))
    const ballot = () => document.querySelector('.cinema-ballot h3')?.textContent
    const a = ballot()
    press(ENTER)
    const b = ballot()!
    press(ENTER)
    const c = ballot()
    expect(new Set([a, b, c]).size).toBe(3)
    press(DOWN)
    press(ENTER)
    expect(screen.getByText('Pass the remote')).toBeDefined()
    expect(ballot()).toBeUndefined()
    press(ENTER)
    expect(ballot()).toBe(a)
    press(DOWN)
    press(ENTER)
    expect(ballot()).toBe(b)
    press(ENTER)
    expect(ballot()).toBe(c)
    press(ENTER)
    expect(screen.getByText('Matches · 1')).toBeDefined()
    press(ENTER)
    expect(title()).toBe(b)
    expect(focused()).toBe('Play')
    expect(cinema.getCinemaMarks()).toEqual({})
    expect(cinema.drawCinemaItems).toHaveBeenCalledTimes(1)
  })

  it('handles a one-film round, no matches, restart and safe cancellation', async () => {
    vi.mocked(cinema.drawCinemaItems).mockResolvedValue([movie(1)])
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    fireEvent.click(screen.getByText('Choose together'))
    press(ENTER)
    press(ENTER)
    press(DOWN)
    press(ENTER)
    expect(screen.getByText('No matches this time')).toBeDefined()
    press(ENTER)
    expect(screen.getByText('Viewer 1 · 1 / 1')).toBeDefined()
    press(BACK)
    press(ENTER)
    expect(screen.getByText('Viewer 1 · 1 / 1')).toBeDefined()
    press(BACK)
    press(DOWN)
    press(ENTER)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(focused()).toBe('Choose together')
  })

  it('limits ticket history to 20 and skips a marked ticket until undo', async () => {
    vi.mocked(cinema.drawCinemaItems).mockResolvedValue(Array.from({ length: 28 }, (_, i) => movie(i + 1)))
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    const history = [title()]
    for (let i = 0; i < 21; i++) {
      fireEvent.click(screen.getByText('Another ticket'))
      history.push(title())
    }
    for (let i = 0; i < 19; i++) fireEvent.click(screen.getByText('Previous ticket'))
    expect(title()).toBe(history[2])
    expect(screen.queryByText('Previous ticket')).toBeNull()
    fireEvent.click(screen.getByText('More'))
    fireEvent.click(screen.getByText('Seen it'))
    expect(title()).toBe(history[3])
    expect(screen.queryByText('Previous ticket')).toBeNull()
    fireEvent.click(screen.getByText('Undo'))
    expect(title()).toBe(history[2])
    fireEvent.click(screen.getByText('Another ticket'))
    expect(title()).toBe(history[3])
  })

  it('asks before playing when a deadline expires on an open ticket', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 11, 31, 21, 40).getTime())
    try {
      vi.mocked(kinopub.getItem).mockImplementation(async id => ({
        ...movie(id), directors: [], genres: [], actors: [], countries: [], duration: { average: 110, total: 0 }
      }))
      show()
      await waitFor(() => expect(title()).toBeTruthy())
      fireEvent.click(screen.getByText('Time'))
      fireEvent.click(screen.getByText('Finish by…'))
      fireEvent.click(screen.getByText('23:30'))
      await waitFor(() => expect(title()).toBeTruthy())
      now.mockReturnValue(new Date(2026, 11, 31, 21, 41).getTime())
      fireEvent.click(screen.getByText('Play'))
      expect(props.onPlay).not.toHaveBeenCalled()
      press(ENTER)
      expect(props.onPlay).not.toHaveBeenCalled()
      press(ENTER)
      press(DOWN)
      press(ENTER)
      expect(props.onPlay).toHaveBeenCalledTimes(1)
    } finally {
      now.mockRestore()
    }
  })

  it('keeps network errors retryable and ignores stale duration checks', async () => {
    let finish!: (item: kinopub.ItemDetails) => void
    vi.mocked(kinopub.getItem).mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    show()
    await waitFor(() => expect(title()).toBeTruthy())
    fireEvent.click(screen.getByText('Time'))
    fireEvent.click(screen.getByText('≤ 90 min'))
    fireEvent.click(await screen.findByText('Retry'))
    await waitFor(() => expect(finish).toBeDefined())
    fireEvent.click(screen.getByText('≤ 90 min'))
    fireEvent.click(screen.getByText('No time limit'))
    await waitFor(() => expect(title()).toBeTruthy())
    const current = title()
    finish({ ...movie(99), duration: { average: 83, total: 83 }, directors: [], actors: [], genres: [], countries: [] })
    await Promise.resolve()
    await Promise.resolve()
    expect(title()).toBe(current)
    expect(kinopub.getItem).toHaveBeenCalledTimes(2)
  })
})
