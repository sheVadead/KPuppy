import { Ref } from 'preact'

/** Room between the card and the edge of the plate; same as .movie-card.focused::before. */
const SIDE = 10
const TOP = 10
const BOTTOM = 8

/** Whoever placed the plate; two grids can share one scroller. */
const owners = new WeakMap<HTMLElement, object>()

/**
 * The light under the focused card. It is not part of the card, because a card arrives
 * with the gliding content: the plate would be thrown to the next card and travel back.
 * Has to stand before the content it lights,
 * in a positioned element with a constant class. While it is off, the card draws its own.
 */
export function FocusPlate({ plateRef }: { plateRef?: Ref<HTMLDivElement> }) {
  return <div class="focus-plate" ref={plateRef} aria-hidden="true" />
}

export function placePlate(plate: HTMLElement, card: HTMLElement, left: number, top: number, owner: object): void {
  const width = `${card.offsetWidth + 2 * SIDE}px`
  const height = `${card.offsetHeight + TOP + BOTTOM}px`
  const transform = `translate(${left - SIDE}px, ${top - TOP}px)`
  if (plate.style.width !== width) plate.style.width = width
  if (plate.style.height !== height) plate.style.height = height
  if (plate.style.transform !== transform) plate.style.transform = transform
  if (!owners.has(plate)) plate.parentElement?.classList.add('plate-on')
  owners.set(plate, owner)
}

export function hidePlate(plate: HTMLElement, owner: object): void {
  if (owners.get(plate) !== owner) return
  owners.delete(plate)
  plate.parentElement?.classList.remove('plate-on')
}
