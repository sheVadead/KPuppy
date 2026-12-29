import { useState, useEffect, useRef, useCallback, useMemo } from 'preact/hooks'
import type { JSX } from 'preact'
import { Audio, Subtitle, VideoFile } from '../api/kinopub'
import { withHlsAudioIndex, getStreamUrl, getAvailableQualities } from '../webos/player'
import {
  describeDefaultAudio,
  getAudioTrackBaseName,
  getAudioTrackName,
  getLocalSettings,
  saveAudioPreference,
  saveLocalSettings,
  saveSubtitlePreference
} from '../storage'
import type { SavedSubtitlePreference } from '../storage'
import { KEY_CODES } from '../hooks'
import { useI18n } from '../i18n'
import { SHIFT_SLOTS, isStyleKey, shiftLabel, stepStyle, styleSettings } from '../player/subtitleSettings'
import type { SubtitleSetting } from '../player/subtitleSettings'
import { describeSubtitleTrack } from '../utils/subtitles'
import { defaultSubtitlesLabel, sameDefaultAudio, sameDefaultSubtitles } from '../utils/trackDefaults'
import { SubtitleOverlay } from '../components/SubtitleOverlay'
import type { EpisodeNavigationTarget, SeasonSummary } from '../utils/episodes'
import { isPointerActive } from '../utils/pointerActivity'
import { isVideosSummary } from '../utils/videoVersions'
import { formatTime } from '../player/formatTime'
import { PlayerControls, type PlayerControl, type PlayerControlId } from '../player/PlayerControls'
import { PlayerError, type PlaybackError, type PlayerErrorAction } from '../player/PlayerError'
import { ChoicePanel, EpisodesPanel, SubtitlesPanel } from '../player/PlayerPanels'
import { useCreditsStart } from '../player/useCreditsStart'
import { useKeySeek } from '../player/useKeySeek'
import { SHIFT_STEP_S, chooseSubtitle, useSubtitles, type SubtitleSelection, type SubtitleSlot } from '../player/useSubtitles'
import {
  collectLiveHlsDiagnostics,
  createLiveHls,
  Hls,
  isHlsPlaylistUrl,
  isLivePlaybackStalled,
  recoverLiveEdge,
  seekIntoBuffered,
  shouldPreferMseHls
} from '../player/mseHls'
import '../styles/player.css'
export const PROGRESS_SAVE_INTERVAL_MS = 10000
const CONTROLS_HIDE_MS = 5000
/** Moving through a list applies the option after this pause: each one reloads the stream or a file. */
const PREVIEW_DELAY_MS = 500
const NEXT_EPISODE_OFFER_S = 30
/** The last scene often goes on for a moment after its last line. */
const CREDITS_DELAY_S = 5
const CREDITS_COUNTDOWN_S = 15
/** Share of the episode after which its subtitle files are read to find the credits. */
const CREDITS_LOOKUP_SHARE = 0.6

function playVideo(video: HTMLVideoElement | null | undefined): void {
  if (!video) return
  video.play().catch(err => {
    if (import.meta.env.DEV) console.error('play failed:', err)
  })
}

export interface PlayerProps {
  url: string
  title: string
  poster?: string
  audios?: Audio[]
  subtitles?: Subtitle[]
  files?: VideoFile[]
  streamingType?: string
  initialQuality?: string
  startTime?: number
  initialAudioIndex?: number
  itemId?: number
  previousEpisode?: EpisodeNavigationTarget
  nextEpisode?: EpisodeNavigationTarget
  season?: number
  episode?: number
  seasonsSummary?: SeasonSummary[]
  onPlayPreviousEpisode?: () => void
  onPlayNextEpisode?: () => void
  onPlayEpisode?: (season: number, episode: number) => void
  onBack: () => void
  onTimeUpdate?: (time: number) => void
}

type PlayerPanelId = 'none' | 'audio' | 'subtitles' | 'quality' | 'episodes'

/** What the arrows act on while no panel is open. */
type FocusZone = 'timeline' | 'row' | 'offer'

interface ControlsState {
  visible: boolean
  activePanel: PlayerPanelId
  selectedAudioIndex: number
  selectedQuality: string | null
}

interface EpisodesPanelFocus {
  seasonIndex: number
  episodeIndex: number
}

function resolveEpisodesFocus(
  seasonsSummary: SeasonSummary[] | undefined,
  season?: number,
  episode?: number
): EpisodesPanelFocus {
  if (!seasonsSummary || seasonsSummary.length === 0) {
    return { seasonIndex: 0, episodeIndex: 0 }
  }

  let seasonIndex = seasonsSummary.findIndex(s => s.number === season)
  if (seasonIndex < 0) seasonIndex = 0

  const episodes = seasonsSummary[seasonIndex]?.episodes || []
  let episodeIndex = episodes.findIndex(ep => ep.number === episode)
  if (episodeIndex < 0) episodeIndex = 0

  return { seasonIndex, episodeIndex }
}

/** Keyframes may put a seek a little before its target. */
const START_TOLERANCE_S = 15
const MAX_START_SEEKS = 3

