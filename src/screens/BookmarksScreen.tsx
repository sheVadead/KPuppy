import { useState, useEffect, useCallback, useRef } from 'preact/hooks'
import { FocusPlate } from '../components/FocusPlate'
import { getBookmarkFolders, getBookmarkItems, createBookmarkFolder, deleteBookmarkFolder, removeFromBookmark, BookmarkFolder, MovieItem } from '../api/kinopub'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { CreateFolderDialog } from '../components/CreateFolderDialog'
import { FilmIcon } from '../components/Icons'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { cardTitleForLanguage } from '../components/MovieCard'
import { PosterGrid, usePosterColumns } from '../components/PosterGrid'
import { RemoteKeyDots } from '../components/RemoteKeyDots'
import { ScreenMessage } from '../components/ScreenMessage'
import { useKeyboardNavigation, createGridNavigationHandlers, useScrollToFocused, KeyboardHandlers } from '../hooks'
import { forwardKeys } from '../hooks/forwardKeys'
import { useI18n } from '../i18n'
import { isPointerActive } from '../utils/pointerActivity'
import '../styles/sections.css'
import '../styles/bookmarks.css'

const BOOKMARKS_PER_PAGE = 50
const FOLDER_COLUMNS = 3

interface BookmarksScreenProps {
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onNavigateToMenu: () => void
  isActive: boolean
  initialFolderId?: number | null
  initialFolderIndex?: number
  initialItemIndex?: number
  onStateChange?: (state: {
    folderId: number | null
    folderIndex: number
    itemIndex: number
  }) => void
}

type Status = 'loading' | 'ready' | 'error'
type FocusArea = 'tools' | 'grid'
type Dialog = 'create' | 'deleteFolder' | 'removeItem'
type ToolId = 'remove' | 'delete'

