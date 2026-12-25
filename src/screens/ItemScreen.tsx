import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { isItemInWatchlist, ItemDetails, MovieItem, toggleWatched, toggleWatchlist } from '../api/kinopub'
import { getLocalPlaybackProgress } from '../storage'
import { KeyboardHandlers, useDebounce, useEventListener, useKeyboardNavigation } from '../hooks'
import { useBookmarkFolders } from '../hooks/useBookmarkFolders'
import { useItemDetails } from '../hooks/useItemDetails'
import { LoadingState } from '../components/LoadingSpinner'
import { getEpisodeCardLabels } from '../components/EpisodeCard'
import { FolderDialog } from '../components/FolderDialog'
import { cardTitleForLanguage } from '../components/MovieCard'
import { RemoteKeyDots } from '../components/RemoteKeyDots'
import { EpisodeShelf } from '../components/item/EpisodeShelf'
import { ItemAction, ItemActions } from '../components/item/ItemActions'
import { ItemBanner } from '../components/item/ItemBanner'
import { ItemInfo, ItemInfoLinks } from '../components/item/ItemInfo'
import { ItemMore, MoreFocus, MoreZone } from '../components/item/ItemMore'
import { SeasonTabs } from '../components/item/SeasonTabs'
import { useI18n } from '../i18n'
import { EpisodeNavigationTarget, findLastPlayedEpisode, getContinueAction, getContinueEpisode, getSeasonStartIndex, isEpisodeWatched, markEpisodeWatched, orderSeasons } from '../utils/episodes'
import { clearItemReturns, ItemReturnPoint, saveItemReturn, takeItemReturn } from '../utils/itemReturn'
import { isPointerActive } from '../utils/pointerActivity'
import { findVideoByNumber, hasVideoVersions, videoVersionLabel } from '../utils/videoVersions'
import { mergeResumeTime } from '../utils/watching'
import { getAvailableQualities } from '../webos/player'
import '../styles/item.css'
import '../styles/seasons.css'

interface PlayOptions {
  quality?: string
  video?: number
}

interface ItemScreenProps {
  itemId: number
  preview?: MovieItem | null
  onBack: () => void
  onPlay: (itemId: number, season?: number, episode?: number, options?: PlayOptions) => void
  onPlayTrailer: (url: string, title: string) => void
  /** Not called any more: seasons and episodes are on this page. */
  onSelectSeries?: (seriesId: number) => void
  onSelectItem: (itemId: number, preview?: MovieItem) => void
  onSelectGenre?: (genreId: number, itemType: string) => void
  onSelectActor?: (name: string) => void
  onSelectDirector?: (name: string) => void
  onNavigateToMenu: () => void
  isActive: boolean
}

type Zone = 'actions' | 'seasons' | 'episodes' | 'episodeAction'

interface EpisodePosition {
  index: number
  /** Episode standing in the focus slot; hover moves the focus without it. */
  scroll: number
}

/** Holding Left/Right over the seasons must not load every shelf on the way. */
const SEASON_SETTLE_MS = 160

function isSeriesType(type?: string): boolean {
  return type === 'serial' || type === 'docuserial' || type === 'tvshow'
}

function formatClock(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const pad = (value: number) => (value < 10 ? `0${value}` : String(value))
  const tail = `${pad(minutes)}:${pad(seconds % 60)}`
  return hours > 0 ? `${hours}:${tail}` : tail
}

/** Opening another title from this one starts a clean page. */
export function ItemScreen(props: ItemScreenProps) {
  return <ItemPage key={props.itemId} {...props} />
}

