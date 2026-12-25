import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/preact'
import { h } from 'preact'
import { NewEpisodesScreen } from '../../src/screens/NewEpisodesScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', () => ({
  getWatchingSerials: vi.fn(),
  enrichMovieItemsMeta: vi.fn(async (items: unknown[]) => items),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

const mockWatchingItem = {
  id: 1,
  title: 'Test Series',
  type: 'serial',
  subtype: '',
  posters: { small: '', medium: '', big: '' },
  year: 2024,
  total: 10,
  watched: 5,
  new: 3,
}

describe('NewEpisodesScreen', () => {
  const mockProps = {
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(kinopub.getWatchingSerials).mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
  })

  describe('loading state', () => {
    it('shows loading spinner initially', () => {
      vi.mocked(kinopub.getWatchingSerials).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<NewEpisodesScreen {...mockProps} />)

      expect(document.querySelector('.spinner')).not.toBeNull()
    })

    it('shows watching title during loading', () => {
      vi.mocked(kinopub.getWatchingSerials).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<NewEpisodesScreen {...mockProps} />)

      expect(screen.getByText("I'm Watching")).toBeDefined()
    })
  })

  describe('content display', () => {
    it('fetches watching serials on mount', async () => {
      renderWithI18n(<NewEpisodesScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getWatchingSerials).toHaveBeenCalled()
      })
    })

    it('renders category screen container after loading', async () => {
      vi.mocked(kinopub.getWatchingSerials).mockResolvedValue([mockWatchingItem])

      renderWithI18n(<NewEpisodesScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-screen')).toBeDefined()
      })
    })

    it('filters to only show items with new episodes', async () => {
      const itemWithNoNew = { ...mockWatchingItem, id: 2, new: 0 }
      vi.mocked(kinopub.getWatchingSerials).mockResolvedValue([mockWatchingItem, itemWithNoNew])

      renderWithI18n(<NewEpisodesScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Test Series')).toBeDefined()
      })
    })

    it('shows no items message when no new episodes', async () => {
      vi.mocked(kinopub.getWatchingSerials).mockResolvedValue([])

      renderWithI18n(<NewEpisodesScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.category-empty')).toBeDefined()
      })
    })
  })

  describe('error handling', () => {
    it('handles API error gracefully', async () => {
      vi.mocked(kinopub.getWatchingSerials).mockRejectedValue(new Error('API Error'))

      renderWithI18n(<NewEpisodesScreen {...mockProps} />)

      await waitFor(() => {
        const screen = document.querySelector('.category-screen')
        expect(screen).toBeDefined()
      })
    })
  })

  describe('remote control', () => {
    const press = (keyCode: number) => act(() => { fireEvent.keyDown(document, { keyCode }) })

    it('answers Back while loading', () => {
      vi.mocked(kinopub.getWatchingSerials).mockImplementation(() => new Promise(() => {}))
      renderWithI18n(<NewEpisodesScreen {...mockProps} />)
      press(461)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
    })

    it('shows how many episodes are new and opens the title', async () => {
      vi.mocked(kinopub.getWatchingSerials).mockResolvedValue([mockWatchingItem])
      renderWithI18n(<NewEpisodesScreen {...mockProps} />)
      await waitFor(() => expect(document.querySelector('.movie-card.focused')).not.toBeNull())
      expect(document.querySelector('.movie-card-badge')?.textContent).toBe('3 new')
      press(13)
      expect(mockProps.onSelectItem).toHaveBeenCalledWith(1, expect.objectContaining({ title: 'Test Series' }))
      press(461)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
    })

    it('has a focused button when there is nothing new', async () => {
      renderWithI18n(<NewEpisodesScreen {...mockProps} />)
      const button = await screen.findByRole('button', { name: 'Open menu' })
      expect(button.classList.contains('focused')).toBe(true)
      press(39)
      press(13)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
    })

    it('retries after an error', async () => {
      vi.mocked(kinopub.getWatchingSerials).mockRejectedValueOnce(new Error('offline'))
      renderWithI18n(<NewEpisodesScreen {...mockProps} />)
      await screen.findByRole('button', { name: 'Retry' })
      vi.mocked(kinopub.getWatchingSerials).mockResolvedValue([mockWatchingItem])
      press(13)
      await waitFor(() => expect(document.querySelector('.movie-card.focused')).not.toBeNull())
    })
  })
})
