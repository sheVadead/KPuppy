import { getAudioTrackName } from '../storage'
import type { DefaultAudio, SavedSubtitlePreference, SavedSubtitleTrack } from '../storage'
import { subtitleLanguageLabel } from './subtitles'

/** Offered in Settings; a studio is chosen in the player, where its name is known. */
export const COMMON_AUDIO_DEFAULTS: DefaultAudio[] = [
  { lang: 'rus', type: { title: 'Дубляж' }, author: null },
  { lang: 'eng', type: { title: 'Оригинал' }, author: null }
]

const subtitleTrack = (lang: string): SavedSubtitleTrack => ({ lang, forced: false, position: 0 })

export const COMMON_SUBTITLE_DEFAULTS: SavedSubtitlePreference[] = [
  { main: subtitleTrack('rus'), additional: null },
  { main: subtitleTrack('ukr'), additional: null },
  { main: subtitleTrack('eng'), additional: null },
  { main: subtitleTrack('rus'), additional: subtitleTrack('eng') }
]

export function defaultAudioLabel(audio: DefaultAudio): string {
  // The original is matched in any language, so naming one would mislead.
  if (!audio.author && /^(оригинал|original)/i.test(audio.type?.title || '')) return audio.type!.title
  return getAudioTrackName(audio)
}

export function defaultSubtitlesLabel(preference: SavedSubtitlePreference): string {
  return [preference.main, preference.additional]
    .filter((track): track is SavedSubtitleTrack => Boolean(track))
    .map(track => subtitleLanguageLabel(track.lang, track.forced) + (track.position > 0 ? ` ${track.position + 1}` : ''))
    .join(' + ')
}

export function sameDefaultAudio(a: DefaultAudio | null | undefined, b: DefaultAudio | null | undefined): boolean {
  return Boolean(a && b) && defaultAudioLabel(a!) === defaultAudioLabel(b!)
}

export function sameDefaultSubtitles(
  a: SavedSubtitlePreference | null | undefined,
  b: SavedSubtitlePreference | null | undefined
): boolean {
  if (!a || !b) return false
  const slotLabel = (track: SavedSubtitleTrack | null) => (
    track ? defaultSubtitlesLabel({ main: track, additional: null }) : ''
  )
  return slotLabel(a.main) === slotLabel(b.main) && slotLabel(a.additional) === slotLabel(b.additional)
}