function ItemPage({
  itemId,
  preview = null,
  onBack,
  onPlay,
  onPlayTrailer,
  onSelectItem,
  onSelectGenre,
  onSelectActor,
  onSelectDirector,
  onNavigateToMenu,
  isActive
}: ItemScreenProps) {
  const { t, language } = useI18n()
  const { item, loading, error, quality, videoNumber, reload, setQuality, selectVersion, updateItem } = useItemDetails(itemId, t.errorLoading)
  const bookmarks = useBookmarkFolders(itemId)

  const [returnPoint] = useState<ItemReturnPoint | null>(() => takeItemReturn(itemId))
  const [zone, setZone] = useState<Zone>('actions')
  const [actionId, setActionId] = useState(returnPoint?.kind === 'action' ? returnPoint.id : 'play')
  const [menu, setMenu] = useState<{ id: string; index: number } | null>(null)
  const [seasonIndex, setSeasonIndex] = useState(0)
  const [tabIndex, setTabIndex] = useState(0)
  /** Last position in each season. */
  const [positions, setPositions] = useState<Record<number, EpisodePosition>>({})
  const [moreOpen, setMoreOpen] = useState(returnPoint?.kind === 'more')
  const [playWhenLoaded, setPlayWhenLoaded] = useState(false)
  const [inWatchlist, setInWatchlist] = useState(false)
  const [watchlistBusy, setWatchlistBusy] = useState(false)

  const seasons = useMemo(() => orderSeasons(item?.seasons), [item?.seasons])
  const hasSeasons = seasons.length > 0
  const seriesLike = item ? hasSeasons : isSeriesType(preview?.type)
  const continueAction = useMemo(() => getContinueAction(item?.seasons), [item?.seasons])

  // Leaving for the player or another title keeps the way back; the menu drops it.
  const leavingRef = useRef(false)
  const leave = (point: ItemReturnPoint | null) => {
    leavingRef.current = true
    if (point) saveItemReturn(itemId, point)
  }
  useEffect(() => () => { if (!leavingRef.current) clearItemReturns() }, [])
  const wasActiveRef = useRef(isActive)
  useEffect(() => {
    // Playback was cancelled or failed: this page never went away.
    if (isActive && !wasActiveRef.current && leavingRef.current) {
      leavingRef.current = false
      takeItemReturn(itemId)
    }
    wasActiveRef.current = isActive
  }, [isActive, itemId])

  const goBack = () => {
    leave(null)
    onBack()
  }

  const showEpisode = (target: EpisodeNavigationTarget | null): boolean => {
    const season = target ? seasons.findIndex(entry => entry.number === target.season) : -1
    if (!target || season < 0) return false
    const index = Math.max(0, seasons[season].episodes.findIndex(entry => entry.number === target.episode))
    setSeasonIndex(season)
    setTabIndex(season)
    setPositions(prev => ({ ...prev, [season]: { index, scroll: index } }))
    return true
  }

  // Once per title: open the shelf on the episode to continue or just played.
  const loadedId = item?.id
  useEffect(() => {
    if (!hasSeasons) return
    if (returnPoint?.kind === 'player') {
      if (showEpisode(findLastPlayedEpisode(returnPoint.seasons, seasons, returnPoint))) setZone('episodes')
      return
    }
    showEpisode(getContinueEpisode(seasons))
  }, [loadedId])

  useEffect(() => {
    if (!loadedId || !hasSeasons) return
    let cancelled = false
    isItemInWatchlist(itemId).then(value => {
      if (!cancelled) setInWatchlist(value)
    }).catch(err => {
      if (import.meta.env.DEV) console.error('isItemInWatchlist failed:', err)
    })
    return () => { cancelled = true }
  }, [loadedId, hasSeasons, itemId])

  const video = findVideoByNumber(item?.videos, videoNumber)
  const media = video || item?.seasons?.[0]?.episodes?.[0]
  const qualities = useMemo(() => getAvailableQualities(video?.files), [video?.files])
  const versions = hasVideoVersions(item?.videos) ? (item?.videos || []) : []
  const resumeTime = useMemo(
    () => (video ? mergeResumeTime(video.watching, getLocalPlaybackProgress(itemId, video.number), video.duration) : 0),
    [itemId, video]
  )

  const settledSeason = useDebounce(seasonIndex, SEASON_SETTLE_MS)
  const shelfSeason = zone === 'seasons' && seasons[settledSeason] ? settledSeason : seasonIndex
  const season = seasons[shelfSeason]
  const start = useMemo(() => getSeasonStartIndex(season), [season])
  const position = positions[shelfSeason] || { index: start, scroll: start }
  const episode = season?.episodes[position.index]
  const episodeWatched = Boolean(episode && isEpisodeWatched(episode))

  const setPosition = (next: EpisodePosition) => setPositions(prev => ({ ...prev, [shelfSeason]: next }))

  const playEpisode = (target: EpisodeNavigationTarget, options?: PlayOptions) => {
    leave({ kind: 'player', season: target.season, episode: target.episode, seasons: item?.seasons || [] })
    if (options) onPlay(itemId, target.season, target.episode, options)
    else onPlay(itemId, target.season, target.episode)
  }

  const play = () => {
    if (!item) {
      if (error) reload()
      // Which episode comes next is known only after loading: play it then.
      else if (seriesLike) setPlayWhenLoaded(true)
      else {
        leave(null)
        onPlay(itemId)
      }
      return
    }
    if (continueAction?.kind === 'completed') {
      setZone('episodes')
      return
    }
    const options: PlayOptions = {
      quality: quality || undefined,
      video: versions.length > 1 ? videoNumber : undefined
    }
    if (continueAction) {
      playEpisode(continueAction, options)
    } else {
      leave(null)
      onPlay(itemId, undefined, undefined, options)
    }
  }

  useEffect(() => {
    if (!playWhenLoaded || (!item && !error)) return
    setPlayWhenLoaded(false)
    if (item && isActive) play()
  }, [playWhenLoaded, item, error])

  const toggleEpisodeWatched = () => {
    if (!season || !episode) return
    const watched = !episodeWatched
    const mark = (value: boolean) => updateItem(current => ({
      ...current,
      seasons: markEpisodeWatched(current.seasons || [], season.number, episode.number, value)
    }))
    // Keep the shelf where it is: marking changes which episode comes next.
    setPosition(position)
    mark(watched)
    toggleWatched({ id: itemId, season: season.number, video: episode.number }).catch(err => {
      mark(!watched)
      if (import.meta.env.DEV) console.error('Failed to toggle watched:', err)
    })
  }

  const toggleWatching = async () => {
    if (watchlistBusy) return
    setWatchlistBusy(true)
    try {
      await toggleWatchlist(itemId)
      setInWatchlist(value => !value)
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to toggle watching:', err)
    } finally {
      setWatchlistBusy(false)
    }
  }

  const shell: ItemDetails | null = useMemo(() => item || (preview
    ? { ...preview, directors: [], actors: [], countries: [], genres: [] }
    : null), [item, preview])

  const fullTitle = shell?.title || ''
  const title = cardTitleForLanguage(fullTitle, language)
  const originalTitle = useMemo(() => {
    const names = fullTitle.split(' / ').map(name => name.trim()).filter(name => name && name !== title)
    return names.length > 0 && fullTitle !== title ? names.join(' / ') : null
  }, [fullTitle, title])

  const hoursAndMinutes = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    return hours > 0 ? `${hours} ${t.hourShort} ${minutes} ${t.minuteShort}` : `${minutes} ${t.minuteShort}`
  }

  const actions: ItemAction[] = []
  let playLabel = t.play
  if (error && !item) playLabel = t.retry
  else if (continueAction?.kind === 'completed') playLabel = t.allWatched
  else if (continueAction) {
    const verb = continueAction.kind === 'start' ? t.startWatching : t.menuContinue
    playLabel = `${verb} · S${continueAction.season}E${continueAction.episode}`
  } else if (resumeTime > 0) playLabel = t.menuContinue
  actions.push({
    id: 'play',
    label: playLabel,
    value: !continueAction && resumeTime > 0 ? t.itemResumeFrom.replace('{time}', formatClock(resumeTime)) : undefined,
    icon: error && !item ? undefined : 'play',
    buttonClass: 'item-button-primary',
    busy: playWhenLoaded,
    run: play
  })
  if (!seriesLike && quality && qualities.length > 1) {
    actions.push({
      id: 'quality',
      label: quality,
      labelClass: 'item-quality-badge',
      options: qualities.map(value => ({ key: value, label: value, checked: value === quality })),
      onOption: index => setQuality(qualities[index])
    })
  }
  if (versions.length > 1 && video) {
    actions.push({
      id: 'version',
      label: videoVersionLabel(video, t.videoVersion),
      labelClass: 'item-version-label',
      options: versions.map(entry => ({
        key: String(entry.number),
        label: videoVersionLabel(entry, t.videoVersion),
        meta: entry.duration && entry.duration > 0 ? hoursAndMinutes(entry.duration) : undefined,
        checked: entry.number === video.number
      })),
      onOption: index => selectVersion(versions[index].number)
    })
  }
  actions.push({ id: 'bookmarks', label: t.itemBookmark, run: () => { void bookmarks.openDialog() } })
  if (seriesLike) {
    actions.push({
      id: 'watchlist',
      label: inWatchlist ? t.removeFromWatchlist : t.addToWatchlist,
      busy: watchlistBusy,
      run: () => { void toggleWatching() }
    })
  }
  const trailerUrl = item?.trailer?.url
  if (trailerUrl) {
    actions.push({
      id: 'trailer',
      label: t.trailer,
      run: () => {
        leave({ kind: 'action', id: 'trailer' })
        onPlayTrailer(trailerUrl, `${title} - ${t.trailer}`)
      }
    })
  }
  actions.push({ id: 'more', label: t.itemMore, run: () => setMoreOpen(true) })

  const actionIndex = Math.max(0, actions.findIndex(action => action.id === actionId))
  const focusedAction = actions[actionIndex]
  const menuAction = menu && actions.find(action => action.id === menu.id && action.options)

  const runAction = (action: ItemAction) => {
    setZone('actions')
    setActionId(action.id)
    if (action.options) {
      setMenu({ id: action.id, index: Math.max(0, action.options.findIndex(option => option.checked)) })
    } else {
      setMenu(null)
      action.run?.()
    }
  }
  const chooseOption = (index: number) => {
    menuAction?.onOption?.(index)
    setMenu(null)
  }

  const zones: Zone[] = ['actions']
  if (seasons.length > 1) zones.push('seasons')
  if (season?.episodes.length) zones.push('episodes', 'episodeAction')
  const current: Zone = zones.includes(zone) ? zone : 'actions'

  const enterZone = (next: Zone) => {
    if (next === 'seasons') setTabIndex(seasonIndex)
    if (next === 'episodes') setPosition({ index: position.index, scroll: position.index })
    setZone(next)
  }
  const selectSeason = (index: number) => {
    setSeasonIndex(index)
    setTabIndex(index)
    setZone('seasons')
  }

  const handlers = ((): KeyboardHandlers => {
    if (bookmarks.open) {
      return {
        onBack: bookmarks.close,
        onUp: () => bookmarks.focus(bookmarks.focusedIndex - 1),
        onDown: () => bookmarks.focus(bookmarks.focusedIndex + 1),
        onEnter: () => { void bookmarks.activate(bookmarks.focusedIndex) }
      }
    }
    if (menu && menuAction?.options) {
      const last = menuAction.options.length - 1
      return {
        onUp: () => setMenu({ id: menu.id, index: Math.max(0, menu.index - 1) }),
        onDown: () => setMenu({ id: menu.id, index: Math.min(last, menu.index + 1) }),
        onEnter: () => chooseOption(menu.index),
        onBack: () => setMenu(null),
        onRed: () => setMenu(null)
      }
    }

    const step = zones.indexOf(current)
    const vertical: KeyboardHandlers = {
      onUp: () => { if (step > 0) enterZone(zones[step - 1]) },
      onDown: () => {
        if (step < zones.length - 1) enterZone(zones[step + 1])
        else setMoreOpen(true)
      },
      onBack: () => {
        if (current === 'actions') goBack()
        else setZone('actions')
      },
      onYellow: () => { void bookmarks.openDialog() }
    }

    if (current === 'seasons') {
      return {
        ...vertical,
        onLeft: () => {
          if (tabIndex > 0) selectSeason(tabIndex - 1)
          else onNavigateToMenu()
        },
        onRight: () => { if (tabIndex < seasons.length - 1) selectSeason(tabIndex + 1) },
        onEnter: () => {
          if (tabIndex !== seasonIndex) selectSeason(tabIndex)
          else enterZone('episodes')
        }
      }
    }
    if (current === 'episodes' && season) {
      const focusEpisode = (index: number) => setPosition({ index, scroll: index })
      return {
        ...vertical,
        onLeft: () => {
          if (position.index > 0) focusEpisode(position.index - 1)
          else onNavigateToMenu()
        },
        onRight: () => { if (position.index < season.episodes.length - 1) focusEpisode(position.index + 1) },
        onEnter: () => { if (episode) playEpisode({ season: season.number, episode: episode.number }) },
        onGreen: toggleEpisodeWatched
      }
    }
    if (current === 'episodeAction') {
      return { ...vertical, onLeft: onNavigateToMenu, onEnter: toggleEpisodeWatched, onGreen: toggleEpisodeWatched }
    }
    return {
      ...vertical,
      onLeft: () => {
        if (actionIndex > 0) setActionId(actions[actionIndex - 1].id)
        else onNavigateToMenu()
      },
      onRight: () => { if (actionIndex < actions.length - 1) setActionId(actions[actionIndex + 1].id) },
      onEnter: () => runAction(focusedAction)
    }
  })()

  // Back and the menu must work even while (or after) the title failed to load.
  const emptyHandlers: KeyboardHandlers = {
    onBack: goBack,
    onLeft: onNavigateToMenu,
    onEnter: () => { if (error) reload() }
  }
  useKeyboardNavigation(shell ? handlers : emptyHandlers, isActive && !moreOpen)

  useEventListener('wheel', event => {
    if (event.deltaY < 24) return
    event.preventDefault()
    setMoreOpen(true)
  }, isActive && Boolean(item) && !moreOpen && !bookmarks.open && !menu)

  const infoLinks = useRef({} as ItemInfoLinks)
  const fromInfo = (open: () => void) => {
    leave({ kind: 'action', id: 'play' })
    open()
  }
  infoLinks.current = {
    onSelectGenre: genreId => { if (shell) fromInfo(() => onSelectGenre?.(genreId, shell.type)) },
    onSelectActor: name => fromInfo(() => onSelectActor?.(name)),
    onSelectDirector: name => fromInfo(() => onSelectDirector?.(name))
  }

  const cardLabels = useMemo(() => getEpisodeCardLabels(t), [t])

  if (!shell) {
    return (
      <div class="item-screen">
        {loading ? <LoadingState /> : (
          <div class="item-loading">
            <span class="item-error-text" role="alert">{error || t.errorLoading}</span>
            <button type="button" class="ui-button item-button-primary focused" onClick={reload}>{t.retry}</button>
          </div>
        )}
      </div>
    )
  }

  const moreFrom = (focus: MoreFocus) => leave({ kind: 'more', zone: focus.zone, index: focus.index })

  return (
    <>
      <div class="item-screen">
        <ItemBanner
          posterUrl={(item?.posters?.wide || '').trim() || null}
          waiting={loading}
          series={seriesLike}
        />

        <div class={`item-content ${moreOpen ? 'details-expanded' : ''}`}>
          <section class="item-summary" aria-hidden={moreOpen}>
            <ItemInfo
              item={shell}
              title={title}
              originalTitle={originalTitle}
              versionSeconds={video?.duration}
              series={seriesLike}
              error={error && !item ? t.errorLoading : null}
              links={infoLinks}
            />

            <ItemActions
              actions={actions}
              focusedId={current === 'actions' && !moreOpen ? focusedAction.id : null}
              menu={menuAction ? menu : null}
              onHover={id => {
                if (menu) return
                setZone('actions')
                setActionId(id)
              }}
              onRun={runAction}
              onMenuHover={index => { if (menu) setMenu({ id: menu.id, index }) }}
              onMenuSelect={chooseOption}
              onMenuClose={() => setMenu(null)}
            />

            {seriesLike && (
              <div class="item-episodes">
                {hasSeasons ? (
                  <SeasonTabs
                    seasons={seasons}
                    currentIndex={seasonIndex}
                    focusedIndex={current === 'seasons' && !moreOpen ? tabIndex : null}
                    onHover={index => {
                      setTabIndex(index)
                      setZone('seasons')
                    }}
                    onSelect={selectSeason}
                  />
                ) : !error && <LoadingState />}
                {season && (
                  <EpisodeShelf
                    episodes={season.episodes}
                    seasonNumber={season.number}
                    seriesPoster={item?.posters?.medium || item?.posters?.small}
                    scrollIndex={position.scroll}
                    focusedIndex={current === 'episodes' && !moreOpen ? position.index : null}
                    labels={cardLabels}
                    onHover={index => {
                      setPosition({ index, scroll: position.scroll })
                      setZone('episodes')
                    }}
                    onActivate={index => {
                      setPosition({ index, scroll: position.scroll })
                      setZone('episodes')
                      playEpisode({ season: season.number, episode: season.episodes[index].number })
                    }}
                    onShift={delta => {
                      const last = season.episodes.length - 1
                      const scroll = Math.max(0, Math.min(last, position.scroll + delta))
                      // The card under the cursor keeps its place on the screen.
                      const index = Math.max(0, Math.min(last, position.index + scroll - position.scroll))
                      setPosition({ index, scroll })
                    }}
                  />
                )}
                {episode && (
                  <button
                    type="button"
                    class={`ui-button item-episode-action ${current === 'episodeAction' && !moreOpen ? 'focused' : ''}`}
                    onMouseEnter={() => { if (isPointerActive()) setZone('episodeAction') }}
                    onClick={toggleEpisodeWatched}
                  >
                    <RemoteKeyDots count={2} />
                    <span>{episodeWatched ? t.markUnwatched : t.markWatched}</span>
                    <span class="ui-button-value">{t.episode} {episode.number}</span>
                  </button>
                )}
              </div>
            )}

            <button type="button" class="item-scroll-hint" onClick={() => setMoreOpen(true)}>
              <span class="item-scroll-hint-icon" aria-hidden="true" />
              <span>{t.fullInfo}</span>
            </button>
          </section>

          <ItemMore
            itemId={itemId}
            item={item}
            shell={shell}
            title={title}
            audios={media?.audios || []}
            subtitles={media?.subtitles || []}
            open={moreOpen}
            isActive={isActive}
            initialFocus={returnPoint?.kind === 'more' ? { zone: returnPoint.zone as MoreZone, index: returnPoint.index } : null}
            onClose={() => setMoreOpen(false)}
            onNavigateToMenu={onNavigateToMenu}
            onSelectItem={(selected, focus) => {
              moreFrom(focus)
              onSelectItem(selected.id, selected)
            }}
            onSelectGenre={(genreId, focus) => {
              moreFrom(focus)
              onSelectGenre?.(genreId, shell.type)
            }}
            onSelectActor={(name, focus) => {
              moreFrom(focus)
              onSelectActor?.(name)
            }}
            onSelectDirector={(name, focus) => {
              moreFrom(focus)
              onSelectDirector?.(name)
            }}
          />
        </div>
      </div>

      {bookmarks.open && (
        <FolderDialog
          status={bookmarks.status}
          folders={bookmarks.folders}
          selectedIds={bookmarks.selectedIds}
          focusedIndex={bookmarks.focusedIndex}
          onFocus={bookmarks.focus}
          onActivate={index => { void bookmarks.activate(index) }}
          onClose={bookmarks.close}
        />
      )}
    </>
  )
}
