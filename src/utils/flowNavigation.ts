/** Lines of a wrapping row of chips or cards, found from their real positions. */
export function getLine(items: HTMLElement[], index: number): { start: number; end: number } {
  if (!items[index]) return { start: 0, end: Math.max(0, items.length - 1) }
  const top = items[index].offsetTop
  let start = index
  let end = index
  while (start > 0 && items[start - 1].offsetTop === top) start -= 1
  while (end < items.length - 1 && items[end + 1].offsetTop === top) end += 1
  return { start, end }
}

/** Nearest item one line up or down, or null at the edge. */
export function stepLine(items: HTMLElement[], index: number, direction: 'up' | 'down'): number | null {
  const line = getLine(items, index)
  const neighbour = direction === 'up' ? line.start - 1 : line.end + 1
  const current = items[index]
  if (!current || !items[neighbour]) return null
  const target = getLine(items, neighbour)
  const center = current.offsetLeft + current.offsetWidth / 2
  let best = target.start
  let bestDistance = Infinity
  for (let i = target.start; i <= target.end; i += 1) {
    const distance = Math.abs(items[i].offsetLeft + items[i].offsetWidth / 2 - center)
    if (distance < bestDistance) {
      best = i
      bestDistance = distance
    }
  }
  return best
}
