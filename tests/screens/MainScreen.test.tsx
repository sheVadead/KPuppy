import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, act, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { MainScreen } from '../../src/screens/MainScreen'
import { I18nProvider } from '../../src/i18n/context'
import { KEY_CODES } from '../../src/hooks/useKeyboardNavigation'
import * as kinopub from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', async () => {
  const actual = await vi.importActual<typeof import('../../src/api/kinopub')>('../../src/api/kinopub')
  return {
    ...actual,
    getItems: vi.fn(),
    getWatching: vi.fn(),
    getFreshItems: vi.fn(),
    getItem: vi.fn(() => Promise.reject(new Error('no details in this test'))),
  }
})

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

const mockMovie = {
  id: 1,
  title: 'Test Movie',
  type: 'movie',
  year: 2024,
  plot: 'Test plot',
  posters: { small: '', medium: '', big: '' },
  rating: 8,
  imdbRating: 7.5,
  kinopoiskRating: 8.2,
  ratingPercentage: 0,
  quality: 0,
  views: 1000
}

const emptyPage = {
  items: [] as typeof mockMovie[],
  pagination: { current: 1, total: 1, totalItems: 0, perpage: 10 }
}

describe('MainScreen', () => {
  const mockProps = {
    onBack: vi.fn(),
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(kinopub.getWatching).mockResolvedValue([])
    vi.mocked(kinopub.getItems).mockResolvedValue(emptyPage)
    vi.mocked(kinopub.getFreshItems).mockResolvedValue(emptyPage)
  })

  afterEach(() => {
    cleanup()
  })

  describe('loading state', () => {
    it('shows loading spinner initially', async () => {
      vi.mocked(kinopub.getWatching).mockImplementation(() => new Promise(() => {}))
      vi.mocked(kinopub.getItems).mockImplementation(() => new Promise(() => {}))
      vi.mocked(kinopub.getFreshItems).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<MainScreen {...mockProps} />)

      expect(document.querySelector('.spinner')).not.toBeNull()
      expect(screen.getByText('Loading content...')).toBeDefined()
    })
  })

  describe('content display', () => {
    it('renders rows container after loading', async () => {
      vi.mocked(kinopub.getWatching).mockResolvedValue([mockMovie])
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [mockMovie],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 10 }
      })
      vi.mocked(kinopub.getFreshItems).mockResolvedValue({
        items: [mockMovie],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 10 }
      })

      renderWithI18n(<MainScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.rows-container')).toBeDefined()
      })
    })

    it('fetches watching items on mount', async () => {
      vi.mocked(kinopub.getWatching).mockResolvedValue([mockMovie])

      renderWithI18n(<MainScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getWatching).toHaveBeenCalled()
      })
    })

    it('renders continue watching before background metadata enrichment finishes', async () => {
      vi.mocked(kinopub.getWatching).mockImplementation((options) => {
        if (options?.enrich === false) return Promise.resolve([mockMovie])
        return new Promise(() => {})
      })

      renderWithI18n(<MainScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.movie-card-title')?.textContent).toBe('Test Movie')
      })
      expect(kinopub.getWatching).toHaveBeenCalledWith({ enrich: false })
      expect(kinopub.getWatching).toHaveBeenCalledWith({ concurrency: 3 })
    })

    it('loads popular movies via views-+month and series via watchers-', async () => {
      renderWithI18n(<MainScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getItems).toHaveBeenCalledWith(
          expect.objectContaining({
            type: 'movie',
            sort: 'views-',
            perpage: 20,
            conditions: [expect.stringMatching(/^created>=\d+$/)]
          })
        )
        expect(kinopub.getItems).toHaveBeenCalledWith(
          expect.objectContaining({
            type: 'serial',
            sort: 'watchers-',
            perpage: 20
          })
        )
        expect(kinopub.getFreshItems).toHaveBeenCalledWith('movie', 20, 0)
        expect(kinopub.getFreshItems).toHaveBeenCalledWith('serial', 20, 0)
      })
    })
  })

  describe('error handling', () => {
    it('handles API error gracefully', async () => {
      vi.mocked(kinopub.getWatching).mockRejectedValue(new Error('API Error'))
      vi.mocked(kinopub.getItems).mockRejectedValue(new Error('API Error'))
      vi.mocked(kinopub.getFreshItems).mockRejectedValue(new Error('API Error'))

      renderWithI18n(<MainScreen {...mockProps} />)

      await waitFor(() => {
        const mainScreen = document.querySelector('.main-screen')
        expect(mainScreen).toBeDefined()
      })
    })
  })

  describe('initial focus', () => {
    it('accepts initial focus row prop', async () => {
      vi.mocked(kinopub.getWatching).mockResolvedValue([mockMovie])
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [mockMovie],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 10 }
      })
      vi.mocked(kinopub.getFreshItems).mockResolvedValue({
        items: [mockMovie],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 10 }
      })

      renderWithI18n(<MainScreen {...mockProps} initialFocusRow={1} initialFocusCol={0} />)

      await waitFor(() => {
        expect(document.querySelector('.rows-container')).toBeDefined()
      })
    })

    it('enters a new row at first item and restores remembered column on return', async () => {
      const movies = [1, 2, 3].map(id => ({ ...mockMovie, id, title: `Movie ${id}` }))
      const page = {
        items: movies,
        pagination: { current: 1, total: 1, totalItems: 3, perpage: 10 }
      }
      const mockOnFocusChange = vi.fn()
      vi.mocked(kinopub.getWatching).mockResolvedValue(movies)
      vi.mocked(kinopub.getItems).mockResolvedValue(page)
      vi.mocked(kinopub.getFreshItems).mockResolvedValue(page)

      renderWithI18n(<MainScreen {...mockProps} onFocusChange={mockOnFocusChange} />)

      await waitFor(() => {
        expect(document.querySelector('.rows-container')).not.toBeNull()
      })

      const press = (keyCode: number) =>
        document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, bubbles: true }))

      const pressAndExpect = async (keyCode: number, row: number, col: number) => {
        press(keyCode)
        await waitFor(() => expect(mockOnFocusChange).toHaveBeenLastCalledWith(row, col))
      }

      // Scroll right within row 0, then go down: new row starts at first item
      await pressAndExpect(KEY_CODES.RIGHT, 0, 1)
      await pressAndExpect(KEY_CODES.RIGHT, 0, 2)
      await pressAndExpect(KEY_CODES.DOWN, 1, 0)

      // Going back up restores the remembered column in row 0
      await pressAndExpect(KEY_CODES.UP, 0, 2)

      // Move within row 1, go up then down: row 1 position is remembered
      await pressAndExpect(KEY_CODES.DOWN, 1, 0)
      await pressAndExpect(KEY_CODES.RIGHT, 1, 1)
      await pressAndExpect(KEY_CODES.UP, 0, 2)
      await pressAndExpect(KEY_CODES.DOWN, 1, 1)
    })

    it('calls onFocusChange when focus changes', async () => {
      const mockOnFocusChange = vi.fn()
      vi.mocked(kinopub.getWatching).mockResolvedValue([mockMovie])
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [mockMovie],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 10 }
      })
      vi.mocked(kinopub.getFreshItems).mockResolvedValue({
        items: [mockMovie],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 10 }
      })

      renderWithI18n(
        <MainScreen {...mockProps} onFocusChange={mockOnFocusChange} />
      )

      await waitFor(() => {
        expect(mockOnFocusChange).toHaveBeenCalled()
      })
    })
  })
  describe('shelves and keys', () => {
    const movies = (base: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({ ...mockMovie, id: base + i, title: `Movie ${base + i}` }))
    const page = (items: ReturnType<typeof movies>, total = 1) => ({
      items,
      pagination: { current: 0, total, totalItems: items.length * total, perpage: 20 }
    })
    const key = (type: string, keyCode: number) =>
      act(async () => { document.dispatchEvent(new KeyboardEvent(type, { keyCode, bubbles: true })) })
    const press = async (keyCode: number) => {
      await key('keydown', keyCode)
      await key('keyup', keyCode)
    }
    const focusedTitle = () => document.querySelector('.movie-card.focused .movie-card-title')?.textContent
    const show = async (props: Partial<Parameters<typeof MainScreen>[0]> = {}) => {
      const view = renderWithI18n(<MainScreen {...mockProps} {...props} />)
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) })
      return view
    }

    /** watching 1.., popular movies 100.., fresh movies 200.., popular series 300.., rest empty */
    const fillShelves = () => {
      vi.mocked(kinopub.getWatching).mockResolvedValue(movies(1, 3))
      vi.mocked(kinopub.getItems).mockImplementation(async params => {
        if (params?.type === 'movie') return page(movies(100, 3))
        if (params?.type === 'serial') return page(movies(300, 3))
        return emptyPage
      })
      vi.mocked(kinopub.getFreshItems).mockImplementation(async type =>
        (type === 'movie' ? page(movies(200, 3)) : emptyPage))
    }

    afterEach(() => localStorage.clear())

    it('OK and click on Continue watching play, elsewhere they open the title', async () => {
      fillShelves()
      const onContinue = vi.fn()
      await show({ onContinue })
      await press(KEY_CODES.RIGHT)
      await press(KEY_CODES.ENTER)
      expect(onContinue).toHaveBeenLastCalledWith(2, expect.objectContaining({ id: 2 }))
      fireEvent.click(document.querySelectorAll('.home-shelf.active .movie-card')[2])
      expect(onContinue).toHaveBeenLastCalledWith(3, expect.objectContaining({ id: 3 }))
      expect(mockProps.onSelectItem).not.toHaveBeenCalled()

      await press(KEY_CODES.DOWN)
      await press(KEY_CODES.ENTER)
      expect(mockProps.onSelectItem).toHaveBeenLastCalledWith(100, expect.objectContaining({ id: 100 }))
      expect(onContinue).toHaveBeenCalledTimes(2)
    })

    it('Up on Continue watching opens the title, but not while the key is held', async () => {
      fillShelves()
      await show()
      await press(KEY_CODES.DOWN)
      await key('keydown', KEY_CODES.UP)
      await key('keydown', KEY_CODES.UP)
      await key('keydown', KEY_CODES.UP)
      expect(focusedTitle()).toBe('Movie 1')
      expect(mockProps.onSelectItem).not.toHaveBeenCalled()
      await key('keyup', KEY_CODES.UP)
      await press(KEY_CODES.UP)
      expect(mockProps.onSelectItem).toHaveBeenCalledTimes(1)
      expect(mockProps.onSelectItem).toHaveBeenCalledWith(1, expect.objectContaining({ id: 1 }))
    })

    it('skips shelves that are empty or failed', async () => {
      fillShelves()
      vi.mocked(kinopub.getFreshItems).mockRejectedValue(new Error('offline'))
      const onFocusChange = vi.fn()
      await show({ onFocusChange })
      await press(KEY_CODES.DOWN)
      await press(KEY_CODES.DOWN)
      expect(focusedTitle()).toBe('Movie 300')
      expect(onFocusChange).toHaveBeenLastCalledWith(3, 0)
      await press(KEY_CODES.DOWN)
      expect(focusedTitle()).toBe('Movie 300')
      await press(KEY_CODES.UP)
      expect(focusedTitle()).toBe('Movie 100')
    })

    it('moves focus on when the first shelf turns out empty after launch', async () => {
      fillShelves()
      let finish: (items: ReturnType<typeof movies>) => void = () => {}
      vi.mocked(kinopub.getWatching).mockImplementation(() => new Promise(resolve => { finish = resolve }))
      await show()
      expect(focusedTitle()).toBeUndefined()
      await act(async () => { finish([]) })
      expect(focusedTitle()).toBe('Movie 100')
      await press(KEY_CODES.UP)
      expect(focusedTitle()).toBe('Movie 100')
      expect(mockProps.onSelectItem).not.toHaveBeenCalled()
    })

    it('offers a focused Retry when every shelf failed', async () => {
      vi.mocked(kinopub.getWatching).mockRejectedValue(new Error('offline'))
      vi.mocked(kinopub.getItems).mockRejectedValue(new Error('offline'))
      vi.mocked(kinopub.getFreshItems).mockRejectedValue(new Error('offline'))
      await show()
      expect(document.querySelector('.ui-button.focused')?.textContent).toBe('Retry')
      await press(KEY_CODES.LEFT)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
      await press(KEY_CODES.BACK)
      expect(mockProps.onBack).toHaveBeenCalledTimes(1)

      fillShelves()
      await press(KEY_CODES.ENTER)
      await waitFor(() => expect(focusedTitle()).toBe('Movie 1'))
      expect(document.querySelector('.ui-button')).toBeNull()
    })

    it('Back goes to the start of the shelf, the first shelf, then the menu', async () => {
      fillShelves()
      await show()
      await press(KEY_CODES.RIGHT)
      await press(KEY_CODES.DOWN)
      await press(KEY_CODES.RIGHT)
      await press(KEY_CODES.RIGHT)
      expect(focusedTitle()).toBe('Movie 102')
      await press(KEY_CODES.BACK)
      expect(focusedTitle()).toBe('Movie 100')
      await press(KEY_CODES.BACK)
      expect(focusedTitle()).toBe('Movie 1')
      expect(mockProps.onBack).not.toHaveBeenCalled()
      await press(KEY_CODES.BACK)
      expect(mockProps.onBack).toHaveBeenCalledTimes(1)
    })

    it('shows episode and progress on Continue watching cards', async () => {
      fillShelves()
      vi.mocked(kinopub.getWatching).mockResolvedValue([
        { ...mockMovie, resume: { season: 1, episode: 5, progress: 0.3, minutesLeft: 30 } }
      ])
      await show()
      const card = document.querySelector('.movie-card')!
      expect(card.querySelector('.movie-card-badge')?.textContent).toBe('S1E5')
      expect(card.querySelector<HTMLElement>('.movie-card-progress-fill')?.style.width).toBe('30%')
      expect(document.querySelector('.stage-resume')?.textContent).toBe('S1E530 min left')
    })

    it('counts the position in the whole shelf', async () => {
      fillShelves()
      await show()
      await press(KEY_CODES.RIGHT)
      expect(document.querySelector('.ui-count')?.textContent).toBe('2 of 3')
    })

    it('returns to the same card beyond the first page, even if the list has changed', async () => {
      localStorage.setItem('kpuppy_tokens', JSON.stringify({ access: 'a', refresh: 'r', expiresAt: Date.now() + 1e9 }))
      fillShelves()
      vi.mocked(kinopub.getItems).mockImplementation(async params => (params?.type === 'movie'
        ? page(movies(100 + (params.page || 0) * 20, 20), 3)
        : emptyPage))
      const onFocusChange = vi.fn()
      const view = await show({ onFocusChange })
      await press(KEY_CODES.DOWN)
      for (let i = 0; i < 25; i++) await press(KEY_CODES.RIGHT)
      expect(focusedTitle()).toBe('Movie 125')
      const [row, col] = onFocusChange.mock.calls[onFocusChange.mock.calls.length - 1]
      view.unmount()

      vi.mocked(kinopub.getItems).mockImplementation(async params => (params?.type === 'movie'
        ? page(movies(90, 20), 3)
        : emptyPage))
      renderWithI18n(<MainScreen {...mockProps} initialFocusRow={row} initialFocusCol={col} />)
      expect(focusedTitle()).toBe('Movie 125')
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) })
      expect(focusedTitle()).toBe('Movie 125')
    })

    it('finds the played title again when Continue watching is reordered', async () => {
      localStorage.setItem('kpuppy_tokens', JSON.stringify({ access: 'a', refresh: 'r', expiresAt: Date.now() + 1e9 }))
      fillShelves()
      const view = await show()
      await press(KEY_CODES.RIGHT)
      await press(KEY_CODES.RIGHT)
      expect(focusedTitle()).toBe('Movie 3')
      view.unmount()
      vi.mocked(kinopub.getWatching).mockResolvedValue([movies(3, 1)[0], ...movies(1, 2)])
      await show({ initialFocusRow: 0, initialFocusCol: 2 })
      expect(document.querySelector('.movie-card-title')?.textContent).toBe('Movie 3')
      expect(focusedTitle()).toBe('Movie 3')
    })

    it('forgets the last visit after logout', async () => {
      fillShelves()
      const view = await show()
      view.unmount()
      vi.mocked(kinopub.getWatching).mockImplementation(() => new Promise(() => {}))
      vi.mocked(kinopub.getItems).mockImplementation(() => new Promise(() => {}))
      vi.mocked(kinopub.getFreshItems).mockImplementation(() => new Promise(() => {}))
      await show()
      expect(document.querySelector('.movie-card')).toBeNull()
      expect(document.querySelector('.spinner')).not.toBeNull()
    })
  })
})
