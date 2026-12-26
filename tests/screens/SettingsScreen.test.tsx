import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { SettingsScreen } from '../../src/screens/SettingsScreen'
import { I18nProvider } from '../../src/i18n/context'
import { getLocalSettings, saveLocalSettings } from '../../src/storage'
import * as kinopub from '../../src/api/kinopub'

vi.mock('../../src/storage', async () => ({
  ...(await vi.importActual<typeof import('../../src/storage')>('../../src/storage')),
  getLocalSettings: vi.fn(() => ({ defaultQuality: 'auto', playerType: 'native', language: 'en', showContinueWatching: true, pinSideMenu: false })),
  saveLocalSettings: vi.fn(),
}))

vi.mock('../../src/preferredDefaults', () => ({
  applyPreferredDeviceDefaults: vi.fn(() => Promise.resolve()),
}))

vi.mock('../../src/api/kinopub', () => ({
  getDeviceInfo: vi.fn(() => Promise.resolve({
    id: 1,
    settings: {
      support4k: 1,
      supportHevc: 1,
      supportHdr: 0,
      supportSsl: 1,
      mixedPlaylist: 0,
      serverLocation: [],
      streamingType: [],
    }
  })),
  updateDeviceSettings: vi.fn(() => Promise.resolve()),
}))

function renderWithI18n(component: preact.ComponentChild) {
  return render(
    <I18nProvider>
      {component}
    </I18nProvider>
  )
}

describe('SettingsScreen', () => {
  const mockNavigateToMenu = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  describe('rendering', () => {
    it('shows title', async () => {
      renderWithI18n(
        <SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />
      )

      await waitFor(() => {
        expect(screen.getByText('Settings')).toBeDefined()
      })
    })

    it('renders settings screen container', async () => {
      renderWithI18n(
        <SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />
      )

      await waitFor(() => {
        const settingsScreen = document.querySelector('.settings-screen')
        expect(settingsScreen).toBeDefined()
      })
    })

    it('shows settings sections after loading', async () => {
      renderWithI18n(
        <SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />
      )

      await waitFor(() => {
        const sections = document.querySelectorAll('.settings-section')
        expect(sections.length).toBeGreaterThan(0)
      })
    })

    it('shows settings items', async () => {
      renderWithI18n(
        <SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />
      )

      await waitFor(() => {
        const items = document.querySelectorAll('.settings-item')
        expect(items.length).toBeGreaterThan(0)
      })
    })

    it('shows toggle controls for toggle settings', async () => {
      renderWithI18n(
        <SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />
      )

      await waitFor(() => {
        const toggles = document.querySelectorAll('.settings-toggle')
        expect(toggles.length).toBeGreaterThan(0)
      })
    })
  })

  describe('focus state', () => {
    it('shows focused state on first item', async () => {
      renderWithI18n(
        <SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />
      )

      await waitFor(() => {
        const focusedItem = document.querySelector('.settings-item.focused')
        expect(focusedItem).toBeDefined()
      })
    })
  })

  describe('error handling', () => {
    it('handles API error gracefully', async () => {
      vi.mocked(kinopub.getDeviceInfo).mockRejectedValueOnce(new Error('API Error'))

      renderWithI18n(
        <SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />
      )

      await waitFor(() => {
        const settingsScreen = document.querySelector('.settings-screen')
        expect(settingsScreen).toBeDefined()
      })
    })
  })

  describe('remote control', () => {
    const press = (keyCode: number) => fireEvent.keyDown(document, { keyCode })
    const focused = () => Array.from(document.querySelectorAll('.focused')).map(node => node.textContent)
    const [LEFT, RIGHT, DOWN, OK, BACK] = [37, 39, 40, 13, 461]

    const show = () => renderWithI18n(<SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />)
    const ready = () => waitFor(() => expect(focused()).toEqual(['4K SupportOn']))

    it('opens the menu with Back and Left while loading', () => {
      vi.mocked(kinopub.getDeviceInfo).mockImplementationOnce(() => new Promise(() => {}))
      show()
      expect(document.querySelector('.settings-item.focused')).not.toBeNull()
      press(BACK)
      press(LEFT)
      expect(mockNavigateToMenu).toHaveBeenCalledTimes(2)
      press(OK)
      expect(kinopub.updateDeviceSettings).not.toHaveBeenCalled()
    })

    it('reloads the device settings with OK after a failure', async () => {
      vi.mocked(kinopub.getDeviceInfo).mockRejectedValueOnce(new Error('down'))
      show()
      await waitFor(() => expect(focused()).toEqual(['Retry']))
      expect(screen.getByText('Language')).toBeDefined()
      press(OK)
      await ready()
    })

    it('saves a toggle, and takes it back when the server refuses', async () => {
      show()
      await ready()
      vi.mocked(kinopub.updateDeviceSettings).mockRejectedValueOnce(new Error('down'))
      press(OK)
      await waitFor(() => expect(focused()).toEqual(['4K SupportOff']))
      expect(kinopub.updateDeviceSettings).toHaveBeenCalledWith(1, { support4k: 0 })
      await ready()
      expect(screen.getByRole('status').textContent).toContain('Try again')
    })

    it('closes an option list with Back before opening the menu', async () => {
      show()
      await ready()
      press(RIGHT)
      press(DOWN)
      press(OK)
      await waitFor(() => expect(document.querySelector('.ui-option.checked.focused')?.textContent).toBe('Native (webOS)'))
      press(BACK)
      await waitFor(() => expect(document.querySelector('.ui-option')).toBeNull())
      expect(mockNavigateToMenu).not.toHaveBeenCalled()
      press(BACK)
      expect(mockNavigateToMenu).toHaveBeenCalledTimes(1)
    })
  })

  it('sets the default voice-over and subtitles', () => {
    renderWithI18n(<SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />)
    fireEvent.click(screen.getByText('Default audio'))
    fireEvent.click(screen.getByText('Оригинал'))
    expect(saveLocalSettings).toHaveBeenLastCalledWith({ defaultAudio: expect.objectContaining({ type: { title: 'Оригинал' } }) })
    fireEvent.click(screen.getByText('Default subtitles'))
    fireEvent.click(screen.getByText('Русский + English'))
    expect(saveLocalSettings).toHaveBeenLastCalledWith({
      defaultSubtitles: { main: expect.objectContaining({ lang: 'rus' }), additional: expect.objectContaining({ lang: 'eng' }) }
    })
  })

  it('offers a studio that was chosen in the player', () => {
    vi.mocked(getLocalSettings).mockReturnValue({
      ...getLocalSettings(), defaultAudio: { lang: 'rus', type: { title: 'Многоголосый' }, author: { title: 'LostFilm' } }
    })
    renderWithI18n(<SettingsScreen onNavigateToMenu={mockNavigateToMenu} isActive={true} />)
    expect(screen.getByText('Многоголосый, LostFilm (RUS)')).toBeDefined()
  })
})
