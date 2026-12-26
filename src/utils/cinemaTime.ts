import type { ItemDetails, MovieItem } from '../api/kinopub'
import { averageDurationSeconds } from './resume'
import { pickDefaultVideo } from './videoVersions'

export type Limit = { minutes: number } | { until: number }

export function durationMinutes(item: ItemDetails): number {
  const seconds = pickDefaultVideo(item.videos)?.duration ||
    (item.videos && item.videos.length > 1 ? 0 : averageDurationSeconds(item.duration))
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds / 60) : 0
}

export function fitsTime(minutes: number, limit: Limit, now: number): boolean {
  return minutes > 0 && ('until' in limit ? now + minutes * 60000 <= limit.until : minutes <= limit.minutes)
}

export function clock(time: number, now: number, tomorrow: string): string {
  const date = new Date(time)
  const day = date.toDateString() === new Date(now).toDateString() ? '' : tomorrow + ' '
  return day + ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2)
}

export function deadlines(now: number): number[] {
  const start = new Date(now)
  start.setMinutes(Math.floor(start.getMinutes() / 15) * 15, 0, 0)
  return Array.from({ length: 24 }, (_, i) => start.getTime() + (i + 1) * 900000)
}

// Consume at most three candidates per explicit user action. Keep failed items for Retry.
export async function checkTimes(queue: MovieItem[], limit: Limit, load: (id: number) => Promise<ItemDetails>,
  cancelled: () => boolean) {
  const remaining = queue.slice()
  for (let i = 0; i < 3 && remaining.length && !cancelled(); i++) {
    const item = remaining.shift()!
    const details = await load(item.id)
    const minutes = durationMinutes(details)
    if (fitsTime(minutes, limit, Date.now())) return { item, minutes, remaining, details }
  }
  return { item: null, minutes: 0, remaining, details: null }
}
