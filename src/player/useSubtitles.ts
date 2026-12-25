import { useCallback, useEffect, useMemo, useState } from 'preact/hooks'
import type { Subtitle } from '../api/kinopub'
import { getSubtitlePreference, saveSubtitlePreference } from '../storage'
import type { SavedSubtitlePreference } from '../storage'
import {
  SubtitleCue,
  describeSubtitleTrack,
  fetchSubtitleCues,
  findSubtitleTrack,
  sortSubtitleTracks,
  subtitleTrackLabels
} from '../utils/subtitles'

const RETRY_DELAY_MS = 1500

export type SubtitleSlot = 'main' | 'additional'

/** Track indexes in the sorted list; -1 is off. */
export interface SubtitleSelection {
  main: number
  additional: number
}

export type SubtitleStatus = 'off' | 'loading' | 'ready' | 'failed'

export interface SubtitleTrackState {
  cues: SubtitleCue[] | null
  status: SubtitleStatus
  retry: () => void
}

/**
 * Put a track into a slot. Choosing the additional track as main swaps the two,
 * so both languages stay on screen.
 */
export function chooseSubtitle(
  selection: SubtitleSelection,
  slot: SubtitleSlot,
  index: number
): SubtitleSelection {
  if (slot === 'additional') return { main: selection.main, additional: index }
  const swap = index >= 0 && index === selection.additional
  return { main: index, additional: swap ? selection.main : selection.additional }
}

function restoreSelection(tracks: Subtitle[], itemId: number): SubtitleSelection {
  const saved = itemId > 0 ? getSubtitlePreference(itemId) : null
  const main = findSubtitleTrack(tracks, saved?.main)
  const additional = findSubtitleTrack(tracks, saved?.additional)
  return { main, additional: additional === main ? -1 : additional }
}

function useSubtitleTrack(url: string | undefined, cache: Map<string, SubtitleCue[]>): SubtitleTrackState {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const [, setLoadedUrl] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setFailedUrl(null)
    if (!url || cache.has(url)) return
    let stale = false
    let timer = 0
    const load = (retriesLeft: number) => {
      void fetchSubtitleCues(url).then(cues => {
        if (cues) cache.set(url, cues)
        if (stale) return
        if (cues) setLoadedUrl(url)
        else if (retriesLeft > 0) timer = window.setTimeout(() => load(retriesLeft - 1), RETRY_DELAY_MS)
        else setFailedUrl(url)
      })
    }
    load(1)
    return () => {
      stale = true
      window.clearTimeout(timer)
      // The next track must not look loaded because of this one.
      setLoadedUrl(null)
    }
  }, [url, attempt, cache])

  const retry = useCallback(() => setAttempt(value => value + 1), [])
  const cues = (url && cache.get(url)) || null
  const status: SubtitleStatus = !url ? 'off' : cues ? 'ready' : failedUrl === url ? 'failed' : 'loading'
  return { cues, status, retry }
}

/** Main and additional subtitles of one stream, remembered per title. */
export function useSubtitles(subtitles: Subtitle[], itemId: number, streamUrl: string) {
  const sessionKey = [streamUrl, itemId, ...subtitles.map(sub => sub.url)].join('|')
  // The caller may pass a new array on every render; the key says when it differs.
  const session = useMemo(() => {
    const tracks = sortSubtitleTracks(subtitles.filter(sub => Boolean(sub.url)))
    return {
      tracks,
      labels: subtitleTrackLabels(tracks),
      restored: restoreSelection(tracks, itemId),
      cache: new Map<string, SubtitleCue[]>()
    }
  }, [sessionKey])
  const { tracks, labels, restored, cache } = session

  const [chosen, setChosen] = useState<{ session: unknown; selection: SubtitleSelection } | null>(null)
  // Indexes of the previous episode mean nothing here, not even for one render.
  const selection = chosen && chosen.session === session ? chosen.selection : restored

  const select = useCallback((next: SubtitleSelection) => {
    setChosen({ session, selection: next })
  }, [session])

  /** Remember what differs from `before`. */
  const save = useCallback((before: SubtitleSelection, after: SubtitleSelection) => {
    const change: Partial<SavedSubtitlePreference> = {}
    if (after.main !== before.main) change.main = describeSubtitleTrack(tracks, after.main)
    if (after.additional !== before.additional) change.additional = describeSubtitleTrack(tracks, after.additional)
    if (change.main !== undefined || change.additional !== undefined) saveSubtitlePreference(itemId, change)
  }, [tracks, itemId])

  const main = useSubtitleTrack(tracks[selection.main]?.url, cache)
  const additional = useSubtitleTrack(tracks[selection.additional]?.url, cache)

  return { tracks, labels, selection, select, save, main, additional }
}