export function PlayerScreen({
  url,
  title,
  poster,
  audios = [],
  subtitles = [],
  files = [],
  streamingType,
  initialQuality,
  startTime = 0,
  initialAudioIndex = 0,
  itemId = 0,
  previousEpisode,
  nextEpisode,
  season,
  episode,
  seasonsSummary,
  onPlayPreviousEpisode,
  onPlayNextEpisode,
  onPlayEpisode,
  onBack,
  onTimeUpdate
}: PlayerProps) {
  const { t } = useI18n()
  const videoRef = useRef<HTMLVideoElement>(null)
  const progressBarRef = useRef<HTMLDivElement>(null)
  const controlsTimeoutRef = useRef<number>(0)
  const lastTimeRef = useRef<number>(0)
  const displayedTimeSecondRef = useRef(-1)
  const isSeekingRef = useRef(false)
  const startTimeAppliedRef = useRef(false)
  /**
   * Where playback was told to start and has not arrived yet. Some streams drop
   * the first seek; until it succeeds nothing may be saved over the old position.
   */
  const pendingStartRef = useRef<number | null>(null)
  const startSeekTriesRef = useRef(0)
  const startTimeRef = useRef(startTime)
  startTimeRef.current = startTime
  const resumeAfterReloadRef = useRef<number | null>(null)
  const endedNavigationRef = useRef(false)
  /** Left at the credits: the episode is saved as watched to the end. */
  const finishedRef = useRef(false)
  const hlsRef = useRef<Hls | null>(null)
  const mseFallbackTriedRef = useRef(false)
  const liveStreamRef = useRef(false)
  const lastHlsErrorRef = useRef<string | null>(null)

  const availableQualities = useMemo(() => getAvailableQualities(files), [files])
  const canUseMseHls = shouldPreferMseHls(url, files.length)
  const [useMseHls, setUseMseHls] = useState(false)

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [buffered, setBuffered] = useState(0)
  const [isBuffering, setIsBuffering] = useState(true)
  const [controls, setControls] = useState<ControlsState>({
    visible: true,
    activePanel: 'none',
    selectedAudioIndex: Math.max(0, Math.min(initialAudioIndex, Math.max(0, audios.length - 1))),
    selectedQuality: initialQuality || availableQualities[0] || null
  })
  const [playbackError, setPlaybackError] = useState<PlaybackError | null>(null)
  const [errorFocus, setErrorFocus] = useState<PlayerErrorAction>('retry')
  const [retryCount, setRetryCount] = useState(0)
  const [liveDiagLines, setLiveDiagLines] = useState<string[] | null>(null)
  const [isLiveStream, setIsLiveStream] = useState(false)
  const [hoverPreview, setHoverPreview] = useState<{ percent: number; time: number } | null>(null)
  /** Position at which the next episode starts by itself; null while nothing counts down. */
  const [autoNextAt, setAutoNextAt] = useState<number | null>(null)
  const [creditsDismissed, setCreditsDismissed] = useState(false)
  const [zone, setZone] = useState<FocusZone>('timeline')
  /** The pointer, not a key, put the focus where it is. */
  const pointerFocusRef = useRef(false)
  const pointerPositionRef = useRef<{ x: number; y: number } | null>(null)
  const [rowFocus, setRowFocus] = useState<PlayerControlId>('play')
  /** Focused option of the audio, quality or subtitles panel; -1 is "off". */
  const [optionFocus, setOptionFocus] = useState(0)
  const [subtitleSlot, setSubtitleSlot] = useState<SubtitleSlot>('main')
  /** The settings tab of the subtitles panel is open. */
  const [subtitleSettingsOpen, setSubtitleSettingsOpen] = useState(false)
  /** Focused row of that tab; -1 is the tab itself, where Left goes back to the tracks. */
  const [settingFocus, setSettingFocus] = useState(-1)
  const [subtitleStyle, setSubtitleStyle] = useState(() => getLocalSettings().subtitleStyle)
  const [trackDefaults, setTrackDefaults] = useState(() => {
    const { defaultAudio, defaultSubtitles } = getLocalSettings()
    return { defaultAudio, defaultSubtitles }
  })
  const previewTimerRef = useRef(0)
  /** What Back returns to. */
  const [committed, setCommitted] = useState<{ audio: number; subtitles: SubtitleSelection }>({ audio: 0, subtitles: { main: -1, additional: -1 } })
  /** Subtitles when the current tab was entered: every preview in it starts from here. */
  const tabBaseRef = useRef<SubtitleSelection>({ main: -1, additional: -1 })
  const [episodesFocus, setEpisodesFocus] = useState<EpisodesPanelFocus>(() => (
    resolveEpisodesFocus(seasonsSummary, season, episode)
  ))

  const hasEpisodesPanel = Boolean(seasonsSummary && seasonsSummary.length > 0)
  const versionsPanel = isVideosSummary(seasonsSummary)
  const subs = useSubtitles(subtitles, itemId, url, season, episode)
  const hasSubtitles = subs.tracks.length > 0

  const clearVideoTracks = useCallback((video: HTMLVideoElement) => {
    while (video.firstChild) {
      video.removeChild(video.lastChild!)
    }
    const tracks = video.textTracks
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = 'disabled'
    }
  }, [])

  useEffect(() => {
    endedNavigationRef.current = false
    finishedRef.current = false
    setAutoNextAt(null)
    setCreditsDismissed(false)
    startTimeAppliedRef.current = false
    pendingStartRef.current = startTimeRef.current > 0 ? startTimeRef.current : null
    startSeekTriesRef.current = 0
    resumeAfterReloadRef.current = null
    lastTimeRef.current = 0
    displayedTimeSecondRef.current = -1
    mseFallbackTriedRef.current = false
    liveStreamRef.current = false
    lastHlsErrorRef.current = null
    // Drop previous episode <track> nodes — same <video> is reused across auto-next.
    window.clearTimeout(previewTimerRef.current)
    if (videoRef.current) {
      clearVideoTracks(videoRef.current)
    }
    setUseMseHls(false)
    setIsLiveStream(false)
    setLiveDiagLines(null)
    setCurrentTime(0)
    setDuration(0)
    setBuffered(0)
    setPlaybackError(null)
    setIsBuffering(true)
    setControls(prev => ({
      ...prev,
      visible: true,
      activePanel: 'none',
      selectedAudioIndex: Math.max(0, Math.min(initialAudioIndex, Math.max(0, audios.length - 1))),
      selectedQuality: initialQuality || availableQualities[0] || null
    }))
    setZone('timeline')
    setRowFocus('play')
    pointerFocusRef.current = false
    setEpisodesFocus(resolveEpisodesFocus(seasonsSummary, season, episode))
  }, [url, initialAudioIndex, audios.length, initialQuality, availableQualities[0], seasonsSummary, season, episode, clearVideoTracks])

  useEffect(() => {
    if (videoRef.current) clearVideoTracks(videoRef.current)
  }, [subs.selection.main, subs.selection.additional, clearVideoTracks])

  const flushTime = useCallback((time?: number) => {
    const video = videoRef.current
    const position = finishedRef.current ? video?.duration : time ?? video?.currentTime
    const value = Math.floor(position || 0)
    if (value > 0 && !(pendingStartRef.current !== null && value < pendingStartRef.current - START_TOLERANCE_S)) {
      lastTimeRef.current = value
      onTimeUpdate?.(value)
    }
  }, [onTimeUpdate])

  useEffect(() => {
    const id = window.setInterval(() => {
      const video = videoRef.current
      if (!video || video.paused || video.ended || finishedRef.current) return
      const value = video.currentTime
      if (!Number.isFinite(value) || value <= 0 || pendingStartRef.current !== null) return
      if (Math.abs(value - lastTimeRef.current) < 1) return
      lastTimeRef.current = value
      onTimeUpdate?.(value)
    }, PROGRESS_SAVE_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [onTimeUpdate])

  useEffect(() => {
    const flushIfHidden = () => {
      if (document.visibilityState === 'hidden') flushTime()
    }
    document.addEventListener('visibilitychange', flushIfHidden)
    window.addEventListener('pagehide', flushIfHidden)
    return () => {
      document.removeEventListener('visibilitychange', flushIfHidden)
      window.removeEventListener('pagehide', flushIfHidden)
    }
  }, [flushTime])

  const reloadStream = useCallback((nextSrc: string, resumeAt: number, wasPaused: boolean) => {
    const video = videoRef.current
    if (!video) return
    resumeAfterReloadRef.current = resumeAt
    const onLoaded = () => {
      video.removeEventListener('loadedmetadata', onLoaded)
      const target = resumeAfterReloadRef.current
      resumeAfterReloadRef.current = null
      if (target != null && target > 0 && Number.isFinite(target)) {
        pendingStartRef.current = target
        startSeekTriesRef.current = 0
        video.currentTime = target
        setCurrentTime(target)
      }
      if (!wasPaused) {
        playVideo(video)
      }
    }
    video.addEventListener('loadedmetadata', onLoaded)
    const hls = hlsRef.current
    if (hls) {
      hls.loadSource(nextSrc)
    } else {
      video.src = nextSrc
    }
    flushTime(resumeAt)
  }, [flushTime])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !useMseHls) {
      hlsRef.current?.destroy()
      hlsRef.current = null
      return
    }

    setPlaybackError(null)
    setLiveDiagLines(null)
    lastHlsErrorRef.current = null
    video.removeAttribute('src')
    // Avoid video.load() here — it races MediaSource attach on webOS.

    const hls = createLiveHls()
    hlsRef.current = hls
    let startupSeekDone = false
    liveStreamRef.current = true
    setIsLiveStream(true)
    hls.attachMedia(video)
    hls.loadSource(url)

    const refreshDiag = (forceShow = false) => {
      const lines = collectLiveHlsDiagnostics(hlsRef.current, video, {
        lastError: lastHlsErrorRef.current,
        url
      })
      if (forceShow || isLivePlaybackStalled(video)) {
        setLiveDiagLines(lines)
      }
    }

    const onParsed = () => {
      if (!startupSeekDone) {
        startupSeekDone = seekIntoBuffered(video) || startupSeekDone
      }
      playVideo(video)
      refreshDiag(false)
    }
    const onLevelLoaded = (_event: string, data: { details?: { live?: boolean } }) => {
      if (data.details && data.details.live === false) {
        liveStreamRef.current = false
        setIsLiveStream(false)
      }
      refreshDiag(false)
    }
    const onFragBuffered = () => {
      if (!startupSeekDone) {
        startupSeekDone = seekIntoBuffered(video) || startupSeekDone
      }
      if (video.paused) playVideo(video)
      if (!isLivePlaybackStalled(video)) {
        setLiveDiagLines(null)
      }
    }
    const onWaiting = () => {
      if (!liveStreamRef.current) return
      recoverLiveEdge(video)
      hls.startLoad()
      playVideo(video)
    }
    const onHlsError = (_event: string, data: { fatal?: boolean; type?: string; details?: string }) => {
      lastHlsErrorRef.current = `${data.fatal ? 'fatal' : 'warn'} ${data.type || '?'}: ${data.details || '?'}`
      if (!data.fatal) {
        if (data.details === 'bufferStalledError' || data.details === 'bufferNudgeOnStall') {
          recoverLiveEdge(video)
          playVideo(video)
        }
        refreshDiag(false)
        return
      }
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
        hls.startLoad()
        refreshDiag(true)
        return
      }
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
        hls.recoverMediaError()
        refreshDiag(true)
        return
      }
      refreshDiag(true)
      setPlaybackError({
        kind: 'format',
        details: `HLS.js ${data.type || 'ERROR'}: ${data.details || 'fatal'}`
      })
      hls.destroy()
      if (hlsRef.current === hls) hlsRef.current = null
    }

    hls.on(Hls.Events.MANIFEST_PARSED, onParsed)
    hls.on(Hls.Events.LEVEL_LOADED, onLevelLoaded)
    hls.on(Hls.Events.FRAG_BUFFERED, onFragBuffered)
    hls.on(Hls.Events.ERROR, onHlsError)
    video.addEventListener('waiting', onWaiting)

    const stallTimer = window.setTimeout(() => {
      if (hlsRef.current === hls && isLivePlaybackStalled(video)) {
        refreshDiag(true)
      }
    }, 7000)

    return () => {
      window.clearTimeout(stallTimer)
      video.removeEventListener('waiting', onWaiting)
      hls.off(Hls.Events.MANIFEST_PARSED, onParsed)
      hls.off(Hls.Events.LEVEL_LOADED, onLevelLoaded)
      hls.off(Hls.Events.FRAG_BUFFERED, onFragBuffered)
      hls.off(Hls.Events.ERROR, onHlsError)
      hls.destroy()
      if (hlsRef.current === hls) hlsRef.current = null
    }
  }, [url, useMseHls, retryCount])

  const getRatioFromClientX = useCallback((clientX: number) => {
    const bar = progressBarRef.current
    if (!bar) return null
    const rect = bar.getBoundingClientRect()
    if (rect.width <= 0) return null
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  }, [])

  /**
   * Swap the stream where playback is. Before the previous swap has loaded, the
   * element reads 0:00, so the position it was heading for counts.
   */
  const switchStream = useCallback((nextSrc: string) => {
    const video = videoRef.current
    if (!video) return
    setPlaybackError(null)
    setIsBuffering(true)
    reloadStream(nextSrc, resumeAfterReloadRef.current ?? pendingStartRef.current ?? video.currentTime, video.paused)
  }, [reloadStream])

  const autoHideBlocked = controls.activePanel !== 'none' || (!isPlaying && zone === 'row')
  const autoHideBlockedRef = useRef(autoHideBlocked)
  autoHideBlockedRef.current = autoHideBlocked

  const hideControls = useCallback(() => {
    window.clearTimeout(controlsTimeoutRef.current)
    setControls(prev => ({ ...prev, visible: false, activePanel: 'none' }))
    setZone('timeline')
    pointerFocusRef.current = false
  }, [])

  /** Show the controls and start the inactivity countdown again. */
  const showControls = useCallback(() => {
    setControls(prev => prev.visible ? prev : { ...prev, visible: true })
    window.clearTimeout(controlsTimeoutRef.current)
    controlsTimeoutRef.current = window.setTimeout(() => {
      if (autoHideBlockedRef.current || isSeekingRef.current) return
      setControls(prev => ({ ...prev, visible: false }))
      setZone(prev => (prev === 'row' ? 'timeline' : prev))
    }, CONTROLS_HIDE_MS)
  }, [])

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.ended && onPlayNextEpisode) {
      // The automatic start failed: replaying from 0:00 would overwrite this
      // episode's progress, and it is not what the viewer waits for.
      onPlayNextEpisode()
    } else if (video.paused) {
      playVideo(video)
    } else {
      video.pause()
    }
    showControls()
  }, [showControls, onPlayNextEpisode])

  /** The viewer chose a position: it replaces the one playback should have started from. */
  const onUserSeek = useCallback((time: number) => {
    pendingStartRef.current = null
    finishedRef.current = false
    setAutoNextAt(null)
    setCurrentTime(time)
  }, [])
  const keySeek = useKeySeek(videoRef, url, onUserSeek)

  const seekToClientX = useCallback((clientX: number) => {
    const video = videoRef.current
    const ratio = getRatioFromClientX(clientX)
    if (!video || ratio === null || !Number.isFinite(video.duration) || video.duration <= 0) return

    const nextTime = ratio * video.duration
    video.currentTime = nextTime
    onUserSeek(nextTime)
    flushTime(nextTime)
    showControls()
  }, [flushTime, getRatioFromClientX, onUserSeek, showControls])

  const updateHoverPreview = useCallback((clientX: number) => {
    const video = videoRef.current
    const ratio = getRatioFromClientX(clientX)
    if (!video || ratio === null || !Number.isFinite(video.duration) || video.duration <= 0) {
      setHoverPreview(null)
      return
    }
    setHoverPreview({
      percent: ratio * 100,
      time: ratio * video.duration
    })
  }, [getRatioFromClientX])

  const handleProgressPointerDown = useCallback((event: JSX.TargetedPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    isSeekingRef.current = true
    showControls()
    seekToClientX(event.clientX)
    updateHoverPreview(event.clientX)

    const target = event.currentTarget
    target.setPointerCapture?.(event.pointerId)

    const handleMove = (moveEvent: PointerEvent) => {
      seekToClientX(moveEvent.clientX)
      updateHoverPreview(moveEvent.clientX)
    }
    const handleUp = (upEvent: PointerEvent) => {
      isSeekingRef.current = false
      seekToClientX(upEvent.clientX)
      target.releasePointerCapture?.(upEvent.pointerId)
      target.removeEventListener('pointermove', handleMove)
      target.removeEventListener('pointerup', handleUp)
      target.removeEventListener('pointercancel', handleUp)
      showControls()
    }

    target.addEventListener('pointermove', handleMove)
    target.addEventListener('pointerup', handleUp)
    target.addEventListener('pointercancel', handleUp)
  }, [seekToClientX, showControls, updateHoverPreview])

  const handleProgressClick = useCallback((event: JSX.TargetedMouseEvent<HTMLDivElement>) => {
    event.stopPropagation()
    if (isSeekingRef.current) return
    seekToClientX(event.clientX)
  }, [seekToClientX])

  const handleProgressMouseMove = useCallback((event: JSX.TargetedMouseEvent<HTMLDivElement>) => {
    showControls()
    updateHoverPreview(event.clientX)
  }, [showControls, updateHoverPreview])

  const handleProgressMouseLeave = useCallback(() => {
    if (!isSeekingRef.current) {
      setHoverPreview(null)
    }
  }, [])

  const playAdjacentEpisode = useCallback((callback?: () => void) => {
    if (!callback) return
    videoRef.current?.pause()
    flushTime()
    callback()
  }, [flushTime])

  /** The story is over: leave the credits and count the episode as watched. */
  const finishEpisode = useCallback(() => {
    if (!onPlayNextEpisode) return
    finishedRef.current = Number.isFinite(videoRef.current?.duration)
    setCreditsDismissed(true)
    playAdjacentEpisode(onPlayNextEpisode)
  }, [onPlayNextEpisode, playAdjacentEpisode])

  const applyAudioTrack = useCallback((listIndex: number) => {
    const video = videoRef.current
    if (!video || listIndex < 0) return
    setControls(prev => ({ ...prev, selectedAudioIndex: listIndex }))

    const currentSrc = video.currentSrc || video.getAttribute('src') || url
    const nextSrc = withHlsAudioIndex(currentSrc, listIndex)
    if (nextSrc !== currentSrc) {
      switchStream(nextSrc)
      return
    }

    const audioTracks = (video as unknown as {
      audioTracks?: { length: number; [i: number]: { enabled: boolean } }
    }).audioTracks
    if (!audioTracks || audioTracks.length <= 1) return

    const trackIndex = Math.min(listIndex, audioTracks.length - 1)
    for (let i = 0; i < audioTracks.length; i++) {
      audioTracks[i].enabled = i === trackIndex
    }
  }, [url, switchStream])

  const stopPreview = useCallback(() => {
    window.clearTimeout(previewTimerRef.current)
  }, [])

  useEffect(() => stopPreview, [stopPreview])

  const commitAudio = (index: number) => {
    stopPreview()
    if (index !== controls.selectedAudioIndex) applyAudioTrack(index)
    if (itemId > 0 && audios[index]) saveAudioPreference(itemId, audios[index])
    setCommitted(prev => ({ ...prev, audio: index }))
  }

  const saveTrackDefaults = (change: Partial<typeof trackDefaults>) => {
    saveLocalSettings(change)
    setTrackDefaults(prev => ({ ...prev, ...change }))
  }

  const committedAudio = audios[committed.audio]
  const audioIsDefault = Boolean(committedAudio)
    && sameDefaultAudio(trackDefaults.defaultAudio, describeDefaultAudio(committedAudio))
  const canSetDefaultAudio = itemId > 0 && audios.length > 1

  /** Makes the confirmed voice-over the default for all titles, or stops that. */
  const toggleDefaultAudio = () => {
    stopPreview()
    if (!committedAudio) return
    if (controls.selectedAudioIndex !== committed.audio) applyAudioTrack(committed.audio)
    // This title keeps its voice-over whatever happens to the default.
    saveAudioPreference(itemId, committedAudio)
    saveTrackDefaults({ defaultAudio: audioIsDefault ? null : describeDefaultAudio(committedAudio) })
  }

  /** OK on a row of the audio panel. Returns whether the panel is done. */
  const activateAudioOption = (index: number): boolean => {
    if (index === audios.length) {
      toggleDefaultAudio()
      return false
    }
    commitAudio(index)
    return true
  }

  /** Returns whether this was a new attempt to load a failed file. */
  const commitSubtitles = (index: number): boolean => {
    stopPreview()
    const next = chooseSubtitle(tabBaseRef.current, subtitleSlot, index)
    const again = subs[subtitleSlot].status === 'failed' && subs.selection[subtitleSlot] === index
    if (again) subs[subtitleSlot].retry()
    subs.select(next)
    subs.save(committed.subtitles, next)
    setCommitted(prev => ({ ...prev, subtitles: next }))
    tabBaseRef.current = next
    return again
  }

  /** Undo a preview that OK has not confirmed. */
  const revertPreview = () => {
    stopPreview()
    if (controls.activePanel === 'audio' && controls.selectedAudioIndex !== committed.audio) {
      applyAudioTrack(committed.audio)
    }
    if (controls.activePanel === 'subtitles') subs.select(committed.subtitles)
  }

  const closePanel = () => {
    setControls(prev => ({ ...prev, activePanel: 'none' }))
    showControls()
  }

  const cancelPanel = () => {
    revertPreview()
    closePanel()
  }

  const focusOption = (index: number) => {
    setOptionFocus(index)
    stopPreview()
    const panel = controls.activePanel
    if (panel !== 'audio' && panel !== 'subtitles') return
    previewTimerRef.current = window.setTimeout(() => {
      if (panel === 'audio') {
        // The switch under the list speaks of the confirmed track, so that one plays.
        const target = index < audios.length ? index : committed.audio
        if (target !== controls.selectedAudioIndex) applyAudioTrack(target)
      } else subs.select(chooseSubtitle(tabBaseRef.current, subtitleSlot, index))
    }, PREVIEW_DELAY_MS)
  }

  /** The pointer only highlights; a click applies. */
  const hoverOption = (index: number) => {
    stopPreview()
    setOptionFocus(index)
  }

  const showSubtitleTab = (slot: SubtitleSlot) => {
    if (subtitleSettingsOpen) {
      setSubtitleSettingsOpen(false)
      setSubtitleSlot(slot)
      setOptionFocus(tabBaseRef.current[slot])
      return
    }
    if (slot === subtitleSlot || subs.tracks.length < 2) return
    const next = keepHighlightedSubtitle()
    setSubtitleSlot(slot)
    setOptionFocus(next[slot])
  }

  /** The highlighted option of the tab being left stays on, as if its preview had run. */
  const keepHighlightedSubtitle = (): SubtitleSelection => {
    stopPreview()
    const next = chooseSubtitle(tabBaseRef.current, subtitleSlot, optionFocus)
    subs.select(next)
    tabBaseRef.current = next
    return next
  }

  const showSubtitleSettings = () => {
    if (subtitleSettingsOpen) return
    keepHighlightedSubtitle()
    setSettingFocus(-1)
    setSubtitleSettingsOpen(true)
  }

  const describedSubtitles: SavedSubtitlePreference = {
    main: describeSubtitleTrack(subs.tracks, subs.selection.main),
    additional: describeSubtitleTrack(subs.tracks, subs.selection.additional)
  }
  const subtitlesAreDefault = sameDefaultSubtitles(trackDefaults.defaultSubtitles, describedSubtitles)

  const subtitleSettings: SubtitleSetting[] = styleSettings(subtitleStyle, t)
  const bothSubtitles = subs.selection.main >= 0 && subs.selection.additional >= 0
  if (subs.selection.main >= 0) {
    subtitleSettings.push({
      id: 'shiftMain',
      label: bothSubtitles ? t.subtitlesShiftMain : t.subtitlesShift,
      value: shiftLabel(subs.shift.main, t)
    })
  }
  if (subs.selection.additional >= 0) {
    subtitleSettings.push({
      id: 'shiftAdditional',
      label: bothSubtitles ? t.subtitlesShiftAdditional : t.subtitlesShift,
      value: shiftLabel(subs.shift.additional, t)
    })
  }
  if (itemId > 0 && (describedSubtitles.main || describedSubtitles.additional)) {
    subtitleSettings.push({
      id: 'always',
      label: t.trackAlways,
      value: subtitlesAreDefault ? t.on : t.off,
      note: defaultSubtitlesLabel(describedSubtitles)
    })
  }

  /** Changes a row of the settings tab at once. Step 0 is OK: next value, or no shift. */
  const changeSubtitleSetting = (index: number, step: number) => {
    const id = subtitleSettings[index]?.id
    if (!id) return
    // Tuning a track that is only previewed so far means it was chosen.
    subs.save(committed.subtitles, subs.selection)
    setCommitted(prev => ({ ...prev, subtitles: subs.selection }))

    const slot = SHIFT_SLOTS[id]
    if (slot) {
      subs.setShift(slot, step === 0 ? 0 : subs.shift[slot] + step * SHIFT_STEP_S)
    } else if (isStyleKey(id)) {
      const next = stepStyle(subtitleStyle, id, step || 1, step === 0)
      setSubtitleStyle(next)
      saveLocalSettings({ subtitleStyle: next })
    } else {
      const on = step === 0 ? !subtitlesAreDefault : step > 0
      if (on === subtitlesAreDefault) return
      // This title keeps its subtitles whatever happens to the default.
      const chosen: Partial<SavedSubtitlePreference> = {}
      if (describedSubtitles.main) chosen.main = describedSubtitles.main
      if (describedSubtitles.additional) chosen.additional = describedSubtitles.additional
      saveSubtitlePreference(itemId, chosen)
      saveTrackDefaults({ defaultSubtitles: on ? describedSubtitles : null })
    }
  }

  const selectQuality = (quality: string) => {
    if (!files.length) return
    closePanel()
    if (quality === controls.selectedQuality && !playbackError) return

    const nextSrc = getStreamUrl(files, quality, streamingType, { preferClassicHls: true })
    if (!nextSrc) return
    setControls(prev => ({ ...prev, selectedQuality: quality }))
    switchStream(withHlsAudioIndex(nextSrc, controls.selectedAudioIndex))
  }

  const canOpenPanel: Record<Exclude<PlayerPanelId, 'none'>, boolean> = {
    quality: availableQualities.length > 1,
    audio: audios.length > 0,
    subtitles: hasSubtitles,
    episodes: hasEpisodesPanel
  }

  /** Opens a panel, or closes it when it is the one already open. */
  const togglePanel = (panel: Exclude<PlayerPanelId, 'none'>) => {
    if (!canOpenPanel[panel]) return
    if (controls.activePanel === panel) {
      cancelPanel()
      return
    }
    revertPreview()
    const audioIndex = controls.activePanel === 'audio' ? committed.audio : controls.selectedAudioIndex
    const selection = controls.activePanel === 'subtitles' ? committed.subtitles : subs.selection
    setCommitted({ audio: audioIndex, subtitles: selection })
    tabBaseRef.current = selection
    if (panel === 'audio') setOptionFocus(audioIndex)
    if (panel === 'quality') setOptionFocus(Math.max(0, availableQualities.indexOf(controls.selectedQuality || '')))
    if (panel === 'subtitles') {
      setSubtitleSettingsOpen(false)
      setSubtitleSlot('main')
      setOptionFocus(selection.main)
    }
    if (panel === 'episodes') setEpisodesFocus(resolveEpisodesFocus(seasonsSummary, season, episode))
    setControls(prev => ({ ...prev, visible: true, activePanel: panel }))
    showControls()
  }

  const playEpisode = (seasonIndex: number, episodeIndex: number) => {
    const seasonNumber = seasonsSummary?.[seasonIndex]?.number
    const episodeNumber = seasonsSummary?.[seasonIndex]?.episodes[episodeIndex]?.number
    if (!onPlayEpisode || seasonNumber === undefined || episodeNumber === undefined) return
    const alreadyPlaying = episodeNumber === episode && (season == null || seasonNumber === season)
    if (alreadyPlaying) {
      closePanel()
      return
    }
    videoRef.current?.pause()
    flushTime()
    onPlayEpisode(seasonNumber, episodeNumber)
  }

  const showSeason = (seasonIndex: number) => {
    const episodeCount = seasonsSummary?.[seasonIndex]?.episodes.length
    if (episodeCount === undefined) return
    setEpisodesFocus(prev => ({
      seasonIndex,
      episodeIndex: Math.min(prev.episodeIndex, Math.max(0, episodeCount - 1))
    }))
    showControls()
  }

  const exitPlayer = () => {
    keySeek.commit()
    flushTime()
    onBack()
  }

  const retryPlayback = () => {
    setErrorFocus('retry')
    if (useMseHls) {
      setPlaybackError(null)
      setIsBuffering(true)
      setRetryCount(count => count + 1)
      return
    }
    const video = videoRef.current
    if (!video) return
    // The first load may have failed before the saved position was applied.
    if (startTime > 0 && !startTimeAppliedRef.current && resumeAfterReloadRef.current === null) {
      resumeAfterReloadRef.current = startTime
    }
    startTimeAppliedRef.current = true
    switchStream(video.getAttribute('src') || url)
    playVideo(video)
  }

  const errorActions: PlayerErrorAction[] = canOpenPanel.quality ? ['retry', 'quality', 'back'] : ['retry', 'back']

  const runErrorAction = (action: PlayerErrorAction) => {
    if (action === 'retry') retryPlayback()
    else if (action === 'quality') togglePanel('quality')
    else exitPlayer()
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => {
      setIsPlaying(false)
      flushTime(video.currentTime)
    }
    const handleEnded = () => {
      setIsPlaying(false)
      flushTime(Number.isFinite(video.duration) ? video.duration : video.currentTime)
      if (onPlayNextEpisode && !endedNavigationRef.current) {
        endedNavigationRef.current = true
        onPlayNextEpisode()
      }
    }
    const handleTimeUpdate = () => {
      // Swapping the stream reports 0:00 until the position is restored.
      if (resumeAfterReloadRef.current != null) return
      const displayedSecond = Math.floor(video.currentTime)
      if (displayedSecond !== displayedTimeSecondRef.current) {
        displayedTimeSecondRef.current = displayedSecond
        setCurrentTime(video.currentTime)
      }
      if (pendingStartRef.current !== null) {
        if (video.currentTime < pendingStartRef.current - START_TOLERANCE_S) {
          // The first seek belongs to loadedmetadata; these only repeat it.
          if (startTimeAppliedRef.current && !video.seeking && startSeekTriesRef.current < MAX_START_SEEKS) {
            startSeekTriesRef.current += 1
            video.currentTime = pendingStartRef.current
          }
          return
        }
        pendingStartRef.current = null
      }
      if (onTimeUpdate && !finishedRef.current && Math.abs(video.currentTime - lastTimeRef.current) >= 10) {
        lastTimeRef.current = video.currentTime
        onTimeUpdate(video.currentTime)
      }
    }
    const handleDurationChange = () => setDuration(Number.isFinite(video.duration) ? video.duration : 0)
    const handleProgress = () => {
      if (video.buffered.length > 0) {
        setBuffered(video.buffered.end(video.buffered.length - 1))
      }
    }
    const handleLoadedMetadata = () => {
      if (resumeAfterReloadRef.current != null) return
      if (!startTimeAppliedRef.current && Number.isFinite(startTime) && startTime > 0) {
        startTimeAppliedRef.current = true
        pendingStartRef.current = startTime
        video.currentTime = startTime
        setCurrentTime(startTime)
        lastTimeRef.current = startTime
      }
      playVideo(video)
    }

    const handleError = () => {
      // MSE/hls.js owns fatal errors when attached — ignore empty native media errors.
      if (hlsRef.current) return
      const error = video.error
      // Native HLS rejected the live playlist — retry once via MSE (desktop-like path).
      if (
        error?.code === 4 &&
        canUseMseHls &&
        !mseFallbackTriedRef.current &&
        !useMseHls
      ) {
        mseFallbackTriedRef.current = true
        setPlaybackError(null)
        setUseMseHls(true)
        return
      }
      const errorCodes: Record<number, string> = {
        1: 'MEDIA_ERR_ABORTED',
        2: 'MEDIA_ERR_NETWORK',
        3: 'MEDIA_ERR_DECODE',
        4: 'MEDIA_ERR_SRC_NOT_SUPPORTED'
      }
      const errorType = errorCodes[error?.code || 0] || 'UNKNOWN'
      const details = error?.message || 'No details'
      const isHls = isHlsPlaylistUrl(url)
      const hint = error?.code === 4 && isHls
        ? ' This live stream format is likely unsupported on this TV (codec/playlist), not a broken app URL.'
        : ''
      const msg = `${errorType} (${error?.code}): ${details}${hint}`
      setIsBuffering(false)
      setErrorFocus('retry')
      setPlaybackError({
        kind: error?.code === 2 ? 'network' : error?.code === 3 || error?.code === 4 ? 'format' : 'unknown',
        details: msg
      })
    }

    video.addEventListener('play', handlePlay)
    video.addEventListener('error', handleError)
    video.addEventListener('pause', handlePause)
    video.addEventListener('ended', handleEnded)
    video.addEventListener('timeupdate', handleTimeUpdate)
    video.addEventListener('durationchange', handleDurationChange)
    video.addEventListener('progress', handleProgress)
    video.addEventListener('loadedmetadata', handleLoadedMetadata)

    return () => {
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('error', handleError)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('ended', handleEnded)
      video.removeEventListener('timeupdate', handleTimeUpdate)
      video.removeEventListener('durationchange', handleDurationChange)
      video.removeEventListener('progress', handleProgress)
      video.removeEventListener('loadedmetadata', handleLoadedMetadata)
    }
  }, [startTime, onTimeUpdate, onPlayNextEpisode, flushTime, url, canUseMseHls, useMseHls])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleWaiting = () => setIsBuffering(true)
    // A stalled download does not matter while there is enough buffered.
    const handleStalled = () => {
      if (!video.paused && video.readyState < 3) setIsBuffering(true)
    }
    const handleReady = () => setIsBuffering(false)
    const readyEvents = ['playing', 'canplay', 'seeked', 'ended']

    video.addEventListener('waiting', handleWaiting)
    video.addEventListener('stalled', handleStalled)
    readyEvents.forEach(name => video.addEventListener(name, handleReady))
    return () => {
      video.removeEventListener('waiting', handleWaiting)
      video.removeEventListener('stalled', handleStalled)
      readyEvents.forEach(name => video.removeEventListener(name, handleReady))
    }
  }, [])

  const remaining = duration - currentTime
  const hasNext = Boolean(nextEpisode && onPlayNextEpisode)
  const creditsStart = useCreditsStart(
    subs.tracks,
    subs.cache,
    track => (track === subs.selection.main ? subs.shift.main : track === subs.selection.additional ? subs.shift.additional : 0),
    duration,
    hasNext && duration > 0 && currentTime >= duration * CREDITS_LOOKUP_SHARE
  )
  const inCredits = hasNext && !creditsDismissed && creditsStart !== null && currentTime >= creditsStart + CREDITS_DELAY_S
  const offerVisible = hasNext && !playbackError && duration > 0 && remaining > 0
    && (inCredits || remaining <= NEXT_EPISODE_OFFER_S)
  // Opening a panel or seeking means the viewer is busy: the countdown starts over afterwards.
  const mayCountDown = inCredits && offerVisible && controls.activePanel === 'none' && keySeek.target === null
  const countdown = mayCountDown && autoNextAt !== null
    ? Math.max(0, Math.ceil(Math.min(autoNextAt, duration) - currentTime))
    : null

  useEffect(() => {
    if (!mayCountDown) setAutoNextAt(null)
    else if (autoNextAt === null) setAutoNextAt(currentTime + CREDITS_COUNTDOWN_S)
    else if (isPlaying && currentTime >= autoNextAt) finishEpisode()
  }, [mayCountDown, autoNextAt, currentTime, isPlaying, finishEpisode])

  const focusZone: FocusZone = zone === 'offer' && !offerVisible ? 'timeline' : zone

  const audioValue = (audio: Audio | undefined) => (
    audio ? audio.type?.title || getAudioTrackBaseName(audio) : undefined
  )
  const subtitleValue = [subs.selection.main, subs.selection.additional]
    .filter(index => index >= 0)
    .map(index => subs.labels[index])
    .join(' + ') || t.subtitlesOff
  const currentVersion = versionsPanel
    ? seasonsSummary?.[0]?.episodes.find(summary => summary.number === episode)
    : undefined

  const rowControls: PlayerControl[] = []
  if (previousEpisode && onPlayPreviousEpisode) {
    rowControls.push({ id: 'previous', label: `${t.previousEpisode} S${previousEpisode.season}E${previousEpisode.episode}` })
  }
  rowControls.push({ id: 'play', label: isPlaying ? t.playerPause : t.playerPlay })
  if (nextEpisode && onPlayNextEpisode) {
    rowControls.push({ id: 'next', label: `${t.nextEpisode} S${nextEpisode.season}E${nextEpisode.episode}` })
  }
  if (canOpenPanel.quality) {
    rowControls.push({ id: 'quality', label: t.playerQuality, value: controls.selectedQuality || undefined })
  }
  if (canOpenPanel.audio) {
    rowControls.push({ id: 'audio', label: t.audio, value: audioValue(audios[controls.selectedAudioIndex]) })
  }
  if (canOpenPanel.subtitles) rowControls.push({ id: 'subtitles', label: t.subtitles, value: subtitleValue })
  if (canOpenPanel.episodes) {
    rowControls.push({
      id: 'episodes',
      label: versionsPanel ? t.videoVersions : t.episodes,
      value: versionsPanel
        ? currentVersion && (currentVersion.title || String(currentVersion.number))
        : season != null && episode != null ? `S${season}E${episode}` : undefined
    })
  }

  const runControl = (id: PlayerControlId) => {
    if (id === 'previous') playAdjacentEpisode(onPlayPreviousEpisode)
    else if (id === 'next') {
      if (offerVisible) finishEpisode()
      else playAdjacentEpisode(onPlayNextEpisode)
    }
    else if (id === 'play') togglePlay()
    else togglePanel(id)
  }

  const subtitleOptions = [-1]
  subs.tracks.forEach((_, index) => {
    if (subtitleSlot === 'main' || index !== subs.selection.main) subtitleOptions.push(index)
  })

  const subtitleNote = (track: number): string => {
    if (track < 0) return ''
    const status = track === subs.selection.main
      ? subs.main.status
      : track === subs.selection.additional ? subs.additional.status : 'off'
    if (status === 'loading') return t.loading
    if (status !== 'failed') return ''
    return track === subs.selection[subtitleSlot] ? `${t.subtitlesFailed}, ${t.subtitlesRetry}` : t.subtitlesFailed
  }

  const handleColorKey = (keyCode: number): boolean => {
    switch (keyCode) {
      case KEY_CODES.RED: togglePanel('quality'); return true
      case KEY_CODES.GREEN: togglePanel('audio'); return true
      case KEY_CODES.YELLOW: togglePanel('subtitles'); return true
      case KEY_CODES.BLUE: togglePanel('episodes'); return true
      default: return false
    }
  }

  const handleEpisodesKey = (keyCode: number) => {
    const { seasonIndex, episodeIndex } = episodesFocus
    const episodeCount = seasonsSummary?.[seasonIndex]?.episodes.length || 0
    switch (keyCode) {
      case KEY_CODES.UP:
        if (episodeIndex > 0) setEpisodesFocus({ seasonIndex, episodeIndex: episodeIndex - 1 })
        break
      case KEY_CODES.DOWN:
        if (episodeIndex < episodeCount - 1) setEpisodesFocus({ seasonIndex, episodeIndex: episodeIndex + 1 })
        break
      case KEY_CODES.LEFT:
        showSeason(seasonIndex - 1)
        break
      case KEY_CODES.RIGHT:
        showSeason(seasonIndex + 1)
        break
      case KEY_CODES.ENTER:
        playEpisode(seasonIndex, episodeIndex)
        break
    }
  }

  const handleSubtitleSettingsKey = (keyCode: number) => {
    switch (keyCode) {
      case KEY_CODES.UP:
        setSettingFocus(Math.max(-1, settingFocus - 1))
        break
      case KEY_CODES.DOWN:
        setSettingFocus(Math.min(subtitleSettings.length - 1, settingFocus + 1))
        break
      case KEY_CODES.LEFT:
        if (settingFocus < 0) showSubtitleTab(subs.tracks.length > 1 ? 'additional' : 'main')
        else changeSubtitleSetting(settingFocus, -1)
        break
      case KEY_CODES.RIGHT:
        if (settingFocus >= 0) changeSubtitleSetting(settingFocus, 1)
        break
      case KEY_CODES.ENTER:
        if (settingFocus < 0) setSettingFocus(0)
        else changeSubtitleSetting(settingFocus, 0)
        break
    }
  }

  const handlePanelKey = (keyCode: number) => {
    const panel = controls.activePanel
    if (keyCode === KEY_CODES.BACK) {
      cancelPanel()
      return
    }
    if (panel === 'episodes') {
      handleEpisodesKey(keyCode)
      return
    }
    if (panel === 'subtitles' && subtitleSettingsOpen) {
      handleSubtitleSettingsKey(keyCode)
      return
    }

    const options = panel === 'subtitles'
      ? subtitleOptions
      : (panel === 'audio' ? audios : availableQualities).map((_, index) => index)
    if (panel === 'audio' && canSetDefaultAudio) options.push(audios.length)
    const position = options.indexOf(optionFocus)
    switch (keyCode) {
      case KEY_CODES.UP:
        if (position > 0) focusOption(options[position - 1])
        break
      case KEY_CODES.DOWN:
        if (position < options.length - 1) focusOption(options[position + 1])
        break
      case KEY_CODES.LEFT:
        if (panel === 'subtitles') showSubtitleTab('main')
        break
      case KEY_CODES.RIGHT:
        if (panel !== 'subtitles') break
        if (subtitleSlot === 'main' && subs.tracks.length > 1) showSubtitleTab('additional')
        else showSubtitleSettings()
        break
      case KEY_CODES.ENTER:
        if (panel === 'quality') {
          selectQuality(availableQualities[optionFocus])
        } else if (panel === 'audio') {
          if (activateAudioOption(optionFocus)) closePanel()
        } else {
          // A new attempt stays open to show how it goes.
          const again = commitSubtitles(optionFocus)
          if (!again) closePanel()
        }
        break
    }
  }

  const handleErrorKey = (keyCode: number) => {
    const position = Math.max(0, errorActions.indexOf(errorFocus))
    switch (keyCode) {
      case KEY_CODES.LEFT:
        setErrorFocus(errorActions[Math.max(0, position - 1)])
        break
      case KEY_CODES.RIGHT:
        setErrorFocus(errorActions[Math.min(errorActions.length - 1, position + 1)])
        break
      case KEY_CODES.ENTER:
        runErrorAction(errorActions[position])
        break
      case KEY_CODES.BACK:
        exitPlayer()
        break
    }
  }

  /** Arrows and OK of the control row and the offer; false leaves the key to the timeline. */
  const handleFocusedKey = (keyCode: number): boolean => {
    if (focusZone === 'offer') {
      if (keyCode === KEY_CODES.ENTER) {
        finishEpisode()
        return true
      }
      if (keyCode === KEY_CODES.UP) return true
      if (keyCode === KEY_CODES.DOWN || keyCode === KEY_CODES.LEFT || keyCode === KEY_CODES.RIGHT) setZone('timeline')
      return keyCode === KEY_CODES.DOWN
    }
    if (focusZone !== 'row') return false

    const position = Math.max(0, rowControls.findIndex(control => control.id === rowFocus))
    switch (keyCode) {
      case KEY_CODES.LEFT:
        setRowFocus(rowControls[Math.max(0, position - 1)].id)
        return true
      case KEY_CODES.RIGHT:
        setRowFocus(rowControls[Math.min(rowControls.length - 1, position + 1)].id)
        return true
      case KEY_CODES.UP:
        setZone('timeline')
        return true
      case KEY_CODES.DOWN:
        hideControls()
        return true
      case KEY_CODES.ENTER:
        runControl(rowControls[position].id)
        return true
    }
    return false
  }

  const handleTimelineKey = (keyCode: number): boolean => {
    switch (keyCode) {
      case KEY_CODES.ENTER:
      case 32:
        keySeek.commit()
        togglePlay()
        return true
      case KEY_CODES.LEFT:
      case KEY_CODES.REWIND:
        keySeek.press(-1)
        return true
      case KEY_CODES.RIGHT:
      case KEY_CODES.FAST_FORWARD:
        keySeek.press(1)
        return true
      case KEY_CODES.UP:
        if (offerVisible) setZone('offer')
        return true
      case KEY_CODES.DOWN:
        setZone('row')
        setRowFocus('play')
        return true
    }
    return handleColorKey(keyCode)
  }

  /** Returns whether the player used the key. */
  const handleKey = (event: KeyboardEvent): boolean => {
    const { keyCode, key } = event
    const isOk = keyCode === KEY_CODES.ENTER
    const isBack = keyCode === KEY_CODES.BACK
    // One press, one action: OK held since the previous screen must not pause the film.
    if (event.repeat && (isOk || isBack)) return true

    setHoverPreview(null)
    if (keyCode === KEY_CODES.STOP || key === 'MediaStop') {
      exitPlayer()
      return true
    }

    if (playbackError && controls.activePanel === 'none') {
      if (handleColorKey(keyCode)) return true
      handleErrorKey(keyCode)
      return true
    }

    const isPlay = key === 'MediaPlay' || keyCode === KEY_CODES.PLAY
    const isPause = key === 'MediaPause' || keyCode === KEY_CODES.PAUSE
    if (isPlay || isPause || key === 'MediaPlayPause' || keyCode === KEY_CODES.PLAY_PAUSE) {
      if (isPlay && !videoRef.current?.ended) playVideo(videoRef.current)
      else if (isPause) videoRef.current?.pause()
      else togglePlay()
      showControls()
      return true
    }

    if (controls.activePanel !== 'none') {
      showControls()
      if (!handleColorKey(keyCode)) handlePanelKey(keyCode)
      return true
    }

    if (isBack) {
      if (countdown !== null) {
        setCreditsDismissed(true)
        return true
      }
      if (focusZone === 'timeline') exitPlayer()
      else hideControls()
      return true
    }

    showControls()
    // The pointer is gone once keys are used: they start from the timeline, not from a hovered button.
    const hovered = pointerFocusRef.current
    pointerFocusRef.current = false
    if (hovered) setZone('timeline')
    if (!hovered && handleFocusedKey(keyCode)) return true
    return handleTimelineKey(keyCode)
  }

  const handleKeyRef = useRef(handleKey)
  handleKeyRef.current = handleKey
  const releaseSeek = keySeek.release

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (handleKeyRef.current(event)) event.preventDefault()
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('keyup', releaseSeek)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('keyup', releaseSeek)
    }
  }, [releaseSeek])

  useEffect(() => {
    showControls()
  }, [showControls, isPlaying])

  useEffect(() => () => window.clearTimeout(controlsTimeoutRef.current), [])

  useEffect(() => {
    return () => {
      flushTime()
    }
  }, [flushTime])

  const handleMouseMove = (event: JSX.TargetedMouseEvent<HTMLDivElement>) => {
    // Chromium repeats the last move of a resting pointer when the page under it changes.
    const last = pointerPositionRef.current
    if (last && last.x === event.screenX && last.y === event.screenY) return
    pointerPositionRef.current = { x: event.screenX, y: event.screenY }
    showControls()
  }

  const handleSurfaceClick = () => {
    if (controls.activePanel !== 'none') cancelPanel()
    else togglePlay()
  }

  const hoverZone = (next: FocusZone) => {
    pointerFocusRef.current = true
    setZone(next)
  }

  const leaveZone = () => {
    if (!pointerFocusRef.current) return
    pointerFocusRef.current = false
    setZone('timeline')
  }

  const panelOpen = controls.activePanel !== 'none'
  const errorShown = playbackError !== null && !panelOpen
  const shownTime = keySeek.target ?? currentTime
  const progress = duration > 0 ? (shownTime / duration) * 100 : 0
  const bufferedProgress = duration > 0 ? (buffered / duration) * 100 : 0
  const timePreview = keySeek.target !== null ? { percent: progress, time: keySeek.target } : hoverPreview

  const settingsShown = controls.activePanel === 'subtitles' && subtitleSettingsOpen
  // A shift is judged by real lines only.
  const subtitleSample = settingsShown && !SHIFT_SLOTS[subtitleSettings[settingFocus]?.id] ? t.subtitlesSample : ''

  return (
    <div class="player-screen" onMouseMove={handleMouseMove} onClick={handleSurfaceClick}>
      <video
        ref={videoRef}
        class="player-video"
        src={useMseHls ? undefined : url}
        poster={poster}
        preload="metadata"
      />

      {(subs.main.cues || subs.additional.cues || subtitleSample) && (
        <SubtitleOverlay
          videoRef={videoRef}
          main={subs.main.cues}
          additional={subs.additional.cues}
          mainOn={subs.main.status === 'ready' || subs.main.status === 'loading'}
          raised={controls.visible}
          besidePanel={panelOpen}
          style={subtitleStyle}
          mainShift={subs.shift.main}
          additionalShift={subs.shift.additional}
          sample={subtitleSample}
        />
      )}

      {isBuffering && !playbackError && !liveDiagLines && (
        <div class="player-buffering" role="status" aria-label={t.loading}>
          <div class="spinner" />
        </div>
      )}

      {playbackError && errorShown && (
        <PlayerError
          error={playbackError}
          url={videoRef.current?.currentSrc || url}
          actions={errorActions}
          focused={errorFocus}
          onHover={setErrorFocus}
          onActivate={runErrorAction}
        />
      )}

      {!playbackError && liveDiagLines && (
        <div class="player-diag" role="status">
          <div class="player-diag-title">Live stream diagnostics</div>
          <ul class="player-diag-list">
            {liveDiagLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {controls.visible && !errorShown && (
        <div class="player-overlay">
          <div class="player-top">
            <h1 class="player-title">{title}</h1>
          </div>

          <div class="player-bottom">
            <div class={`player-progress-container ${focusZone === 'timeline' && !panelOpen ? 'focused' : ''}`}>
              <span class="player-time">{formatTime(shownTime)}</span>
              <div
                ref={progressBarRef}
                class="player-progress-bar"
                role="slider"
                aria-valuemin={0}
                aria-valuemax={Math.floor(duration) || 0}
                aria-valuenow={Math.floor(shownTime)}
                onPointerDown={handleProgressPointerDown}
                onClick={handleProgressClick}
                onMouseMove={handleProgressMouseMove}
                onMouseLeave={handleProgressMouseLeave}
              >
                <div class="player-progress-buffered" style={{ width: `${bufferedProgress}%` }} />
                <div class="player-progress-current" style={{ width: `${progress}%` }} />
                <div class="player-progress-thumb" style={{ left: `${progress}%` }} />
                {timePreview && (
                  <div class="player-progress-preview" style={{ left: `${timePreview.percent}%` }}>
                    {formatTime(timePreview.time)}
                  </div>
                )}
              </div>
              <span class="player-time player-time-total">{isLiveStream ? 'LIVE' : formatTime(duration)}</span>
            </div>

            <PlayerControls
              controls={rowControls}
              focused={focusZone === 'row' && !panelOpen ? rowFocus : null}
              opened={panelOpen ? controls.activePanel as PlayerControlId : null}
              isPlaying={isPlaying}
              onHover={(id) => {
                if (panelOpen) return
                setRowFocus(id)
                hoverZone('row')
              }}
              onLeave={leaveZone}
              onActivate={runControl}
            />
          </div>

          {controls.activePanel === 'audio' && (
            <ChoicePanel
              title={t.audio}
              options={audios.map(getAudioTrackName)}
              focusedIndex={optionFocus}
              checkedIndex={committed.audio}
              onHover={hoverOption}
              onSelect={(index) => {
                setOptionFocus(index)
                activateAudioOption(index)
              }}
              toggle={canSetDefaultAudio && committedAudio ? {
                label: t.trackAlways,
                note: getAudioTrackName(committedAudio),
                on: audioIsDefault
              } : undefined}
            />
          )}

          {controls.activePanel === 'quality' && (
            <ChoicePanel
              title={t.quality}
              options={availableQualities}
              focusedIndex={optionFocus}
              checkedIndex={availableQualities.indexOf(controls.selectedQuality || '')}
              onHover={hoverOption}
              onSelect={(index) => selectQuality(availableQualities[index])}
            />
          )}

          {controls.activePanel === 'subtitles' && (
            <SubtitlesPanel
              labels={subs.labels}
              slot={subtitleSlot}
              hasSlots={subs.tracks.length > 1}
              settings={subtitleSettingsOpen ? subtitleSettings : null}
              focusedSetting={settingFocus}
              options={subtitleOptions}
              focusedTrack={optionFocus}
              checkedTrack={committed.subtitles[subtitleSlot]}
              noteFor={subtitleNote}
              onSlot={showSubtitleTab}
              onHover={hoverOption}
              onSelect={(index) => {
                setOptionFocus(index)
                commitSubtitles(index)
              }}
              onSettings={showSubtitleSettings}
              onHoverSetting={setSettingFocus}
              onSetting={(index, step) => {
                setSettingFocus(index)
                changeSubtitleSetting(index, step)
              }}
            />
          )}

          {controls.activePanel === 'episodes' && seasonsSummary && (
            <EpisodesPanel
              title={versionsPanel ? t.videoVersions : t.episodes}
              seasons={seasonsSummary}
              versions={versionsPanel}
              seasonIndex={episodesFocus.seasonIndex}
              episodeIndex={episodesFocus.episodeIndex}
              season={season}
              episode={episode}
              onSeason={showSeason}
              onHover={(episodeIndex) => setEpisodesFocus(prev => ({ ...prev, episodeIndex }))}
              onSelect={(episodeIndex) => playEpisode(episodesFocus.seasonIndex, episodeIndex)}
            />
          )}
        </div>
      )}

      {offerVisible && (
        <button
          type="button"
          class={`ui-button player-next-offer ${focusZone === 'offer' && !panelOpen ? 'focused' : ''}`}
          onMouseEnter={() => { if (isPointerActive() && !panelOpen) hoverZone('offer') }}
          onMouseLeave={leaveZone}
          onClick={(event) => {
            event.stopPropagation()
            finishEpisode()
          }}
        >
          <span class="player-key-cap" aria-hidden="true">{focusZone === 'offer' ? 'OK' : '▲'}</span>
          {t.playerNextEpisode}
          {countdown !== null && <span class="player-next-countdown">{countdown}</span>}
          {countdown !== null && <span class="player-next-cancel">{t.playerNextCancel}</span>}
        </button>
      )}
    </div>
  )
}
