import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/preact'
import { h } from 'preact'
import { PlayerScreen } from '../../src/screens/PlayerScreen'
import type { Audio } from '../../src/api/kinopub'
import { I18nProvider } from '../../src/i18n/context'
import { getLocalSettings, getSavedAudioPreference, saveAudioPreference, saveLocalSettings } from '../../src/storage'

const KEY = { UP: 38, DOWN: 40, OK: 13, GREEN: 404 }
const audio = (id: number, type: string, author: string | null, lang = 'rus') => ({
  id, index: id, codec: 'aac', channels: 2, lang, type: { title: type }, author: author ? { title: author } : null
}) as unknown as Audio
const audios = [audio(1, 'Дубляж', null), audio(2, 'Многоголосый', 'LostFilm'), audio(3, 'Оригинал', null, 'eng')]

const press = (...keys: number[]) => keys.forEach(keyCode => fireEvent.keyDown(document, { keyCode }))
const focused = () => document.querySelector('.player-panel-item.focused')?.textContent
const player = (initialAudioIndex: number, itemId = 7) => (
  <I18nProvider>
    <PlayerScreen
      url="https://example.com/master-v1a1.m3u8" title="T" itemId={itemId} audios={audios}
      initialAudioIndex={initialAudioIndex} onBack={vi.fn()}
    />
  </I18nProvider>
)

describe('default voice-over', () => {
  beforeEach(() => localStorage.clear())
  afterEach(cleanup)

  it('is set and removed under the list of tracks', () => {
    render(player(1))
    press(KEY.GREEN, KEY.DOWN, KEY.DOWN)
    expect(focused()).toBe('Use for all titlesМногоголосый, LostFilm (RUS)Off')
    press(KEY.OK)
    expect(focused()).toContain('On')
    expect(getLocalSettings().defaultAudio).toMatchObject({ lang: 'rus', author: { title: 'LostFilm' } })
    expect(getSavedAudioPreference(7)?.id).toBe(2)

    press(KEY.OK)
    expect(getLocalSettings().defaultAudio).toBeNull()
    expect(getSavedAudioPreference(7)?.id).toBe(2)
  })

  it('does not become a choice of the title by itself', () => {
    saveLocalSettings({ defaultAudio: { lang: 'rus', type: { title: 'Многоголосый' }, author: { title: 'LostFilm' } } })
    render(player(1))
    expect(getSavedAudioPreference(7)).toBeNull()
  })

  it('leaves the choice of the title alone when an episode lacks it', () => {
    saveAudioPreference(7, audio(9, 'Многоголосый', 'HDrezka'))
    render(player(1))
    expect(getSavedAudioPreference(7)?.name).toContain('HDrezka')
  })

  it('is not offered for streams without an item', () => {
    render(player(0, 0))
    press(KEY.GREEN)
    expect(document.querySelectorAll('.player-panel-item')).toHaveLength(3)
  })
})
