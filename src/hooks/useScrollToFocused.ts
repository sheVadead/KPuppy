import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { RefObject } from 'preact'
import { easeOut, GLIDE_MS, HELD_GLIDE_MS, MAX_GLIDE_VIEWPORTS, setRestingPosition } from '../utils/glide'

interface UseScrollToFocusedOptions {
  containerRef: RefObject<HTMLElement>
  focusedIndex: number | null
  itemSelector: string
  direction?: 'vertical' | 'horizontal'
  center?: boolean
  /**
   * Keep the focused item at this fixed offset (px) from the start edge of the
   * container instead of centering it ("fixed focus slot", as on Netflix /
   * Android TV rows). Takes precedence over `center`.
   */
  anchorOffset?: number
  itemCount?: number
  /** When false, skip auto-scroll (e.g. Magic Remote hover must not edge-cascade). */
  enabled?: boolean
  /**
   * Glide to the focused item with a short requestAnimationFrame ease-out
   * instead of jumping. The first positioning after mount, long jumps and
   * unmeasurable containers still snap.
   */
  smooth?: boolean
  /**
   * Resolve the focused element when the container does not hold one child
   * per index (windowed rows). Read through a ref; not a dependency.
   */
  getItem?: (container: HTMLElement, focusedIndex: number) => HTMLElement | null
}

const FRAME_MS = 1000 / 60

export function useScrollToFocused({
  containerRef,
  focusedIndex,
  itemSelector,
  direction = 'vertical',
  center = true,
  itemCount,
  enabled = true,
  smooth = false,
  getItem,
  anchorOffset
}: UseScrollToFocusedOptions): void {
  const getItemRef = useRef(getItem)
  getItemRef.current = getItem
  const frameRef = useRef(0)
  const positionedOnceRef = useRef(false)
  /** Direction of the glide in progress; 0 when at rest. */
  const glidingRef = useRef(0)

  // A wheel gesture owns the scroll position from that moment (useWheelScroll).
  useEffect(() => {
    const container = containerRef.current
    if (!container || !smooth) return
    const cancel = () => {
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current)
      frameRef.current = 0
      glidingRef.current = 0
      setRestingPosition(container, null)
    }
    container.addEventListener('wheel', cancel)
    return () => {
      container.removeEventListener('wheel', cancel)
      cancel()
    }
  }, [containerRef, smooth])

  // A layout effect: the glide starts in the frame that shows the new focus.
  useLayoutEffect(() => {
    const container = containerRef.current
    const wasGliding = glidingRef.current
    glidingRef.current = 0
    if (container) setRestingPosition(container, null)
    if (frameRef.current) {
      window.cancelAnimationFrame(frameRef.current)
      frameRef.current = 0
    }
    if (!enabled) return
    if (!container || focusedIndex === null) return

    const focusedItem = getItemRef.current
      ? getItemRef.current(container, focusedIndex)
      : container.querySelectorAll(itemSelector)[focusedIndex] as HTMLElement
    if (!focusedItem) return

    const containerRect = container.getBoundingClientRect()
    const itemRect = focusedItem.getBoundingClientRect()

    const horizontal = direction === 'horizontal'
    const read = () => (horizontal ? container.scrollLeft : container.scrollTop)
    const write = (value: number) => {
      if (horizontal) container.scrollLeft = value
      else container.scrollTop = value
    }
    const scrollTo = (rawTarget: number) => {
      const firstPositioning = !positionedOnceRef.current
      positionedOnceRef.current = true
      const viewport = horizontal ? container.clientWidth : container.clientHeight
      const max = (horizontal ? container.scrollWidth : container.scrollHeight) - viewport
      const start = read()
      // Clamp so the animation ends exactly where the browser would stop.
      const target = max > 0 ? Math.max(0, Math.min(max, rawTarget)) : rawTarget
      const distance = Math.abs(target - start)
      if (!smooth || firstPositioning || !(viewport > 0) || distance < 1 || distance > viewport * MAX_GLIDE_VIEWPORTS) {
        write(rawTarget)
        return
      }
      const heading = target > start ? 1 : -1
      const held = wasGliding === heading
      const duration = held ? HELD_GLIDE_MS : GLIDE_MS
      const moveTo = (elapsed: number) => {
        const progress = Math.min(1, Math.max(0, elapsed) / duration)
        if (progress >= 1) {
          frameRef.current = 0
          glidingRef.current = 0
          setRestingPosition(container, null)
          write(target)
          return
        }
        write(start + (target - start) * (held ? progress : easeOut(progress)))
        frameRef.current = window.requestAnimationFrame(step)
      }
      // Frame timestamps only: another clock may run with an offset to them.
      let startTime = -1
      const step = (timestamp: number) => {
        if (startTime < 0) startTime = timestamp - 2 * FRAME_MS
        moveTo(timestamp - startTime)
      }
      glidingRef.current = heading
      setRestingPosition(container, target)
      moveTo(FRAME_MS)
    }

    if (direction === 'vertical') {
      const itemTop = itemRect.top - containerRect.top + container.scrollTop
      const itemBottom = itemTop + itemRect.height

      if (anchorOffset !== undefined) {
        scrollTo(Math.max(0, itemTop - anchorOffset))
      } else if (center) {
        scrollTo(Math.max(0, itemTop - (container.clientHeight - itemRect.height) / 2))
      } else if (itemTop < container.scrollTop) {
        scrollTo(itemTop)
      } else if (itemBottom > container.scrollTop + container.clientHeight) {
        scrollTo(itemBottom - container.clientHeight)
      }
    } else {
      const itemLeft = itemRect.left - containerRect.left + container.scrollLeft
      const itemRight = itemLeft + itemRect.width

      if (anchorOffset !== undefined) {
        scrollTo(Math.max(0, itemLeft - anchorOffset))
      } else if (center) {
        scrollTo(Math.max(0, itemLeft - (container.clientWidth - itemRect.width) / 2))
      } else if (itemLeft < container.scrollLeft) {
        scrollTo(itemLeft)
      } else if (itemRight > container.scrollLeft + container.clientWidth) {
        scrollTo(itemRight - container.clientWidth)
      }
    }
  }, [containerRef, focusedIndex, itemSelector, direction, center, itemCount, enabled, smooth, anchorOffset])
}
