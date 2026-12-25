import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/preact'
import { h } from 'preact'
import { HistoryScreen } from '../../src/screens/HistoryScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', () => ({
  getHistory: vi.fn(),
  clearHistoryForItem: vi.fn(),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

function historyItem(overrides: Partial<kinopub.HistoryItem> & Pick<kinopub.HistoryItem, 'id' | 'title' | 'type'>): kinopub.HistoryItem {
  return {
    year: 2024,
    plot: '',
    posters: { small: '', medium: '', big: '' },
    rating: 8,
    imdbRating: 7.5,
    kinopoiskRating: 8.2,
    ratingPercentage: 0,
    quality: 0,
    views: 1000,
    watchedAt: 1700000000,
    ...overrides,
  }
}

function pageResult(items: kinopub.HistoryItem[], current = 1, total = 1) {
  return {
    items,
    pagination: { current, total, totalItems: items.length, perpage: 50 }
  }
}

describe('HistoryScreen', () => {
  const mockProps = {
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(kinopub.getHistory).mockResolvedValue(pageResult([]))
  })

  afterEach(() => {
    cleanup()
  })

  describe('loading state', () => {
    it('shows loading spinner initially', () => {
      vi.mocked(kinopub.getHistory).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<HistoryScreen {...mockProps} />)

      expect(document.querySelector('.spinner')).not.toBeNull()
    })

    it('shows title during loading', () => {
      vi.mocked(kinopub.getHistory).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<HistoryScreen {...mockProps} />)

      expect(screen.getByText('History')).toBeDefined()
    })
  })

  describe('content display', () => {
    it('fetches history on mount with pagination', async () => {
      renderWithI18n(<HistoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getHistory).toHaveBeenCalledWith(1, 50)
      })
    })

    it('shows no items message when history is empty', async () => {
      renderWithI18n(<HistoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-empty')).toBeDefined()
      })
    })

    it('dedupes series and shows See all when API has more pages', async () => {
      const items = [
        historyItem({
          id: 1,
          title: 'Silo',
          type: 'serial',
          episodeInfo: { season: 2, episode: 10, title: '' }
        }),
        historyItem({
          id: 1,
          title: 'Silo',
          type: 'serial',
          episodeInfo: { season: 2, episode: 9, title: '' },
          watchedAt: 1699999999
        }),
        historyItem({ id: 5, title: 'Click', type: 'movie' }),
      ]
      vi.mocked(kinopub.getHistory).mockImplementation(async (page = 1) => (
        page === 1 ? pageResult(items, 1, 20) : pageResult([], page, 20)
      ))

      renderWithI18n(<HistoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Series')).toBeDefined()
        expect(screen.getByText('Movies')).toBeDefined()
      })

      expect(document.querySelectorAll('.history-series-grid .movie-card').length).toBe(1)
      expect(document.querySelectorAll('.history-movies-grid .movie-card').length).toBe(1)
      expect(screen.getAllByText('See all').length).toBeGreaterThanOrEqual(1)
    })

    it('opens full series list from See all', async () => {
      const hubItems = [
        historyItem({ id: 1, title: 'Silo', type: 'serial' }),
        historyItem({ id: 5, title: 'Click', type: 'movie' }),
      ]
      const listItems = [
        historyItem({ id: 1, title: 'Silo', type: 'serial' }),
        historyItem({ id: 2, title: 'Friends', type: 'serial' }),
      ]
      vi.mocked(kinopub.getHistory).mockImplementation(async (page = 1) => {
        // Hub stops after HUB_MAX_PAGES while total stays high → See all stays visible.
        if (page === 1) return pageResult(hubItems, 1, 20)
        return pageResult(listItems, page, 20)
      })

      renderWithI18n(<HistoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getAllByText('See all').length).toBeGreaterThan(0)
      })

      fireEvent.click(screen.getAllByText('See all')[0])

      await waitFor(() => {
        expect(screen.getByText(/History · Series/)).toBeDefined()
      })
    })
  })

  describe('error handling', () => {
    it('handles API error gracefully', async () => {
      vi.mocked(kinopub.getHistory).mockRejectedValue(new Error('API Error'))

      renderWithI18n(<HistoryScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-screen')).toBeDefined()
      })
    })
  })

  describe('remote control', () => {
    const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, RED: 403 }
    const press = (...keys: number[]) => keys.forEach(keyCode => {
      act(() => { fireEvent.keyDown(document, { keyCode }) })
    })
    const focusedTitle = () => document.querySelector('.movie-card.focused .movie-card-title')?.textContent
    const focusedButton = () => document.querySelector('.ui-button.focused, .ui-pill.focused')?.textContent
    const series = (count: number) => Array.from({ length: count }, (_, i) => (
      historyItem({ id: i + 1, title: `Series ${i}`, type: 'serial' })
    ))
    const movies = (count: number) => Array.from({ length: count }, (_, i) => (
      historyItem({ id: 100 + i, title: `Film ${i}`, type: 'movie' })
    ))

    async function renderReady(items: kinopub.HistoryItem[], props = {}) {
      vi.mocked(kinopub.getHistory).mockResolvedValue(pageResult(items))
      vi.mocked(kinopub.clearHistoryForItem).mockResolvedValue(undefined)
      renderWithI18n(<HistoryScreen {...mockProps} {...props} />)
      await waitFor(() => expect(focusedTitle()).toBeDefined())
    }

    it('asks before deleting, with the safe answer focused', async () => {
      await renderReady(series(3))
      press(KEY.RIGHT, KEY.RED)
      expect(screen.getByRole('dialog').textContent).toContain('Series 1')
      expect(focusedButton()).toBe('Cancel')
      press(KEY.OK)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(kinopub.clearHistoryForItem).not.toHaveBeenCalled()

      press(KEY.RED, KEY.RIGHT, KEY.OK)
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(kinopub.clearHistoryForItem).toHaveBeenCalledWith(2)
      expect(focusedTitle()).toBe('Series 2')
    })

    it('keeps the title and says so when deleting fails', async () => {
      await renderReady(series(2))
      vi.mocked(kinopub.clearHistoryForItem).mockRejectedValue(new Error('offline'))
      press(KEY.RED, KEY.RIGHT, KEY.OK)
      expect((await screen.findByRole('alert')).textContent).toContain('Could not delete')
      expect(focusedButton()).toBe('Cancel')
      press(KEY.BACK)
      expect(focusedTitle()).toBe('Series 0')
    })

    it('can delete without the colour key', async () => {
      await renderReady(series(2))
      press(KEY.UP)
      expect(focusedButton()).toBe('Delete from history')
      press(KEY.OK, KEY.DOWN, KEY.OK)
      expect(screen.queryByRole('dialog')).not.toBeNull()
      expect(mockProps.onSelectItem).not.toHaveBeenCalled()
      press(KEY.BACK, KEY.BACK, KEY.OK)
      expect(mockProps.onSelectItem).toHaveBeenCalledTimes(1)
      expect(mockProps.onNavigateToMenu).not.toHaveBeenCalled()
    })

    it('answers Back while loading and offers a way out when empty', async () => {
      let finish!: (value: kinopub.HistoryResponse) => void
      vi.mocked(kinopub.getHistory).mockImplementation(() => new Promise(resolve => { finish = resolve }))
      renderWithI18n(<HistoryScreen {...mockProps} />)
      press(KEY.BACK)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)

      await act(async () => { finish(pageResult([])) })
      expect(focusedButton()).toBe('Open menu')
      press(KEY.OK)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(2)
    })

    it('returns from the full list to the place it was opened from', async () => {
      await renderReady([...series(20), ...movies(20)])
      press(KEY.DOWN, KEY.DOWN)
      expect(focusedButton()).toBe('See all')
      press(KEY.OK)
      await screen.findByText(/History · Movies/)
      await waitFor(() => expect(focusedTitle()).toBe('Film 0'))
      press(KEY.DOWN, KEY.BACK)
      expect(focusedTitle()).toBe('Film 0')
      press(KEY.BACK)
      expect(focusedButton()).toBe('See all')
      press(KEY.DOWN)
      expect(focusedTitle()).toBe('Film 0')
    })

    it('restores the list and the title after the player', async () => {
      const onStateChange = vi.fn()
      await renderReady([...series(20), ...movies(3)], {
        initialState: { view: 'series', zone: 'list', index: 14 },
        onStateChange
      })
      expect(focusedTitle()).toBe('Series 14')
      expect(screen.queryByText(/History · Series/)).not.toBeNull()
      press(KEY.RIGHT)
      expect(onStateChange).toHaveBeenLastCalledWith({ view: 'series', zone: 'list', index: 15 })
    })
  })
})
