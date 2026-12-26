import { useState, useEffect, useCallback, useMemo, useRef } from 'preact/hooks'
import { getDeviceInfo, updateDeviceSettings, DeviceSettings, SelectOption } from '../api/kinopub'
import { getLocalSettings, saveLocalSettings, VideoQuality, PlayerType } from '../storage'
import type { DefaultAudio, SavedSubtitlePreference } from '../storage'
import { applyPreferredDeviceDefaults } from '../preferredDefaults'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { useKeyboardNavigation } from '../hooks'
import { useI18n, Language } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import {
  COMMON_AUDIO_DEFAULTS,
  COMMON_SUBTITLE_DEFAULTS,
  defaultAudioLabel,
  defaultSubtitlesLabel,
  sameDefaultAudio,
  sameDefaultSubtitles
} from '../utils/trackDefaults'
import '../styles/sections.css'
import '../styles/settings.css'

const QUALITY_OPTIONS: { id: VideoQuality; labelKey: keyof typeof import('../i18n/translations').translations.en }[] = [
  { id: 'auto', labelKey: 'qualityAuto' },
  { id: '2160p', labelKey: 'quality4k' },
  { id: '1080p', labelKey: 'quality1080p' },
  { id: '720p', labelKey: 'quality720p' },
  { id: '480p', labelKey: 'quality480p' },
]

const PLAYER_OPTIONS: { id: PlayerType; labelKey: keyof typeof import('../i18n/translations').translations.en }[] = [
  { id: 'native', labelKey: 'playerNative' },
  { id: 'builtin', labelKey: 'playerBuiltin' },
]

interface SettingsScreenProps {
  onNavigateToMenu: () => void
  isActive: boolean
}

type SettingType = 'toggle' | 'select' | 'language' | 'action'

interface SettingItem {
  id: string
  labelKey: keyof typeof import('../i18n/translations').translations.en
  type: SettingType
  key?: keyof DeviceSettings
  section: 'client' | 'local'
}

const ALL_SETTINGS: SettingItem[] = [
  { id: 'support4k', labelKey: 'support4k', type: 'toggle', key: 'support4k', section: 'client' },
  { id: 'supportHevc', labelKey: 'supportHevc', type: 'toggle', key: 'supportHevc', section: 'client' },
  { id: 'supportHdr', labelKey: 'supportHdr', type: 'toggle', key: 'supportHdr', section: 'client' },
  { id: 'supportSsl', labelKey: 'supportSsl', type: 'toggle', key: 'supportSsl', section: 'client' },
  { id: 'mixedPlaylist', labelKey: 'mixedPlaylist', type: 'toggle', key: 'mixedPlaylist', section: 'client' },
  { id: 'serverLocation', labelKey: 'server', type: 'select', key: 'serverLocation', section: 'client' },
  { id: 'streamingType', labelKey: 'streaming', type: 'select', key: 'streamingType', section: 'client' },
  { id: 'applyRecommended', labelKey: 'applyRecommendedSettings', type: 'action', section: 'client' },
  { id: 'quality', labelKey: 'quality', type: 'select', section: 'local' },
  { id: 'player', labelKey: 'player', type: 'select', section: 'local' },
  { id: 'defaultAudio', labelKey: 'defaultAudio', type: 'select', section: 'local' },
  { id: 'defaultSubtitles', labelKey: 'defaultSubtitles', type: 'select', section: 'local' },
  { id: 'showContinueWatching', labelKey: 'showContinueWatching', type: 'toggle', section: 'local' },
  { id: 'pinSideMenu', labelKey: 'pinSideMenu', type: 'toggle', section: 'local' },
  { id: 'language', labelKey: 'language', type: 'language', section: 'local' },
]

/** Takes the place of the device settings while they cannot be loaded. */
const RETRY_ITEM: SettingItem = { id: 'retry', labelKey: 'retry', type: 'action', section: 'client' }

