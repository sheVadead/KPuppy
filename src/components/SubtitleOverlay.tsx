import { RefObject } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { SubtitleCue, subtitleTextAt } from '../utils/subtitles'

const POLL_INTERVAL_MS = 100

interface SubtitleOverlayProps {
  videoRef: RefObject<HTMLVideoElement>
  cues: SubtitleCue[]
  raised: boolean
}

/**
 * Draws subtitles in the page instead of through <track>: some webOS TVs load
 * the track but never paint its cues over the hardware video layer.
 * Polls here so that only this component re-renders, once per text change.
 */
export function SubtitleOverlay({ videoRef, cues, raised }: SubtitleOverlayProps) {
  const [text, setText] = useState('')

  useEffect(() => {
    const update = () => setText(subtitleTextAt(cues, videoRef.current?.currentTime ?? 0))
    update()
    const id = window.setInterval(update, POLL_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [cues, videoRef])

  if (!text) return null
  return (
    <div class={`player-subtitles ${raised ? 'raised' : ''}`}>
      <span class="player-subtitles-text">{text}</span>
    </div>
  )
}
