import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'

export interface PlaybackError {
  kind: 'network' | 'format' | 'unknown'
  /** For a bug report, not for the viewer. */
  details: string
}

export type PlayerErrorAction = 'retry' | 'quality' | 'back'

interface PlayerErrorProps {
  error: PlaybackError
  url: string
  actions: PlayerErrorAction[]
  focused: PlayerErrorAction
  onHover: (action: PlayerErrorAction) => void
  onActivate: (action: PlayerErrorAction) => void
}

export function PlayerError({ error, url, actions, focused, onHover, onActivate }: PlayerErrorProps) {
  const { t } = useI18n()
  const messages = { network: t.playerErrorNetwork, format: t.playerErrorFormat, unknown: t.playerErrorUnknown }
  const labels = { retry: t.retry, quality: t.playerQuality, back: t.playerBack }
  return (
    <div class="ui-dim player-error" role="alert" onClick={(event) => event.stopPropagation()}>
      <div class="ui-dialog player-error-dialog">
        <div class="ui-dialog-title player-error-title">{t.playerErrorTitle}</div>
        <div class="player-error-message">{messages[error.kind]}</div>
        <div class="ui-dialog-actions">
          {actions.map(action => (
            <button
              type="button"
              key={action}
              class={`ui-button player-error-${action} ${focused === action ? 'focused' : ''}`}
              onMouseEnter={() => { if (isPointerActive()) onHover(action) }}
              onClick={() => onActivate(action)}
            >
              {labels[action]}
            </button>
          ))}
        </div>
        <div class="player-error-details">{error.details} · {url.substring(0, 80)}</div>
      </div>
    </div>
  )
}
