import { useCallback, useRef, useState } from 'preact/hooks'
import { addToBookmark, BookmarkFolder, getBookmarkFolders, getItemFolders, removeFromBookmark } from '../api/kinopub'

export type FolderDialogStatus = 'loading' | 'ready' | 'error'

interface FolderDialogState {
  open: boolean
  status: FolderDialogStatus
  folders: BookmarkFolder[]
  selectedIds: number[]
  /** Position after the last folder is the Close button. */
  focusedIndex: number
}

const CLOSED: FolderDialogState = { open: false, status: 'loading', folders: [], selectedIds: [], focusedIndex: 0 }

/** State of the "add to bookmarks" dialog of one title. */
export function useBookmarkFolders(itemId: number) {
  const [state, setState] = useState<FolderDialogState>(CLOSED)
  const requestRef = useRef(0)
  const savingRef = useRef(false)

  const open = useCallback(async () => {
    const request = ++requestRef.current
    setState({ ...CLOSED, open: true })
    try {
      const [folders, itemFolders] = await Promise.all([
        getBookmarkFolders(),
        getItemFolders(itemId).catch(() => [] as BookmarkFolder[])
      ])
      if (request !== requestRef.current) return
      setState({ open: true, status: 'ready', folders, selectedIds: itemFolders.map(folder => folder.id), focusedIndex: 0 })
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load folders:', err)
      if (request === requestRef.current) setState({ ...CLOSED, open: true, status: 'error' })
    }
  }, [itemId])

  const close = useCallback(() => {
    requestRef.current += 1
    setState(CLOSED)
  }, [])

  const focus = useCallback((index: number) => {
    setState(prev => ({ ...prev, focusedIndex: Math.max(0, Math.min(prev.folders.length, index)) }))
  }, [])

  const { folders, selectedIds, status } = state
  const activate = useCallback(async (index: number) => {
    if (status === 'error') {
      void open()
      return
    }
    const folder = folders[index]
    if (!folder) {
      close()
      return
    }
    if (savingRef.current) return
    savingRef.current = true
    const remove = selectedIds.includes(folder.id)
    focus(index)
    try {
      if (remove) await removeFromBookmark(itemId, folder.id)
      else await addToBookmark(itemId, folder.id)
      setState(prev => ({
        ...prev,
        folders: prev.folders.map(entry => entry.id === folder.id
          ? { ...entry, count: Math.max(0, entry.count + (remove ? -1 : 1)) }
          : entry),
        selectedIds: remove
          ? prev.selectedIds.filter(id => id !== folder.id)
          : prev.selectedIds.concat(folder.id)
      }))
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to toggle folder:', err)
    } finally {
      savingRef.current = false
    }
  }, [folders, selectedIds, status, itemId, open, close, focus])

  return { ...state, openDialog: open, close, focus, activate }
}
