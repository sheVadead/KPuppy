import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { SideMenu, getMenuIdByIndex, getMenuIndexById, ALL_MENU_ITEMS_COUNT, moveMenuFocus } from '../../src/components/SideMenu'
import { I18nProvider } from '../../src/i18n/context'

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

describe('SideMenu', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('rendering', () => {
    it('renders all menu items', () => {
      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={null} onSelect={() => {}} />
      )

      expect(screen.getByText('K')).toBeDefined()
    })

    it('shows collapsed logo when not expanded', () => {
      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={null} onSelect={() => {}} />
      )

      expect(screen.getByText('K')).toBeDefined()
    })

    it('shows full app name when expanded', () => {
      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={0} onSelect={() => {}} />
      )

      expect(screen.getByText('KPuppy')).toBeDefined()
    })

    it('shows menu labels when expanded', () => {
      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={0} onSelect={() => {}} />
      )

      expect(screen.getByText('Home')).toBeDefined()
      expect(screen.getByText('Search')).toBeDefined()
      expect(screen.getByText('Settings')).toBeDefined()
    })

    it('keeps labels visible when pinSideMenu is on and menu unfocused', () => {
      localStorage.setItem(
        'kpuppy_settings',
        JSON.stringify({ pinSideMenu: true })
      )
      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={null} onSelect={() => {}} />
      )

      expect(screen.getByText('KPuppy')).toBeDefined()
      expect(screen.getByText('Home')).toBeDefined()
    })

    it('hides menu labels when collapsed', () => {
      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={null} onSelect={() => {}} />
      )

      expect(screen.queryByText('Home')).toBeNull()
      expect(screen.queryByText('Search')).toBeNull()
    })
  })

  describe('selection state', () => {
    it('marks selected item with selected class', () => {
      const { container } = renderWithI18n(
        <SideMenu selectedId="search" focusedIndex={0} onSelect={() => {}} />
      )

      const selectedItem = container.querySelector('.side-menu-item.selected')
      expect(selectedItem).not.toBeNull()
      expect(selectedItem?.textContent).toContain('Search')
    })

    it('marks focused item with focused class', () => {
      const { container } = renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={2} onSelect={() => {}} />
      )

      const focusedItems = container.querySelectorAll('.side-menu-item.focused')
      expect(focusedItems.length).toBe(1)
    })

    it('does not mark any item as focused when focusedIndex is null', () => {
      const { container } = renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={null} onSelect={() => {}} />
      )

      const focusedItems = container.querySelectorAll('.side-menu-item.focused')
      expect(focusedItems.length).toBe(0)
    })

    it('clears stale pointer hover mode when keyboard navigation resumes', () => {
      const { container } = renderWithI18n(
        <SideMenu selectedId="movies" focusedIndex={null} onSelect={() => {}} />
      )

      const menu = container.querySelector('.side-menu') as HTMLElement
      fireEvent.mouseMove(menu)
      expect(menu.classList.contains('pointer-active')).toBe(true)

      fireEvent.keyDown(document, { keyCode: 40 })
      expect(menu.classList.contains('pointer-active')).toBe(false)
    })
  })

  describe('interactions', () => {
    it('calls onSelect with correct id when menu item is clicked', () => {
      const onSelect = vi.fn()

      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={0} onSelect={onSelect} />
      )

      fireEvent.click(screen.getByText('Search'))

      expect(onSelect).toHaveBeenCalledWith('search')
    })

    it('calls onSelect for settings', () => {
      const onSelect = vi.fn()

      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={0} onSelect={onSelect} />
      )

      fireEvent.click(screen.getByText('Settings'))

      expect(onSelect).toHaveBeenCalledWith('settings')
    })

    it('calls onSelect for profile', () => {
      const onSelect = vi.fn()

      renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={0} onSelect={onSelect} />
      )

      fireEvent.click(screen.getByText('Profile'))

      expect(onSelect).toHaveBeenCalledWith('user')
    })
  })

  describe('expanded state', () => {
    it('adds expanded class when focusedIndex is not null', () => {
      const { container } = renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={0} onSelect={() => {}} />
      )

      const menu = container.querySelector('.side-menu')
      expect(menu?.className).toContain('expanded')
    })

    it('does not have expanded class when focusedIndex is null', () => {
      const { container } = renderWithI18n(
        <SideMenu selectedId="home" focusedIndex={null} onSelect={() => {}} />
      )

      const menu = container.querySelector('.side-menu')
      expect(menu?.className).not.toContain('expanded')
    })
  })
})

