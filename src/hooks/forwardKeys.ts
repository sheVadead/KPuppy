import { KeyboardHandlers } from './useKeyboardNavigation'

export interface KeysRef {
  current: KeyboardHandlers
}

/**
 * Lets a message or dialog answer keys through the listener of its screen, so no
 * key is lost or handled twice while one replaces the other. Read at event time.
 */
export function forwardKeys(ref: KeysRef): KeyboardHandlers {
  return {
    get onUp() { return ref.current.onUp },
    get onDown() { return ref.current.onDown },
    get onLeft() { return ref.current.onLeft },
    get onRight() { return ref.current.onRight },
    get onEnter() { return ref.current.onEnter },
    get onBack() { return ref.current.onBack }
  }
}
