import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { CollectionsScreen } from '../../src/screens/CollectionsScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', () => ({
  getCollections: vi.fn(),
  getCollectionItems: vi.fn(),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

const emptyPage = {
  items: [] as kinopub.Collection[],
  pagination: { current: 1, total: 0, totalItems: 0, perpage: 40 }
}

const mockCollection = {
  id: 1,
  title: 'Best of 2024',
  count: 12,
  posters: {
    small: 'http://s.jpg',
    medium: 'http://m.jpg',
    big: 'http://b.jpg'
  }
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

describe('CollectionsScreen', () => {
  const mockProps = {
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(kinopub.getCollections).mockResolvedValue(emptyPage)
    vi.mocked(kinopub.getCollectionItems).mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
  })

  describe('loading state', () => {
    it('shows loading spinner initially', () => {
      vi.mocked(kinopub.getCollections).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      expect(document.querySelector('.spinner')).not.toBeNull()
    })

    it('shows title during loading', () => {
      vi.mocked(kinopub.getCollections).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      expect(screen.getByText('Collections')).toBeDefined()
    })
  })

  describe('collections view', () => {
    it('fetches collections on mount', async () => {
      renderWithI18n(<CollectionsScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getCollections).toHaveBeenCalledWith(1, 40)
      })
    })

    it('renders collections list after loading', async () => {
      vi.mocked(kinopub.getCollections).mockResolvedValue({
        items: [mockCollection],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 40 }
      })

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.collections-list')).toBeDefined()
        expect(document.querySelector('.collections-item')).toBeDefined()
      })
    })

    it('renders collection title', async () => {
      vi.mocked(kinopub.getCollections).mockResolvedValue({
        items: [mockCollection],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 40 }
      })

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Best of 2024')).toBeDefined()
      })
    })

    it('shows focused state on first collection', async () => {
      vi.mocked(kinopub.getCollections).mockResolvedValue({
        items: [mockCollection],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 40 }
      })

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      await waitFor(() => {
        const focusedCollection = document.querySelector('.collections-item.focused')
        expect(focusedCollection).toBeDefined()
      })
    })

    it('shows colored toolbar hints', async () => {
      vi.mocked(kinopub.getCollections).mockResolvedValue({
        items: [mockCollection],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 40 }
      })

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.collections-toolbar')).not.toBeNull()
        expect(document.querySelector('.collections-hint-shuffle')).not.toBeNull()
        expect(screen.getByText('Shuffle')).toBeDefined()
      })
    })

    it('shows empty message when no collections', async () => {
      vi.mocked(kinopub.getCollections).mockResolvedValue(emptyPage)

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-empty')).toBeDefined()
      })
    })
  })

  describe('error handling', () => {
    it('handles API error gracefully', async () => {
      vi.mocked(kinopub.getCollections).mockRejectedValue(new Error('API Error'))

      renderWithI18n(<CollectionsScreen {...mockProps} />)

      await waitFor(() => {
        const screenEl = document.querySelector('.category-screen')
        expect(screenEl).toBeDefined()
      })
    })
  })

  describe('remote control', () => {
    const press = (keyCode: number) => fireEvent.keyDown(document, { keyCode })
    const focused = () => Array.from(document.querySelectorAll('.focused')).map(node => node.textContent)
    const [LEFT, UP, RIGHT, DOWN, OK, BACK, RED, YELLOW, BLUE] = [37, 38, 39, 40, 13, 461, 403, 405, 406]

    const list = (titles: string[], page = 1, total = 1) => ({
      items: titles.map((title, index) => ({ ...mockCollection, id: page * 100 + index, title })),
      pagination: { current: page, total, totalItems: titles.length, perpage: 40 }
    })
    const titles = () => Array.from(document.querySelectorAll('.collections-item-title')).map(node => node.textContent)

    beforeEach(() => {
      vi.mocked(kinopub.getCollections).mockResolvedValue(list(['Delta', 'Alpha', 'Charlie', 'Bravo']))
      vi.mocked(kinopub.getCollectionItems).mockResolvedValue([
        mockItem, { ...mockItem, id: 2, title: 'Second', year: 2025 }
      ])
    })

    it('opens the menu with Back and Left while loading', () => {
      vi.mocked(kinopub.getCollections).mockImplementation(() => new Promise(() => {}))
      renderWithI18n(<CollectionsScreen {...mockProps} />)
      press(BACK)
      press(LEFT)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(2)
    })

    it('retries with OK after a failure', async () => {
      vi.mocked(kinopub.getCollections).mockRejectedValueOnce(new Error('down'))
      renderWithI18n(<CollectionsScreen {...mockProps} />)
      await waitFor(() => expect(focused()).toEqual(['Retry']))
      press(OK)
      await waitFor(() => expect(titles()).toHaveLength(4))
    })

    it('sorts A–Z from the toolbar without colour keys, over all pages', async () => {
      vi.mocked(kinopub.getCollections)
        .mockResolvedValueOnce(list(['Delta', 'Bravo'], 1, 2))
        .mockResolvedValueOnce(list(['Alpha'], 2, 2))
      renderWithI18n(<CollectionsScreen {...mockProps} />)
      await waitFor(() => expect(titles()).toEqual(['Delta', 'Bravo']))
      press(UP)
      await waitFor(() => expect(focused()).toEqual(['A–Z']))
      press(OK)
      await waitFor(() => expect(titles()).toEqual(['Alpha', 'Bravo', 'Delta']))
      press(RED)
      await waitFor(() => expect(titles()).toEqual(['Delta', 'Bravo', 'Alpha']))
    })

    it('returns from the items to the same collection', async () => {
      renderWithI18n(<CollectionsScreen {...mockProps} />)
      await waitFor(() => expect(titles()).toHaveLength(4))
      press(RIGHT)
      press(RIGHT)
      press(OK)
      await waitFor(() => expect(document.querySelectorAll('.movie-card')).toHaveLength(2))
      expect(screen.getByText('Charlie')).toBeDefined()
      press(BACK)
      await waitFor(() => expect(document.querySelector('.collections-item.focused')?.textContent).toContain('Charlie'))
      expect(mockProps.onNavigateToMenu).not.toHaveBeenCalled()
      press(BACK)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
    })

    it('goes back to the list while items are still loading', async () => {
      vi.mocked(kinopub.getCollectionItems).mockImplementation(() => new Promise(() => {}))
      renderWithI18n(<CollectionsScreen {...mockProps} />)
      await waitFor(() => expect(titles()).toHaveLength(4))
      press(OK)
      await waitFor(() => expect(document.querySelector('.spinner')).not.toBeNull())
      press(BACK)
      await waitFor(() => expect(titles()).toHaveLength(4))
    })

    it('sorts items with the colour keys', async () => {
      renderWithI18n(<CollectionsScreen {...mockProps} />)
      await waitFor(() => expect(titles()).toHaveLength(4))
      press(OK)
      await waitFor(() => expect(document.querySelectorAll('.movie-card')).toHaveLength(2))
      press(YELLOW)
      await waitFor(() => expect(document.querySelector('.movie-card')?.textContent).toContain('Second'))
      press(BLUE)
      await waitFor(() => expect(document.querySelector('.collections-hint-rating.active')).not.toBeNull())
    })

    it('restores the collection, item and order it reported', async () => {
      const onStateChange = vi.fn()
      const first = renderWithI18n(<CollectionsScreen {...mockProps} onStateChange={onStateChange} />)
      await waitFor(() => expect(titles()).toHaveLength(4))
      press(DOWN)
      press(OK)
      await waitFor(() => expect(document.querySelectorAll('.movie-card')).toHaveLength(2))
      press(RIGHT)
      await waitFor(() => expect(document.querySelector('.movie-card.focused')?.textContent).toContain('Second'))
      const saved = onStateChange.mock.calls[onStateChange.mock.calls.length - 1][0]
      first.unmount()

      renderWithI18n(<CollectionsScreen {...mockProps} initialState={saved} />)
      await waitFor(() => expect(document.querySelector('.movie-card.focused')?.textContent).toContain('Second'))
      press(BACK)
      await waitFor(() => expect(document.querySelector('.collections-item.focused')?.textContent).toContain('Bravo'))
      expect(kinopub.getCollections).toHaveBeenCalledTimes(1)
    })
  })
})
