import { useCallback, useEffect, useState } from 'preact/hooks'
import { getItem, getMediaLinks, ItemDetails } from '../api/kinopub'
import { keepQuality, mergeFirstEpisodeLinks, mergeVideoLinks, pickQuality } from '../utils/itemMedia'
import { findVideoByNumber, pickDefaultVideo } from '../utils/videoVersions'

const LOAD_TIMEOUT_MS = 25000

interface ItemDetailsState {
  item: ItemDetails | null
  loading: boolean
  error: string | null
  /** Quality passed to the player. */
  quality: string | null
  videoNumber: number
}

const INITIAL: ItemDetailsState = { item: null, loading: true, error: null, quality: null, videoNumber: 1 }

/** One title: its data, the chosen version and the chosen quality. */
export function useItemDetails(itemId: number, errorMessage: string) {
  const [state, setState] = useState<ItemDetailsState>(INITIAL)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState(INITIAL)
    // If getItem hangs without rejecting, unblock the spinner with an error.
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setState(prev => ({ ...prev, loading: false, error: errorMessage }))
    }, LOAD_TIMEOUT_MS)

    getItem(itemId).then(data => {
      if (cancelled) return
      const video = pickDefaultVideo(data.videos)
      const episode = data.seasons?.[0]?.episodes?.[0]
      const media = video || episode
      // The item payload is enough to render the page. Do not keep it behind
      // a spinner while the supplemental media request is slow.
      setState({
        item: data,
        loading: false,
        error: null,
        quality: pickQuality(media?.files),
        videoNumber: video?.number || 1
      })

      // media-links returns the full subtitle/file set (item payload can be incomplete)
      if (!media?.id) return
      getMediaLinks(media.id).then(links => {
        if (cancelled) return
        setState(prev => {
          if (!prev.item) return prev
          const item = video
            ? mergeVideoLinks(prev.item, video.number, links)
            : mergeFirstEpisodeLinks(prev.item, links)
          const files = video
            ? findVideoByNumber(item.videos, video.number)?.files
            : item.seasons?.[0]?.episodes?.[0]?.files
          return { ...prev, item, quality: prev.quality || pickQuality(files) }
        })
      }).catch(err => {
        if (import.meta.env.DEV) console.error('getMediaLinks failed:', err)
      })
    }).catch(err => {
      if (cancelled) return
      setState(prev => ({ ...prev, loading: false, error: err instanceof Error && err.message ? err.message : errorMessage }))
    }).then(() => window.clearTimeout(safetyTimer))

    return () => {
      cancelled = true
      window.clearTimeout(safetyTimer)
    }
  }, [itemId, errorMessage, reloadKey])

  const reload = useCallback(() => setReloadKey(key => key + 1), [])
  const setQuality = useCallback((quality: string) => setState(prev => ({ ...prev, quality })), [])
  const updateItem = useCallback((update: (item: ItemDetails) => ItemDetails) => {
    setState(prev => prev.item ? { ...prev, item: update(prev.item) } : prev)
  }, [])

  const { item } = state
  const selectVersion = useCallback((videoNumber: number) => {
    const video = item?.videos?.find(entry => entry.number === videoNumber)
    if (!video) return
    setState(prev => ({ ...prev, videoNumber, quality: keepQuality(video.files, prev.quality) }))
    if (!video.id || video.files.length > 0) return
    getMediaLinks(video.id).then(links => {
      setState(prev => {
        if (prev.item?.id !== itemId) return prev
        const updated = mergeVideoLinks(prev.item, videoNumber, links)
        if (prev.videoNumber !== videoNumber) return { ...prev, item: updated }
        const files = findVideoByNumber(updated.videos, videoNumber)?.files
        return { ...prev, item: updated, quality: keepQuality(files, prev.quality) }
      })
    }).catch(err => {
      if (import.meta.env.DEV) console.error('getMediaLinks failed:', err)
    })
  }, [item, itemId])

  return { ...state, reload, setQuality, selectVersion, updateItem }
}
