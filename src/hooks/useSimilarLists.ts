import { useEffect, useRef, useState } from 'preact/hooks'
import { getSimilarItems, ItemDetails, MovieItem } from '../api/kinopub'
import { loadSpiritItems } from '../api/spiritSimilar'

/** Both lists of similar titles. Nothing is requested until `enabled`. */
export function useSimilarLists(itemId: number, item: ItemDetails | null, enabled: boolean) {
  const [similar, setSimilar] = useState<MovieItem[]>([])
  /** The Kinopub list has arrived or failed. */
  const [settled, setSettled] = useState(false)
  const [spirit, setSpirit] = useState<MovieItem[]>([])
  const similarDoneRef = useRef(false)
  const spiritDoneRef = useRef(false)

  useEffect(() => {
    if (!enabled || similarDoneRef.current) return
    let cancelled = false
    getSimilarItems(itemId)
      .then(items => {
        if (cancelled) return
        similarDoneRef.current = true
        setSimilar(items)
        setSettled(true)
      })
      .catch(err => {
        if (import.meta.env.DEV) console.error('getSimilarItems failed:', err)
        if (!cancelled) setSettled(true)
      })
    return () => { cancelled = true }
  }, [enabled, itemId])

  // The extra list waits for the Kinopub one: titles found there need no search.
  const loadedItemId = item?.id
  useEffect(() => {
    if (!enabled || !settled || !item || loadedItemId !== itemId || spiritDoneRef.current) return
    let cancelled = false
    loadSpiritItems(item, similar, setSpirit, () => cancelled)
      .then(() => { if (!cancelled) spiritDoneRef.current = true })
      .catch(err => {
        if (import.meta.env.DEV) console.error('loadSpiritItems failed:', err)
      })
    return () => { cancelled = true }
  }, [enabled, settled, loadedItemId, itemId])

  return { similar, spirit, settled }
}