describe('getMenuIdByIndex', () => {
  it('returns home for index 0', () => {
    expect(getMenuIdByIndex(0)).toBe('home')
  })

  it('returns my cinema, then search', () => {
    expect(getMenuIdByIndex(1)).toBe('mycinema')
    expect(getMenuIdByIndex(2)).toBe('search')
  })

  it('keeps the main sections in the first column', () => {
    expect([3, 4, 5, 6].map(getMenuIdByIndex)).toEqual(['movies', 'series', 'livetv', 'collections'])
  })

  it('puts personal lists, other catalogues and settings in the second column', () => {
    expect([7, 8, 9].map(getMenuIdByIndex)).toEqual(['watching', 'bookmarks', 'history'])
    expect([10, 11, 12, 13].map(getMenuIdByIndex)).toEqual(['docs', 'tvshows', 'concerts', '3d'])
    expect(getMenuIdByIndex(14)).toBe('settings')
  })

  it('maps menu ids back to indices', () => {
    expect(getMenuIndexById('home')).toBe(0)
    expect(getMenuIndexById('livetv')).toBe(5)
    expect(getMenuIndexById('user')).toBe(ALL_MENU_ITEMS_COUNT - 1)
    expect(getMenuIndexById('missing')).toBe(0)
  })

  it('returns user for last index', () => {
    expect(getMenuIdByIndex(ALL_MENU_ITEMS_COUNT - 1)).toBe('user')
  })

  it('returns undefined for out of bounds index', () => {
    expect(getMenuIdByIndex(100)).toBeUndefined()
  })

  it('returns undefined for negative index', () => {
    expect(getMenuIdByIndex(-1)).toBeUndefined()
  })
})

describe('menu constants', () => {
  it('ALL_MENU_ITEMS_COUNT includes user', () => {
    expect(ALL_MENU_ITEMS_COUNT).toBe(16)
  })
})

describe('moveMenuFocus', () => {
  const at = (id: string) => getMenuIndexById(id)

  it('wraps inside a column', () => {
    expect(moveMenuFocus(at('home'), 'up')).toBe(at('collections'))
    expect(moveMenuFocus(at('collections'), 'down')).toBe(at('home'))
    expect(moveMenuFocus(at('watching'), 'up')).toBe(at('user'))
  })

  it('moves between columns on the same row, then to the content', () => {
    expect(moveMenuFocus(at('mycinema'), 'right')).toBe(at('bookmarks'))
    expect(moveMenuFocus(at('bookmarks'), 'left')).toBe(at('mycinema'))
    expect(moveMenuFocus(at('user'), 'left')).toBe(at('collections'))
    expect(moveMenuFocus(at('user'), 'right')).toBeNull()
    expect(moveMenuFocus(at('home'), 'left')).toBe(at('home'))
  })

  it('reaches every section', () => {
    const seen = new Set<number>([0])
    const queue = [0]
    while (queue.length) {
      const index = queue.pop()!
      for (const direction of ['up', 'down', 'left', 'right'] as const) {
        const next = moveMenuFocus(index, direction)
        if (next !== null && !seen.has(next)) { seen.add(next); queue.push(next) }
      }
    }
    expect(seen.size).toBe(ALL_MENU_ITEMS_COUNT)
  })
})
