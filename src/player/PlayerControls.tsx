import type { ComponentChildren } from 'preact'
import { isPointerActive } from '../utils/pointerActivity'

export type PlayerControlId = 'previous' | 'play' | 'next' | 'quality' | 'audio' | 'subtitles' | 'episodes'

/** LG Magic Remote colored keys: red=1, green=2, yellow=3, blue=4 dots. */
const COLOR_KEY_DOTS = { quality: 1, audio: 2, subtitles: 3, episodes: 4 } as const

function RemoteKeyDots({ control }: { control: keyof typeof COLOR_KEY_DOTS }) {
  const count = COLOR_KEY_DOTS[control]
  return (
    <span class={`player-hint-key-dots dots-${count}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} class="player-hint-key-dot" />
      ))}
    </span>
  )
}

export interface PlayerControl {
  id: PlayerControlId
  label: string
  /** Current value, shown after the label. */
  value?: string
}

interface PlayerControlsProps {
  controls: PlayerControl[]
  focused: PlayerControlId | null
  opened: PlayerControlId | null
  isPlaying: boolean
  onHover: (id: PlayerControlId) => void
  onLeave: () => void
  onActivate: (id: PlayerControlId) => void
}

export function PlayerControls({ controls, focused, opened, isPlaying, onHover, onLeave, onActivate }: PlayerControlsProps) {
  const button = (control: PlayerControl, className: string, children: ComponentChildren) => (
    <button
      type="button"
      key={control.id}
      class={`ui-button player-control ${className} ${focused === control.id ? 'focused' : ''} ${opened === control.id ? 'opened' : ''}`}
      aria-label={control.value ? undefined : control.label}
      onMouseEnter={() => { if (isPointerActive()) onHover(control.id) }}
      onClick={(event) => {
        event.stopPropagation()
        onActivate(control.id)
      }}
    >
      {children}
    </button>
  )

  return (
    <div class="player-controls-row" onMouseLeave={onLeave} onClick={(event) => event.stopPropagation()}>
      {controls.map(control => {
        switch (control.id) {
          case 'play':
            return button(control, 'player-state-button', <span class={isPlaying ? 'icon-pause' : 'icon-play'} />)
          case 'previous':
          case 'next':
            return button(control, 'player-episode-button', (
              <span class={`player-episode-skip-icon player-episode-skip-icon-${control.id}`} aria-hidden="true" />
            ))
          default:
            return button(control, `player-hint player-hint-${control.id}`, (
              <>
                <RemoteKeyDots control={control.id} />
                <span class="player-hint-label">{control.label}</span>
                {control.value && <span class="ui-button-value player-hint-value">{control.value}</span>}
              </>
            ))
        }
      })}
    </div>
  )
}
