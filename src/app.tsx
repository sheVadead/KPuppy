import { useState, useEffect, useCallback, useRef } from 'preact/hooks'
import { AuthScreen } from './screens/AuthScreen'
import { MainScreen } from './screens/MainScreen'
import { ItemScreen } from './screens/ItemScreen'
import { SearchScreen, SearchScreenState, DEFAULT_SEARCH_STATE } from './screens/SearchScreen'
import { CategoryScreen, CategoryFilters, DEFAULT_CATEGORY_FILTERS } from './screens/CategoryScreen'
import { BookmarksScreen } from './screens/BookmarksScreen'
import { CollectionsScreen, CollectionsState } from './screens/CollectionsScreen'
import { MyCinemaScreen, resetMyCinemaSession } from './screens/MyCinemaScreen'
import { HistoryScreen, HistoryScreenState } from './screens/HistoryScreen'
import { LiveTVScreen } from './screens/LiveTVScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { UserScreen } from './screens/UserScreen'
import { NewEpisodesScreen } from './screens/NewEpisodesScreen'
import { PlayerScreen } from './screens/PlayerScreen'
import { RemoteDebugOverlay } from './components/RemoteDebugOverlay'
import { LoadingState } from './components/LoadingSpinner'
import { getMenuIdByIndex, getMenuIndexById, moveMenuFocus, MenuDirection } from './components/SideMenu'
import { KEY_CODES } from './hooks'
import { ScreenManager } from './components/ScreenManager'
import { isAuthenticated, clearTokens, getTokens, getLocalSettings, saveReturnTo, getReturnTo, clearReturnTo, getContentTypesCache, saveContentTypesCache, getSavedAudioPreference, findAudioIndex, getLocalPlaybackProgress, ReturnToState } from './storage'
import { refreshAccessToken, getItem, getMediaLinks, setOnAuthError, getDeviceInfo, markTime, invalidatePlaybackLists, getWatchingProgress, getContentTypes, registerDevice, VideoFile, Audio, Subtitle, MovieItem } from './api/kinopub'
import { applyPreferredDeviceDefaultsOnce } from './preferredDefaults'
import { saveTokens } from './storage'
import { launchNativePlayer, getStreamUrl, withHlsAudioIndex, getAvailableQualities } from './webos/player'
import { platformBack } from './webos/service'
import { mergeResumeTime } from './utils/watching'
import { buildSeasonsSummary, getContinueAction, getEpisodeNeighbors, type EpisodeNavigationTarget, type SeasonSummary } from './utils/episodes'
import { buildVideosSummary, findVideoByNumber } from './utils/videoVersions'
import { useI18n } from './i18n'
import { Translations } from './i18n/translations'
import './styles/global.css'
import './styles/sidemenu.css'

type FocusArea = 'menu' | 'content'

interface ScreenFocusState {
  row: number
  col: number
}

interface PlayerState {
  url: string
  title: string
  poster?: string
  audios: Audio[]
  subtitles: Subtitle[]
  files: VideoFile[]
  streamingType?: string
  initialQuality?: string
  itemId: number
  /** Episode/video number for Kinopub marktime API */
  video: number
  season?: number
  episode?: number
  previousEpisode?: EpisodeNavigationTarget
  nextEpisode?: EpisodeNavigationTarget
  seasonsSummary?: SeasonSummary[]
  startTime: number
  initialAudioIndex: number
}

interface BookmarksPosition {
  folderId: number | null
  folderIndex: number
  itemIndex: number
}

interface ItemStackEntry {
  itemId: number
  itemPreview: MovieItem | null
}

interface NavHistoryEntry {
  itemId: number | null
  itemPreview: MovieItem | null
  itemStack: ItemStackEntry[]
  selectedMenuId: string
  searchState: SearchScreenState | null
  categoryGenreId: number | null
  categoryFilters: CategoryFilters | null
  screenFocus: Record<string, ScreenFocusState>
  sections: SectionsState
}

/** Where the user is inside the open section; read when it remounts after the player. */
interface SectionsState {
  bookmarks?: BookmarksPosition
  collections?: CollectionsState
  history?: HistoryScreenState
}

