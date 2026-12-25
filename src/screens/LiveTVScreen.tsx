import { useState, useEffect, useCallback, useRef } from 'preact/hooks'
import { getTVChannels, TVChannel } from '../api/kinopub'
import { useKeyboardNavigation, useScrollToFocused, createGridNavigationHandlers, KeyboardHandlers } from '../hooks'
import { ScreenMessage } from '../components/ScreenMessage'
import { forwardKeys } from '../hooks/forwardKeys'
import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import '../styles/sections.css'
import '../styles/livetv.css'

const COLUMNS = 5

interface LiveTVScreenProps {
  onNavigateToMenu: () => void
  onPlayChannel: (url: string, title: string) => void
  isActive: boolean
  initialFocusIndex?: number
  onFocusChange?: (index: number) => void
}

export function LiveTVScreen({ onNavigateToMenu, onPlayChannel, isActive, initialFocusIndex = 0, onFocusChange }: LiveTVScreenProps) {
  const { t } = useI18n()
  const [channels, setChannels] = useState<TVChannel[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [focusedIndex, setFocusedIndex] = useState(initialFocusIndex)
  // Pointer hover must not auto-scroll — near the edge it cascades endlessly.
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const messageKeys = useRef<KeyboardHandlers>({})

  const loadChannels = useCallback(async () => {
    setStatus('loading')
    try {
      const data = await getTVChannels()
      setChannels(data)
      setFocusedIndex(prev => Math.max(0, Math.min(prev, data.length - 1)))
      setStatus('ready')
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load TV channels:', err)
      setStatus('error')
    }
  }, [])

  useEffect(() => { void loadChannels() }, [loadChannels])

  const onFocusChangeRef = useRef(onFocusChange)
  onFocusChangeRef.current = onFocusChange
  useEffect(() => {
    if (status === 'ready') onFocusChangeRef.current?.(focusedIndex)
  }, [status, focusedIndex])

  const playChannel = (index: number) => {
    const channel = channels[index]
    if (!channel?.url) return
    setFocusedIndex(index)
    onPlayChannel(channel.url, channel.title)
  }

  const hasGrid = status === 'ready' && channels.length > 0
  useKeyboardNavigation(!hasGrid ? forwardKeys(messageKeys) : {
    ...createGridNavigationHandlers({
      itemCount: channels.length,
      itemsPerRow: COLUMNS,
      focusedIndex,
      setFocusedIndex: index => {
        setScrollWithFocus(true)
        setFocusedIndex(index)
      },
      onSelect: playChannel,
      onLeftEdge: onNavigateToMenu
    }),
    onBack: onNavigateToMenu
  }, isActive)

  useScrollToFocused({
    containerRef: scrollRef,
    focusedIndex,
    itemSelector: '[data-channel-index]',
    itemCount: channels.length,
    enabled: hasGrid && scrollWithFocus
  })

  return (
    <div class="section-screen livetv-screen">
      <div class="section-head">
        <h1 class="ui-title">{t.menuLiveTV}</h1>
        {hasGrid && <span class="ui-count">{channels.length}</span>}
      </div>
      {!hasGrid && (
        <ScreenMessage
          key={status}
          loading={status === 'loading'}
          text={status === 'loading' ? t.loading : status === 'error' ? t.errorLoading : t.errorNoItems}
          hint={status === 'loading' ? t.sectionsBackHint : undefined}
          actions={status === 'loading' ? [] : [{ label: t.retry, onSelect: () => { void loadChannels() } }]}
          keys={messageKeys}
          onBack={onNavigateToMenu}
          onLeftEdge={onNavigateToMenu}
        />
      )}
      {hasGrid && (
        <div class="section-scroll" ref={scrollRef}>
          <div class="livetv-grid">
            {channels.map((channel, index) => (
              <div
                key={channel.id}
                data-channel-index={index}
                class={`livetv-card ${focusedIndex === index ? 'focused' : ''}`}
                onMouseEnter={() => {
                  if (!isPointerActive()) return
                  setScrollWithFocus(false)
                  setFocusedIndex(index)
                }}
                onClick={() => playChannel(index)}
              >
                {channel.logo ? (
                  <div class="livetv-tile">
                    <img src={channel.logo} alt="" class="livetv-logo" />
                  </div>
                ) : (
                  <div class="livetv-tile livetv-logo-placeholder">{channel.title.charAt(0)}</div>
                )}
                <div class="livetv-name">{channel.title}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
