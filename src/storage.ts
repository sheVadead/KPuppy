const STORAGE_KEY = 'kpuppy_tokens'
const SETTINGS_KEY = 'kpuppy_settings'
const RETURN_TO_KEY = 'kpuppy_return_to'
const CONTENT_TYPES_KEY = 'kpuppy_content_types'

export interface Tokens {
  access: string
  refresh: string
  expiresAt: number
}

export type VideoQuality = '2160p' | '1080p' | '720p' | '480p' | 'auto'
export type PlayerType = 'native' | 'builtin'

export interface LocalSettings {
  defaultQuality: VideoQuality
  playerType: PlayerType
  showContinueWatching: boolean
  /** Keep side menu labels visible even when focus is in content. */
  pinSideMenu: boolean
  /** Voice-over for titles where none was chosen yet; null leaves Kinopub's first track. */
  defaultAudio: DefaultAudio | null
  /** Subtitles for titles where none were chosen yet; null is off. */
  defaultSubtitles: SavedSubtitlePreference | null
  subtitleStyle: SubtitleStyle
}

/** A voice-over by its description: ids differ from title to title. */
export interface DefaultAudio {
  lang: string
  codec?: string | null
  type: { title: string } | null
  author: { title: string } | null
}

export const SUBTITLE_STYLE_VALUES = {
  size: ['small', 'normal', 'large', 'huge'],
  color: ['white', 'yellow', 'grey'],
  background: ['none', 'normal', 'solid'],
  position: ['low', 'normal', 'high', 'higher']
} as const

export type SubtitleStyleKey = keyof typeof SUBTITLE_STYLE_VALUES
export type SubtitleStyle = { [K in SubtitleStyleKey]: (typeof SUBTITLE_STYLE_VALUES)[K][number] }

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  size: 'normal',
  color: 'white',
  background: 'normal',
  position: 'normal'
}

const DEFAULT_SETTINGS: LocalSettings = {
  defaultQuality: 'auto',
  playerType: 'builtin',
  showContinueWatching: true,
  pinSideMenu: false,
  defaultAudio: null,
  defaultSubtitles: null,
  subtitleStyle: DEFAULT_SUBTITLE_STYLE
}

/** webOS may throw when storage is disabled — never let that crash boot. */
export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch (err) {
    if (import.meta.env.DEV) console.warn('localStorage read failed:', err)
    return null
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    if (import.meta.env.DEV) console.warn('localStorage write failed:', err)
  }
}

export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch (err) {
    if (import.meta.env.DEV) console.warn('localStorage remove failed:', err)
  }
}

function validSubtitleStyle(saved: Partial<SubtitleStyle> | undefined): SubtitleStyle {
  const style: Record<string, string> = { ...DEFAULT_SUBTITLE_STYLE }
  for (const key of Object.keys(SUBTITLE_STYLE_VALUES) as SubtitleStyleKey[]) {
    const value = saved?.[key]
    if (value && (SUBTITLE_STYLE_VALUES[key] as readonly string[]).indexOf(value) >= 0) style[key] = value
  }
  return style as SubtitleStyle
}

