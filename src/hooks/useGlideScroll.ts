import { useCallback, useEffect, useRef } from 'preact/hooks'

const GLIDE_MS = 140
const FRAME_MS = 16

/**
 * Moves a vertical scroller to a position with a short ease-out. Same rules as
 * `useScrollToFocused({ smooth: true })`: long jumps and unmeasurable
 * containers snap, and a wheel gesture takes the position over.
 */
export function useGlideScroll(): (container: HTMLElement, position: number, snap?: boolean) => void {
  const stopRef = useRef<(() => void) | null>(null)

  useEffect(() => () => stopRef.current?.(), [])

  return useCallback((container: HTMLElement, position: number, snap = false) => {
    stopRef.current?.()
    const viewport = container.clientHeight
    const max = container.scrollHeight - viewport
    const start = container.scrollTop
    // Clamp so the glide ends exactly where the browser would stop.
    const target = Math.max(0, max > 0 ? Math.min(max, position) : position)
    const distance = Math.abs(target - start)
    if (snap || !(viewport > 0) || distance < 1 || distance > viewport * 1.5) {
      container.scrollTop = target
      return
    }

    let frame = 0
    const stop = () => {
      window.cancelAnimationFrame(frame)
      container.removeEventListener('wheel', stop)
      stopRef.current = null
    }
    // Frame timestamps only: another clock may run with an offset to them.
    let startTime = -1
    const step = (timestamp: number) => {
      if (startTime < 0) startTime = timestamp - FRAME_MS
      const progress = Math.min(1, Math.max(0, timestamp - startTime) / GLIDE_MS)
      if (progress >= 1) {
        stop()
        container.scrollTop = target
        return
      }
      container.scrollTop = start + (target - start) * (1 - (1 - progress) * (1 - progress))
      frame = window.requestAnimationFrame(step)
    }
    stopRef.current = stop
    container.addEventListener('wheel', stop)
    frame = window.requestAnimationFrame(step)
  }, [])
}
