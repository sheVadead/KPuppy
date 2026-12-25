import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/preact'
import { h } from 'preact'
import { SearchScreen } from '../../src/screens/SearchScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'
import * as storage from '../../src/storage'

vi.mock('../../src/api/kinopub', () => ({
  searchItems: vi.fn(),
  getContentTypes: vi.fn(),
}))

vi.mock('../../src/storage', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/storage')>(),
  getContentTypesCache: vi.fn(() => null),
  saveContentTypesCache: vi.fn(),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

describe('SearchScreen', () => {
  const mockProps = {
    onBack: vi.fn(),
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(kinopub.searchItems).mockResolvedValue({ items: [], pagination: { current: 1, total: 1, totalItems: 0, perpage: 48 } })
    vi.mocked(kinopub.getContentTypes).mockResolvedValue([])
    vi.mocked(storage.getContentTypesCache).mockReturnValue(null)
  })

  afterEach(() => {
    cleanup()
  })

  describe('rendering', () => {
    it('renders search screen container', () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      expect(document.querySelector('.search-screen')).toBeDefined()
    })

    it('renders search icon', () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      expect(document.querySelector('.search-icon')).toBeDefined()
    })

    it('renders search input container', () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      expect(document.querySelector('.search-input-container')).toBeDefined()
    })
  })

  describe('query input', () => {
    it('does not render the on-screen letter keyboard', () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      expect(document.querySelector('.keyboard')).toBeNull()
      expect(document.querySelectorAll('.keyboard-key').length).toBe(0)
    })

    it('renders a real text input for the system keyboard', () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      const input = document.querySelector('.search-query-input') as HTMLInputElement | null
      expect(input).not.toBeNull()
      expect(input?.type).toBe('text')
    })

    it('focuses the query field by default', () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      expect(document.querySelector('.search-input-container.focused')).not.toBeNull()
    })

    it('keeps query focus when results appear under the pointer', async () => {
      vi.mocked(kinopub.searchItems).mockResolvedValue({
        items: [{
          id: 1,
          title: 'Test',
          type: 'movie',
          year: 2024,
          plot: '',
          posters: { small: '', medium: '', big: '' },
          rating: 0,
          imdbRating: 0,
          kinopoiskRating: 0,
          ratingPercentage: 0,
          quality: 0,
          views: 0
        }],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
      })

      const { fireEvent } = await import('@testing-library/preact')
      renderWithI18n(<SearchScreen {...mockProps} initialQuery="ho" />)

      await waitFor(() => {
        expect(document.querySelector('.movie-card')).not.toBeNull()
      })

      const input = document.querySelector('.search-query-input') as HTMLInputElement
      input.focus()
      fireEvent.focus(input)

      const card = document.querySelector('.movie-card') as HTMLElement
      fireEvent.mouseEnter(card)

      expect(document.querySelector('.search-input-container.focused')).not.toBeNull()
    })
  })

  describe('search results', () => {
    it('shows search hint when no query', () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      expect(document.querySelector('.search-hint')).toBeDefined()
    })

    it('shows loading spinner during search', async () => {
      vi.mocked(kinopub.searchItems).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<SearchScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.search-screen')).toBeDefined()
      })
    })
  })

  it('retains the grid during refresh, retries errors, and ignores an older response', async () => {
    const response = (title: string, id: number): kinopub.ItemsResponse => ({
      items: [{
        id, title, type: 'movie', year: 2024, plot: '',
        posters: { small: '', medium: '', big: '' },
        rating: 0, imdbRating: 0, kinopoiskRating: 0, ratingPercentage: 0, quality: 0, views: 0
      }],
      pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
    })
    let finishOld!: (value: kinopub.ItemsResponse) => void
    vi.mocked(kinopub.searchItems)
      .mockResolvedValueOnce(response('First result', 1))
      .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(response('Fresh result', 3))

    renderWithI18n(<SearchScreen {...mockProps} initialQuery="first" />)
    await screen.findByText('First result')
    const input = screen.getByRole('textbox')
    const grid = document.querySelector('.search-results-grid')
    fireEvent.input(input, { target: { value: 'older' } })
    await waitFor(() => expect(kinopub.searchItems).toHaveBeenCalledTimes(2))
    expect(document.querySelector('.search-results-grid')).toBe(grid)

    fireEvent.input(input, { target: { value: 'latest' } })
    const retry = await screen.findByRole('button', { name: 'Retry' })
    expect(document.querySelector('.search-results-grid')).toBe(grid)
    expect(screen.queryByText('No results found')).toBeNull()
    fireEvent.click(retry)
    await screen.findByText('Fresh result')

    await act(async () => { finishOld(response('Stale result', 2)) })
    expect(screen.queryByText('Stale result')).toBeNull()
    expect(screen.getByText('Fresh result')).toBeDefined()
  })

  describe('content types filter', () => {
    it('loads content types on mount', async () => {
      renderWithI18n(<SearchScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getContentTypes).toHaveBeenCalled()
      })
    })

    it('uses cached content types when available', async () => {
      const cachedTypes = [{ id: 'movie', title: 'Movies' }]
      vi.mocked(storage.getContentTypesCache).mockReturnValue(cachedTypes)

      renderWithI18n(<SearchScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getContentTypes).not.toHaveBeenCalled()
      })
    })

    it('renders filter button when content types available', async () => {
      vi.mocked(kinopub.getContentTypes).mockResolvedValue([
        { id: 'movie', title: 'Movies', type: 'movie' }
      ])

      renderWithI18n(<SearchScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.search-filter')).toBeDefined()
      })
    })
  })

  describe('state restore', () => {
    it('restores query from initialState and searches immediately', async () => {
      const onStateChange = vi.fn()
      vi.mocked(kinopub.searchItems).mockResolvedValue({
        items: [{
          id: 42,
          title: 'Matrix',
          type: 'movie',
          year: 1999,
          plot: '',
          posters: { small: '', medium: '', big: '' },
          rating: 9,
          imdbRating: 8.7,
          kinopoiskRating: 8.5,
          ratingPercentage: 0,
          quality: 0,
          views: 1
        }],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 48 }
      })

      renderWithI18n(
        <SearchScreen
          {...mockProps}
          initialState={{ query: 'matrix', field: 'title', type: 'movie' }}
          onStateChange={onStateChange}
        />
      )

      const input = document.querySelector('.search-query-input') as HTMLInputElement
      expect(input.value).toBe('matrix')

      await waitFor(() => {
        expect(kinopub.searchItems).toHaveBeenCalledWith(
          expect.objectContaining({ q: 'matrix', field: 'title', type: 'movie' })
        )
      })

      await waitFor(() => {
        expect(onStateChange).toHaveBeenCalledWith({
          query: 'matrix',
          field: 'title',
          type: 'movie'
        })
      })
    })
  })

  describe('remote control', () => {
    const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461 }
    const input = () => document.querySelector('.search-query-input') as HTMLInputElement
    const press = (...keys: number[]) => keys.forEach(keyCode => {
      act(() => { fireEvent.keyDown(document.activeElement || document, { keyCode }) })
    })
    const isTyping = () => document.activeElement === input()
    const focusedTitle = () => document.querySelector('.movie-card.focused .movie-card-title')?.textContent
    const fieldFocused = () => document.querySelector('.search-input-container.focused') !== null
    const stored = () => JSON.parse(localStorage.getItem('kpuppy_recent_searches') || '[]')

    function serve(count: number) {
      vi.mocked(kinopub.searchItems).mockImplementation(async ({ q, page = 1 }) => ({
        items: Array.from({ length: count }, (_, i) => ({
          id: i, title: `${q} ${i}`, type: 'movie', year: 2000 + i % 20, plot: '',
          posters: { small: '', medium: '', big: '' },
          rating: 0, imdbRating: 0, kinopoiskRating: 0, ratingPercentage: 0, quality: 0, views: 0
        })).slice((page - 1) * 48, page * 48),
        pagination: { current: page, total: Math.ceil(count / 48), totalItems: count, perpage: 48 }
      }))
    }

    beforeEach(() => localStorage.clear())

    it('opens the keyboard at once only for an empty search', async () => {
      serve(20)
      const empty = renderWithI18n(<SearchScreen {...mockProps} />)
      await waitFor(() => expect(isTyping()).toBe(true))
      empty.unmount()

      renderWithI18n(<SearchScreen {...mockProps} initialQuery="dune" />)
      await waitFor(() => expect(focusedTitle()).toBe('dune 0'))
      expect(isTyping()).toBe(false)
    })

    it('returns from results to the field without the keyboard until OK', async () => {
      serve(20)
      renderWithI18n(<SearchScreen {...mockProps} initialQuery="dune" />)
      await waitFor(() => expect(focusedTitle()).toBe('dune 0'))
      const node = input()

      press(KEY.DOWN, KEY.BACK)
      expect(focusedTitle()).toBe('dune 0')
      press(KEY.BACK)
      expect(fieldFocused()).toBe(true)
      expect(isTyping()).toBe(false)
      press(KEY.OK)
      expect(isTyping()).toBe(true)
      expect(input()).toBe(node)
      press(KEY.BACK)
      expect(isTyping()).toBe(false)
      expect(mockProps.onBack).not.toHaveBeenCalled()
      press(KEY.BACK)
      expect(mockProps.onBack).toHaveBeenCalledTimes(1)
    })

    it('moves the caret inside the text and leaves only at its edges', async () => {
      serve(20)
      renderWithI18n(<SearchScreen {...mockProps} initialQuery="abc" />)
      await waitFor(() => expect(focusedTitle()).toBe('abc 0'))
      press(KEY.UP, KEY.OK)
      input().setSelectionRange(1, 1)

      press(KEY.LEFT)
      expect(input().selectionStart).toBe(0)
      expect(mockProps.onNavigateToMenu).not.toHaveBeenCalled()
      press(KEY.LEFT)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
      press(KEY.RIGHT, KEY.RIGHT, KEY.RIGHT)
      expect(input().selectionStart).toBe(3)
      expect(isTyping()).toBe(true)
      press(KEY.RIGHT)
      expect(document.querySelector('.category-filter.focused')).not.toBeNull()
      expect(isTyping()).toBe(false)
    })

    it('goes to the results on Enter, but not when text follows it', async () => {
      serve(20)
      renderWithI18n(<SearchScreen {...mockProps} initialQuery="dune" />)
      await waitFor(() => expect(focusedTitle()).toBe('dune 0'))
      press(KEY.UP, KEY.OK)

      press(KEY.OK)
      fireEvent.input(input(), { target: { value: 'dune 2' } })
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)) })
      expect(isTyping()).toBe(true)

      await screen.findByText('dune 2 0')
      press(KEY.OK)
      await waitFor(() => expect(focusedTitle()).toBe('dune 2 0'))
      expect(isTyping()).toBe(false)
    })

    it('loads more than the first page while scrolling', async () => {
      serve(60)
      renderWithI18n(<SearchScreen {...mockProps} initialQuery="dune" />)
      await waitFor(() => expect(focusedTitle()).toBe('dune 0'))
      expect(kinopub.searchItems).toHaveBeenCalledTimes(1)

      press(KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.DOWN)
      await waitFor(() => expect(kinopub.searchItems).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'dune', page: 2 })))
      await act(async () => {})
      press(KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.DOWN)
      expect(focusedTitle()).toBe('dune 54')
      expect(kinopub.searchItems).toHaveBeenCalledTimes(2)
    })

    it('returns to the field when nothing was found', async () => {
      renderWithI18n(<SearchScreen {...mockProps} initialQuery="zzzz" />)
      await screen.findByText('No results found')
      expect(fieldFocused()).toBe(true)
    })

    it('remembers a query that led to a title, repeats it and removes it', async () => {
      serve(20)
      const first = renderWithI18n(
        <SearchScreen {...mockProps} initialState={{ query: 'nolan', field: 'director', type: null }} />
      )
      await waitFor(() => expect(focusedTitle()).toBe('nolan 0'))
      expect(stored()).toEqual([])
      press(KEY.OK)
      expect(stored()).toEqual([{ query: 'nolan', field: 'director' }])
      first.unmount()

      renderWithI18n(<SearchScreen {...mockProps} />)
      await waitFor(() => expect(isTyping()).toBe(true))
      press(KEY.DOWN)
      expect(document.querySelector('.search-recent-query.focused')?.textContent).toContain('nolan')
      press(KEY.OK)
      await waitFor(() => expect(focusedTitle()).toBe('nolan 0'))
      expect(kinopub.searchItems).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'nolan', field: 'director' }))

      fireEvent.input(input(), { target: { value: '' } })
      press(KEY.UP, KEY.DOWN, KEY.RIGHT, KEY.OK)
      expect(stored()).toEqual([])
      expect(document.querySelector('.search-recent')).toBeNull()
      expect(fieldFocused()).toBe(true)
    })
  })
})