export function getLocalSettings(): LocalSettings {
  const data = readStorage(SETTINGS_KEY)
  if (!data) return DEFAULT_SETTINGS

  try {
    const saved = JSON.parse(data) as Partial<LocalSettings> | null
    return { ...DEFAULT_SETTINGS, ...saved, subtitleStyle: validSubtitleStyle(saved?.subtitleStyle) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveLocalSettings(settings: Partial<LocalSettings>): void {
  const current = getLocalSettings()
  writeStorage(SETTINGS_KEY, JSON.stringify({ ...current, ...settings }))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('kpuppy-settings-changed'))
  }
}

export function saveTokens(tokens: Tokens): void {
  writeStorage(STORAGE_KEY, JSON.stringify(tokens))
}

export function getTokens(): Tokens | null {
  const data = readStorage(STORAGE_KEY)
  if (!data) return null

  try {
    return JSON.parse(data) as Tokens
  } catch {
    return null
  }
}

export function clearTokens(): void {
  removeStorage(STORAGE_KEY)
}

export function isAuthenticated(): boolean {
  const tokens = getTokens()
  if (!tokens) return false

  return Date.now() < tokens.expiresAt
}

export interface ReturnToState {
  itemId: number | null
  selectedMenuId: string
  screenFocus?: Record<string, { row: number; col: number }>
}

export function saveReturnTo(state: ReturnToState): void {
  writeStorage(RETURN_TO_KEY, JSON.stringify(state))
}

export function getReturnTo(): ReturnToState | null {
  const data = readStorage(RETURN_TO_KEY)
  if (!data) return null

  try {
    const state = JSON.parse(data) as ReturnToState & { seriesId?: number | null }
    // Versions up to 0.1.16 had a separate seasons screen.
    return { ...state, itemId: state.itemId ?? state.seriesId ?? null }
  } catch {
    return null
  }
}

export function clearReturnTo(): void {
  removeStorage(RETURN_TO_KEY)
}

export interface CachedContentType {
  id: string
  title: string
}

export interface CachedContentTypes {
  types: CachedContentType[]
  fetchedAt: number
}

const CONTENT_TYPES_TTL = 24 * 60 * 60 * 1000

export function getContentTypesCache(): CachedContentType[] | null {
  const data = readStorage(CONTENT_TYPES_KEY)
  if (!data) return null

  try {
    const cached = JSON.parse(data) as CachedContentTypes
    if (Date.now() - cached.fetchedAt > CONTENT_TYPES_TTL) {
      return null
    }
    return cached.types
  } catch {
    return null
  }
}

export function saveContentTypesCache(types: CachedContentType[]): void {
  const cached: CachedContentTypes = {
    types,
    fetchedAt: Date.now()
  }
  writeStorage(CONTENT_TYPES_KEY, JSON.stringify(cached))
}


const AUDIO_PREF_PREFIX = 'kpuppy_audio_'

export interface SavedAudioPreference {
  id: number
  name: string
}

/** Normalize codec for labels. AAC is the default — omit it (Kinopub web style). */
export function formatAudioCodec(codec?: string | null): string {
  const value = (codec || '').trim().toUpperCase()
  if (!value || value === 'AAC') return ''
  return value
}

/** Display / preference label: «Дубляж (RUS)» or «Дубляж (RUS) AC3». */
export function getAudioTrackName(audio: {
  lang?: string
  codec?: string | null
  type?: { title?: string } | null
  author?: { title?: string } | null
}): string {
  const typeTitle = (audio.type?.title || '').trim()
  const authorTitle = (audio.author?.title || '').trim()
  const lang = (audio.lang || '').toUpperCase()
  const codec = formatAudioCodec(audio.codec)
  let base = ''
  if (typeTitle && authorTitle) {
    base = `${typeTitle}, ${authorTitle}${lang ? ` (${lang})` : ''}`
  } else if (typeTitle) {
    base = `${typeTitle}${lang ? ` (${lang})` : ''}`
  } else if (authorTitle) {
    base = `${authorTitle}${lang ? ` (${lang})` : ''}`
  } else {
    base = lang
  }
  if (codec && base) return `${base} ${codec}`
  return base || codec
}

/** Preference match without codec (legacy labels / cross-episode). */
export function getAudioTrackBaseName(audio: {
  lang?: string
  type?: { title?: string } | null
  author?: { title?: string } | null
}): string {
  return getAudioTrackName({ ...audio, codec: null })
}

function stripAudioCodecSuffix(name: string): string {
  return name.replace(/\s+(AAC|AC3|E-?AC3|EAC3|DTS(?:-?HD)?|TRUEHD|FLAC|MP3|OPUS)\s*$/i, '').trim()
}

export function getSavedAudioPreference(itemId: number): SavedAudioPreference | null {
  const data = readStorage(`${AUDIO_PREF_PREFIX}${itemId}`)
  if (!data) return null
  try {
    const parsed = JSON.parse(data) as SavedAudioPreference
    if (!parsed || typeof parsed.name !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

export function saveAudioPreference(itemId: number, audio: {
  id: number
  lang?: string
  codec?: string | null
  type?: { title?: string } | null
  author?: { title?: string } | null
}): void {
  const pref: SavedAudioPreference = {
    id: audio.id,
    name: getAudioTrackName(audio)
  }
  writeStorage(`${AUDIO_PREF_PREFIX}${itemId}`, JSON.stringify(pref))
}

/** The `limit` most recently updated entries of a map. */
function keepNewest<T extends { updatedAt: number }>(map: Record<string, T>, limit: number): Record<string, T> {
  const keys = Object.keys(map)
  if (keys.length <= limit) return map
  const newest: Record<string, T> = {}
  keys
    .sort((a, b) => (map[b].updatedAt || 0) - (map[a].updatedAt || 0))
    .slice(0, limit)
    .forEach(key => { newest[key] = map[key] })
  return newest
}

const SUBTITLE_PREFS_KEY = 'kpuppy_subtitle_prefs'
const SUBTITLE_PREFS_LIMIT = 200

/** A track by what survives between episodes: its URL and index do not. */
export interface SavedSubtitleTrack {
  lang: string
  forced: boolean
  /** Position among the tracks with the same language and forced flag. */
  position: number
}

/** null means switched off. */
export interface SavedSubtitlePreference {
  main: SavedSubtitleTrack | null
  additional: SavedSubtitleTrack | null
}

type SubtitlePreferenceMap = Record<string, SavedSubtitlePreference & { updatedAt: number }>

function readSubtitlePreferenceMap(): SubtitlePreferenceMap {
  const data = readStorage(SUBTITLE_PREFS_KEY)
  if (!data) return {}
  try {
    const parsed = JSON.parse(data) as SubtitlePreferenceMap
    if (!parsed || typeof parsed !== 'object') return {}
    const map: SubtitlePreferenceMap = {}
    for (const key of Object.keys(parsed)) {
      if (parsed[key] && typeof parsed[key] === 'object') map[key] = parsed[key]
    }
    return map
  } catch {
    return {}
  }
}

function validSubtitleTrack(track: SavedSubtitleTrack | null | undefined): SavedSubtitleTrack | null {
  if (!track || typeof track.lang !== 'string') return null
  return { lang: track.lang, forced: Boolean(track.forced), position: Number(track.position) || 0 }
}

/** null when nothing was ever chosen for this title. */
export function getSubtitlePreference(itemId: number): SavedSubtitlePreference | null {
  const saved = readSubtitlePreferenceMap()[String(itemId)]
  if (!saved) return null
  return { main: validSubtitleTrack(saved.main), additional: validSubtitleTrack(saved.additional) }
}

/** What to show for a title: its own choice, otherwise the default for all titles. */
export function resolveSubtitlePreference(itemId: number): SavedSubtitlePreference | null {
  if (itemId <= 0) return null
  const own = getSubtitlePreference(itemId)
  if (own) return own
  const common = getLocalSettings().defaultSubtitles
  if (!common || typeof common !== 'object') return null
  return { main: validSubtitleTrack(common.main), additional: validSubtitleTrack(common.additional) }
}

/** Updates only the given tracks, so a language missing in one episode stays remembered. */
export function saveSubtitlePreference(itemId: number, change: Partial<SavedSubtitlePreference>): void {
  if (itemId <= 0) return
  const map = readSubtitlePreferenceMap()
  const current = resolveSubtitlePreference(itemId) || { main: null, additional: null }
  map[String(itemId)] = { ...current, ...change, updatedAt: Date.now() }
  writeStorage(SUBTITLE_PREFS_KEY, JSON.stringify(keepNewest(map, SUBTITLE_PREFS_LIMIT)))
}

const SUBTITLE_SHIFTS_KEY = 'kpuppy_subtitle_shifts'
const SUBTITLE_SHIFTS_LIMIT = 200

type SubtitleShiftMap = Record<string, { shift: number; updatedAt: number }>

function readSubtitleShiftMap(): SubtitleShiftMap {
  const data = readStorage(SUBTITLE_SHIFTS_KEY)
  if (!data) return {}
  try {
    const parsed = JSON.parse(data) as SubtitleShiftMap
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/** Seconds a subtitle file is moved by; `key` names one track of one episode. */
export function getSubtitleShift(key: string): number {
  return Number(readSubtitleShiftMap()[key]?.shift) || 0
}

export function saveSubtitleShift(key: string, shift: number): void {
  const map = readSubtitleShiftMap()
  if (shift === 0) delete map[key]
  else map[key] = { shift, updatedAt: Date.now() }
  writeStorage(SUBTITLE_SHIFTS_KEY, JSON.stringify(keepNewest(map, SUBTITLE_SHIFTS_LIMIT)))
}

const PLAYBACK_PROGRESS_KEY = 'kpuppy_playback_progress'
const PLAYBACK_PROGRESS_LIMIT = 40

type LocalPlaybackMap = Record<string, { time: number; updatedAt: number }>

export function playbackProgressKey(itemId: number, video?: number, season?: number): string {
  return `${itemId}:${season ?? ''}:${video ?? 1}`
}

function readPlaybackProgressMap(): LocalPlaybackMap {
  const data = readStorage(PLAYBACK_PROGRESS_KEY)
  if (!data) return {}
  try {
    const parsed = JSON.parse(data) as LocalPlaybackMap
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writePlaybackProgressMap(map: LocalPlaybackMap): void {
  writeStorage(PLAYBACK_PROGRESS_KEY, JSON.stringify(keepNewest(map, PLAYBACK_PROGRESS_LIMIT)))
}

/** Sync snapshot so a power-off still has the last known position. */
export function saveLocalPlaybackProgress(
  itemId: number,
  time: number,
  video?: number,
  season?: number
): void {
  const seconds = Math.floor(time)
  if (itemId <= 0 || seconds <= 0) return
  const map = readPlaybackProgressMap()
  map[playbackProgressKey(itemId, video, season)] = { time: seconds, updatedAt: Date.now() }
  writePlaybackProgressMap(map)
}

export function getLocalPlaybackProgress(
  itemId: number,
  video?: number,
  season?: number
): number {
  const entry = readPlaybackProgressMap()[playbackProgressKey(itemId, video, season)]
  return entry?.time ?? 0
}

interface AudioDescription {
  id: number
  lang?: string
  codec?: string | null
  type?: { title?: string } | null
  author?: { title?: string } | null
}

/** Index of the voice-over remembered for this title, or -1. */
function matchSavedAudio(audios: AudioDescription[], saved: SavedAudioPreference | null): number {
  if (!saved) return -1
  const byId = audios.findIndex(a => a.id === saved.id)
  if (byId >= 0) return byId
  const savedBase = stripAudioCodecSuffix(saved.name)
  return audios.findIndex(a => {
    const name = getAudioTrackName(a)
    const base = getAudioTrackBaseName(a)
    return name === saved.name
      || base === saved.name
      || base === savedBase
      || stripAudioCodecSuffix(name) === savedBase
  })
}

const sameText = (a?: string | null, b?: string | null) => (
  (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase()
)

/**
 * Index of the default voice-over, or -1. A default with a studio means that studio
 * only; one without means the kind of translation. The original matches in any language.
 */
export function matchDefaultAudio(audios: AudioDescription[], wanted: DefaultAudio | null | undefined): number {
  if (!wanted || typeof wanted !== 'object') return -1
  const author = wanted.author?.title
  const type = wanted.type?.title
  const isOriginal = /^(оригинал|original)/i.test((type || '').trim())
  let best = -1
  let bestScore = -1
  audios.forEach((audio, index) => {
    const sameLang = sameText(audio.lang, wanted.lang)
    const sameType = sameText(audio.type?.title, type)
    if (author ? !(sameText(audio.author?.title, author) && sameLang) : !(sameType && (sameLang || isOriginal))) return
    const score = (sameLang ? 8 : 0)
      + (sameType ? 4 : 0)
      + (sameText(audio.author?.title, author) ? 2 : 0)
      + (formatAudioCodec(audio.codec) === formatAudioCodec(wanted.codec) ? 1 : 0)
    if (score > bestScore) {
      best = index
      bestScore = score
    }
  })
  return best
}

/** The title's own voice-over, then the default for all titles, then the first track. */
export function findAudioIndex(
  audios: AudioDescription[],
  saved: SavedAudioPreference | null,
  common?: DefaultAudio | null
): number {
  const own = matchSavedAudio(audios, saved)
  return Math.max(0, own >= 0 ? own : matchDefaultAudio(audios, common))
}

export function describeDefaultAudio(audio: AudioDescription): DefaultAudio {
  return {
    lang: audio.lang || '',
    codec: formatAudioCodec(audio.codec) || null,
    type: audio.type?.title ? { title: audio.type.title } : null,
    author: audio.author?.title ? { title: audio.author.title } : null
  }
}