export function SettingsScreen({ onNavigateToMenu, isActive }: SettingsScreenProps) {
  const { t, language, setLanguage, languages } = useI18n()
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [saving, setSaving] = useState(false)
  const [deviceId, setDeviceId] = useState<number | null>(null)
  const [settings, setSettings] = useState<DeviceSettings | null>(null)
  const [quality, setQuality] = useState<VideoQuality>(() => getLocalSettings().defaultQuality)
  const [playerType, setPlayerType] = useState<PlayerType>(() => getLocalSettings().playerType)
  const [showContinueWatching, setShowContinueWatching] = useState<boolean>(() => getLocalSettings().showContinueWatching)
  const [pinSideMenu, setPinSideMenu] = useState<boolean>(() => getLocalSettings().pinSideMenu)
  const [defaultAudio, setDefaultAudio] = useState<DefaultAudio | null>(() => getLocalSettings().defaultAudio || null)
  const [defaultSubtitles, setDefaultSubtitles] = useState<SavedSubtitlePreference | null>(
    () => getLocalSettings().defaultSubtitles || null
  )
  /** The common choices, and the one made in the player if it is not among them. */
  const [audioChoices] = useState<Array<DefaultAudio | null>>(() => [
    null,
    ...COMMON_AUDIO_DEFAULTS,
    ...(defaultAudio && !COMMON_AUDIO_DEFAULTS.some(choice => sameDefaultAudio(choice, defaultAudio)) ? [defaultAudio] : [])
  ])
  const [subtitleChoices] = useState<Array<SavedSubtitlePreference | null>>(() => [
    null,
    ...COMMON_SUBTITLE_DEFAULTS,
    ...(defaultSubtitles && !COMMON_SUBTITLE_DEFAULTS.some(choice => sameDefaultSubtitles(choice, defaultSubtitles))
      ? [defaultSubtitles]
      : [])
  ])
  const [focusedCol, setFocusedCol] = useState(0)
  const [focusedRow, setFocusedRow] = useState(0)
  const [expandedSelect, setExpandedSelect] = useState<string | null>(null)
  const [selectFocusIndex, setSelectFocusIndex] = useState(0)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const panelRef = useRef<HTMLDivElement>(null)

  const loadSettings = useCallback(async () => {
    setStatus('loading')
    try {
      const deviceInfo = await getDeviceInfo()
      setDeviceId(deviceInfo.id)
      setSettings(deviceInfo.settings)
      setStatus('ready')
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load settings:', err)
      setStatus('error')
    }
  }, [])

  useEffect(() => { void loadSettings() }, [loadSettings])

  /** Shows the new value at once and takes it back if the server refuses. */
  const changeDeviceSetting = useCallback(async <K extends keyof DeviceSettings>(key: K, next: DeviceSettings[K], value: number) => {
    if (!settings || deviceId === null) return
    const previous = settings[key]
    setSettings(prev => prev && { ...prev, [key]: next })
    setSaving(true)
    setStatusMessage(null)
    try {
      await updateDeviceSettings(deviceId, { [key]: value })
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to save setting:', err)
      setSettings(prev => prev && { ...prev, [key]: previous })
      setStatusMessage(t.sectionsActionFailed)
    } finally {
      setSaving(false)
    }
  }, [settings, deviceId, t])

  const servers = settings?.serverLocation || []
  const streamingTypes = settings?.streamingType || []

  const columns = useMemo(() => {
    const visible = ALL_SETTINGS.filter(item => {
      // Rows stay in place while loading; only a loaded empty list hides one.
      if (status !== 'ready') return true
      if (item.key === 'serverLocation' && servers.length === 0) return false
      if (item.key === 'streamingType' && streamingTypes.length === 0) return false
      return true
    })
    return [
      status === 'error' ? [RETRY_ITEM] : visible.filter(s => s.section === 'client'),
      visible.filter(s => s.section === 'local'),
    ]
  }, [status, servers.length, streamingTypes.length])
  const row = Math.min(focusedRow, columns[focusedCol].length - 1)

  const getSelectOptions = (key: string): SelectOption[] => {
    if (key === 'serverLocation') return servers
    if (key === 'streamingType') return streamingTypes
    if (key === 'quality') {
      return QUALITY_OPTIONS.map((opt, idx) => ({
        id: idx,
        label: t[opt.labelKey],
        selected: opt.id === quality ? 1 : 0
      }))
    }
    if (key === 'player') {
      return PLAYER_OPTIONS.map((opt, idx) => ({
        id: idx,
        label: t[opt.labelKey],
        selected: opt.id === playerType ? 1 : 0
      }))
    }
    if (key === 'defaultAudio') {
      return audioChoices.map((choice, idx) => ({
        id: idx,
        label: choice ? defaultAudioLabel(choice) : t.defaultAudioFirst,
        selected: (choice ? sameDefaultAudio(choice, defaultAudio) : !defaultAudio) ? 1 : 0
      }))
    }
    if (key === 'defaultSubtitles') {
      return subtitleChoices.map((choice, idx) => ({
        id: idx,
        label: choice ? defaultSubtitlesLabel(choice) : t.subtitlesOff,
        selected: (choice ? sameDefaultSubtitles(choice, defaultSubtitles) : !defaultSubtitles) ? 1 : 0
      }))
    }
    if (key === 'language') {
      return languages.map((lang, index) => ({
        id: index + 1,
        label: lang.label,
        selected: lang.id === language ? 1 : 0
      }))
    }
    return []
  }

  const handleSelectOption = useCallback((index: number = selectFocusIndex) => {
    if (!expandedSelect) return
    const options = getSelectOptions(expandedSelect)
    const selectedOption = options[index]
    if (selectedOption) {
      if (expandedSelect === 'language') {
        const langId = languages[index]?.id
        if (langId) setLanguage(langId as Language)
      } else if (expandedSelect === 'quality') {
        const newQuality = QUALITY_OPTIONS[index]?.id
        if (newQuality) {
          setQuality(newQuality)
          saveLocalSettings({ defaultQuality: newQuality })
        }
      } else if (expandedSelect === 'player') {
        const newPlayer = PLAYER_OPTIONS[index]?.id
        if (newPlayer) {
          setPlayerType(newPlayer)
          saveLocalSettings({ playerType: newPlayer })
        }
      } else if (expandedSelect === 'defaultAudio') {
        setDefaultAudio(audioChoices[index])
        saveLocalSettings({ defaultAudio: audioChoices[index] })
      } else if (expandedSelect === 'defaultSubtitles') {
        setDefaultSubtitles(subtitleChoices[index])
        saveLocalSettings({ defaultSubtitles: subtitleChoices[index] })
      } else if (settings) {
        const newOptions = options.map(o => ({
          ...o,
          selected: o.id === selectedOption.id ? 1 : 0
        }))
        void changeDeviceSetting(expandedSelect as 'serverLocation' | 'streamingType', newOptions, selectedOption.id)
      }
    }
    setExpandedSelect(null)
  }, [expandedSelect, selectFocusIndex, languages, settings, changeDeviceSetting, setLanguage])

  const activateItem = useCallback(async (item: SettingItem) => {
    if (item.id === 'retry') {
      void loadSettings()
      return
    }
    if (item.section === 'client' && status !== 'ready') return
    if (item.type === 'action' && item.id === 'applyRecommended') {
      setSaving(true)
      setStatusMessage(null)
      try {
        await applyPreferredDeviceDefaults(true)
        const deviceInfo = await getDeviceInfo()
        setDeviceId(deviceInfo.id)
        setSettings(deviceInfo.settings)
        setStatusMessage(t.recommendedSettingsApplied)
      } catch (err) {
        if (import.meta.env.DEV) console.error('applyPreferredDeviceDefaults failed:', err)
        setStatusMessage(t.sectionsActionFailed)
      } finally {
        setSaving(false)
      }
      return
    }
    if (item.type === 'toggle' && item.id === 'showContinueWatching') {
      const newValue = !showContinueWatching
      setShowContinueWatching(newValue)
      saveLocalSettings({ showContinueWatching: newValue })
    } else if (item.type === 'toggle' && item.id === 'pinSideMenu') {
      const newValue = !pinSideMenu
      setPinSideMenu(newValue)
      saveLocalSettings({ pinSideMenu: newValue })
    } else if (item.type === 'toggle' && settings && item.key) {
      const newValue = settings[item.key] ? 0 : 1
      void changeDeviceSetting(item.key, newValue, newValue)
    } else if (item.type === 'select') {
      const selectKey = item.key || item.id
      const options = getSelectOptions(selectKey)
      const selectedIdx = options.findIndex(o => o.selected === 1)
      setSelectFocusIndex(Math.max(0, selectedIdx))
      setExpandedSelect(selectKey)
    } else if (item.type === 'language') {
      const options = getSelectOptions('language')
      const selectedIdx = options.findIndex(o => o.selected === 1)
      setSelectFocusIndex(Math.max(0, selectedIdx))
      setExpandedSelect('language')
    }
  }, [settings, status, changeDeviceSetting, loadSettings, showContinueWatching, pinSideMenu, t])

  const handleActivateItem = useCallback(() => {
    const currentItem = columns[focusedCol][row]
    if (!currentItem) return
    activateItem(currentItem)
  }, [columns, focusedCol, row, activateItem])

  const handlers = useMemo(() => {
    if (expandedSelect) {
      const options = getSelectOptions(expandedSelect)
      return {
        onUp: () => setSelectFocusIndex(prev => Math.max(0, prev - 1)),
        onDown: () => setSelectFocusIndex(prev => Math.min(options.length - 1, prev + 1)),
        onEnter: () => handleSelectOption(),
        onBack: () => setExpandedSelect(null)
      }
    }
    return {
      onLeft: () => {
        if (focusedCol > 0) {
          setFocusedCol(focusedCol - 1)
          setFocusedRow(row)
        } else {
          onNavigateToMenu()
        }
      },
      onRight: () => {
        setFocusedCol(columns.length - 1)
        setFocusedRow(row)
      },
      onUp: () => setFocusedRow(Math.max(0, row - 1)),
      onDown: () => setFocusedRow(Math.min(columns[focusedCol].length - 1, row + 1)),
      onEnter: handleActivateItem,
      onBack: onNavigateToMenu
    }
  }, [expandedSelect, focusedCol, row, columns, onNavigateToMenu, handleSelectOption, handleActivateItem])

  useEffect(() => {
    const panel = panelRef.current
    const option = panel?.querySelector('.ui-option.focused') as HTMLElement | null
    if (!panel || !option) return
    const pad = 10
    if (option.offsetTop - pad < panel.scrollTop) {
      panel.scrollTop = option.offsetTop - pad
    } else if (option.offsetTop + option.offsetHeight + pad > panel.scrollTop + panel.clientHeight) {
      panel.scrollTop = option.offsetTop + option.offsetHeight + pad - panel.clientHeight
    }
  }, [expandedSelect, selectFocusIndex])

  useKeyboardNavigation(handlers, isActive)

  const toggleValue = (item: SettingItem): boolean => {
    if (item.id === 'showContinueWatching') return showContinueWatching
    if (item.id === 'pinSideMenu') return pinSideMenu
    return Boolean(settings && item.key && settings[item.key])
  }

  const renderValue = (item: SettingItem) => {
    if (item.type === 'action') return null
    if (item.section === 'client' && status !== 'ready') return <span class="settings-item-value">…</span>
    if (item.type === 'toggle') {
      const isOn = toggleValue(item)
      return (
        <div class={`settings-toggle ${isOn ? 'on' : 'off'}`}>
          <span class="settings-toggle-text">{isOn ? t.on : t.off}</span>
          <div class="settings-toggle-track"><div class="settings-toggle-thumb" /></div>
        </div>
      )
    }
    const selected = getSelectOptions(item.key || item.id).find(option => option.selected === 1)
    return <span class="settings-item-value settings-item-select">{selected?.label || t.notSelected}</span>
  }

  const renderColumn = (col: number, title: string) => (
    <div class="settings-section">
      <h2 class="ui-heading settings-section-title">
        {title}
        {col === 0 && status === 'loading' && <LoadingSpinner size="sm" />}
      </h2>
      {col === 0 && status === 'error' && <p class="settings-error">{t.errorLoading}</p>}
      {columns[col].map((item, index) => (
        <div
          key={item.id}
          class={`settings-item ${focusedCol === col && row === index ? 'focused' : ''}`}
          onMouseEnter={() => {
            if (!isPointerActive() || expandedSelect) return
            setFocusedCol(col)
            setFocusedRow(index)
          }}
          onClick={() => {
            setFocusedCol(col)
            setFocusedRow(index)
            void activateItem(item)
          }}
        >
          <span class="settings-item-label">{t[item.labelKey]}</span>
          {renderValue(item)}
        </div>
      ))}
    </div>
  )

  const expandedItem = ALL_SETTINGS.find(item => (item.key || item.id) === expandedSelect)

  return (
    <div class="section-screen settings-screen">
      <div class="section-head">
        <h1 class="ui-title">{t.settings}</h1>
        {(saving || statusMessage) && (
          <span class="ui-count settings-saving" role="status">{saving ? t.saving : statusMessage}</span>
        )}
      </div>

      <div class="settings-sections">
        {renderColumn(0, t.clientSettings)}
        {renderColumn(1, t.localSettings)}
      </div>

      {expandedSelect && expandedItem && (
        <div class="ui-dim" onClick={() => setExpandedSelect(null)}>
          <div class="settings-select" onClick={event => event.stopPropagation()}>
            <h2 class="ui-dialog-title">{t[expandedItem.labelKey]}</h2>
            <div class="settings-select-list" ref={panelRef}>
              {getSelectOptions(expandedSelect).map((option, index) => (
                <div
                  key={option.id}
                  class={`ui-option ${selectFocusIndex === index ? 'focused' : ''} ${option.selected ? 'checked' : ''}`}
                  onMouseEnter={() => { if (isPointerActive()) setSelectFocusIndex(index) }}
                  onClick={() => handleSelectOption(index)}
                >
                  {option.label}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