interface AppState {
  authenticated: boolean
  selectedMenuId: string
  itemId: number | null
  itemPreview: MovieItem | null
  /** Titles opened one from another ("similar"); Back returns through them. */
  itemStack: ItemStackEntry[]
  focusArea: FocusArea
  menuFocusIndex: number
  screenFocus: Record<string, ScreenFocusState>
  returnToItemId: number | null
  player: PlayerState | null
  playerPreparing: boolean
  /** Short message at the bottom of the screen; hides itself. */
  notice: string | null
  searchState: SearchScreenState | null
  /**
   * Bumped only when search is opened/replaced from outside typing
   * (actor/director chip, Back through navHistory). Must NOT include the
   * query string — that remounted SearchScreen on every keystroke and killed
   * the webOS system keyboard.
   */
  searchInstance: number
  /** Same idea for category screens opened from a genre chip or via Back. */
  categoryInstance: number
  /** Stack of previous screens for actor/director/genre drill-down; Back pops. */
  navHistory: NavHistoryEntry[]
  categoryGenreId: number | null
  categoryFilters: CategoryFilters | null
}

const ITEM_TYPE_TO_CATEGORY: Record<string, string> = {
  movie: 'movies',
  serial: 'series',
  concert: 'concerts',
  '3D': '3d',
  documovie: 'docs',
  tvshow: 'tvshows',
}

const CATEGORY_TITLE_KEYS: Record<string, keyof Translations> = {
  home: 'menuHome',
  search: 'menuSearch',
  watching: 'categoryContinueWatching',
  movies: 'categoryMovies',
  series: 'categorySeries',
  concerts: 'categoryConcerts',
  '3d': 'category3D',
  docs: 'categoryDocs',
  tvshows: 'categoryTvShows',
}

function applyReturnTo(state: AppState, saved: ReturnToState): AppState {
  const selectedMenuId = saved.selectedMenuId || state.selectedMenuId
  return {
    ...state,
    selectedMenuId,
    menuFocusIndex: getMenuIndexById(selectedMenuId),
    itemId: saved.itemId,
    screenFocus: saved.screenFocus || state.screenFocus,
    returnToItemId: null
  }
}

function snapshotForHistory(
  state: AppState,
  screenFocus: Record<string, ScreenFocusState>,
  sections: SectionsState
): NavHistoryEntry {
  return {
    itemId: state.itemId,
    itemPreview: state.itemPreview,
    itemStack: state.itemStack,
    selectedMenuId: state.selectedMenuId,
    searchState: state.searchState,
    categoryGenreId: state.categoryGenreId,
    categoryFilters: state.categoryFilters,
    screenFocus,
    sections
  }
}

