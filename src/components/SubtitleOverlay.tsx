import { RefObject } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { SubtitleCue, subtitleTextAt } from '../utils/subtitles'

const POLL_INTERVAL_MS = 100

interface SubtitleOverlayProps {
  videoRef: RefObject<HTMLVideoElement>
  main: SubtitleCue[] | null
  additional: SubtitleCue[] | null
  /** Main subtitles are on, even if their file is still loading or silent now. */
  mainOn: boolean
  /** Above the player controls. */
  raised: boolean
  /** An options panel covers the right side of the screen. */
  besidePanel?: boolean
}

/**
 * Draws subtitles in the page instead of through <track>: some webOS TVs load
 * the track but never paint its cues over the hardware video layer.
 * Polls here so that only this component re-renders, once per text change.
 *
 * The stack hangs from its bottom edge with the main line last, so nothing
 * that happens to the additional line can move the main one.
 */
export function SubtitleOverlay({ videoRef, main, additional, mainOn, raised, besidePanel }: SubtitleOverlayProps) {
  const [texts, setTexts] = useState({ main: '', additional: '' })

  useEffect(() => {
    const update = () => {
      const time = videoRef.current?.currentTime ?? 0
      const next = {
        main: main ? subtitleTextAt(main, time) : '',
        additional: additional ? subtitleTextAt(additional, time) : ''
      }
      setTexts(prev => (prev.main === next.main && prev.additional === next.additional ? prev : next))
    }
    update()
    const id = window.setInterval(update, POLL_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [main, additional, videoRef])

  const mainText = mainOn ? texts.main : texts.additional
  const additionalText = mainOn ? texts.additional : ''
  if (!mainText && !additionalText) return null
  return (
    <div class={`player-subtitles ${raised ? 'raised' : ''} ${besidePanel ? 'beside-panel' : ''}`}>
      {additionalText && (
        <div class="player-subtitles-additional">
          <span class="player-subtitles-text">{additionalText}</span>
        </div>
      )}
      <div class={`player-subtitles-main ${mainOn ? 'reserved' : ''}`}>
        {mainText && <span class="player-subtitles-text">{mainText}</span>}
      </div>
    </div>
  )
}
