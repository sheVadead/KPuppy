import type { ItemDetails, MediaLinks, Video } from '../api/kinopub'
import { getLocalSettings } from '../storage'
import { getAvailableQualities } from '../webos/player'

type FileList = Parameters<typeof getAvailableQualities>[0]

/** Quality from settings when these files have it, otherwise the best one. */
export function pickQuality(files: FileList): string | null {
  const available = getAvailableQualities(files)
  const { defaultQuality } = getLocalSettings()
  if (defaultQuality !== 'auto' && available.includes(defaultQuality)) return defaultQuality
  return available[0] || null
}

/** Keeps `current` while these files have it. */
export function keepQuality(files: FileList, current: string | null): string | null {
  if (current && getAvailableQualities(files).includes(current)) return current
  return pickQuality(files)
}

function withLinks<T extends Pick<Video, 'files' | 'subtitles'>>(media: T, links: MediaLinks): T {
  return {
    ...media,
    files: links.files.length > 0 ? links.files : media.files,
    subtitles: links.subtitles.length > 0 ? links.subtitles : media.subtitles
  }
}

export function mergeVideoLinks(item: ItemDetails, videoNumber: number, links: MediaLinks): ItemDetails {
  return {
    ...item,
    videos: item.videos?.map(video => video.number === videoNumber ? withLinks(video, links) : video)
  }
}

/** Series: only the first episode is enriched, it supplies tracks and quality. */
export function mergeFirstEpisodeLinks(item: ItemDetails, links: MediaLinks): ItemDetails {
  return {
    ...item,
    seasons: item.seasons?.map((season, seasonIndex) => seasonIndex > 0 ? season : {
      ...season,
      episodes: season.episodes.map((episode, index) => index > 0 ? episode : withLinks(episode, links))
    })
  }
}
