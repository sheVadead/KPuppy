import type { Episode, Season } from '../api/kinopub'
import { getResumeTime, WatchingStatus } from './watching'

export interface EpisodeNavigationTarget {
  season: number
  episode: number
}

export interface EpisodeNeighbors {
  previousEpisode?: EpisodeNavigationTarget
  nextEpisode?: EpisodeNavigationTarget
}

/** Lightweight season/episode list for the player episodes panel (no files/streams). */
export interface EpisodeSummary {
  number: number
  title: string
  duration?: number
  watched?: number
  watching?: { time?: number; status?: number }
}

export interface SeasonSummary {
  number: number
  episodes: EpisodeSummary[]
}

/** Strip media payloads; keep only list metadata for PlayerState. */
export function buildSeasonsSummary(
  seasons: Season[] | undefined
): SeasonSummary[] | undefined {
  if (!seasons || seasons.length === 0) return undefined

  const orderedSeasons = seasons.slice().sort((a, b) => a.number - b.number)
  return orderedSeasons.map(season => ({
    number: season.number,
    episodes: season.episodes.slice().sort((a, b) => a.number - b.number).map(episode => ({
      number: episode.number,
      title: episode.title,
      duration: episode.duration,
      watched: episode.watched,
      watching: episode.watching
        ? { time: episode.watching.time, status: episode.watching.status }
        : undefined
    }))
  }))
}

function isFinished(status?: number): boolean {
  return status === WatchingStatus.Watched
}

/** Marked as watched on Kinopub. */
export function isEpisodeWatched(
  episode: { watched?: number; watching?: { status?: number } }
): boolean {
  return episode.watched === 1 || isFinished(episode.watching?.status)
}

function isEpisodeFinished(
  episode: { watched?: number; duration?: number; watching?: { status?: number; time?: number } },
  seasonWatched?: boolean
): boolean {
  if (seasonWatched || isEpisodeWatched(episode)) return true
  // Stopped in the credits: getResumeTime would start it over, so move on.
  const time = episode.watching?.time ?? 0
  return time > 0 && getResumeTime(episode.watching, episode.duration) === 0
}

function episodeHasProgress(episode: {
  watched?: number
  watching?: { status?: number; time?: number }
}): boolean {
  if (episode.watched === 1) return true
  if (isFinished(episode.watching?.status)) return true
  if ((episode.watching?.time ?? 0) > 0) return true
  if (episode.watching?.status === WatchingStatus.Watching) return true
  return false
}

export type ContinueAction =
  | { kind: 'start'; season: number; episode: number }
  | { kind: 'continue'; season: number; episode: number }
  | { kind: 'completed' }

/**
 * Primary CTA for a series card, also what "Continue watching" plays at once:
 * - start → nothing watched yet
 * - continue → the last episode the viewer touched if it is unfinished, else the
 *   next unfinished one after it; episodes skipped earlier come only at the end
 * - completed → every episode finished
 */
export function getContinueAction(
  seasons: Season[] | undefined
): ContinueAction | null {
  if (!seasons || seasons.length === 0) return null

  let firstUnfinished: EpisodeNavigationTarget | null = null
  /** First unfinished episode at or after the last touched one. */
  let current: EpisodeNavigationTarget | null = null
  let hasProgress = false

  for (const season of seasons.slice().sort((a, b) => a.number - b.number)) {
    const seasonWatched = isFinished(season.watching?.status)
    if (seasonWatched) hasProgress = true
    for (const episode of season.episodes.slice().sort((a, b) => a.number - b.number)) {
      const target = { season: season.number, episode: episode.number }
      const finished = isEpisodeFinished(episode, seasonWatched)
      if (seasonWatched || episodeHasProgress(episode)) {
        hasProgress = true
        current = finished ? null : target
      } else if (!finished && !current) {
        current = target
      }
      if (!finished && !firstUnfinished) firstUnfinished = target
    }
  }

  const target = current || firstUnfinished
  if (!target) return { kind: 'completed' }
  return { kind: hasProgress ? 'continue' : 'start', season: target.season, episode: target.episode }
}

/**
 * First unwatched (or in-progress) episode for Continue · SxEy.
 * Skips seasons/episodes with watching.status === 1; falls back to S1E1.
 * @deprecated Prefer getContinueAction for UI labels.
 */
