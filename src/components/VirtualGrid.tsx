import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { ComponentChildren, RefObject } from 'preact'
import { useGlideScroll } from '../hooks/useGlideScroll'

interface VirtualGridProps<T> {
  items: T[]
  focusedIndex: number
  itemsPerRow: number
  itemHeight?: number
  renderBuffer?: number
  renderItem: (item: T, index: number, focused: boolean) => ComponentChildren
  getItemKey: (item: T, index: number) => string | number
  containerClass?: string
  emptyMessage?: string
  cardWidth?: number
  /** Scrollable parent; falls back to .category-scroll or .category-screen */
  scrollContainerRef?: RefObject<HTMLElement>
  /** When false, skip auto-scroll (pointer hover must not edge-cascade). */
  scrollToFocused?: boolean
  /**
   * Keep the focused row at this distance from the top of the scroller, so
   * focus stands still and the content moves. Without it the grid scrolls only
   * as far as needed to show the row.
   */
  anchorOffset?: number
  /** The last rows are near (by focus or by scrolling): load the next page. */
  onEndReached?: () => void
}

const EDGE_PAD = 24
/** Rows left below when the next page is requested. */
const END_ROWS = 3

function resolveScrollContainer(
  root: HTMLElement | null,
  scrollContainerRef?: RefObject<HTMLElement>
): HTMLElement | null {
  if (!root) return null
  return (scrollContainerRef?.current
    || root.closest('.category-scroll')
    || root.closest('.category-screen')) as HTMLElement | null
}

