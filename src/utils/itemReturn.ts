import type { Season } from '../api/kinopub'

/** Where a title page takes focus back after the player or another screen. */
export type ItemReturnPoint =
  | { kind: 'player'; season: number; episode: number; seasons: Season[] }
  | { kind: 'action'; id: string }
  | { kind: 'more'; zone: string; index: number }

interface StoredPoint {
  point: ItemReturnPoint
  savedAt: number
}

/** A long film may lie between the two visits, browsing elsewhere may not. */
const BROWSE_TTL_MS = 10 * 60 * 1000

let points: Record<number, StoredPoint> = {}

export function saveItemReturn(itemId: number, point: ItemReturnPoint): void {
  points[itemId] = { point, savedAt: Date.now() }
}

export function takeItemReturn(itemId: number): ItemReturnPoint | null {
  const stored = points[itemId]
  if (!stored) return null
  delete points[itemId]
  if (stored.point.kind === 'more' && Date.now() - stored.savedAt > BROWSE_TTL_MS) return null
  return stored.point
}

export function clearItemReturns(): void {
  points = {}
}
