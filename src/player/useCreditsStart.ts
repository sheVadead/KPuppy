import { useEffect, useState } from 'preact/hooks'
import type { Subtitle } from '../api/kinopub'
import { estimateCreditsStart, lastDialogueEnd } from '../utils/credits'
import { fetchSubtitleCues, isForcedSubtitle, type SubtitleCue } from '../utils/subtitles'

const MAX_FILES = 3

interface DialogueEnd {
  track: number
  end: number
}

/**
 * Where the credits start, from the subtitle files, or null when unknown. The
 * files are read once `enabled`, whether or not subtitles are shown.
 * `shiftOf` is the viewer's own correction of a track's timing.
 */
export function useCreditsStart(
  tracks: Subtitle[],
  cache: Map<string, SubtitleCue[]>,
  shiftOf: (track: number) => number,
  duration: number,
  enabled: boolean
): number | null {
  // Kept with its tracks: the previous episode's answer must not serve even one render of the next.
  const [found, setFound] = useState<{ tracks: Subtitle[]; ends: DialogueEnd[] } | null>(null)

  useEffect(() => {
    if (!enabled) return
    let stale = false
    const candidates = tracks
      .map((subtitle, track) => ({ subtitle, track }))
      .filter(({ subtitle }) => !isForcedSubtitle(subtitle))
      .slice(0, MAX_FILES)
    void Promise.all(candidates.map(async ({ subtitle, track }) => {
      const cues = cache.get(subtitle.url) || await fetchSubtitleCues(subtitle.url)
      if (!cues) return null
      cache.set(subtitle.url, cues)
      const end = lastDialogueEnd(cues)
      return end === null ? null : { track, end }
    })).then(results => {
      if (!stale) setFound({ tracks, ends: results.filter((result): result is DialogueEnd => result !== null) })
    })
    return () => { stale = true }
  }, [tracks, cache, enabled])

  if (!found || found.tracks !== tracks || duration <= 0) return null
  return estimateCreditsStart(found.ends.map(({ track, end }) => end + shiftOf(track)), duration)
}
