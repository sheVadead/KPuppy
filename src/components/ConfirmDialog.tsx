import { useState } from 'preact/hooks'
import { ComponentChildren } from 'preact'
import { KeysRef } from '../hooks/forwardKeys'
import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import '../styles/sections.css'

interface ConfirmDialogProps {
  title: string
  children?: ComponentChildren
  confirmLabel: string
  busy?: boolean
  error?: string | null
  keys: KeysRef
  onConfirm: () => void
  onCancel: () => void
}

/** Question before a destructive action. The safe answer is focused first. */
export function ConfirmDialog({
  title, children, confirmLabel, busy = false, error, keys, onConfirm, onCancel
}: ConfirmDialogProps) {
  const { t } = useI18n()
  const [index, setIndex] = useState(0)

  keys.current = {
    onLeft: () => setIndex(0),
    onRight: () => setIndex(1),
    onEnter: () => {
      if (index === 0) onCancel()
      else if (!busy) onConfirm()
    },
    onBack: onCancel
  }

  return (
    <div class="ui-dim">
      <div class="ui-dialog" role="dialog" aria-label={title}>
        <h2 class="ui-dialog-title">{title}</h2>
        {children}
        {error && <p class="section-dialog-error" role="alert">{error}</p>}
        <div class="ui-dialog-actions">
          {[t.sectionsCancel, confirmLabel].map((label, position) => (
            <button
              key={position}
              type="button"
              class={`ui-button ${index === position ? 'focused' : ''}`}
              disabled={busy && position === 1}
              onMouseEnter={() => { if (isPointerActive()) setIndex(position) }}
              onClick={position === 0 ? onCancel : onConfirm}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
