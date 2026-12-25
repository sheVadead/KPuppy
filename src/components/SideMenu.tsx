import { ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { useI18n } from '../i18n'
import { Translations } from '../i18n/translations'
import { getLocalSettings } from '../storage'
import {
  HomeIcon, SearchIcon, BookmarkIcon, CollectionIcon, HistoryIcon, FilmIcon, TvIcon,
  MicIcon, GlassesIcon, VideoIcon, RadioIcon, LiveIcon, SettingsIcon, UserIcon, BellIcon, TicketIcon
} from './Icons'
import '../styles/sidemenu.css'

export interface MenuItem {
  id: string
  Icon: ComponentType<{ size?: number; color?: string }>
  labelKey: keyof Translations
}

/**
 * All sections are visible at once when the menu is open. The first column
 * doubles as the collapsed rail; the second one slides out next to it.
 * The flat order (column 1, then column 2) defines the menu indices.
 */
const PRIMARY_ITEMS: MenuItem[] = [
  { id: 'home', Icon: HomeIcon, labelKey: 'menuHome' },
  { id: 'mycinema', Icon: TicketIcon, labelKey: 'menuMyCinema' },
  { id: 'search', Icon: SearchIcon, labelKey: 'menuSearch' },
  { id: 'movies', Icon: FilmIcon, labelKey: 'menuMovies' },
  { id: 'series', Icon: TvIcon, labelKey: 'menuSeries' },
  { id: 'livetv', Icon: LiveIcon, labelKey: 'menuLiveTV' },
  { id: 'collections', Icon: CollectionIcon, labelKey: 'menuCollections' },
]

const SECONDARY_GROUPS: MenuItem[][] = [
  [
    { id: 'watching', Icon: BellIcon, labelKey: 'menuWatching' },
    { id: 'bookmarks', Icon: BookmarkIcon, labelKey: 'menuBookmarks' },
    { id: 'history', Icon: HistoryIcon, labelKey: 'menuHistory' },
  ],
  [
    { id: 'docs', Icon: VideoIcon, labelKey: 'menuDocs' },
    { id: 'tvshows', Icon: RadioIcon, labelKey: 'menuTvShows' },
    { id: 'concerts', Icon: MicIcon, labelKey: 'menuConcerts' },
    { id: '3d', Icon: GlassesIcon, labelKey: 'menu3D' },
  ],
  [
    { id: 'settings', Icon: SettingsIcon, labelKey: 'menuSettings' },
    { id: 'user', Icon: UserIcon, labelKey: 'menuProfile' },
  ],
]

const ALL_ITEMS: MenuItem[] = SECONDARY_GROUPS.reduce((all, group) => all.concat(group), PRIMARY_ITEMS)
const PRIMARY_COUNT = PRIMARY_ITEMS.length

export const ALL_MENU_ITEMS_COUNT = ALL_ITEMS.length

export function getMenuIdByIndex(index: number): string | undefined {
  return ALL_ITEMS[index]?.id
}

export function getMenuIndexById(id: string): number {
  return Math.max(0, ALL_ITEMS.findIndex(item => item.id === id))
}

export type MenuDirection = 'up' | 'down' | 'left' | 'right'

/** Next focused index, or null when the move leaves the menu for the content. */
export function moveMenuFocus(index: number, direction: MenuDirection): number | null {
  const inPrimary = index < PRIMARY_COUNT
  const first = inPrimary ? 0 : PRIMARY_COUNT
  const count = inPrimary ? PRIMARY_COUNT : ALL_MENU_ITEMS_COUNT - PRIMARY_COUNT
  const row = index - first
  switch (direction) {
    // Columns wrap: the last entries are one step up from the first one.
    case 'up': return first + (row + count - 1) % count
    case 'down': return first + (row + 1) % count
    case 'left': return inPrimary ? index : Math.min(PRIMARY_COUNT - 1, row)
    case 'right': return inPrimary ? Math.min(ALL_MENU_ITEMS_COUNT - 1, PRIMARY_COUNT + row) : null
  }
}

interface SideMenuProps {
  selectedId: string
  focusedIndex: number | null
  onSelect: (id: string) => void
}

export function SideMenu({ selectedId, focusedIndex, onSelect }: SideMenuProps) {
  const { t } = useI18n()
  const [pinSideMenu, setPinSideMenu] = useState(() => getLocalSettings().pinSideMenu)
  const [pointerActive, setPointerActive] = useState(false)
  const isOpen = focusedIndex !== null
  const showLabels = pinSideMenu || isOpen

  useEffect(() => {
    const sync = () => setPinSideMenu(getLocalSettings().pinSideMenu)
    window.addEventListener('kpuppy-settings-changed', sync)
    return () => window.removeEventListener('kpuppy-settings-changed', sync)
  }, [])

  useEffect(() => {
    // webOS can hide the Magic Remote cursor without clearing CSS :hover.
    // Once keyboard/D-pad navigation resumes, suppress that stale hover until
    // the pointer actually moves over the menu again.
    const handleKeyDown = () => setPointerActive(false)
    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [])

  // Opening the menu overlays the screen; only pinning changes the content width
  // (no window.resize, no ResizeObserver on webOS).
  useEffect(() => {
    const fire = () => window.dispatchEvent(new Event('kpuppy-content-resize'))
    fire()
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(fire)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [pinSideMenu])

  const renderMenuItem = (item: MenuItem, index: number) => {
    const isFocused = focusedIndex === index
    const isSelected = selectedId === item.id
    const { Icon } = item
    return (
      <li
        key={item.id}
        class={`side-menu-item ${isFocused ? 'focused' : ''} ${isSelected ? 'selected' : ''}`}
        onClick={() => onSelect(item.id)}
      >
        <span class="side-menu-icon"><Icon size={34} /></span>
        {(index < PRIMARY_COUNT ? showLabels : isOpen) && (
          <span class="side-menu-label">{t[item.labelKey]}</span>
        )}
      </li>
    )
  }

  // A section from the second column still shows where the user is.
  const selectedIndex = getMenuIndexById(selectedId)
  const SelectedIcon = selectedIndex >= PRIMARY_COUNT ? ALL_ITEMS[selectedIndex].Icon : null

  let index = PRIMARY_COUNT
  return (
    <nav
      class={`side-menu ${showLabels ? 'expanded' : ''} ${isOpen ? 'open' : ''} ${pinSideMenu ? 'pinned' : ''} ${pointerActive ? 'pointer-active' : ''}`}
      onMouseMove={() => setPointerActive(true)}
    >
      <div class="side-menu-dim" aria-hidden="true" />
      <div class="side-menu-secondary" aria-hidden={!isOpen}>
        {SECONDARY_GROUPS.map(group => (
          <ul class="side-menu-group" key={group[0].id}>
            {group.map(item => renderMenuItem(item, index++))}
          </ul>
        ))}
      </div>
      <div class="side-menu-primary">
        <div class="side-menu-logo">{showLabels ? t.appName : 'K'}</div>
        <ul class="side-menu-items">
          {PRIMARY_ITEMS.map(renderMenuItem)}
        </ul>
        {SelectedIcon && !isOpen && (
          <div class="side-menu-current" onClick={() => onSelect(selectedId)}>
            <span class="side-menu-icon"><SelectedIcon size={34} /></span>
            {showLabels && <span class="side-menu-label">{t[ALL_ITEMS[selectedIndex].labelKey]}</span>}
          </div>
        )}
      </div>
    </nav>
  )
}