export function BookmarksScreen({
  onSelectItem,
  onNavigateToMenu,
  isActive,
  initialFolderId = null,
  initialFolderIndex = 0,
  initialItemIndex = 0,
  onStateChange
}: BookmarksScreenProps) {
  const { t, language } = useI18n()
  const [folders, setFolders] = useState<BookmarkFolder[]>([])
  const [foldersStatus, setFoldersStatus] = useState<Status>('loading')
  const [folderIndex, setFolderIndex] = useState(initialFolderIndex)
  const [folder, setFolder] = useState<BookmarkFolder | null>(null)
  const [items, setItems] = useState<MovieItem[]>([])
  const [itemsStatus, setItemsStatus] = useState<Status>('loading')
  const [itemIndex, setItemIndex] = useState(initialItemIndex)
  const [loadingMore, setLoadingMore] = useState(false)
  const [area, setArea] = useState<FocusArea>('grid')
  const [toolIndex, setToolIndex] = useState(0)
  /** OK on a card removes it instead of opening it. */
  const [removing, setRemoving] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const dialogKeys = useRef<KeyboardHandlers>({})
  const messageKeys = useRef<KeyboardHandlers>({})
  /** Changes with every opened folder, so late answers for another one are dropped. */
  const folderRequestRef = useRef<symbol | null>(null)
  const pagingRef = useRef({ page: 0, hasMore: false, busy: false })
  const itemsPerRow = usePosterColumns([items.length, folder])

  const onStateChangeRef = useRef(onStateChange)
  onStateChangeRef.current = onStateChange
  useEffect(() => {
    // Until the folders arrive there is nothing to report but the initial values.
    if (foldersStatus !== 'ready') return
    onStateChangeRef.current?.({
      folderId: folder ? folder.id : null,
      folderIndex,
      itemIndex: folder ? itemIndex : 0
    })
  }, [foldersStatus, folder, folderIndex, itemIndex])

  /** Loads pages until `index` is among them, so focus can return deep into a folder. */
  const openFolder = useCallback(async (target: BookmarkFolder, index: number, focusItem = 0) => {
    const request = Symbol()
    folderRequestRef.current = request
    pagingRef.current = { page: 0, hasMore: false, busy: false }
    setFolder(target)
    setFolderIndex(index)
    setItems([])
    setItemIndex(focusItem)
    setItemsStatus('loading')
    setArea('grid')
    setRemoving(false)
    setScrollWithFocus(true)
    try {
      let loaded: MovieItem[] = []
      let page = 0
      let total = 1
      do {
        page += 1
        const response = await getBookmarkItems(target.id, page, BOOKMARKS_PER_PAGE)
        if (folderRequestRef.current !== request) return
        const known = new Set(loaded.map(item => item.id))
        loaded = [...loaded, ...response.items.filter(item => !known.has(item.id))]
        total = response.pagination.total
      } while (page < total && loaded.length <= focusItem)
      pagingRef.current = { page, hasMore: page < total, busy: false }
      setItems(loaded)
      setItemIndex(Math.max(0, Math.min(focusItem, loaded.length - 1)))
      setItemsStatus('ready')
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load bookmark items:', err)
      if (folderRequestRef.current === request) setItemsStatus('error')
    }
  }, [])

  const loadMore = useCallback(async () => {
    const paging = pagingRef.current
    if (!folder || paging.busy || !paging.hasMore) return
    paging.busy = true
    setLoadingMore(true)
    try {
      const response = await getBookmarkItems(folder.id, paging.page + 1, BOOKMARKS_PER_PAGE)
      if (pagingRef.current !== paging) return
      paging.page += 1
      paging.hasMore = paging.page < response.pagination.total
      setItems(prev => {
        const known = new Set(prev.map(item => item.id))
        return [...prev, ...response.items.filter(item => !known.has(item.id))]
      })
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load more bookmark items:', err)
    } finally {
      paging.busy = false
      setLoadingMore(false)
    }
  }, [folder])

  const restoreRef = useRef(initialFolderId)
  const loadFolders = useCallback(async () => {
    setFoldersStatus('loading')
    try {
      const loaded = await getBookmarkFolders()
      const restoredId = restoreRef.current
      restoreRef.current = null
      setFolders(loaded)
      setFolderIndex(prev => Math.min(prev, loaded.length))
      const position = loaded.findIndex(candidate => candidate.id === restoredId)
      if (position >= 0) void openFolder(loaded[position], position, initialItemIndex)
      setFoldersStatus('ready')
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load bookmarks:', err)
      setFoldersStatus('error')
    }
  }, [openFolder, initialItemIndex])

  // Once on mount: the parent echoes focus back through the initial* props.
  useEffect(() => {
    void loadFolders()
    return () => { folderRequestRef.current = null }
  }, [])

  const backToFolders = useCallback(() => {
    folderRequestRef.current = null
    pagingRef.current = { page: 0, hasMore: false, busy: false }
    setFolder(null)
    setItems([])
    setItemIndex(0)
    setRemoving(false)
    setLoadingMore(false)
    setArea('grid')
    setScrollWithFocus(true)
  }, [])

  const openDialog = (next: Dialog) => {
    setDialogError(null)
    setDialog(next)
  }

  const runDialogAction = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setDialogError(null)
    try {
      await action()
      setDialog(null)
    } catch (err) {
      if (import.meta.env.DEV) console.error('Bookmark change failed:', err)
      setDialogError(t.sectionsActionFailed)
    } finally {
      setBusy(false)
    }
  }

  const createFolder = (name: string) => runDialogAction(async () => {
    const created = await createBookmarkFolder(name)
    setScrollWithFocus(true)
    setFolderIndex(folders.length)
    setFolders([...folders, created])
  })

  const targetFolder = folder || folders[folderIndex]
  const deleteFolder = () => runDialogAction(async () => {
    if (!targetFolder) return
    await deleteBookmarkFolder(targetFolder.id)
    setFolders(folders.filter(other => other.id !== targetFolder.id))
    setFolderIndex(Math.max(0, Math.min(folderIndex, folders.length - 2)))
    if (folder) backToFolders()
  })

  const targetItem = items[itemIndex]
  const removeItem = () => runDialogAction(async () => {
    if (!folder || !targetItem) return
    await removeFromBookmark(targetItem.id, folder.id)
    setItems(items.filter(other => other.id !== targetItem.id))
    setItemIndex(Math.max(0, Math.min(itemIndex, items.length - 2)))
    setFolders(folders.map(other => (other.id === folder.id ? { ...other, count: Math.max(0, other.count - 1) } : other)))
    if (items.length === 1) setRemoving(false)
  })

  const status = folder ? itemsStatus : foldersStatus
  const tools: { id: ToolId; label: string }[] = !folder || status !== 'ready' ? [] : [
    ...(items.length > 0 ? [{ id: 'remove' as const, label: t.bookmarksRemoveItem }] : []),
    { id: 'delete', label: t.deleteFolder }
  ]
  const focusedTool = Math.min(toolIndex, Math.max(0, tools.length - 1))
  const runTool = (id: ToolId) => {
    if (id === 'delete') {
      openDialog('deleteFolder')
    } else {
      setRemoving(!removing)
      if (!removing) {
        setScrollWithFocus(true)
        setArea('grid')
      }
    }
  }

  const selectItem = (item: MovieItem) => {
    if (removing) openDialog('removeItem')
    else onSelectItem(item.id, item)
  }

  const activateFolder = (index: number) => {
    if (index === folders.length) openDialog('create')
    else if (folders[index]) void openFolder(folders[index], index)
  }

  const showsGrid = status === 'ready' && (!folder || items.length > 0)
  /** Empty folder: only its toolbar and the message are left to focus. */
  const messageActive = !dialog && !showsGrid && area === 'grid'

  const getHandlers = (): KeyboardHandlers => {
    if (area === 'tools') {
      return {
        onLeft: () => (focusedTool > 0 ? setToolIndex(focusedTool - 1) : onNavigateToMenu()),
        onRight: () => setToolIndex(Math.min(tools.length - 1, focusedTool + 1)),
        onDown: () => {
          setScrollWithFocus(true)
          setArea('grid')
        },
        onEnter: () => { if (tools[focusedTool]) runTool(tools[focusedTool].id) },
        onBack: removing ? () => setRemoving(false) : backToFolders
      }
    }
    if (!folder) {
      return {
        ...createGridNavigationHandlers({
          itemCount: folders.length + 1,
          itemsPerRow: FOLDER_COLUMNS,
          focusedIndex: folderIndex,
          setFocusedIndex: index => {
            setScrollWithFocus(true)
            setFolderIndex(index)
          },
          onSelect: activateFolder,
          onLeftEdge: onNavigateToMenu
        }),
        onBack: onNavigateToMenu,
        onRed: () => { if (folders[folderIndex]) openDialog('deleteFolder') }
      }
    }
    const grid = createGridNavigationHandlers({
      itemCount: items.length,
      itemsPerRow,
      focusedIndex: itemIndex,
      setFocusedIndex: index => {
        setScrollWithFocus(true)
        setItemIndex(index)
      },
      onSelect: index => { if (items[index]) selectItem(items[index]) },
      onLeftEdge: onNavigateToMenu,
      onTopEdge: () => setArea('tools')
    })
    return {
      ...grid,
      onDown: () => {
        grid.onDown?.()
        if (itemIndex + itemsPerRow * 3 >= items.length) void loadMore()
      },
      onBack: removing ? () => setRemoving(false) : backToFolders,
      onRed: () => { if (targetItem) openDialog('removeItem') }
    }
  }
  useKeyboardNavigation(dialog || messageActive ? forwardKeys(dialog ? dialogKeys : messageKeys) : getHandlers(), isActive)

  useScrollToFocused({
    containerRef: scrollRef,
    focusedIndex: folderIndex,
    itemSelector: '.bookmarks-folder',
    itemCount: folders.length + 1,
    enabled: !folder && showsGrid && scrollWithFocus
  })

  const message = () => {
    if (status === 'loading') return { loading: true, text: t.loading, hint: folder ? undefined : t.sectionsBackHint }
    const back = folder ? [{ label: t.bookmarksBack, onSelect: backToFolders }] : []
    if (status === 'error') {
      const retry = {
        label: t.retry,
        onSelect: () => { void (folder ? openFolder(folder, folderIndex, itemIndex) : loadFolders()) }
      }
      return { text: t.errorLoading, actions: [retry, ...back] }
    }
    return { text: t.bookmarksEmptyFolder, actions: back }
  }

  return (
    <div class="section-screen bookmarks-screen">
      <div class="section-head">
        <h1 class="ui-title">{folder ? folder.title : t.menuBookmarks}</h1>
        {tools.length > 0 && (
          <div class="section-tools">
            {tools.map((tool, index) => (
              <button
                key={tool.id}
                type="button"
                class={`ui-pill bookmarks-tool-${tool.id} ${tool.id === 'remove' && removing ? 'active' : ''} ${area === 'tools' && focusedTool === index ? 'focused' : ''}`}
                onMouseEnter={() => {
                  if (!isPointerActive()) return
                  setArea('tools')
                  setToolIndex(index)
                }}
                onClick={() => runTool(tool.id)}
              >
                {tool.id === 'remove' && <RemoteKeyDots color="red" />}
                {tool.label}
              </button>
            ))}
          </div>
        )}
        {!folder && folders.length > 0 && showsGrid && (
          <div class="ui-hint bookmarks-hint">
            <RemoteKeyDots color="red" />
            {t.deleteFolder}
          </div>
        )}
        {removing && <div class="ui-hint bookmarks-hint">{t.bookmarksRemoveHint}</div>}
      </div>

      {!showsGrid && (
        <ScreenMessage
          key={`${folder ? folder.id : 'folders'}-${status}`}
          {...message()}
          keys={messageKeys}
          hasFocus={messageActive}
          onBack={folder ? backToFolders : onNavigateToMenu}
          onLeftEdge={onNavigateToMenu}
          onTopEdge={tools.length > 0 ? () => setArea('tools') : undefined}
        />
      )}

      {showsGrid && (
        <div class="section-scroll" key={folder ? `items-${folder.id}` : 'folders'} ref={scrollRef}>
          <FocusPlate />
          {folder ? (
            <PosterGrid
              items={items}
              focusedIndex={itemIndex}
              hasFocus={area === 'grid'}
              itemsPerRow={itemsPerRow}
              scrollRef={scrollRef}
              scrollToFocused={scrollWithFocus}
              onHover={index => {
                setScrollWithFocus(false)
                setArea('grid')
                setItemIndex(index)
              }}
              onSelect={(item, index) => {
                setArea('grid')
                setItemIndex(index)
                selectItem(item)
              }}
            />
          ) : (
            <div class="bookmarks-folders">
              {folders.map((entry, index) => (
                <div
                  key={entry.id}
                  class={`bookmarks-folder ${folderIndex === index ? 'focused' : ''}`}
                  onMouseEnter={() => {
                    if (!isPointerActive()) return
                    setScrollWithFocus(false)
                    setFolderIndex(index)
                  }}
                  onClick={() => activateFolder(index)}
                >
                  <div class="bookmarks-folder-title">{entry.title}</div>
                  <div class="bookmarks-folder-count"><FilmIcon size={28} /><span>{entry.count}</span></div>
                </div>
              ))}
              <div
                class={`bookmarks-folder bookmarks-folder-create ${folderIndex === folders.length ? 'focused' : ''}`}
                onMouseEnter={() => {
                  if (!isPointerActive()) return
                  setScrollWithFocus(false)
                  setFolderIndex(folders.length)
                }}
                onClick={() => {
                  setFolderIndex(folders.length)
                  openDialog('create')
                }}
              >
                <div class="bookmarks-folder-title">+ {t.createFolder}</div>
              </div>
            </div>
          )}
          {loadingMore && <div class="section-more"><LoadingSpinner /></div>}
        </div>
      )}

      {dialog === 'create' && (
        <CreateFolderDialog
          busy={busy}
          error={dialogError}
          keys={dialogKeys}
          onCreate={name => { void createFolder(name) }}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog === 'deleteFolder' && targetFolder && (
        <ConfirmDialog
          title={t.confirmDelete}
          confirmLabel={t.deleteFolder}
          busy={busy}
          error={dialogError}
          keys={dialogKeys}
          onConfirm={() => { void deleteFolder() }}
          onCancel={() => setDialog(null)}
        >
          <p class="bookmarks-dialog-name">{targetFolder.title} ({targetFolder.count})</p>
        </ConfirmDialog>
      )}
      {dialog === 'removeItem' && targetItem && (
        <ConfirmDialog
          title={t.bookmarksRemoveConfirm}
          confirmLabel={t.bookmarksRemoveItem}
          busy={busy}
          error={dialogError}
          keys={dialogKeys}
          onConfirm={() => { void removeItem() }}
          onCancel={() => setDialog(null)}
        >
          <p class="bookmarks-dialog-name">{cardTitleForLanguage(targetItem.title, language)}</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
