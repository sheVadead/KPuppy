import { useCallback } from 'preact/hooks'
import { useEventListener } from './useEventListener'

export const KEY_CODES = {
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  ENTER: 13,
  BACK: 461,
  BACKSPACE: 8,
  SEARCH: 83,
  RED: 403,
  GREEN: 404,
  YELLOW: 405,
  BLUE: 406,
  /** LG Magic Remote / media keys */
  PAUSE: 19,
  PLAY: 415,
  STOP: 413,
  PLAY_PAUSE: 463,
  REWIND: 412,
  FAST_FORWARD: 417,
} as const

export interface KeyboardHandlers {
  onUp?: () => void
  onDown?: () => void
  onLeft?: () => void
  onRight?: () => void
  onEnter?: () => void
  onBack?: () => void
  onRed?: () => void
  onGreen?: () => void
  onYellow?: () => void
  onBlue?: () => void
}

const ARROW_KEYS = new Set<number>([KEY_CODES.LEFT, KEY_CODES.UP, KEY_CODES.RIGHT, KEY_CODES.DOWN])

function isTextEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return true
  return target.isContentEditable
}

export function useKeyboardNavigation(
  handlers: KeyboardHandlers,
  enabled: boolean = true
): void {
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    const { onUp, onDown, onLeft, onRight, onEnter, onBack, onRed, onGreen, onYellow, onBlue } = handlers

    // While typing in a real text field / system IME, leave Backspace and Enter
    // to the input. Arrow keys and remote Back still navigate the app.
    if (isTextEditingTarget(event.target)) {
      if (event.keyCode === KEY_CODES.BACKSPACE || event.keyCode === KEY_CODES.ENTER) {
        return
      }
    }

    // Holding a key repeats movement only. A held OK would mark, delete or open
    // one title after another; a held Back would leave the app.
    if (event.repeat && !ARROW_KEYS.has(event.keyCode)) {
      event.preventDefault()
      return
    }

    switch (event.keyCode) {
      case KEY_CODES.UP:
        if (onUp) {
          onUp()
          event.preventDefault()
        }
        break

      case KEY_CODES.DOWN:
        if (onDown) {
          onDown()
          event.preventDefault()
        }
        break

      case KEY_CODES.LEFT:
        if (onLeft) {
          onLeft()
          event.preventDefault()
        }
        break

      case KEY_CODES.RIGHT:
        if (onRight) {
          onRight()
          event.preventDefault()
        }
        break

      case KEY_CODES.ENTER:
        if (onEnter) {
          onEnter()
          event.preventDefault()
        }
        break

      case KEY_CODES.BACK:
      case KEY_CODES.BACKSPACE:
        if (onBack) {
          onBack()
          event.preventDefault()
        }
        break

      case KEY_CODES.RED:
        if (onRed) {
          onRed()
          event.preventDefault()
        }
        break

      case KEY_CODES.GREEN:
        if (onGreen) {
          onGreen()
          event.preventDefault()
        }
        break

      case KEY_CODES.YELLOW:
        if (onYellow) {
          onYellow()
          event.preventDefault()
        }
        break

      case KEY_CODES.BLUE:
        if (onBlue) {
          onBlue()
          event.preventDefault()
        }
        break
    }
  }, [handlers])

  useEventListener('keydown', handleKeyDown, enabled)
}
