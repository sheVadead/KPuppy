import { useCallback, useEffect, useMemo, useState } from 'preact/hooks'
import type { Subtitle } from '../api/kinopub'
import { getSubtitleShift, resolveSubtitlePreference, saveSubtitlePreference, saveSubtitleShift } from '../storage'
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
  const saved = resolveSubtitlePreference(itemId)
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

export const SHIFT_STEP_S = 0.1
const SHIFT_LIMIT_S = 120

/** Main and additional subtitles of one stream, remembered per title; time shifts per episode. */
export function useSubtitles(subtitles: Subtitle[], itemId: number, streamUrl: string, season?: number, episode?: number) {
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

  // Another episode has another file, and a shift that fits this one may spoil that one.
  const shiftKey = (index: number): string | null => {
    const track = describeSubtitleTrack(tracks, index)
    if (!track || itemId <= 0) return null
    return [itemId, season ?? '', episode ?? '', track.lang, track.forced ? 'forced' : '', track.position].join(':')
  }
  const [shifts, setShifts] = useState<{ session: unknown; byTrack: Record<number, number> }>({ session, byTrack: {} })
  const mainShiftKey = shiftKey(selection.main)
  const additionalShiftKey = shiftKey(selection.additional)
  const storedMainShift = useMemo(() => (mainShiftKey ? getSubtitleShift(mainShiftKey) : 0), [mainShiftKey])
  const storedAdditionalShift = useMemo(
    () => (additionalShiftKey ? getSubtitleShift(additionalShiftKey) : 0),
    [additionalShiftKey]
  )
  const changed = shifts.session === session ? shifts.byTrack : {}
  const shift = {
    main: changed[selection.main] ?? storedMainShift,
    additional: changed[selection.additional] ?? storedAdditionalShift
  }

  /** Seconds; positive shows the text later. */
  const setShift = (slot: SubtitleSlot, seconds: number) => {
    const index = selection[slot]
    if (index < 0) return
    const limited = Math.max(-SHIFT_LIMIT_S, Math.min(SHIFT_LIMIT_S, seconds))
    // Whole tenths: repeated steps must come back to exactly zero.
    const value = Math.round(limited * 10) / 10 || 0
    setShifts(prev => ({ session, byTrack: { ...(prev.session === session ? prev.byTrack : {}), [index]: value } }))
    const key = shiftKey(index)
    if (key) saveSubtitleShift(key, value)
  }

  const main = useSubtitleTrack(tracks[selection.main]?.url, cache)
  const additional = useSubtitleTrack(tracks[selection.additional]?.url, cache)

  return { tracks, labels, cache, selection, select, save, main, additional, shift, setShift }
}
