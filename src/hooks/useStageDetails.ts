import { useEffect, useRef, useState } from 'preact/hooks'
import { RefObject } from 'preact'
import { getItem, ItemDetails, MovieItem } from '../api/kinopub'

export const STAGE_SETTLE_MS = 300

interface StageDetailsState {
  id: number
  details: ItemDetails | null
  /** The details request has finished, successfully or not. */
  done: boolean
}

/** An open title covers the screen (.screen-base in app.tsx). */
function isHidden(element: Element | null): boolean {
  return Boolean(element && element.closest('.is-hidden'))
}

/**
 * Loads the facts a list item does not carry, once focus has rested on the title.
 * Returns null until then. Any key press restarts the wait, so nothing is
 * requested while a key is held, even at the end of a shelf.
 */
export function useStageDetails(
  item: MovieItem | null,
  isActive: boolean,
  rootRef: RefObject<HTMLElement>
): StageDetailsState | null {
  const [state, setState] = useState<StageDetailsState | null>(null)
  const loadedIdRef = useRef<number | null>(null)
  const id = item ? item.id : null

  useEffect(() => {
    if (id === null || loadedIdRef.current === id) return
    let cancelled = false
    let timer = 0

    const load = () => {
      document.removeEventListener('keydown', restart, true)
      // Behind an open title the network belongs to that title; returning re-runs this.
      if (isHidden(rootRef.current)) return
      setState(prev => (prev && prev.id === id ? prev : { id, details: null, done: false }))
      getItem(id).catch(() => null).then(details => {
        if (cancelled) return
        if (details) loadedIdRef.current = id
        setState({ id, details, done: true })
      })
    }
    const restart = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(load, STAGE_SETTLE_MS)
    }

    restart()
    document.addEventListener('keydown', restart, true)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      document.removeEventListener('keydown', restart, true)
    }
  }, [id, isActive, rootRef])

  return state && state.id === id ? state : null
}
