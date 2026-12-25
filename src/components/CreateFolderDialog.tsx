import { useRef, useState } from 'preact/hooks'
import { KeysRef } from '../hooks/forwardKeys'
import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import '../styles/bookmarks.css'

interface CreateFolderDialogProps {
  busy: boolean
  error: string | null
  keys: KeysRef
  onCreate: (name: string) => void
  onCancel: () => void
}

type Part = 'name' | 'cancel' | 'create'

export function CreateFolderDialog({ busy, error, keys, onCreate, onCancel }: CreateFolderDialogProps) {
  const { t } = useI18n()
  const [name, setName] = useState(t.newFolderName)
  const [focused, setFocused] = useState<Part>('name')
  /** The field owns the system keyboard; arrows then move the text cursor. */
  const [editing, setEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const canCreate = !busy && name.trim().length > 0

  const stopEditing = (next: Part) => {
    inputRef.current?.blur()
    setEditing(false)
    setFocused(next)
  }
  const submit = () => {
    if (canCreate) onCreate(name.trim())
  }

  keys.current = editing
    ? {
        onUp: () => stopEditing('name'),
        onDown: () => stopEditing('create'),
        onBack: () => stopEditing('name')
      }
    : {
        onUp: () => setFocused('name'),
        onDown: () => { if (focused === 'name') setFocused('create') },
        onLeft: () => { if (focused !== 'name') setFocused('cancel') },
        onRight: () => { if (focused !== 'name') setFocused('create') },
        onEnter: () => {
          if (focused === 'name') {
            inputRef.current?.focus()
            inputRef.current?.select()
          } else if (focused === 'cancel') {
            onCancel()
          } else {
            submit()
          }
        },
        onBack: onCancel
      }

  return (
    <div class="ui-dim">
      <div class="ui-dialog" role="dialog" aria-label={t.createFolder}>
        <h2 class="ui-dialog-title">{t.createFolder}</h2>
        <input
          ref={inputRef}
          type="text"
          class={`bookmarks-dialog-input ${focused === 'name' ? 'focused' : ''}`}
          value={name}
          onInput={event => setName((event.target as HTMLInputElement).value)}
          onFocus={() => {
            setFocused('name')
            setEditing(true)
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={event => {
            // The keyboard's own Enter: the name is ready, offer to create.
            if (event.keyCode !== 13) return
            event.preventDefault()
            event.stopPropagation()
            stopEditing('create')
          }}
        />
        <p class="ui-hint">{t.bookmarksNameHint}</p>
        {error && <p class="section-dialog-error" role="alert">{error}</p>}
        <div class="ui-dialog-actions">
          <button
            type="button"
            class={`ui-button ${focused === 'cancel' ? 'focused' : ''}`}
            onMouseEnter={() => { if (isPointerActive() && !editing) setFocused('cancel') }}
            onClick={onCancel}
          >
            {t.sectionsCancel}
          </button>
          <button
            type="button"
            class={`ui-button ${focused === 'create' ? 'focused' : ''}`}
            disabled={!canCreate}
            onMouseEnter={() => { if (isPointerActive() && !editing) setFocused('create') }}
            onClick={submit}
          >
            {t.bookmarksCreate}
          </button>
        </div>
      </div>
    </div>
  )
}
