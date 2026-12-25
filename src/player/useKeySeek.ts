import { RefObject } from 'preact'
import { useCallback, useEffect, useRef, useState } from 'preact/hooks'

/** Quick single presses add up before the stream is asked to seek. */
const TAP_COMMIT_MS = 300
/** For remotes that send no keyup. Longer than the delay before key repeat. */
const HOLD_COMMIT_MS = 800
/** Holding Right must not run into the end and start the next episode. */
const END_MARGIN_S = 3

/** Step for the n-th repeat of a held key, scaled down for short videos. */
export function seekStep(repeat: number, duration: number): number {
  const step = repeat < 4 ? 10 : repeat < 12 ? 30 : 60
  return Math.min(step, Math.max(10, duration / 60))
}

export interface KeySeek {
  /** Where playback will continue, while the choice is still being made. */
  target: number | null
  /** One keydown; false when the stream cannot be seeked. */
  press: (direction: 1 | -1) => boolean
  release: () => void
  commit: () => void
}

/**
 * Seeking with keys: moves a target first and seeks the stream once, when the
 * key is released or after a short pause.
 */
export function useKeySeek(
  videoRef: RefObject<HTMLVideoElement>,
  sessionKey: string,
  onSeek: (time: number) => void
): KeySeek {
  const [target, setTarget] = useState<number | null>(null)
  const seekRef = useRef({ target: null as number | null, direction: 0, repeat: 0, held: false, timer: 0 })
  const onSeekRef = useRef(onSeek)
  onSeekRef.current = onSeek

  const reset = useCallback(() => {
    const state = seekRef.current
    window.clearTimeout(state.timer)
    state.target = null
    state.held = false
    setTarget(null)
  }, [])

  const commit = useCallback(() => {
    const time = seekRef.current.target
    reset()
    const video = videoRef.current
    if (time === null || !video) return
    video.currentTime = time
    onSeekRef.current(time)
  }, [reset, videoRef])

  const press = useCallback((direction: 1 | -1) => {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration) || !Number.isFinite(video.currentTime)) return false
    const state = seekRef.current
    state.repeat = state.held && state.direction === direction ? state.repeat + 1 : 0
    state.held = true
    state.direction = direction

    const from = state.target ?? video.currentTime
    const end = Math.max(from, video.duration - END_MARGIN_S)
    const next = Math.max(0, Math.min(end, from + direction * seekStep(state.repeat, video.duration)))
    state.target = next
    setTarget(next)
    window.clearTimeout(state.timer)
    state.timer = window.setTimeout(commit, HOLD_COMMIT_MS)
    return true
  }, [commit, videoRef])

  const release = useCallback(() => {
    const state = seekRef.current
    if (!state.held) return
    state.held = false
    if (state.repeat > 0) {
      commit()
      return
    }
    window.clearTimeout(state.timer)
    state.timer = window.setTimeout(commit, TAP_COMMIT_MS)
  }, [commit])

  useEffect(() => reset, [sessionKey, reset])

  return { target, press, release, commit }
}