export function App() {
  const { t } = useI18n()
  const [state, setState] = useState<AppState>(() => {
    const initial: AppState = {
      authenticated: isAuthenticated(),
      selectedMenuId: 'home',
      itemId: null,
      itemPreview: null,
      itemStack: [],
      focusArea: 'content',
      menuFocusIndex: 0,
      screenFocus: {},
      returnToItemId: null,
      player: null,
      playerPreparing: false,
      notice: null,
      searchState: null,
      searchInstance: 0,
      categoryInstance: 0,
      navHistory: [],
      categoryGenreId: null,
      categoryFilters: null
    }

    const savedReturnTo = getReturnTo()
    if (savedReturnTo) {
      clearReturnTo()
      return applyReturnTo(initial, savedReturnTo)
    }
    return initial
  })
  const [initializing, setInitializing] = useState(true)
  const stateRef = useRef(state)
  stateRef.current = state
  /** Last focus position per screen; see handleFocusChange. */
  const screenFocusRef = useRef(state.screenFocus)
  const sectionStateRef = useRef<SectionsState>({})
  const playRequestRef = useRef<symbol | null>(null)
  const translationsRef = useRef(t)
  translationsRef.current = t

  useEffect(() => {
    if (!state.notice) return
    const timer = window.setTimeout(() => setState(prev => ({ ...prev, notice: null })), 5000)
    return () => window.clearTimeout(timer)
  }, [state.notice])

  useEffect(() => {
    async function checkAndRefreshToken() {
      const tokens = getTokens()
      if (!tokens) {
        setState(prev => ({ ...prev, authenticated: false }))
        setInitializing(false)
        return
      }

      if (Date.now() >= tokens.expiresAt) {
        try {
          const newTokens = await refreshAccessToken(tokens.refresh)
          saveTokens({
            access: newTokens.accessToken,
            refresh: newTokens.refreshToken,
            expiresAt: Date.now() + newTokens.expiresIn * 1000
          })
          setState(prev => ({ ...prev, authenticated: true }))
        } catch {
          clearTokens()
          setState(prev => ({ ...prev, authenticated: false }))
        }
      } else {
        setState(prev => ({ ...prev, authenticated: true }))
      }

      setInitializing(false)
    }

    checkAndRefreshToken()
  }, [])

  useEffect(() => {
    if (!state.authenticated) return

    registerDevice()
      .catch(err => {
        if (import.meta.env.DEV) console.error('registerDevice failed:', err)
      })
      .then(() => applyPreferredDeviceDefaultsOnce())
      .catch(err => {
        if (import.meta.env.DEV) console.error('applyPreferredDeviceDefaultsOnce failed:', err)
      })
  }, [state.authenticated])

  useEffect(() => {
    if (!state.authenticated) return

    const cached = getContentTypesCache()
    if (cached) return

    getContentTypes()
      .then(types => saveContentTypesCache(types))
      .catch(err => {
        if (import.meta.env.DEV) console.error('getContentTypes failed:', err)
      })
  }, [state.authenticated])

  const handleAuthenticated = useCallback(() => {
    setState(prev => ({ ...prev, authenticated: true }))
  }, [])

  const handleLogout = useCallback(() => {
    clearTokens()
    resetMyCinemaSession()
    playRequestRef.current = null
    screenFocusRef.current = {}
    sectionStateRef.current = {}
    setState(prev => ({
      ...prev,
      authenticated: false,
      selectedMenuId: 'home',
      menuFocusIndex: 0,
      focusArea: 'content',
      itemId: null,
      itemPreview: null,
      itemStack: [],
      navHistory: [],
      returnToItemId: null,
      player: null,
      playerPreparing: false,
      searchState: null,
      categoryGenreId: null,
      categoryFilters: null
    }))
  }, [])

  useEffect(() => {
    setOnAuthError(handleLogout)
    return () => setOnAuthError(null)
  }, [handleLogout])

  const handleSelectItem = useCallback((itemId: number, preview?: MovieItem) => {
    setState(prev => ({
      ...prev,
      itemId,
      itemPreview: preview ?? null,
      itemStack: prev.itemId !== null && prev.itemId !== itemId
        ? [...prev.itemStack, { itemId: prev.itemId, itemPreview: prev.itemPreview }]
        : prev.itemStack,
      // A pointer click may open a title while the menu still owns the D-pad.
      focusArea: 'content'
    }))
  }, [])

  const handleBackFromItem = useCallback(() => {
    setState(prev => {
      const previous = prev.itemStack[prev.itemStack.length - 1]
      return {
        ...prev,
        itemId: previous ? previous.itemId : null,
        itemPreview: previous ? previous.itemPreview : null,
        itemStack: prev.itemStack.slice(0, -1),
        focusArea: 'content'
      }
    })
  }, [])

  const handleFocusChange = useCallback((screenId: string, row: number, col: number) => {
    // Deliberately not React state: this fires on every D-pad step and is only
    // read when a screen (re)mounts or when saving the native-player return
    // point. Storing it in state re-rendered the whole app per key press.
    screenFocusRef.current = { ...screenFocusRef.current, [screenId]: { row, col } }
  }, [])

  const handleMenuSelect = useCallback((menuId: string) => {
    // A section opened from the menu starts at its beginning; Home and the
    // channel list keep the place the user left.
    const { home, livetv } = screenFocusRef.current
    screenFocusRef.current = { ...(home && { home }), ...(livetv && { livetv }) }
    if (menuId !== stateRef.current.selectedMenuId) sectionStateRef.current = {}
    setState(prev => ({
      ...prev,
      selectedMenuId: menuId,
      menuFocusIndex: getMenuIndexById(menuId),
      focusArea: 'content',
      itemId: null,
      itemPreview: null,
      itemStack: [],
      // Drop search/category filters when leaving that section via the menu.
      searchState: menuId === 'search' ? prev.searchState : null,
      navHistory: [],
      categoryGenreId: null,
      categoryFilters: null
    }))
  }, [])

  const handleSelectGenre = useCallback((genreId: number, itemType: string) => {
    const categoryId = ITEM_TYPE_TO_CATEGORY[itemType] || 'movies'
    const screenFocus = screenFocusRef.current
    const sections = sectionStateRef.current
    screenFocusRef.current = { ...screenFocus, [categoryId]: { row: 0, col: 0 } }
    sectionStateRef.current = {}
    setState(prev => ({
      ...prev,
      navHistory: [...prev.navHistory, snapshotForHistory(prev, screenFocus, sections)],
      itemId: null,
      itemPreview: null,
      itemStack: [],
      selectedMenuId: categoryId,
      menuFocusIndex: getMenuIndexById(categoryId),
      categoryGenreId: genreId,
      categoryFilters: { ...DEFAULT_CATEGORY_FILTERS, genreId },
      categoryInstance: prev.categoryInstance + 1,
      searchState: null,
      focusArea: 'content'
    }))
  }, [])

  const handleCategoryFiltersChange = useCallback((filters: CategoryFilters) => {
    setState(prev => ({
      ...prev,
      categoryFilters: filters,
      categoryGenreId: filters.genreId
    }))
  }, [])

  const handleSearchStateChange = useCallback((searchState: SearchScreenState) => {
    setState(prev => ({ ...prev, searchState }))
  }, [])

  const handleBookmarksStateChange = useCallback((bookmarks: BookmarksPosition) => {
    sectionStateRef.current = { bookmarks }
  }, [])

  const handleCollectionsStateChange = useCallback((collections: CollectionsState) => {
    sectionStateRef.current = { collections }
  }, [])

  const handleHistoryStateChange = useCallback((history: HistoryScreenState) => {
    sectionStateRef.current = { history }
  }, [])

  const pushPersonSearch = useCallback((name: string, field: 'actor' | 'director') => {
    const screenFocus = screenFocusRef.current
    const sections = sectionStateRef.current
    screenFocusRef.current = { ...screenFocus, search: { row: 0, col: 0 } }
    sectionStateRef.current = {}
    setState(prev => {
      // Only push when leaving a real screen (item or an earlier search).
      const shouldPush = prev.itemId != null || prev.searchState != null
      return {
        ...prev,
        navHistory: shouldPush ? [...prev.navHistory, snapshotForHistory(prev, screenFocus, sections)] : prev.navHistory,
        itemId: null,
        itemPreview: null,
        itemStack: [],
        selectedMenuId: 'search',
        menuFocusIndex: getMenuIndexById('search'),
        searchState: { ...DEFAULT_SEARCH_STATE, query: name, field },
        searchInstance: prev.searchInstance + 1,
        categoryGenreId: null,
        categoryFilters: null,
        focusArea: 'content'
      }
    })
  }, [])

  const handleSelectActor = useCallback((name: string) => {
    pushPersonSearch(name, 'actor')
  }, [pushPersonSearch])

  const handleSelectDirector = useCallback((name: string) => {
    pushPersonSearch(name, 'director')
  }, [pushPersonSearch])

  const handleBackFromSearch = useCallback(() => {
    const { navHistory: entries } = stateRef.current
    const entry = entries[entries.length - 1]
    if (entry) {
      screenFocusRef.current = entry.screenFocus
      sectionStateRef.current = entry.sections
    }
    setState(prev => {
      if (prev.navHistory.length === 0) {
        return {
          ...prev,
          selectedMenuId: 'home',
          menuFocusIndex: getMenuIndexById('home'),
          focusArea: 'content',
          itemId: null,
          itemPreview: null,
          itemStack: [],
          searchState: null,
          navHistory: [],
          categoryGenreId: null,
          categoryFilters: null
        }
      }

      const navHistory = prev.navHistory.slice(0, -1)
      const target = prev.navHistory[prev.navHistory.length - 1]
      return {
        ...prev,
        selectedMenuId: target.selectedMenuId,
        menuFocusIndex: getMenuIndexById(target.selectedMenuId),
        itemId: target.itemId,
        itemPreview: target.itemPreview,
        itemStack: target.itemStack,
        searchState: target.searchState,
        // Remount search when restoring a previous query from the stack.
        searchInstance: target.selectedMenuId === 'search'
          ? prev.searchInstance + 1
          : prev.searchInstance,
        categoryInstance: prev.categoryInstance + 1,
        navHistory,
        categoryGenreId: target.categoryGenreId,
        categoryFilters: target.categoryFilters,
        focusArea: 'content'
      }
    })
  }, [])

  const handleNavigateToMenu = useCallback(() => {
    setState(prev => ({
      ...prev,
      focusArea: 'menu',
      // Land on the current section, not a stale index from an earlier visit.
      menuFocusIndex: getMenuIndexById(prev.selectedMenuId)
    }))
  }, [])

  const handleTimeUpdate = useCallback((time: number) => {
    const player = stateRef.current.player
    if (!player || !player.itemId) return
    markTime({
      id: player.itemId,
      time: Math.floor(time),
      video: player.video,
      season: player.season
    }).catch(err => {
      if (import.meta.env.DEV) console.error('markTime failed:', err)
    })
  }, [])

  const handleClosePlayer = useCallback(() => {
    playRequestRef.current = null
    if (stateRef.current.player?.itemId) invalidatePlaybackLists()
    setState(prev => ({ ...prev, player: null, playerPreparing: false }))
  }, [])

  const handlePlayTrailer = useCallback((url: string, title: string) => {
    // Show the same preparing spinner as VOD so pointer clicks feel acknowledged
    // before the player mounts (live TV / trailers have no async prefetch).
    if (playRequestRef.current) return
    const request = Symbol()
    playRequestRef.current = request
    setState(prev => ({ ...prev, playerPreparing: true, player: null }))
    window.setTimeout(() => {
      if (playRequestRef.current !== request) return
      playRequestRef.current = null
      setState(prev => ({
        ...prev,
        playerPreparing: false,
        player: {
          url,
          title,
          audios: [],
          subtitles: [],
          files: [],
          itemId: 0,
          video: 1,
          startTime: 0,
          initialAudioIndex: 0
        }
      }))
    }, 80)
  }, [])

  const handlePlay = useCallback(async (itemId: number, season?: number, episode?: number, options?: { quality?: string; video?: number }) => {
    if (playRequestRef.current) return
    const request = Symbol()
    playRequestRef.current = request

    const localSettings = getLocalSettings()
    setState(prev => ({ ...prev, playerPreparing: true }))

    try {
      const item = await getItem(itemId)
      const isSeries = Boolean(item.seasons && item.seasons.length > 0)
      const episodeNeighbors = isSeries
        ? getEpisodeNeighbors(item.seasons, season, episode)
        : { previousEpisode: undefined, nextEpisode: undefined }

      let files = item.videos?.[0]?.files
      let audios = item.videos?.[0]?.audios || []
      let subtitles = item.videos?.[0]?.subtitles || []
      let title = item.title
      let videoNumber = item.videos?.[0]?.number || 1
      let mediaId = item.videos?.[0]?.id
      let serverWatching = item.videos?.[0]?.watching
      let durationForResume = item.videos?.[0]?.duration

      if (isSeries && season !== undefined && episode !== undefined) {
        const seasonData = item.seasons?.find(s => s.number === season)
        const episodeData = seasonData?.episodes.find(e => e.number === episode)
        if (episodeData) {
          files = episodeData.files
          audios = episodeData.audios || []
          subtitles = episodeData.subtitles || []
          videoNumber = episodeData.number
          mediaId = episodeData.id
          title = `${item.title} - S${season}E${episode}`
          if (episodeData.title) title += ` - ${episodeData.title}`
          serverWatching = episodeData.watching
          durationForResume = episodeData.duration
        }
      } else {
        const requestedVideo = options?.video ?? (!isSeries && episode !== undefined ? episode : undefined)
        const video = findVideoByNumber(item.videos, requestedVideo)
        if (video) {
          files = video.files
          audios = video.audios || []
          subtitles = video.subtitles || []
          videoNumber = video.number || 1
          mediaId = video.id
          serverWatching = video.watching
          durationForResume = video.duration
          const versionName = (video.title || '').trim()
          if (versionName) title = `${item.title} — ${versionName}`
        }
      }

      const [linksResult, progressResult, deviceResult] = await Promise.all([
        mediaId
          ? getMediaLinks(mediaId).catch(err => {
              if (import.meta.env.DEV) console.error('getMediaLinks failed:', err)
              return null
            })
          : Promise.resolve(null),
        getWatchingProgress(itemId, videoNumber, isSeries ? season : undefined).catch(() => null),
        getDeviceInfo().catch(() => null)
      ])

      if (linksResult) {
        if (linksResult.files.length > 0) files = linksResult.files
        if (linksResult.subtitles.length > 0) subtitles = linksResult.subtitles
      }
      const startTime = mergeResumeTime(
        progressResult || serverWatching,
        getLocalPlaybackProgress(itemId, videoNumber, isSeries ? season : undefined),
        durationForResume
      )

      const preferredQuality = options?.quality || (localSettings.defaultQuality === 'auto' ? undefined : localSettings.defaultQuality)

      const streamingType: string | undefined = deviceResult?.settings.streamingType
        ?.find(t => t.selected === 1)
        ?.label
        ?.toLowerCase()

      let streamUrl = getStreamUrl(
        files || [],
        preferredQuality,
        streamingType,
        localSettings.playerType === 'builtin' ? { preferClassicHls: true } : undefined
      )
      if (playRequestRef.current !== request) return
      if (!streamUrl) throw new Error('No playable stream')

      const savedAudio = getSavedAudioPreference(itemId)
      const initialAudioIndex = findAudioIndex(audios, savedAudio, localSettings.defaultAudio)
      if (localSettings.playerType === 'builtin' && initialAudioIndex > 0) {
        streamUrl = withHlsAudioIndex(streamUrl, initialAudioIndex)
      }

      if (localSettings.playerType === 'builtin') {
        const available = getAvailableQualities(files)
        const initialQuality = preferredQuality && available.includes(preferredQuality)
          ? preferredQuality
          : available[0]

        setState(prev => ({
          ...prev,
          playerPreparing: false,
          player: {
            url: streamUrl,
            title,
            poster: item.posters?.wide || item.posters?.big || item.posters?.medium,
            audios,
            subtitles,
            files: files || [],
            streamingType,
            initialQuality,
            itemId,
            video: videoNumber,
            season: isSeries ? season : undefined,
            episode: isSeries ? episode : videoNumber,
            previousEpisode: episodeNeighbors.previousEpisode,
            nextEpisode: episodeNeighbors.nextEpisode,
            seasonsSummary: isSeries ? buildSeasonsSummary(item.seasons) : buildVideosSummary(item.videos),
            startTime,
            initialAudioIndex
          }
        }))
      } else {
        const { itemId: currentItemId, selectedMenuId } = stateRef.current
        saveReturnTo({ itemId: currentItemId, selectedMenuId, screenFocus: screenFocusRef.current })
        setState(prev => ({
          ...prev,
          returnToItemId: prev.itemId
        }))
        await launchNativePlayer({
          fullPath: streamUrl,
          fileName: title,
          thumbnail: item.posters?.wide || item.posters?.medium,
          lastPlayPosition: startTime > 0 ? startTime : -1
        })
      }
    } catch (err) {
      if (import.meta.env.DEV) console.error('Playback failed:', err)
      if (playRequestRef.current === request) {
        setState(prev => ({ ...prev, notice: translationsRef.current.playbackFailed }))
      }
    } finally {
      if (playRequestRef.current === request) {
        playRequestRef.current = null
        setState(prev => (prev.playerPreparing ? { ...prev, playerPreparing: false } : prev))
      }
    }
  }, [])

  /** "Continue watching" plays on OK: resolves the episode, then resumes. */
  const handleContinue = useCallback(async (itemId: number, preview?: MovieItem) => {
    if (playRequestRef.current) return
    const request = Symbol()
    playRequestRef.current = request
    setState(prev => ({ ...prev, playerPreparing: true }))
    let target: { season?: number; episode?: number } | null = null
    try {
      const item = await getItem(itemId)
      const action = item.seasons?.length ? getContinueAction(item.seasons) : null
      if (!action) target = {}
      else if (action.kind !== 'completed') target = { season: action.season, episode: action.episode }
    } catch (err) {
      if (import.meta.env.DEV) console.error('Continue failed:', err)
    }
    // Back while preparing cancels.
    if (playRequestRef.current !== request) return
    playRequestRef.current = null
    if (target) {
      void handlePlay(itemId, target.season, target.episode)
    } else {
      // Everything watched, or details failed: the title page explains it.
      setState(prev => ({ ...prev, playerPreparing: false }))
      handleSelectItem(itemId, preview)
    }
  }, [handlePlay, handleSelectItem])

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const savedReturnTo = getReturnTo()
        if (savedReturnTo) {
          clearReturnTo()
          if (savedReturnTo.screenFocus) screenFocusRef.current = savedReturnTo.screenFocus
        }
        setState(prev => {
          if (savedReturnTo) {
            return applyReturnTo(prev, savedReturnTo)
          }
          if (prev.returnToItemId !== null) {
            return {
              ...prev,
              itemId: prev.returnToItemId,
              returnToItemId: null
            }
          }
          return prev
        })
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  useEffect(() => {
    if (!state.authenticated) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (state.focusArea === 'menu') {
        if (event.repeat && (event.keyCode === KEY_CODES.ENTER || event.keyCode === KEY_CODES.BACK)) {
          event.preventDefault()
          return
        }
        const move = (direction: MenuDirection) => {
          setState(prev => {
            const next = moveMenuFocus(prev.menuFocusIndex, direction)
            return next === null ? { ...prev, focusArea: 'content' } : { ...prev, menuFocusIndex: next }
          })
          event.preventDefault()
        }
        switch (event.keyCode) {
          case KEY_CODES.UP:
            move('up')
            break

          case KEY_CODES.DOWN:
            move('down')
            break

          case KEY_CODES.LEFT:
            move('left')
            break

          case KEY_CODES.RIGHT:
            move('right')
            break

          case KEY_CODES.ENTER: {
            const menuId = getMenuIdByIndex(state.menuFocusIndex)
            if (menuId) {
              handleMenuSelect(menuId)
            }
            event.preventDefault()
            break
          }

          case KEY_CODES.BACK:
            if (state.itemId) {
              handleBackFromItem()
            } else {
              platformBack()
            }
            event.preventDefault()
            break
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [state.authenticated, state.focusArea, state.menuFocusIndex, state.itemId, handleMenuSelect, handleBackFromItem])

  useEffect(() => {
    if (!state.playerPreparing || state.player) return

    const blockBrowseInput = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.keyCode === KEY_CODES.BACK || event.key === 'Escape') {
        playRequestRef.current = null
        setState(prev => ({ ...prev, playerPreparing: false }))
      }
    }
    document.addEventListener('keydown', blockBrowseInput, true)
    return () => document.removeEventListener('keydown', blockBrowseInput, true)
  }, [state.playerPreparing, state.player])

  if (initializing) {
    return (
      <LoadingState size="lg" className="loading-container-fullheight" />
    )
  }

  if (!state.authenticated) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />
  }

  if (state.player) {
    return (
      <>
        <PlayerScreen
          url={state.player.url}
          title={state.player.title}
          poster={state.player.poster}
          audios={state.player.audios}
          subtitles={state.player.subtitles}
          files={state.player.files}
          streamingType={state.player.streamingType}
          initialQuality={state.player.initialQuality}
          startTime={state.player.startTime}
          initialAudioIndex={state.player.initialAudioIndex}
          itemId={state.player.itemId}
          previousEpisode={state.player.previousEpisode}
          nextEpisode={state.player.nextEpisode}
          season={state.player.season}
          episode={state.player.episode}
          seasonsSummary={state.player.seasonsSummary}
          onPlayPreviousEpisode={state.player.previousEpisode ? () => {
            const player = stateRef.current.player
            const target = player?.previousEpisode
            if (player && target) void handlePlay(player.itemId, target.season, target.episode, { quality: player.initialQuality })
          } : undefined}
          onPlayNextEpisode={state.player.nextEpisode ? () => {
            const player = stateRef.current.player
            const target = player?.nextEpisode
            if (player && target) void handlePlay(player.itemId, target.season, target.episode, { quality: player.initialQuality })
          } : undefined}
          onPlayEpisode={state.player.seasonsSummary?.length ? (targetSeason, targetEpisode) => {
            const player = stateRef.current.player
            if (player) void handlePlay(player.itemId, targetSeason, targetEpisode, { quality: player.initialQuality })
          } : undefined}
          onBack={handleClosePlayer}
          onTimeUpdate={handleTimeUpdate}
        />
        {state.notice && <div class="ui-toast" role="alert">{state.notice}</div>}
        {state.playerPreparing && (
          <div class="player-preparing-overlay" role="status" aria-live="polite">
            <LoadingState size="lg" message={t.loading} className="loading-container-fullheight" />
          </div>
        )}
      </>
    )
  }

  const isContentActive = !state.playerPreparing && state.focusArea === 'content'
  const isMenuFocused = !state.playerPreparing && state.focusArea === 'menu'
  const overlayOpen = Boolean(state.itemId)
  const baseActive = isContentActive && !overlayOpen

  const renderBaseScreen = () => {
    switch (state.selectedMenuId) {
      case 'home': {
        const homeFocus = screenFocusRef.current['home'] || { row: 0, col: 0 }
        return (
          <MainScreen
            onBack={handleNavigateToMenu}
            onSelectItem={handleSelectItem}
            onContinue={handleContinue}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
            initialFocusRow={homeFocus.row}
            initialFocusCol={homeFocus.col}
            onFocusChange={(row, col) => handleFocusChange('home', row, col)}
          />
        )
      }
      case 'search': {
        const searchFocus = screenFocusRef.current['search'] || { row: 0, col: 0 }
        return (
          <SearchScreen
            key={`search-${state.searchInstance}`}
            onBack={handleBackFromSearch}
            exitDirectlyOnBack={state.navHistory.length > 0}
            onSelectItem={handleSelectItem}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
            initialState={state.searchState}
            initialFocusIndex={searchFocus.row}
            onStateChange={handleSearchStateChange}
            onFocusChange={(index) => handleFocusChange('search', index, 0)}
          />
        )
      }
      case 'settings':
        return (
          <SettingsScreen
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
          />
        )
      case 'user':
        return (
          <UserScreen
            onNavigateToMenu={handleNavigateToMenu}
            onLogout={handleLogout}
            isActive={baseActive}
          />
        )
      case 'bookmarks':
        return (
          <BookmarksScreen
            onSelectItem={handleSelectItem}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
            initialFolderId={sectionStateRef.current.bookmarks?.folderId ?? null}
            initialFolderIndex={sectionStateRef.current.bookmarks?.folderIndex ?? 0}
            initialItemIndex={sectionStateRef.current.bookmarks?.itemIndex ?? 0}
            onStateChange={handleBookmarksStateChange}
          />
        )
      case 'mycinema':
        return (
          <MyCinemaScreen
            onSelectItem={handleSelectItem}
            onPlay={handlePlay}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
          />
        )
      case 'collections':
        return (
          <CollectionsScreen
            onSelectItem={handleSelectItem}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
            initialState={sectionStateRef.current.collections}
            onStateChange={handleCollectionsStateChange}
          />
        )
      case 'history':
        return (
          <HistoryScreen
            onSelectItem={handleSelectItem}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
            initialState={sectionStateRef.current.history}
            onStateChange={handleHistoryStateChange}
          />
        )
      case 'watching':
        return (
          <NewEpisodesScreen
            onSelectItem={handleSelectItem}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
            initialFocusIndex={screenFocusRef.current['watching']?.row}
            onFocusChange={(index) => handleFocusChange('watching', index, 0)}
          />
        )
      case 'livetv': {
        const livetvFocus = screenFocusRef.current['livetv'] || { row: 0, col: 0 }
        return (
          <LiveTVScreen
            onNavigateToMenu={handleNavigateToMenu}
            onPlayChannel={handlePlayTrailer}
            isActive={baseActive}
            initialFocusIndex={livetvFocus.row}
            onFocusChange={(index) => handleFocusChange('livetv', index, 0)}
          />
        )
      }
      default: {
        const titleKey = CATEGORY_TITLE_KEYS[state.selectedMenuId]
        const title = titleKey ? t[titleKey] : state.selectedMenuId
        const categoryFocus = screenFocusRef.current[state.selectedMenuId] || { row: 0, col: 0 }
        return (
          <CategoryScreen
            key={`${state.selectedMenuId}-${state.categoryInstance}`}
            onBack={state.navHistory.length > 0 ? handleBackFromSearch : handleNavigateToMenu}
            categoryId={state.selectedMenuId}
            title={title}
            onSelectItem={handleSelectItem}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={baseActive}
            initialFocusIndex={categoryFocus.row}
            onFocusChange={(index) => handleFocusChange(state.selectedMenuId, index, 0)}
            initialGenreId={state.categoryGenreId}
            initialFilters={state.categoryFilters}
            onFiltersChange={handleCategoryFiltersChange}
          />
        )
      }
    }
  }

  const renderOverlay = () => {
    if (state.itemId) {
      return (
        <div class="screen-overlay">
          <ItemScreen
            itemId={state.itemId}
            preview={state.itemPreview}
            onBack={handleBackFromItem}
            onPlay={handlePlay}
            onPlayTrailer={handlePlayTrailer}
            onSelectItem={handleSelectItem}
            onSelectGenre={handleSelectGenre}
            onSelectActor={handleSelectActor}
            onSelectDirector={handleSelectDirector}
            onNavigateToMenu={handleNavigateToMenu}
            isActive={isContentActive}
          />
        </div>
      )
    }

    return null
  }

  return (
    <>
      <ScreenManager
        selectedMenuId={state.selectedMenuId}
        menuFocusIndex={state.menuFocusIndex}
        isMenuFocused={isMenuFocused}
        onMenuSelect={handleMenuSelect}
      >
        <div class="screen-stack">
          <div
            class={`screen-base${overlayOpen ? ' is-hidden' : ''}`}
            aria-hidden={overlayOpen}
          >
            {renderBaseScreen()}
          </div>
          {renderOverlay()}
        </div>
      </ScreenManager>
      {state.playerPreparing && (
        <div class="player-preparing-overlay" role="status" aria-live="polite">
          <LoadingState size="lg" message={t.loading} className="loading-container-fullheight" />
        </div>
      )}
      {state.notice && <div class="ui-toast" role="alert">{state.notice}</div>}
      <RemoteDebugOverlay />
    </>
  )
}
