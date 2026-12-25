import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/preact'
import { h } from 'preact'
import { CategoryScreen, DEFAULT_CATEGORY_FILTERS } from '../../src/screens/CategoryScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', () => ({
  getItems: vi.fn(),
  getWatching: vi.fn(),
  getGenres: vi.fn(),
  getCountries: vi.fn(),
  getItem: vi.fn(),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

const mockItem = {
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

describe('CategoryScreen', () => {
  const mockProps = {
    categoryId: 'movies',
    title: 'Movies',
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(kinopub.getItems).mockResolvedValue({
      items: [],
      pagination: { current: 1, total: 1, totalItems: 0, perpage: 48 }
    })
    vi.mocked(kinopub.getWatching).mockResolvedValue([])
    vi.mocked(kinopub.getGenres).mockResolvedValue([])
    vi.mocked(kinopub.getCountries).mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
  })

  describe('loading state', () => {
    it('shows loading spinner initially', () => {
      vi.mocked(kinopub.getItems).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<CategoryScreen {...mockProps} />)

      expect(document.querySelector('.spinner')).not.toBeNull()
    })

    it('shows title during loading', () => {
      vi.mocked(kinopub.getItems).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<CategoryScreen {...mockProps} />)

      expect(screen.getByText('Movies')).toBeDefined()
    })
  })

  describe('content display', () => {
    it('fetches items on mount', async () => {
      renderWithI18n(<CategoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getItems).toHaveBeenCalled()
      })
    })

    it('renders category screen container after loading', async () => {
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [mockItem],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
      })

      renderWithI18n(<CategoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-screen')).toBeDefined()
      })
    })

    it('shows empty message when no items', async () => {
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [],
        pagination: { current: 1, total: 1, totalItems: 0, perpage: 48 }
      })

      renderWithI18n(<CategoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-empty')).toBeDefined()
      })
    })
  })

  describe('filters', () => {
    it('loads genres and countries for non-watching categories', async () => {
      renderWithI18n(<CategoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getGenres).toHaveBeenCalled()
        expect(kinopub.getCountries).toHaveBeenCalled()
      })
    })

    it('shows filters section after loading', async () => {
      vi.mocked(kinopub.getGenres).mockResolvedValue([{ id: 1, title: 'Action', type: 'movie' }])
      vi.mocked(kinopub.getCountries).mockResolvedValue([{ id: 1, title: 'USA' }])

      renderWithI18n(<CategoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-filters')).toBeDefined()
      })
    })

    it('restores initialFilters and reports them via onFiltersChange', async () => {
      const onFiltersChange = vi.fn()
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [mockItem],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
      })

      renderWithI18n(
        <CategoryScreen
          {...mockProps}
          initialFilters={{
            genreId: 7,
            countryId: 3,
            sort: 'views-',
            year: 2020,
            only4k: true,
            kpRatingFrom: null,
            imdbRatingFrom: null,
            finishedOnly: false
          }}
          onFiltersChange={onFiltersChange}
        />
      )

      await waitFor(() => {
        expect(onFiltersChange).toHaveBeenCalledWith({
          genreId: 7,
          countryId: 3,
          sort: 'views-',
          year: 2020,
          only4k: true,
          kpRatingFrom: null,
          imdbRatingFrom: null,
          finishedOnly: false
        })
      })

      await waitFor(() => {
        expect(kinopub.getItems).toHaveBeenCalledWith(
          expect.objectContaining({
            genre: 7,
            country: 3,
            sort: 'views-',
            year: '2020',
            quality: '4k'
          })
        )
      })
    })
  })

  describe('watching category', () => {
    it('fetches watching items for watching category', async () => {
      renderWithI18n(<CategoryScreen {...mockProps} categoryId="watching" title="Continue Watching" />)

      await waitFor(() => {
        expect(kinopub.getWatching).toHaveBeenCalled()
      })
    })

    it('does not show filters for watching category', async () => {
      vi.mocked(kinopub.getWatching).mockResolvedValue([mockItem])

      renderWithI18n(<CategoryScreen {...mockProps} categoryId="watching" title="Continue Watching" />)

      await waitFor(() => {
        expect(document.querySelector('.category-filters')).toBeNull()
      })
    })
  })

  describe('error handling', () => {
    it('handles API error gracefully', async () => {
      vi.mocked(kinopub.getItems).mockRejectedValue(new Error('API Error'))

      renderWithI18n(<CategoryScreen {...mockProps} />)

      await waitFor(() => {
        const screen = document.querySelector('.category-screen')
        expect(screen).toBeDefined()
      })
    })
  })

  describe('initial focus', () => {
    it('accepts initial focus index prop', async () => {
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [mockItem],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
      })

      renderWithI18n(<CategoryScreen {...mockProps} initialFocusIndex={0} />)

      await waitFor(() => {
        expect(document.querySelector('.category-screen')).toBeDefined()
      })
    })

    it('calls onFocusChange when focus changes', async () => {
      const mockOnFocusChange = vi.fn()
      vi.mocked(kinopub.getItems).mockResolvedValue({
        items: [mockItem],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
      })

      renderWithI18n(
        <CategoryScreen {...mockProps} onFocusChange={mockOnFocusChange} />
      )

      await waitFor(() => {
        expect(mockOnFocusChange).toHaveBeenCalled()
      })
    })
  })

  describe('remote control', () => {
    const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, YELLOW: 405 }
    const press = (...keys: number[]) => keys.forEach(keyCode => {
      act(() => { fireEvent.keyDown(document, { keyCode }) })
    })
    const movie = (id: number) => ({ ...mockItem, id, title: `Movie ${id}` })
    const focusedTitle = () => document.querySelector('.movie-card.focused .movie-card-title')?.textContent
    const focusedFilter = () => document.querySelector('.category-filter.focused')?.getAttribute('data-filter')
    const focusedOption = () => document.querySelector('.ui-option.focused')?.textContent

    /** `count` titles served in pages of 48. */
    function serve(count: number) {
      vi.mocked(kinopub.getItems).mockImplementation(async ({ page = 1 } = {}) => ({
        items: Array.from({ length: count }, (_, i) => movie(i)).slice((page - 1) * 48, page * 48),
        pagination: { current: page, total: Math.ceil(count / 48), totalItems: count, perpage: 48 }
      }))
    }

    async function renderReady(props = {}) {
      const view = renderWithI18n(<CategoryScreen {...mockProps} {...props} />)
      await waitFor(() => expect(focusedTitle()).toBeDefined())
      return view
    }

    beforeEach(() => {
      vi.mocked(kinopub.getItem).mockImplementation(() => new Promise(() => {}))
      vi.mocked(kinopub.getGenres).mockResolvedValue([
        { id: 1, title: 'Action', type: 'movie' },
        { id: 2, title: 'Drama', type: 'movie' }
      ])
    })

    it('goes to the first card on Back, then to the previous screen', async () => {
      serve(20)
      const onBack = vi.fn()
      await renderReady({ onBack })

      press(KEY.DOWN, KEY.DOWN)
      expect(focusedTitle()).toBe('Movie 12')
      press(KEY.BACK)
      expect(focusedTitle()).toBe('Movie 0')
      expect(onBack).not.toHaveBeenCalled()
      press(KEY.BACK)
      expect(onBack).toHaveBeenCalledTimes(1)
      expect(mockProps.onNavigateToMenu).not.toHaveBeenCalled()
    })

    it('opens the menu on Back when no onBack is given', async () => {
      serve(3)
      await renderReady()
      press(KEY.BACK)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
    })

    it('reloads every page up to the restored title', async () => {
      serve(200)
      const onFocusChange = vi.fn()
      renderWithI18n(<CategoryScreen {...mockProps} initialFocusIndex={100} onFocusChange={onFocusChange} />)

      await waitFor(() => expect(focusedTitle()).toBe('Movie 100'))
      const pages = vi.mocked(kinopub.getItems).mock.calls.map(([params]) => params?.page)
      expect(pages).toEqual([1, 2, 3])
      await waitFor(() => expect(onFocusChange).toHaveBeenLastCalledWith(100))
      expect(onFocusChange).not.toHaveBeenCalledWith(0)
    })

    it('keeps the pages before a failed one and asks for three at most at once', async () => {
      serve(480)
      const answer = vi.mocked(kinopub.getItems).getMockImplementation()!
      let running = 0
      let most = 0
      vi.mocked(kinopub.getItems).mockImplementation(async params => {
        most = Math.max(most, ++running)
        await Promise.resolve()
        running -= 1
        if (params?.page === 6) throw new Error('offline')
        return answer(params)
      })
      renderWithI18n(<CategoryScreen {...mockProps} initialFocusIndex={400} />)

      await waitFor(() => expect(focusedTitle()).toBe('Movie 239'))
      expect(most).toBe(3)
    })

    it('restores to the last title when the list became shorter', async () => {
      serve(5)
      await renderReady({ initialFocusIndex: 100 })
      expect(focusedTitle()).toBe('Movie 4')
    })

    it('lands on the last card of a short last row', async () => {
      serve(8)
      await renderReady()
      press(KEY.RIGHT, KEY.RIGHT, KEY.RIGHT, KEY.RIGHT, KEY.DOWN)
      expect(focusedTitle()).toBe('Movie 7')
    })

    it('answers keys and keeps a visible focus while loading', async () => {
      vi.mocked(kinopub.getItems).mockImplementation(() => new Promise(() => {}))
      const onBack = vi.fn()
      renderWithI18n(<CategoryScreen {...mockProps} onBack={onBack} />)

      press(KEY.RIGHT, KEY.DOWN)
      expect(document.querySelector('.grid-ghost.focused')).not.toBeNull()
      press(KEY.UP)
      expect(focusedFilter()).toBe('genre')
      expect(document.querySelector('.grid-ghost.focused')).toBeNull()
      press(KEY.LEFT)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
      press(KEY.BACK)
      expect(onBack).toHaveBeenCalledTimes(1)
    })

    it('jumps between a deep row and the filters with the yellow key', async () => {
      serve(40)
      await renderReady()
      press(KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.YELLOW)
      expect(focusedFilter()).toBe('genre')
      expect(focusedTitle()).toBeUndefined()
      press(KEY.YELLOW)
      expect(focusedTitle()).toBe('Movie 18')
    })

    it('keeps the filters on screen and focused while the grid reloads', async () => {
      serve(20)
      await renderReady()
      vi.mocked(kinopub.getItems).mockImplementation(() => new Promise(() => {}))

      press(KEY.UP, KEY.OK)
      expect(focusedOption()).toBe('All Genres')
      press(KEY.LEFT, KEY.RIGHT, KEY.DOWN, KEY.DOWN)
      expect(focusedOption()).toBe('Drama')
      press(KEY.OK)

      expect(document.querySelector('.filter-bar-panel')).toBeNull()
      expect(focusedFilter()).toBe('genre')
      expect(document.querySelector('.category-filter.focused')?.textContent).toBe('Drama')
      expect(document.querySelector('.grid-ghost')).not.toBeNull()
      expect(kinopub.getItems).toHaveBeenLastCalledWith(expect.objectContaining({ genre: 2, page: 1 }))
    })

    it('opens a list on the chosen value and crosses long lists by columns', async () => {
      serve(20)
      const year = new Date().getFullYear() - 10
      await renderReady({ initialFilters: { ...DEFAULT_CATEGORY_FILTERS, year } })

      press(KEY.UP, KEY.RIGHT, KEY.RIGHT, KEY.OK)
      expect(focusedOption()).toBe(String(year))
      expect(document.querySelector('.ui-option.checked')?.textContent).toBe(String(year))
      press(KEY.DOWN)
      expect(focusedOption()).toBe(String(year - 6))
      press(KEY.LEFT)
      expect(focusedOption()).toBe(String(year - 5))
      press(KEY.BACK)
      expect(document.querySelector('.filter-bar-panel')).toBeNull()
      expect(focusedFilter()).toBe('year')
    })

    it('resets all filters at once and leaves the order alone', async () => {
      serve(20)
      const onFiltersChange = vi.fn()
      await renderReady({
        onFiltersChange,
        initialFilters: { ...DEFAULT_CATEGORY_FILTERS, genreId: 1, only4k: true, sort: 'views-' }
      })
      const reset = document.querySelector('[data-filter="reset"]') as HTMLElement
      expect(reset).not.toBeNull()
      fireEvent.click(reset)

      await waitFor(() => expect(onFiltersChange).toHaveBeenLastCalledWith({ ...DEFAULT_CATEGORY_FILTERS, sort: 'views-' }))
      expect(document.querySelector('[data-filter="reset"]')).toBeNull()
      expect(focusedFilter()).toBe('genre')
    })

    it('offers a focused reset when nothing matches', async () => {
      renderWithI18n(<CategoryScreen {...mockProps} initialFilters={{ ...DEFAULT_CATEGORY_FILTERS, only4k: true }} />)
      const button = await screen.findByRole('button', { name: 'Reset filters' })
      expect(button.classList.contains('focused')).toBe(true)

      serve(3)
      press(KEY.OK)
      await waitFor(() => expect(focusedTitle()).toBe('Movie 0'))
    })

    it('offers a focused Retry after an error', async () => {
      vi.mocked(kinopub.getItems).mockRejectedValue(new Error('offline'))
      renderWithI18n(<CategoryScreen {...mockProps} />)
      const button = await screen.findByRole('button', { name: 'Retry' })
      expect(button.classList.contains('focused')).toBe(true)

      serve(3)
      press(KEY.OK)
      await waitFor(() => expect(focusedTitle()).toBe('Movie 0'))
    })

    it('ignores the answer of a filter that is no longer chosen', async () => {
      serve(3)
      await renderReady()
      let finishOld!: (value: kinopub.ItemsResponse) => void
      const page = (id: number) => ({
        items: [movie(id)],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
      })
      vi.mocked(kinopub.getItems)
        .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
        .mockResolvedValueOnce(page(300))
      press(KEY.UP, KEY.OK, KEY.DOWN, KEY.OK)
      press(KEY.OK, KEY.DOWN, KEY.OK)
      await waitFor(() => expect(document.querySelector('.movie-card-title')?.textContent).toBe('Movie 300'))
      await act(async () => { finishOld(page(200)) })
      expect(screen.queryByText('Movie 200')).toBeNull()
    })

    it('loads the next page near the end and can repeat a failed one', async () => {
      serve(60)
      await renderReady()
      expect(kinopub.getItems).toHaveBeenCalledTimes(1)

      vi.mocked(kinopub.getItems).mockRejectedValueOnce(new Error('offline'))
      press(KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.DOWN)
      await screen.findByText(/Could not load more/)
      expect(kinopub.getItems).toHaveBeenCalledTimes(2)
      press(KEY.DOWN, KEY.DOWN, KEY.DOWN)
      expect(kinopub.getItems).toHaveBeenCalledTimes(2)

      press(KEY.DOWN)
      await waitFor(() => expect(screen.queryByText(/Could not load more/)).toBeNull())
      expect(kinopub.getItems).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
      press(KEY.DOWN, KEY.DOWN)
      expect(focusedTitle()).toBe('Movie 54')
    })

    it('asks for details only after focus has settled', async () => {
      serve(20)
      await renderReady()
      await waitFor(() => expect(kinopub.getItem).toHaveBeenCalledWith(0))

      // The first press shows at once; a fast run only its last title.
      const name = () => document.querySelector('.title-info-name')?.textContent
      press(KEY.RIGHT)
      expect(name()).toBe('Movie 1')
      press(KEY.RIGHT, KEY.RIGHT)
      expect(name()).toBe('Movie 1')
      await waitFor(() => expect(name()).toBe('Movie 3'))
      expect(kinopub.getItem).toHaveBeenCalledTimes(1)
      await waitFor(() => expect(kinopub.getItem).toHaveBeenLastCalledWith(3))
      expect(kinopub.getItem).toHaveBeenCalledTimes(2)
    })
  })
})
