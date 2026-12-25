import type { ItemDetails } from '../api/kinopub'
import { getContinueAction } from './episodes'
import { pickDefaultVideo } from './videoVersions'
import { mergeResumeTime, WatchingInfo } from './watching'

/** What OK on a "Continue watching" card is going to play. */
export interface ResumeInfo {
  season?: number
  episode?: number
  /** Watched share 0..1; 0 when the next episode has not been started. */
  progress: number
  /** Null when the length is unknown. */
  minutesLeft: number | null
}

type LocalProgress = (itemId: number, video?: number, season?: number) => number

export function averageDurationSeconds(duration?: { average: number }): number {
  const average = Number(duration?.average) || 0
  // Kinopub sends seconds, but some titles carry minutes.
  return average > 300 ? average : average * 60
}

function describe(
  watching: WatchingInfo | undefined,
  localTime: number,
  seconds: number
): Pick<ResumeInfo, 'progress' | 'minutesLeft'> {
  const time = mergeResumeTime(watching, localTime, seconds)
  if (!(seconds > 0)) return { progress: 0, minutesLeft: null }
  return {
    progress: Math.min(1, time / seconds),
    minutesLeft: Math.max(1, Math.round((seconds - time) / 60))
  }
}

/** Resolves the same episode and position as playback does; undefined when everything is watched. */
export function getResumeInfo(item: ItemDetails, localProgress: LocalProgress): ResumeInfo | undefined {
  const fallback = averageDurationSeconds(item.duration)

  if (item.seasons && item.seasons.length > 0) {
    const action = getContinueAction(item.seasons)
    if (!action || action.kind === 'completed') return undefined
    const episode = item.seasons
      .find(season => season.number === action.season)
      ?.episodes.find(entry => entry.number === action.episode)
    return {
      season: action.season,
      episode: action.episode,
      ...describe(
        episode?.watching,
        localProgress(item.id, action.episode, action.season),
        episode?.duration || fallback
      )
    }
  }

  const video = pickDefaultVideo(item.videos)
  if (!video) return undefined
  return describe(video.watching, localProgress(item.id, video.number || 1), video.duration || fallback)
}