export function VirtualGrid<T>({
  items,
  focusedIndex,
  itemsPerRow,
  itemHeight = 420,
  // Items kept mounted above and below the viewport (rounded up to whole rows).
  renderBuffer = 14,
  renderItem,
  getItemKey,
  containerClass = 'category-grid',
  emptyMessage,
  cardWidth,
  scrollContainerRef,
  scrollToFocused = true,
  anchorOffset,
  onEndReached
}: VirtualGridProps<T>) {
  const [measuredRowHeight, setMeasuredRowHeight] = useState(0)
  const rowHeight = measuredRowHeight || itemHeight
  const rowHeightRef = useRef(rowHeight)
  rowHeightRef.current = rowHeight
  const rootRef = useRef<HTMLDivElement>(null)
  // Whole rows, not pixels: scrolling re-renders the grid only when a row
  // enters or leaves the viewport, not on every animation frame.
  const [visibleRows, setVisibleRows] = useState({ first: 0, last: 2 })
  const glideTo = useGlideScroll()
  const isEmpty = items.length === 0

  // Stale row height after a layout change makes totalHeight too small → sections overlap.
  useEffect(() => {
    setMeasuredRowHeight(0)
  }, [itemsPerRow, cardWidth])

  const syncVisibleRows = useCallback(() => {
    const root = rootRef.current
    const container = resolveScrollContainer(root, scrollContainerRef)
    if (!root || !container) return
    // The grid may start below other content of the same scroller.
    const above = container.getBoundingClientRect().top - root.getBoundingClientRect().top
    const height = container.clientHeight || 800
    const first = Math.max(0, Math.floor(above / rowHeightRef.current))
    const last = Math.max(first + 1, Math.ceil((above + height) / rowHeightRef.current))
    setVisibleRows(prev => (prev.first === first && prev.last === last ? prev : { first, last }))
  }, [scrollContainerRef])

  useEffect(() => {
    const container = resolveScrollContainer(rootRef.current, scrollContainerRef)
    if (!container) return

    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        syncVisibleRows()
      })
    }

    syncVisibleRows()
    container.addEventListener('scroll', onScroll)
    window.addEventListener('resize', onScroll)
    window.addEventListener('kpuppy-content-resize', onScroll)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      container.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('kpuppy-content-resize', onScroll)
    }
  }, [scrollContainerRef, syncVisibleRows, isEmpty, rowHeight, itemsPerRow, cardWidth])

  useEffect(() => {
    const root = rootRef.current
    if (!root || isEmpty) return

    const cells = root.querySelectorAll('[data-category-index]')
    let measured = 0
    if (cells.length > itemsPerRow) {
      measured = cells[itemsPerRow].getBoundingClientRect().top - cells[0].getBoundingClientRect().top
    } else if (cells.length > 0) {
      const height = cells[0].getBoundingClientRect().height
      if (height > 0) measured = height + 32
    }
    if (measured > 0 && Math.abs(measured - rowHeight) > 1) setMeasuredRowHeight(measured)
  }, [itemsPerRow, rowHeight, items.length, cardWidth, isEmpty, visibleRows])

  const positionedRef = useRef({ index: -1, rowHeight })
  useLayoutEffect(() => {
    const previous = positionedRef.current
    positionedRef.current = { index: focusedIndex, rowHeight }
    const root = rootRef.current
    const container = resolveScrollContainer(root, scrollContainerRef)
    if (!root || !container || isEmpty) return

    if (!scrollToFocused) {
      // Keep the same row under the viewport when the real height replaces the estimate.
      if (Math.abs(rowHeight - previous.rowHeight) > 1) {
        container.scrollTop = container.scrollTop * (rowHeight / previous.rowHeight)
      }
      return
    }

    const cell = root.querySelector(`[data-category-index="${focusedIndex}"]`)
    if (!cell) return
    const cellRect = cell.getBoundingClientRect()
    const viewTop = container.scrollTop
    const cellTop = cellRect.top - container.getBoundingClientRect().top + viewTop
    // Only a moving focus glides; first positioning and re-layout snap.
    const snap = previous.index < 0 || previous.index === focusedIndex

    if (anchorOffset !== undefined) {
      glideTo(container, cellTop - anchorOffset, snap)
    } else if (cellTop < viewTop + EDGE_PAD) {
      glideTo(container, cellTop - EDGE_PAD, snap)
    } else if (cellTop + cellRect.height > viewTop + container.clientHeight - EDGE_PAD) {
      glideTo(container, cellTop + cellRect.height - container.clientHeight + EDGE_PAD, snap)
    }
    // items.length is left out on purpose: an appended page must not pull a
    // list scrolled by the wheel back to the focused card.
  }, [focusedIndex, itemsPerRow, rowHeight, isEmpty, cardWidth, scrollContainerRef, scrollToFocused, anchorOffset, glideTo])

  const totalRows = Math.max(1, Math.ceil(items.length / itemsPerRow))
  const focusedRow = Math.floor(Math.max(0, Math.min(focusedIndex, items.length - 1)) / itemsPerRow)

  const onEndReachedRef = useRef(onEndReached)
  onEndReachedRef.current = onEndReached
  const nearEnd = Math.max(visibleRows.last, focusedRow + 1) >= totalRows - END_ROWS
  useEffect(() => {
    if (nearEnd && !isEmpty) onEndReachedRef.current?.()
  }, [nearEnd, isEmpty, items.length])

  if (isEmpty && emptyMessage) {
    return <div class="category-empty">{emptyMessage}</div>
  }

  const bufferRows = Math.ceil(renderBuffer / itemsPerRow)
  let startRow = Math.max(0, Math.min(visibleRows.first, totalRows - 1) - bufferRows)
  let endRow = Math.min(totalRows, visibleRows.last + bufferRows)
  // Keep the focused cell mounted for D-pad / scroll-into-view, without
  // expanding to the entire list when focus is far from the viewport.
  if (focusedRow < startRow) startRow = Math.max(0, focusedRow - bufferRows)
  if (focusedRow >= endRow) endRow = Math.min(totalRows, focusedRow + bufferRows + 1)
  const startIndex = startRow * itemsPerRow
  const visibleItems = items.slice(startIndex, endRow * itemsPerRow)
  const totalHeight = Math.ceil(items.length / itemsPerRow) * rowHeight

  return (
    <div
      class="category-grid-container"
      ref={rootRef}
      style={{ height: `${totalHeight}px`, position: 'relative' }}
    >
      <div
        class={containerClass}
        style={{
          position: 'absolute',
          top: `${startRow * rowHeight}px`,
          left: 0,
          right: 0,
          ...(cardWidth ? { '--card-width': `${cardWidth}px` } : {})
        }}
      >
        {visibleItems.map((item, index) => {
          const actualIndex = startIndex + index
          return (
            <div key={getItemKey(item, actualIndex)} data-category-index={actualIndex}>
              {renderItem(item, actualIndex, focusedIndex === actualIndex)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
