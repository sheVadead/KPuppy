/** Length of one glide after a single key press. */
export const GLIDE_MS = 140
/**
 * A held key starts the next glide before the last one ends. Such glides run at a
 * constant speed; easing each of them would make the content pulse.
 */
export const HELD_GLIDE_MS = 130

/** Longer jumps (in viewports) snap. */
export const MAX_GLIDE_VIEWPORTS = 1.5

export function easeOut(progress: number): number {
  return 1 - (1 - progress) * (1 - progress)
}

/** Scroll position each container is on its way to, while it scrolls frame by frame. */
const restingPositions = new WeakMap<HTMLElement, number>()

export function setRestingPosition(container: HTMLElement, position: number | null): void {
  if (position === null) restingPositions.delete(container)
  else restingPositions.set(container, position)
}

export function isScrolling(container: HTMLElement): boolean {
  return restingPositions.has(container)
}

/** Where the container will be once its glide is over. */
export function restingPosition(container: HTMLElement, horizontal: boolean): number {
  const target = restingPositions.get(container)
  if (target !== undefined) return target
  return horizontal ? container.scrollLeft : container.scrollTop
}

/**
 * Position inside a positioned ancestor. Unlike getBoundingClientRect it ignores
 * scrolling and transforms, so it is also right in the middle of a glide.
 */
export function offsetWithin(element: HTMLElement, ancestor: HTMLElement): { left: number; top: number } {
  let left = 0
  let top = 0
  let node: HTMLElement | null = element
  while (node && node !== ancestor) {
    left += node.offsetLeft
    top += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return { left, top }
}

interface ContentGlide {
  animations: Animation[]
  /** Distance from the resting place at the start, px. */
  from: number
  linear: boolean
  duration: number
  onWheel: () => void
}

const contentGlides = new WeakMap<HTMLElement, ContentGlide>()

export function isContentGliding(container: HTMLElement): boolean {
  return contentGlides.has(container)
}

/** Ends the glide; returns how far the content still was from its resting place. */
function stopContentGlide(container: HTMLElement): number {
  const glide = contentGlides.get(container)
  if (!glide) return 0
  contentGlides.delete(container)
  container.removeEventListener('wheel', glide.onWheel, true)
  const time = glide.animations.length > 0 ? glide.animations[0].currentTime : null
  const progress = Math.min(1, Math.max(0, Number(time) || 0) / glide.duration)
  glide.animations.forEach(animation => {
    animation.onfinish = null
    animation.cancel()
  })
  return glide.from * (1 - (glide.linear ? progress : easeOut(progress)))
}

/**
 * Moves a vertical scroller at once and lets its content catch up as a compositor
 * animation, so a busy main thread cannot stop the movement. The focus plate is left
 * out: it stands in its final place from the first frame.
 */
export function glideContent(container: HTMLElement, position: number, snap = false): void {
  const rest = stopContentGlide(container)
  const viewport = container.clientHeight
  const max = container.scrollHeight - viewport
  const start = container.scrollTop
  // Clamp so the glide ends exactly where the browser would stop.
  const target = Math.max(0, max > 0 ? Math.min(max, position) : position)
  if (target !== start) container.scrollTop = target

  const from = target - start + rest
  if (snap || !(viewport > 0) || Math.abs(from) < 1 || Math.abs(from) > viewport * MAX_GLIDE_VIEWPORTS) return
  const moving = Array.from(container.children)
    .filter(child => !child.classList.contains('focus-plate') && typeof child.animate === 'function')
  if (moving.length === 0) return

  const linear = rest !== 0 && rest > 0 === from > 0
  const duration = linear ? HELD_GLIDE_MS : GLIDE_MS
  const animations = moving.map(child => child.animate(
    [{ transform: `translateY(${from}px)` }, { transform: 'translateY(0px)' }],
    // The curve is exactly easeOut().
    { duration, easing: linear ? 'linear' : 'cubic-bezier(0.3333, 0.6667, 0.6667, 1)' }
  ))
  // Before useWheelScroll reads the position: the wheel goes on from what is visible.
  const onWheel = () => {
    const left = stopContentGlide(container)
    container.scrollTop -= left
  }
  container.addEventListener('wheel', onWheel, true)
  animations[0].onfinish = () => { stopContentGlide(container) }
  contentGlides.set(container, { animations, from, linear, duration, onWheel })
}
