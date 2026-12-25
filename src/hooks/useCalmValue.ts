import { useEffect, useRef, useState } from 'preact/hooks'

/** Changes closer together than this come from a held key. */
const FAST_MS = 200
const SETTLE_MS = 160

/**
 * Follows `value` at once for single key presses, but waits for the end of a
 * fast run. Text nobody can read while a key is held would otherwise be laid
 * out on every step, which costs weak TVs their scrolling frames.
 */
export function useCalmValue<T>(value: T): T {
  const [settled, setSettled] = useState(value)
  const changedAt = useRef(0)
  const last = useRef(value)
  const shown = useRef(value)

  if (last.current !== value) {
    const now = Date.now()
    if (now - changedAt.current > FAST_MS) shown.current = value
    changedAt.current = now
    last.current = value
  }

  useEffect(() => {
    if (shown.current === value) return
    const timer = window.setTimeout(() => {
      shown.current = value
      setSettled(value)
    }, SETTLE_MS)
    return () => window.clearTimeout(timer)
  }, [value, settled])

  return shown.current
}
