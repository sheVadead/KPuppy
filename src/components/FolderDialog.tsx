import { useEffect, useRef } from 'preact/hooks'
import { BookmarkFolder } from '../api/kinopub'
import type { FolderDialogStatus } from '../hooks/useBookmarkFolders'
import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import { LoadingSpinner } from './LoadingSpinner'

interface FolderDialogProps {
  status: FolderDialogStatus
  folders: BookmarkFolder[]
  selectedIds: number[]
  /** Position after the last folder is the Close button. */
  focusedIndex: number
  onFocus: (index: number) => void
  /** A folder toggles; the last position closes, or retries after an error. */
  onActivate: (index: number) => void
  onClose: () => void
}

export function FolderDialog({ status, folders, selectedIds, focusedIndex, onFocus, onActivate, onClose }: FolderDialogProps) {
  const { t } = useI18n()
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const list = listRef.current
    const option = list?.children[focusedIndex] as HTMLElement | undefined
    if (!list || !option) return
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
    const overflow = option.offsetTop + option.offsetHeight - list.clientHeight
    if (overflow > list.scrollTop) list.scrollTop = overflow
  }, [focusedIndex])

  return (
    <div class="ui-dim" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div class="ui-dialog item-folder-dialog" role="dialog">
        <h2 class="ui-dialog-title">{t.addToBookmarks}</h2>
        {status === 'loading' && <LoadingSpinner size="md" />}
        {status === 'error' && <p>{t.errorLoading}</p>}
        {status === 'ready' && folders.length === 0 && <p class="item-folder-empty">{t.itemNoFolders}</p>}
        {folders.length > 0 && (
          <div class="item-folder-list" ref={listRef}>
            {folders.map((folder, index) => (
              <button
                key={folder.id}
                type="button"
                class={`ui-option item-folder-option ${selectedIds.includes(folder.id) ? 'checked' : ''} ${focusedIndex === index ? 'focused' : ''}`}
                onMouseEnter={() => { if (isPointerActive()) onFocus(index) }}
                onClick={() => onActivate(index)}
              >
                <span class="item-menu-label">{folder.title}</span>
                <span class="item-menu-meta">{folder.count}</span>
              </button>
            ))}
          </div>
        )}
        <div class="ui-dialog-actions">
          <button
            type="button"
            class={`ui-button ${focusedIndex === folders.length ? 'focused' : ''}`}
            onMouseEnter={() => { if (isPointerActive()) onFocus(folders.length) }}
            onClick={() => (status === 'loading' ? onClose() : onActivate(folders.length))}
          >
            {status === 'error' ? t.retry : t.itemClose}
          </button>
        </div>
      </div>
    </div>
  )
}