export function getContinueEpisode(
  seasons: Season[] | undefined
): EpisodeNavigationTarget | null {
  const action = getContinueAction(seasons)
  if (!action) return null
  if (action.kind === 'completed') {
    const ordered = seasons!.slice().sort((a, b) => a.number - b.number)
    const first = ordered[0]
    const firstEp = first?.episodes.slice().sort((a, b) => a.number - b.number)[0]
    if (!first || !firstEp) return null
    return { season: first.number, episode: firstEp.number }
  }
  return { season: action.season, episode: action.episode }
}

/** Resolve adjacent episodes across season boundaries without mutating API data. */
export function getEpisodeNeighbors(
  seasons: Season[] | undefined,
  currentSeason?: number,
  currentEpisode?: number
): EpisodeNeighbors {
  if (!seasons || currentSeason === undefined || currentEpisode === undefined) return {}

  // webOS 3.x/4.x uses Chromium versions without Array.prototype.flatMap.
  const episodes: EpisodeNavigationTarget[] = []
  const orderedSeasons = seasons.slice().sort((a, b) => a.number - b.number)
  orderedSeasons.forEach(season => {
    const orderedEpisodes = season.episodes.slice().sort((a, b) => a.number - b.number)
    orderedEpisodes.forEach(episode => {
      episodes.push({ season: season.number, episode: episode.number })
    })
  })

  const currentIndex = episodes.findIndex(target => (
    target.season === currentSeason && target.episode === currentEpisode
  ))

  if (currentIndex < 0) return {}

  return {
    previousEpisode: currentIndex > 0 ? episodes[currentIndex - 1] : undefined,
    nextEpisode: currentIndex < episodes.length - 1 ? episodes[currentIndex + 1] : undefined
  }
}

/** Seasons and their episodes in numeric order; the API data stays untouched. */
export function orderSeasons(seasons: Season[] | undefined): Season[] {
  if (!seasons) return []
  return seasons
    .slice()
    .sort((a, b) => a.number - b.number)
    .map(season => ({ ...season, episodes: season.episodes.slice().sort((a, b) => a.number - b.number) }))
}

/** Where a season opens: its first unfinished episode, or the first one. */
export function getSeasonStartIndex(season: Season | undefined): number {
  if (!season || isFinished(season.watching?.status)) return 0
  return Math.max(0, season.episodes.findIndex(episode => !isEpisodeFinished(episode)))
}

/** Copy of the seasons with one episode marked as watched or not watched. */
export function markEpisodeWatched(
  seasons: Season[],
  seasonNumber: number,
  episodeNumber: number,
  watched: boolean
): Season[] {
  return seasons.map(season => {
    if (season.number !== seasonNumber) return season
    return {
      ...season,
      // One unwatched episode means the season is no longer finished.
      watching: watched ? season.watching : undefined,
      episodes: season.episodes.map(episode => episode.number !== episodeNumber ? episode : {
        ...episode,
        watched: watched ? 1 : 0,
        watching: {
          ...episode.watching,
          status: watched ? WatchingStatus.Watched : WatchingStatus.NotStarted,
          time: watched ? episode.watching?.time : 0
        }
      })
    }
  })
}

/**
 * The episode the player was left on. The player can move on by itself, so
 * compare progress before and after: later episodes win over the launched one.
 */
export function findLastPlayedEpisode(
  before: Season[] | undefined,
  after: Season[] | undefined,
  launched: EpisodeNavigationTarget
): EpisodeNavigationTarget {
  const previous: Record<string, Episode> = {}
  orderSeasons(before).forEach(season => season.episodes.forEach(episode => {
    previous[`${season.number}:${episode.number}`] = episode
  }))

  let earlier: EpisodeNavigationTarget | null = null
  let later: EpisodeNavigationTarget | null = null
  orderSeasons(after).forEach(season => season.episodes.forEach(episode => {
    const old = previous[`${season.number}:${episode.number}`]
    if ((old?.watching?.time ?? 0) === (episode.watching?.time ?? 0)) return
    const target = { season: season.number, episode: episode.number }
    const order = target.season - launched.season || target.episode - launched.episode
    if (order > 0) later = target
    else if (order < 0) earlier = target
  }))
  return later || earlier || launched
}
