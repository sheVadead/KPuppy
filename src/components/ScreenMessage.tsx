import { useState } from 'preact/hooks'
import { KeysRef } from '../hooks/forwardKeys'
import { isPointerActive } from '../utils/pointerActivity'
import { LoadingSpinner } from './LoadingSpinner'
import '../styles/sections.css'

interface MessageAction {
  label: string
  onSelect: () => void
}

interface ScreenMessageProps {
  /** Shows a spinner above the text. */
  loading?: boolean
  text?: string
  hint?: string
  actions?: MessageAction[]
  /** Receives the key handlers; the screen passes them on with `forwardKeys`. */
  keys: KeysRef
  /** False while another part of the screen has the focus. */
  hasFocus?: boolean
  onBack: () => void
  /** Left from the first button. */
  onLeftEdge: () => void
  onTopEdge?: () => void
}

/** Loading, empty and error states of a screen: they answer keys like any other screen. */
export function ScreenMessage({
  loading = false, text, hint, actions = [], keys, hasFocus = true, onBack, onLeftEdge, onTopEdge
}: ScreenMessageProps) {
  const [index, setIndex] = useState(0)
  const focused = Math.min(index, Math.max(0, actions.length - 1))

  keys.current = {
    onLeft: () => (focused > 0 ? setIndex(focused - 1) : onLeftEdge()),
    onRight: () => setIndex(Math.min(Math.max(0, actions.length - 1), focused + 1)),
    onUp: onTopEdge,
    onEnter: () => actions[focused]?.onSelect(),
    onBack
  }

  return (
    <div class="section-message" role={loading ? 'status' : undefined}>
      {loading && <LoadingSpinner size="lg" />}
      {text && <p class="section-message-text">{text}</p>}
      {actions.length > 0 && (
        <div class="section-message-actions">
          {actions.map((action, position) => (
            <button
              key={action.label}
              type="button"
              class={`ui-button ${hasFocus && focused === position ? 'focused' : ''}`}
              onMouseEnter={() => { if (isPointerActive()) setIndex(position) }}
              onClick={action.onSelect}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
      {hint && <p class="ui-hint section-message-hint">{hint}</p>}
    </div>
  )
}
