import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/preact'
import { h } from 'preact'
import { ItemScreen } from '../../src/screens/ItemScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'
import { loadSpiritItems } from '../../src/api/spiritSimilar'
import * as storage from '../../src/storage'
import { clearItemReturns } from '../../src/utils/itemReturn'

vi.mock('../../src/api/kinopub', () => ({
  getItem: vi.fn(),
  getMediaLinks: vi.fn().mockResolvedValue({ files: [], subtitles: [] }),
  getSimilarItems: vi.fn(),
  getBookmarkFolders: vi.fn(),
  getItemFolders: vi.fn(),
  addToBookmark: vi.fn(),
  removeFromBookmark: vi.fn(),
  toggleWatchlist: vi.fn(),
  isItemInWatchlist: vi.fn(),
  toggleWatched: vi.fn(),
}))

vi.mock('../../src/api/spiritSimilar', () => ({
  loadSpiritItems: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../../src/storage', () => ({
  getLocalSettings: vi.fn(() => ({ defaultQuality: 'auto', playerType: 'native', language: 'en' })),
  getLocalPlaybackProgress: vi.fn(() => 0),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

const mockMovieDetails = {
  id: 1,
  title: 'Test Movie',
  type: 'movie',
  year: 2024,
  plot: 'A test movie plot',
  posters: { small: '', medium: 'poster.jpg', big: '', wide: 'wide.jpg' },
  rating: 8,
  imdbRating: 7.5,
  kinopoiskRating: 8.2,
  ratingPercentage: 84,
  quality: 0,
  views: 1000,
  directors: [{ id: 1, name: 'Test Director' }],
  actors: [{ id: 1, name: 'Test Actor' }],
  countries: [{ id: 1, title: 'USA' }],
  genres: [{ id: 1, title: 'Action', type: 'movie' }],
  videos: [{
    id: 101,
    number: 1,
    title: 'Main',
    files: [{ quality: '1080p', url: { hls: 'test.m3u8' } }],
    audios: [],
    subtitles: []
  }],
  duration: { average: 120, total: 120 },
}

const mockSeriesDetails = {
  ...mockMovieDetails,
  id: 2,
  title: 'Test Series',
  type: 'serial',
  seasons: [{
    number: 1,
    episodes: [{
      id: 1,
      number: 1,
      title: 'Episode 1',
      files: [{ quality: '1080p', url: { hls: 'test.m3u8' } }],
      audios: [],
      subtitles: [],
      watched: 0
    }]
  }]
}

describe('ItemScreen', () => {
  const mockProps = {
    itemId: 1,
    onBack: vi.fn(),
    onPlay: vi.fn(),
    onPlayTrailer: vi.fn(),
    onSelectSeries: vi.fn(),
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    clearItemReturns()
    vi.mocked(kinopub.toggleWatched).mockResolvedValue(undefined)
    // jsdom never loads images; the banner pre-decoder needs onload to fire.
    vi.stubGlobal('Image', class {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      decode() {
        return Promise.resolve()
      }
      set src(_value: string) {
        setTimeout(() => this.onload?.(), 0)
      }
    })
    // jsdom has no 2d context; the banner draw guards against a null context.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null)
    vi.mocked(kinopub.getItem).mockResolvedValue(mockMovieDetails)
    vi.mocked(kinopub.getMediaLinks).mockResolvedValue({ files: [], subtitles: [] })
    vi.mocked(kinopub.getSimilarItems).mockResolvedValue([])
    vi.mocked(kinopub.isItemInWatchlist).mockResolvedValue(false)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  describe('loading state', () => {
    it('shows loading spinner initially', () => {
      vi.mocked(kinopub.getItem).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<ItemScreen {...mockProps} />)

      expect(document.querySelector('.spinner')).not.toBeNull()
    })

    it('paints preview immediately without a full-screen spinner', () => {
      vi.mocked(kinopub.getItem).mockImplementation(() => new Promise(() => {}))
      const preview = {
        id: 1,
        title: 'Preview Movie',
        type: 'movie',
        year: 2024,
        plot: '',
        posters: { small: '', medium: 'preview.jpg', big: '', wide: '' },
        rating: 0,
        imdbRating: 0,
        kinopoiskRating: 0,
        ratingPercentage: 0,
        quality: 0,
        views: 0,
        genres: []
      }

      renderWithI18n(<ItemScreen {...mockProps} preview={preview} />)

      expect(document.querySelector('.loading-container .spinner')).toBeNull()
      expect(screen.getAllByText('Preview Movie').length).toBeGreaterThan(0)
      expect(document.querySelector('.item-banner-image')).toBeNull()
      expect(document.querySelector('.item-banner-loading .spinner')).not.toBeNull()
    })

    it('renders the card without waiting for supplemental media links', async () => {
      vi.mocked(kinopub.getMediaLinks).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getAllByText('Test Movie')).toHaveLength(2)
      })
      expect(document.querySelector('.loading-container .spinner')).toBeNull()
    })
  })

  describe('movie display', () => {
    it('picks 4K for Auto even when API lists 1080p first', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue({
        ...mockMovieDetails,
        videos: [{
          ...mockMovieDetails.videos[0],
          files: [
            { quality: '1080p', url: { hls: '1080.m3u8' } },
            { quality: '2160p', url: { hls: '4k.m3u8' } },
            { quality: '720p', url: { hls: '720.m3u8' } }
          ]
        }]
      })

      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.item-quality-badge')?.textContent).toBe('2160p')
      })
      fireEvent.click(screen.getByText('Play'))
      expect(mockProps.onPlay).toHaveBeenCalledWith(1, undefined, undefined, { quality: '2160p' })
    })

    it('fetches item on mount', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getItem).toHaveBeenCalledWith(1)
      })
    })

    it('renders item title', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getAllByText('Test Movie')).toHaveLength(2)
      })
    })

    it('renders item year', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('2024')).toBeDefined()
      })
    })

    it('renders item plot', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getAllByText('A test movie plot')).toHaveLength(2)
      })
    })

    it('localizes duration and item type', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('2 h')).toBeDefined()
        expect(screen.getByText('Movie')).toBeDefined()
      })
    })

    it('opens full information with Down and returns with Up', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => expect(screen.getByText('Full information')).toBeDefined())
      await waitFor(() => expect(kinopub.getMediaLinks).toHaveBeenCalled())

      fireEvent.keyDown(document, { keyCode: 40 })
      await waitFor(() => {
        expect(document.querySelector('.item-content')?.classList.contains('details-expanded')).toBe(true)
      })
      expect(document.querySelector('.item-details-page')?.getAttribute('aria-hidden')).toBe('false')

      fireEvent.keyDown(document, { keyCode: 38 })
      await waitFor(() => {
        expect(document.querySelector('.item-content')?.classList.contains('details-expanded')).toBe(false)
      })
    })

    it('opens full information with the Magic Remote wheel', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => expect(screen.getByText('Full information')).toBeDefined())
      await waitFor(() => expect(kinopub.getMediaLinks).toHaveBeenCalled())

      fireEvent.wheel(document, { deltaY: 120 })
      await waitFor(() => {
        expect(document.querySelector('.item-content')?.classList.contains('details-expanded')).toBe(true)
      })

      fireEvent.wheel(document, { deltaY: -120 })
      await waitFor(() => {
        expect(document.querySelector('.item-content')?.classList.contains('details-expanded')).toBe(false)
      })
    })

    it('shows the backdrop canvas only after the poster is preloaded', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        const backdrop = document.querySelector('.item-banner-image') as HTMLCanvasElement
        expect(backdrop).not.toBeNull()
        expect(backdrop.tagName).toBe('CANVAS')
        expect(backdrop.getAttribute('data-src')).toBe('wide.jpg')
      })
    })

    it('prefers the wide poster once the full item is loaded', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue({
        ...mockMovieDetails,
        posters: {
          small: 'small.jpg',
          medium: 'medium.jpg',
          big: 'big.jpg',
          wide: 'wide.jpg'
        }
      })

      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        const backdrop = document.querySelector('.item-banner-image') as HTMLCanvasElement
        expect(backdrop.getAttribute('data-src')).toBe('wide.jpg')
      })
    })

    it('keeps list preview posters out of the banner until wide arrives', async () => {
      let resolveItem!: (value: typeof mockMovieDetails) => void
      vi.mocked(kinopub.getItem).mockImplementation(
        () => new Promise(resolve => { resolveItem = resolve })
      )
      const preview = {
        id: 1,
        title: 'Preview Movie',
        type: 'movie',
        year: 2024,
        plot: '',
        posters: { small: '', medium: 'preview-medium.jpg', big: '', wide: '' },
        rating: 0,
        imdbRating: 0,
        kinopoiskRating: 0,
        ratingPercentage: 0,
        quality: 0,
        views: 0,
        genres: []
      }

      renderWithI18n(<ItemScreen {...mockProps} preview={preview} />)

      expect(document.querySelector('.item-banner-image')).toBeNull()
      expect(document.querySelector('.item-banner-loading .spinner')).not.toBeNull()

      resolveItem({
        ...mockMovieDetails,
        posters: {
          small: 'small.jpg',
          medium: 'medium.jpg',
          big: 'big.jpg',
          wide: 'wide.jpg'
        }
      })

      await waitFor(() => {
        expect(
          (document.querySelector('.item-banner-image') as HTMLCanvasElement).getAttribute('data-src')
        ).toBe('wide.jpg')
      })
      expect(document.querySelector('.item-banner-loading')).toBeNull()
    })

    it('does not fall back to medium when wide is missing', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue({
        ...mockMovieDetails,
        posters: {
          small: 'small.jpg',
          medium: 'medium.jpg',
          big: 'big.jpg',
          wide: ''
        }
      })

      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getAllByText('Test Movie').length).toBeGreaterThan(0)
      })
      expect(document.querySelector('.item-banner-image')).toBeNull()
    })

    it('renders play button for movies', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Play')).toBeDefined()
      })
    })

    it('renders bookmarks button', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Add to Bookmarks')).toBeDefined()
      })
    })

    it('renders genre tags', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Action')).toBeDefined()
      })
    })

    it('lets the user pick a movie version and plays that video', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue({
        ...mockMovieDetails,
        subtype: 'multi',
        videos: [
          {
            id: 88,
            number: 1,
            title: 'Director\'s Cut',
            duration: 11763,
            files: [{ quality: '1080p', url: { hls: 'a.m3u8' } }],
            audios: [],
            watching: { time: 0, status: -1 }
          },
          {
            id: 89,
            number: 2,
            title: 'Theatrical',
            duration: 9768,
            files: [{ quality: '1080p', url: { hls: 'b.m3u8' } }],
            audios: [],
            watching: { time: 0, status: -1 }
          }
        ]
      })

      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText("Director's Cut")).toBeDefined()
      })
      fireEvent.click(screen.getByText("Director's Cut"))
      fireEvent.click(screen.getByText('Theatrical'))
      fireEvent.click(screen.getByText('Play'))

      expect(mockProps.onPlay).toHaveBeenCalledWith(1, undefined, undefined, expect.objectContaining({ video: 2 }))
    })

    it('renders country, director, and cast in the main summary', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        const summaryDetails = document.querySelector('.item-summary-details')
        expect(summaryDetails?.textContent).toContain('Country:USA')
        expect(summaryDetails?.textContent).toContain('Director:Test Director')
        expect(summaryDetails?.textContent).toContain('Cast:Test Actor')
      })
    })

    it('uses a font-independent chevron for the full information indicator', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        const icon = document.querySelector('.item-scroll-hint-icon')
        expect(icon).not.toBeNull()
        expect(icon?.textContent).toBe('')
      })
    })
  })

  describe('series display', () => {
    it('renders start watching when nothing is watched', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue(mockSeriesDetails)

      renderWithI18n(<ItemScreen {...mockProps} itemId={2} />)

      await waitFor(() => {
        expect(screen.getByText(/Start watching · S1E1/)).toBeDefined()
        expect(screen.getByText(/Seasons/)).toBeDefined()
      })
    })

    it('plays continue episode from the primary button', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue({
        ...mockSeriesDetails,
        seasons: [{
          number: 2,
          episodes: [
            { id: 1, number: 1, title: 'E1', files: [], audios: [], watched: 1, watching: { status: 1 } },
            { id: 2, number: 5, title: 'E5', files: [], audios: [], watched: 0, watching: { status: 0, time: 10 } }
          ]
        }]
      })

      renderWithI18n(<ItemScreen {...mockProps} itemId={2} />)

      await waitFor(() => {
        expect(screen.getByText(/Continue · S2E5/)).toBeDefined()
      })
      fireEvent.click(screen.getByText(/Continue · S2E5/))
      expect(mockProps.onPlay).toHaveBeenCalledWith(2, 2, 5, expect.any(Object))
    })

    it('moves to the episodes when all of them are watched', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue({
        ...mockSeriesDetails,
        seasons: [{
          number: 1,
          watching: { status: 1 },
          episodes: [
            { id: 1, number: 1, title: 'E1', files: [], audios: [], watched: 1, watching: { status: 1 } }
          ]
        }]
      })

      renderWithI18n(<ItemScreen {...mockProps} itemId={2} />)

      await waitFor(() => {
        expect(screen.getByText('All watched')).toBeDefined()
      })
      fireEvent.click(screen.getByText('All watched'))
      await waitFor(() => expect(document.querySelector('.episode-card.focused')).not.toBeNull())
      expect(mockProps.onPlay).not.toHaveBeenCalled()
    })

    it('checks watchlist status for series', async () => {
      vi.mocked(kinopub.getItem).mockResolvedValue(mockSeriesDetails)

      renderWithI18n(<ItemScreen {...mockProps} itemId={2} />)

      await waitFor(() => {
        expect(kinopub.isItemInWatchlist).toHaveBeenCalledWith(2)
      })
    })
  })

  describe('similar items', () => {
    it('does not fetch similar until details are opened', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Full information')).toBeDefined()
      })
      expect(kinopub.getSimilarItems).not.toHaveBeenCalled()
    })

    it('fetches similar items when details expand', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Full information')).toBeDefined()
      })

      fireEvent.click(screen.getByText('Full information'))

      await waitFor(() => {
        expect(kinopub.getSimilarItems).toHaveBeenCalledWith(1)
      })
    })
  })

  describe('similar in spirit', () => {
    const card = (id: number) => ({ ...mockMovieDetails, id, title: `Card ${id}` })
    const focusedTitle = () => document.querySelector('.item-similar .movie-card.focused')?.textContent

    async function openDetails() {
      renderWithI18n(<ItemScreen {...mockProps} />)
      await waitFor(() => expect(screen.getByText('Full information')).toBeDefined())
      fireEvent.click(screen.getByText('Full information'))
    }

    it('loads after the Kinopub list and reuses it', async () => {
      vi.mocked(kinopub.getSimilarItems).mockResolvedValue([card(10)])
      await openDetails()
      await waitFor(() => expect(loadSpiritItems).toHaveBeenCalledTimes(1))
      const [source, known] = vi.mocked(loadSpiritItems).mock.calls[0]
      expect(source.id).toBe(1)
      expect(known.map(item => item.id)).toEqual([10])
    })

    it('still loads when the Kinopub list fails', async () => {
      vi.mocked(kinopub.getSimilarItems).mockRejectedValue(new Error('down'))
      await openDetails()
      await waitFor(() => expect(loadSpiritItems).toHaveBeenCalledTimes(1))
    })

    it('moves D-pad focus between both lists and opens a card', async () => {
      vi.mocked(kinopub.getSimilarItems).mockResolvedValue([card(10), card(11)])
      vi.mocked(loadSpiritItems).mockImplementationOnce(async (_source, _known, onProgress) => {
        onProgress([card(20), card(21), card(22)])
      })
      await openDetails()
      await waitFor(() => expect(screen.getByText('Similar in spirit')).toBeDefined())

      const press = (key: string, keyCode: number) => fireEvent.keyDown(document, { key, keyCode })
      press('ArrowDown', 40)
      await waitFor(() => expect(focusedTitle()).toContain('Card 10'))
      press('ArrowRight', 39)
      await waitFor(() => expect(focusedTitle()).toContain('Card 11'))
      press('ArrowDown', 40)
      await waitFor(() => expect(focusedTitle()).toContain('Card 21'))
      press('ArrowUp', 38)
      await waitFor(() => expect(focusedTitle()).toContain('Card 11'))
      press('ArrowDown', 40)
      await waitFor(() => expect(focusedTitle()).toContain('Card 21'))
      press('Enter', 13)
      expect(mockProps.onSelectItem).toHaveBeenCalledWith(21, expect.objectContaining({ id: 21 }))
    })
  })

  describe('error handling', () => {
    it('shows error message on API failure', async () => {
      vi.mocked(kinopub.getItem).mockRejectedValue(new Error('API Error'))

      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('API Error')).toBeDefined()
      })
    })
  })

  describe('ratings display', () => {
    it('shows KP rating when available', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        const ratingElement = document.querySelector('.item-rating-kp')
        expect(ratingElement).toBeDefined()
      })
    })

    it('shows IMDb rating when available', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        const ratingElement = document.querySelector('.item-rating-imdb')
        expect(ratingElement).toBeDefined()
      })
    })

    it('shows KinoPub rating from the same field as home cards', async () => {
      renderWithI18n(<ItemScreen {...mockProps} />)

      await waitFor(() => {
        const ratingElement = document.querySelector('.item-rating-kinopub')
        expect(ratingElement?.textContent).toContain('84%')
        expect(ratingElement?.querySelector('.item-rating-icon')).not.toBeNull()
      })
    })
  })

  const KEYS = { L: 37, U: 38, R: 39, D: 40, OK: 13, B: 461, GREEN: 404, YELLOW: 405 }
  const press = async (keys: string) => {
    for (const key of keys.split(' ') as (keyof typeof KEYS)[]) {
      await act(async () => { fireEvent.keyDown(document, { keyCode: KEYS[key] }) })
    }
  }
  const focusedText = () => Array.from(document.querySelectorAll('.focused')).map(el => el.textContent).join('|')
  const focusedAction = () => document.querySelector('.ui-button.focused')?.closest('[data-action]')?.getAttribute('data-action')
  const focusedEpisode = () => document.querySelector('.episode-card.focused .episode-title')?.textContent
  const focusedPill = () => document.querySelector('.ui-pill.focused')?.textContent
  const isMoreOpen = () => document.querySelector('.item-details-page')?.getAttribute('aria-hidden') === 'false'

  const files = (...qualities: string[]) => qualities.map(quality => ({ quality, url: { hls: `${quality}.m3u8` } }))
  const makeSeries = (seasonCount: number, episodeCount: number, watchedCount = 0) => {
    let left = watchedCount
    return {
      ...mockSeriesDetails,
      videos: undefined,
      seasons: Array.from({ length: seasonCount }, (_, s) => ({
        number: s + 1,
        episodes: Array.from({ length: episodeCount }, (_, e) => {
          const watched = left-- > 0 ? 1 : 0
          return {
            id: (s + 1) * 1000 + e,
            number: e + 1,
            title: `S${s + 1}E${e + 1}`,
            files: files('2160p', '1080p'),
            audios: [],
            subtitles: [],
            duration: 3000,
            watched,
            watching: { status: watched ? 1 : -1, time: 0 }
          }
        })
      }))
    }
  }
  const seriesPreview = {
    id: 2, title: 'Test Series', type: 'serial', year: 2024, plot: '',
    posters: { small: '', medium: '', big: '', wide: '' },
    rating: 0, imdbRating: 0, kinopoiskRating: 0, ratingPercentage: 0, quality: 0, views: 0
  }

  async function openSeries(series: ReturnType<typeof makeSeries>) {
    vi.mocked(kinopub.getItem).mockResolvedValue(series)
    const view = renderWithI18n(<ItemScreen {...mockProps} itemId={2} />)
    await waitFor(() => expect(document.querySelector('.episode-card')).not.toBeNull())
    return view
  }

  describe('actions', () => {
    const film = (extra = {}) => ({
      ...mockMovieDetails,
      videos: [{ ...mockMovieDetails.videos[0], files: files('2160p', '1080p', '720p'), duration: 7200, ...extra }]
    })
    async function openFilm(data = film()) {
      vi.mocked(kinopub.getItem).mockResolvedValue(data)
      renderWithI18n(<ItemScreen {...mockProps} />)
      await waitFor(() => expect(document.querySelector('[data-action="quality"]')).not.toBeNull())
    }

    it('chooses the quality from a list and passes it to the player', async () => {
      await openFilm()
      await press('R OK')
      expect(document.querySelector('.ui-option.checked')?.textContent).toBe('2160p')
      await press('D D D OK')
      expect(document.querySelector('.item-menu')).toBeNull()
      expect(focusedAction()).toBe('quality')
      expect(mockProps.onPlay).not.toHaveBeenCalled()
      await press('L OK')
      expect(mockProps.onPlay).toHaveBeenCalledWith(1, undefined, undefined, { quality: '720p' })
    })

    it('closes the list with Back and keeps the choice and the page', async () => {
      await openFilm()
      await press('R OK D B')
      expect(document.querySelector('.item-menu')).toBeNull()
      expect(document.querySelector('.item-quality-badge')?.textContent).toBe('2160p')
      expect(mockProps.onBack).not.toHaveBeenCalled()
      await press('B')
      expect(mockProps.onBack).toHaveBeenCalledTimes(1)
    })

    it('shows where a film resumes, also from the local snapshot', async () => {
      vi.mocked(storage.getLocalPlaybackProgress).mockReturnValue(3725)
      await openFilm(film({ watching: { status: 0, time: 60 } }))
      expect(document.querySelector('[data-action="play"]')?.textContent).toBe('Continuefrom 1:02:05')
      vi.mocked(storage.getLocalPlaybackProgress).mockReturnValue(0)
    })

    it('does nothing on Up and opens the menu on Left', async () => {
      await openFilm()
      await press('U')
      expect(document.querySelector('.item-menu')).toBeNull()
      expect(focusedAction()).toBe('play')
      await press('L')
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
    })
  })

  describe('seasons and episodes', () => {
    it('opens on the episode to continue with focus on Play', async () => {
      await openSeries(makeSeries(3, 10, 14))
      expect(focusedAction()).toBe('play')
      expect(document.querySelector('.season-tab.active')?.textContent).toContain('Season 2')
      await press('D')
      expect(focusedPill()).toContain('Season 2')
      await press('D')
      expect(focusedEpisode()).toBe('S2E5')
      await press('OK')
      expect(mockProps.onPlay).toHaveBeenCalledWith(2, 2, 5)
    })

    it('goes up and down through every level and back one level at a time', async () => {
      await openSeries(makeSeries(2, 5))
      await press('D D R D')
      expect(focusedText()).toContain('Mark as watchedEpisode 2')
      await press('D')
      expect(isMoreOpen()).toBe(true)
      await press('B')
      expect(isMoreOpen()).toBe(false)
      expect(focusedText()).toContain('Mark as watched')
      await press('U')
      expect(focusedEpisode()).toBe('S1E2')
      await press('U U')
      expect(focusedAction()).toBe('play')
      await press('D D B')
      expect(focusedAction()).toBe('play')
      expect(mockProps.onBack).not.toHaveBeenCalled()
      await press('B')
      expect(mockProps.onBack).toHaveBeenCalledTimes(1)
    })

    it('remembers the episode of each season', async () => {
      await openSeries(makeSeries(3, 5))
      await press('D D R R U R D')
      expect(focusedEpisode()).toBe('S2E1')
      await press('U L D')
      expect(focusedEpisode()).toBe('S1E3')
    })

    it('marks an episode without colour keys and with the green key', async () => {
      await openSeries(makeSeries(1, 5))
      await press('D R D OK')
      expect(kinopub.toggleWatched).toHaveBeenCalledWith({ id: 2, season: 1, video: 2 })
      expect(document.querySelector('[data-episode="2"]')?.classList.contains('watched')).toBe(true)
      await press('U GREEN')
      expect(kinopub.toggleWatched).toHaveBeenCalledTimes(2)
      expect(document.querySelector('[data-episode="2"]')?.classList.contains('watched')).toBe(false)
      expect(focusedEpisode()).toBe('S1E2')
    })

    it('takes the mark back when the server refuses', async () => {
      vi.mocked(kinopub.toggleWatched).mockRejectedValue(new Error('down'))
      await openSeries(makeSeries(1, 5))
      await press('D GREEN')
      await waitFor(() => expect(document.querySelector('.episode-card.watched')).toBeNull())
    })

    it('mounts a small window of a very long season', async () => {
      await openSeries(makeSeries(30, 150, 20 * 150 + 70))
      expect(document.querySelector('.season-tab.active')?.textContent).toContain('Season 21')
      expect(document.querySelectorAll('.episode-card').length).toBeLessThanOrEqual(12)
      await press('D D R R R')
      expect(focusedEpisode()).toBe('S21E74')
      expect(document.querySelectorAll('.episode-card').length).toBeLessThanOrEqual(12)
    })

    it('opens nothing on Up when a series has several qualities', async () => {
      await openSeries(makeSeries(2, 3))
      await press('U')
      expect(document.querySelector('.item-menu')).toBeNull()
      expect(document.querySelector('[data-action="quality"]')).toBeNull()
      expect(focusedAction()).toBe('play')
    })

    it('plays the right episode when OK came before the series loaded', async () => {
      let resolveItem!: (value: ReturnType<typeof makeSeries>) => void
      vi.mocked(kinopub.getItem).mockImplementation(() => new Promise(resolve => { resolveItem = resolve }))
      renderWithI18n(<ItemScreen {...mockProps} itemId={2} preview={seriesPreview} />)
      await press('OK')
      expect(mockProps.onPlay).not.toHaveBeenCalled()
      await act(async () => { resolveItem(makeSeries(2, 5, 6)) })
      await waitFor(() => expect(mockProps.onPlay).toHaveBeenCalledTimes(1))
      expect(mockProps.onPlay).toHaveBeenCalledWith(2, 2, 2, { quality: '2160p' })
    })

    it('returns from the player to the episode it was left on', async () => {
      const before = makeSeries(2, 5, 1)
      const view = await openSeries(before)
      await press('OK')
      expect(mockProps.onPlay).toHaveBeenCalledWith(2, 1, 2, { quality: '2160p' })
      view.unmount()
      // The player went on to the next episode by itself.
      const after = makeSeries(2, 5, 1)
      after.seasons[0].episodes[1].watching = { status: 0, time: 2990 }
      after.seasons[0].episodes[2].watching = { status: 0, time: 40 }
      await openSeries(after)
      await waitFor(() => expect(focusedEpisode()).toBe('S1E3'))
    })

    it('forgets the player when the page is left through the menu', async () => {
      const first = await openSeries(makeSeries(2, 5, 1))
      first.unmount()
      await openSeries(makeSeries(2, 5, 1))
      expect(focusedAction()).toBe('play')
    })
  })

  describe('more page', () => {
    const cast = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i + 10, name: `Actor ${i + 1}` }))
    const onSelectDirector = vi.fn()
    const onSelectActor = vi.fn()
    const onSelectGenre = vi.fn()

    async function openMore(data: Partial<typeof mockMovieDetails> = {}) {
      vi.mocked(kinopub.getItem).mockResolvedValue({ ...mockMovieDetails, ...data })
      const view = renderWithI18n(
        <ItemScreen {...mockProps} onSelectDirector={onSelectDirector} onSelectActor={onSelectActor} onSelectGenre={onSelectGenre} />
      )
      await waitFor(() => expect(screen.getByText('Play')).not.toBeNull())
      await press('D')
      return view
    }

    it('reaches directors, actors and genres with the D-pad', async () => {
      await openMore()
      expect(focusedPill()).toBe('Test Director')
      await press('OK')
      expect(onSelectDirector).toHaveBeenCalledWith('Test Director')
      await press('R OK')
      expect(onSelectActor).toHaveBeenCalledWith('Test Actor')
      await press('R OK')
      expect(onSelectGenre).toHaveBeenCalledWith(1, 'movie')
      await press('U')
      expect(isMoreOpen()).toBe(false)
    })

    it('unfolds a long cast', async () => {
      await openMore({ actors: cast(40) })
      const chips = () => document.querySelectorAll('[data-more-zone="chips"] [data-more-item]').length
      expect(chips()).toBe(14)
      await press('R R R R R R R R R R R R')
      expect(focusedPill()).toBe('More 29')
      await press('OK')
      expect(chips()).toBe(42)
      expect(focusedPill()).toBe('Actor 12')
    })

    it('opens the menu on Left and returns to the same card after another title', async () => {
      const card = (id: number) => ({ ...mockMovieDetails, id, title: `Card ${id}` })
      vi.mocked(kinopub.getSimilarItems).mockResolvedValue([card(10), card(11)])
      const view = await openMore()
      await waitFor(() => expect(document.querySelector('.item-similar')).not.toBeNull())
      await press('D L')
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
      await press('R OK')
      expect(mockProps.onSelectItem).toHaveBeenCalledWith(11, expect.objectContaining({ id: 11 }))
      view.unmount()
      renderWithI18n(<ItemScreen {...mockProps} />)
      await waitFor(() => expect(document.querySelector('.movie-card.focused')?.textContent).toContain('Card 11'))
      expect(isMoreOpen()).toBe(true)
    })
  })

  describe('loading and errors answer the remote', () => {
    it('goes back and opens the menu while loading', async () => {
      vi.mocked(kinopub.getItem).mockImplementation(() => new Promise(() => {}))
      renderWithI18n(<ItemScreen {...mockProps} />)
      await press('L B')
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
      expect(mockProps.onBack).toHaveBeenCalledTimes(1)
    })

    it('goes back, opens the menu and retries after an error', async () => {
      vi.mocked(kinopub.getItem).mockRejectedValueOnce(new Error('API Error'))
      renderWithI18n(<ItemScreen {...mockProps} />)
      await waitFor(() => expect(focusedText()).toBe('Retry'))
      await press('L B')
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
      expect(mockProps.onBack).toHaveBeenCalledTimes(1)
      await press('OK')
      await waitFor(() => expect(focusedAction()).toBe('play'))
    })

    it('offers a retry when only the preview is known', async () => {
      vi.mocked(kinopub.getItem).mockRejectedValueOnce(new Error('API Error')).mockResolvedValue(makeSeries(2, 5))
      renderWithI18n(<ItemScreen {...mockProps} itemId={2} preview={seriesPreview} />)
      await waitFor(() => expect(focusedText()).toBe('Retry'))
      expect(document.querySelector('[role="alert"]')).not.toBeNull()
      await press('OK')
      await waitFor(() => expect(document.querySelector('.episode-card')).not.toBeNull())
      expect(mockProps.onPlay).not.toHaveBeenCalled()
    })
  })

  describe('bookmark folders', () => {
    const folder = (id: number) => ({ id, title: `Folder ${id}`, count: 1, created: 0, updated: 0 })

    async function openFolders() {
      renderWithI18n(<ItemScreen {...mockProps} />)
      await waitFor(() => expect(screen.getByText('Play')).not.toBeNull())
      await press('YELLOW')
    }

    it('adds and removes, then closes with Back', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([folder(1), folder(2)])
      vi.mocked(kinopub.getItemFolders).mockResolvedValue([folder(2)])
      await openFolders()
      await waitFor(() => expect(document.querySelectorAll('.item-folder-option')).toHaveLength(2))
      await press('OK D OK')
      expect(kinopub.addToBookmark).toHaveBeenCalledWith(1, 1)
      expect(kinopub.removeFromBookmark).toHaveBeenCalledWith(1, 2)
      expect(document.querySelector('.item-folder-option.checked')?.textContent).toBe('Folder 12')
      await press('B')
      expect(document.querySelector('.ui-dialog')).toBeNull()
      expect(mockProps.onBack).not.toHaveBeenCalled()
    })

    it('explains an empty list and closes with OK', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([])
      vi.mocked(kinopub.getItemFolders).mockResolvedValue([])
      await openFolders()
      await waitFor(() => expect(document.querySelector('.item-folder-empty')).not.toBeNull())
      expect(document.querySelector('.ui-dialog .focused')?.textContent).toBe('Close')
      await press('OK')
      expect(document.querySelector('.ui-dialog')).toBeNull()
    })

    it('retries when the folders cannot be loaded', async () => {
      vi.mocked(kinopub.getItemFolders).mockResolvedValue([])
      vi.mocked(kinopub.getBookmarkFolders).mockRejectedValueOnce(new Error('down')).mockResolvedValue([folder(1)])
      await openFolders()
      await waitFor(() => expect(document.querySelector('.ui-dialog .focused')?.textContent).toBe('Retry'))
      await press('OK')
      await waitFor(() => expect(document.querySelector('.item-folder-option.focused')).not.toBeNull())
    })
  })
})
