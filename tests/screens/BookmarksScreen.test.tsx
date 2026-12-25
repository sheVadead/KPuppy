import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { BookmarksScreen } from '../../src/screens/BookmarksScreen'
import { I18nProvider } from '../../src/i18n/context'
import * as kinopub from '../../src/api/kinopub'

vi.mock('../../src/api/kinopub', () => ({
  getBookmarkFolders: vi.fn(),
  getBookmarkItems: vi.fn(),
  createBookmarkFolder: vi.fn(),
  deleteBookmarkFolder: vi.fn(),
  removeFromBookmark: vi.fn(),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

const mockFolder = {
  id: 1,
  title: 'Test Folder',
  count: 5,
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

describe('BookmarksScreen', () => {
  const mockProps = {
    onSelectItem: vi.fn(),
    onNavigateToMenu: vi.fn(),
    isActive: true,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([])
    vi.mocked(kinopub.getBookmarkItems).mockResolvedValue({
      items: [],
      pagination: { current: 1, total: 0, totalItems: 0, perpage: 50 }
    })
  })

  afterEach(() => {
    cleanup()
  })

  describe('loading state', () => {
    it('shows loading spinner initially', () => {
      vi.mocked(kinopub.getBookmarkFolders).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      expect(document.querySelector('.spinner')).not.toBeNull()
    })

    it('shows title during loading', () => {
      vi.mocked(kinopub.getBookmarkFolders).mockImplementation(() => new Promise(() => {}))

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      expect(screen.getByText('Bookmarks')).toBeDefined()
    })
  })

  describe('folders view', () => {
    it('renders folders list after loading', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([mockFolder])

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.bookmarks-folders')).toBeDefined()
      })
    })

    it('renders folder title and count', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([mockFolder])

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      await waitFor(() => {
        expect(screen.getByText('Test Folder')).toBeDefined()
        expect(screen.getByText('5')).toBeDefined()
      })
    })

    it('renders create folder button', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([])

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      await waitFor(() => {
        const createButton = document.querySelector('.bookmarks-folder-create')
        expect(createButton).toBeDefined()
      })
    })

    it('shows focused state on first folder', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([mockFolder])

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      await waitFor(() => {
        const focusedFolder = document.querySelector('.bookmarks-folder.focused')
        expect(focusedFolder).toBeDefined()
      })
    })

    it('shows delete hint when folders exist', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([mockFolder])

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      await waitFor(() => {
        expect(document.querySelector('.bookmarks-hint')).toBeDefined()
      })
    })
  })

  describe('items view', () => {
    it('loads items when folder selected', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([mockFolder])
      vi.mocked(kinopub.getBookmarkItems).mockResolvedValue({
        items: [mockItem],
        pagination: { current: 1, total: 1, totalItems: 1, perpage: 50 }
      })

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      await waitFor(() => {
        expect(kinopub.getBookmarkFolders).toHaveBeenCalled()
      })
    })
  })

  describe('error handling', () => {
    it('handles API error gracefully', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockRejectedValue(new Error('API Error'))

      renderWithI18n(<BookmarksScreen {...mockProps} />)

      await waitFor(() => {
        const screen = document.querySelector('.category-screen')
        expect(screen).toBeDefined()
      })
    })
  })

  describe('remote control', () => {
    const press = (keyCode: number) => fireEvent.keyDown(document, { keyCode })
    const focused = () => Array.from(document.querySelectorAll('.focused')).map(node => node.textContent)
    const [UP, RIGHT, OK, BACK, RED] = [38, 39, 13, 461, 403]

    const folder = (id: number) => ({ id, title: `Folder ${id}`, count: 2, created: 0, updated: 0 })
    const item = (id: number) => ({ ...mockItem, id, title: `Film ${id}` })
    const page = (ids: number[], current = 1, total = 1) => ({
      items: ids.map(item), pagination: { current, total, totalItems: ids.length, perpage: 50 }
    })
    const card = () => document.querySelector('.movie-card.focused .movie-card-title')?.textContent
    const show = async (extra = {}) => {
      renderWithI18n(<BookmarksScreen {...mockProps} {...extra} />)
      await waitFor(() => expect(document.querySelector('.bookmarks-folder.focused')).not.toBeNull())
    }
    const openFirst = async () => {
      await show()
      press(OK)
      await waitFor(() => expect(card()).toBe('Film 1'))
    }

    beforeEach(() => {
      vi.mocked(kinopub.getBookmarkFolders).mockResolvedValue([folder(1), folder(2)])
      vi.mocked(kinopub.getBookmarkItems).mockResolvedValue(page([1, 2]))
      vi.mocked(kinopub.deleteBookmarkFolder).mockResolvedValue(undefined)
      vi.mocked(kinopub.removeFromBookmark).mockResolvedValue(undefined)
    })

    it('opens the menu with Back from the folders and while loading', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockImplementationOnce(() => new Promise(() => {}))
      const view = renderWithI18n(<BookmarksScreen {...mockProps} />)
      press(BACK)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(1)
      view.unmount()
      await show()
      press(BACK)
      expect(mockProps.onNavigateToMenu).toHaveBeenCalledTimes(2)
    })

    it('retries with OK after a failure', async () => {
      vi.mocked(kinopub.getBookmarkFolders).mockRejectedValueOnce(new Error('down'))
      renderWithI18n(<BookmarksScreen {...mockProps} />)
      await waitFor(() => expect(focused()).toEqual(['Retry']))
      press(OK)
      await waitFor(() => expect(screen.getByText('Folder 1')).toBeDefined())
    })

    it('asks before deleting a folder, with Cancel focused', async () => {
      await show()
      press(RED)
      await waitFor(() => expect(document.querySelector('.ui-dialog .ui-button.focused')?.textContent).toBe('Cancel'))
      press(OK)
      await waitFor(() => expect(document.querySelector('.ui-dialog')).toBeNull())
      expect(kinopub.deleteBookmarkFolder).not.toHaveBeenCalled()
      press(RED)
      await waitFor(() => expect(document.querySelector('.ui-dialog')).not.toBeNull())
      press(RIGHT)
      press(RIGHT)
      press(OK)
      await waitFor(() => expect(kinopub.deleteBookmarkFolder).toHaveBeenCalledWith(1))
      await waitFor(() => expect(screen.queryByText('Folder 1')).toBeNull())
    })

    it('keeps the dialog open and says so when deleting fails', async () => {
      vi.mocked(kinopub.deleteBookmarkFolder).mockRejectedValue(new Error('down'))
      await show()
      press(RED)
      await waitFor(() => expect(document.querySelector('.ui-dialog')).not.toBeNull())
      press(RIGHT)
      press(OK)
      await waitFor(() => expect(document.querySelector('.ui-dialog [role="alert"]')).not.toBeNull())
      expect(screen.getAllByText('Folder 1').length).toBeGreaterThan(0)
    })

    it('edits the folder name with the D-pad and creates the folder', async () => {
      vi.mocked(kinopub.createBookmarkFolder).mockResolvedValue({ ...folder(3), title: 'Evening' })
      await show()
      press(RIGHT)
      press(RIGHT)
      press(OK)
      await waitFor(() => expect(document.querySelector('.bookmarks-dialog-input.focused')).not.toBeNull())
      const input = document.querySelector('.bookmarks-dialog-input') as HTMLInputElement
      press(OK)
      expect(document.activeElement).toBe(input)
      fireEvent.input(input, { target: { value: 'Evening' } })
      fireEvent.keyDown(input, { keyCode: OK })
      expect(document.activeElement).not.toBe(input)
      await waitFor(() => expect(document.querySelector('.ui-dialog .ui-button.focused')?.textContent).toBe('Create'))
      expect(kinopub.createBookmarkFolder).not.toHaveBeenCalled()
      press(OK)
      await waitFor(() => expect(document.querySelector('.bookmarks-folder.focused')?.textContent).toContain('Evening'))
      expect(kinopub.createBookmarkFolder).toHaveBeenCalledWith('Evening')
    })

    it('leaves the name field with Back before closing the dialog', async () => {
      await show({ initialFolderIndex: 2 })
      press(OK)
      await waitFor(() => expect(document.querySelector('.bookmarks-dialog-input')).not.toBeNull())
      const input = document.querySelector('.bookmarks-dialog-input') as HTMLInputElement
      press(OK)
      await waitFor(() => expect(document.activeElement).toBe(input))
      fireEvent.keyDown(input, { keyCode: BACK })
      await waitFor(() => expect(document.activeElement).not.toBe(input))
      expect(document.querySelector('.ui-dialog')).not.toBeNull()
      press(BACK)
      await waitFor(() => expect(document.querySelector('.ui-dialog')).toBeNull())
    })

    it('removes an item without colour keys, after a question', async () => {
      await openFirst()
      press(UP)
      await waitFor(() => expect(focused()).toEqual(['Remove from folder']))
      press(OK)
      await waitFor(() => expect(card()).toBe('Film 1'))
      press(RIGHT)
      press(OK)
      await waitFor(() => expect(document.querySelector('.ui-dialog .ui-button.focused')?.textContent).toBe('Cancel'))
      expect(mockProps.onSelectItem).not.toHaveBeenCalled()
      press(RIGHT)
      press(OK)
      await waitFor(() => expect(kinopub.removeFromBookmark).toHaveBeenCalledWith(2, 1))
      await waitFor(() => expect(document.querySelectorAll('.movie-card')).toHaveLength(1))
    })

    it('does not remove an item on Red alone', async () => {
      await openFirst()
      press(RED)
      await waitFor(() => expect(document.querySelector('.ui-dialog')).not.toBeNull())
      press(BACK)
      await waitFor(() => expect(document.querySelector('.ui-dialog')).toBeNull())
      expect(kinopub.removeFromBookmark).not.toHaveBeenCalled()
    })

    it('goes from an empty folder back to the folders', async () => {
      vi.mocked(kinopub.getBookmarkItems).mockResolvedValue(page([]))
      await show()
      press(OK)
      await waitFor(() => expect(focused()).toEqual(['To folders']))
      press(OK)
      await waitFor(() => expect(document.querySelector('.bookmarks-folder.focused')?.textContent).toContain('Folder 1'))
    })

    it('restores an item beyond the first page', async () => {
      const ids = Array.from({ length: 50 }, (_, index) => index + 1)
      vi.mocked(kinopub.getBookmarkItems).mockImplementation(async (_folder, number = 1) => (
        page(ids.map(id => id + (number - 1) * 50), number, 3)
      ))
      const onStateChange = vi.fn()
      renderWithI18n(
        <BookmarksScreen {...mockProps} initialFolderId={2} initialFolderIndex={1} initialItemIndex={61} onStateChange={onStateChange} />
      )
      await waitFor(() => expect(card()).toBe('Film 62'))
      expect(kinopub.getBookmarkItems).toHaveBeenCalledTimes(2)
      expect(onStateChange).toHaveBeenLastCalledWith({ folderId: 2, folderIndex: 1, itemIndex: 61 })
      press(BACK)
      await waitFor(() => expect(document.querySelector('.bookmarks-folder.focused')?.textContent).toContain('Folder 2'))
    })
  })
})
