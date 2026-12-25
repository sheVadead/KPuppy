import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Audio, ItemDetails as ItemDetailsType, MovieItem, Subtitle } from '../../api/kinopub'
import { KeyboardHandlers, useEventListener, useKeyboardNavigation, useWheelScroll } from '../../hooks'
import { useSimilarLists } from '../../hooks/useSimilarLists'
import { useI18n } from '../../i18n'
import { getLine, stepLine } from '../../utils/flowNavigation'
import { isPointerActive } from '../../utils/pointerActivity'
import { ItemDetails } from '../ItemDetails'
import { LoadingSpinner } from '../LoadingSpinner'
import { SimilarItems } from '../SimilarItems'

/** `text` = nothing to press in view: arrows scroll the page. */
export type MoreZone = 'text' | 'chips' | 'similar' | 'spirit'

export interface MoreFocus {
  zone: MoreZone
  index: number
}

const ZONES: MoreZone[] = ['chips', 'similar', 'spirit']
const DEFAULT_FOCUS: MoreFocus = { zone: 'chips', index: 0 }
/** A longer cast is folded, so that similar titles stay a few presses away. */
const PEOPLE_FOLDED = 12
const PEOPLE_LIMIT = 15
const TEXT_STEP = 260
const VIEW_PAD = 48
const LIST_TOP = 116

type ChipKind = 'director' | 'actor' | 'unfold' | 'genre'

interface Chip {
  kind: ChipKind
  label: string
  genreId?: number
}

interface ItemMoreProps {
  itemId: number
  item: ItemDetailsType | null
  shell: ItemDetailsType
  title: string
  audios: Audio[]
  subtitles: Subtitle[]
  open: boolean
  isActive: boolean
  initialFocus: MoreFocus | null
  onClose: () => void
  onNavigateToMenu: () => void
  onSelectItem: (item: MovieItem, focus: MoreFocus) => void
  onSelectGenre?: (genreId: number, focus: MoreFocus) => void
  onSelectActor?: (name: string, focus: MoreFocus) => void
  onSelectDirector?: (name: string, focus: MoreFocus) => void
}

/** "More": the full plot, every person and genre, tracks and similar titles. */
export function ItemMore({
  itemId,
  item,
  shell,
  title,
  audios,
  subtitles,
  open,
  isActive,
  initialFocus,
  onClose,
  onNavigateToMenu,
  onSelectItem,
  onSelectGenre,
  onSelectActor,
  onSelectDirector
}: ItemMoreProps) {
  const { t } = useI18n()
  const pageRef = useRef<HTMLElement>(null)
  const [focus, setFocus] = useState<MoreFocus>(initialFocus || DEFAULT_FOCUS)
  const [scrollWithFocus, setScrollWithFocus] = useState(true)
  /** Focus to restore on the first opening instead of the usual one. */
  const restoringRef = useRef(initialFocus !== null)
  const justOpenedRef = useRef(false)
  const { similar, spirit, settled } = useSimilarLists(itemId, item, open)

  const [unfolded, setUnfolded] = useState(initialFocus?.zone === 'chips' && initialFocus.index >= PEOPLE_FOLDED)

  // People and genres share one flow of buttons, so similar titles are next below.
  const people: Chip[] = [
    ...shell.directors.map(person => ({ kind: 'director' as const, label: person.name })),
    ...shell.actors.map(person => ({ kind: 'actor' as const, label: person.name }))
  ]
  const folded = !unfolded && people.length > PEOPLE_LIMIT
  const chips: Chip[] = [
    ...(folded ? people.slice(0, PEOPLE_FOLDED) : people),
    ...(folded ? [{ kind: 'unfold' as const, label: `${t.itemMorePeople} ${people.length - PEOPLE_FOLDED}` }] : []),
    ...shell.genres.map(genre => ({ kind: 'genre' as const, label: genre.title, genreId: genre.id }))
  ]
  const chipLabels: Partial<Record<ChipKind, string>> = { director: t.director, actor: t.cast, genre: t.genre }
  const counts: Record<MoreZone, number> = {
    text: 0,
    chips: chips.length,
    similar: similar.length,
    spirit: spirit.length
  }
  const zones = ZONES.filter(zone => counts[zone] > 0)
  // A list may still be on its way; until then the nearest one holds the focus.
  const zone: MoreZone = focus.zone === 'text' || counts[focus.zone] > 0
    ? focus.zone
    : zones[0] || 'text'
  const index = zone === focus.zone ? Math.min(focus.index, Math.max(0, counts[zone] - 1)) : 0

  const itemsOf = (name: MoreZone): HTMLElement[] => Array.prototype.slice.call(
    pageRef.current?.querySelectorAll(`[data-more-zone="${name}"] [data-more-item]`) || []
  )

  const move = (next: MoreZone, nextIndex = 0) => {
    setScrollWithFocus(true)
    setFocus({ zone: next, index: nextIndex })
  }
  const hover = (next: MoreZone, nextIndex: number) => {
    if (!isPointerActive()) return
    setScrollWithFocus(false)
    setFocus({ zone: next, index: nextIndex })
  }

  useLayoutEffect(() => {
    if (!open) return
    if (restoringRef.current) {
      restoringRef.current = false
      return
    }
    justOpenedRef.current = true
    if (pageRef.current) pageRef.current.scrollTop = 0
    move(DEFAULT_FOCUS.zone)
  }, [open])

  useLayoutEffect(() => {
    const page = pageRef.current
    if (!open || !page || !scrollWithFocus || zone === 'text') return
    const element = itemsOf(zone)[index]
    if (!element) return
    const pageTop = page.getBoundingClientRect().top
    const rect = element.getBoundingClientRect()
    const top = rect.top - pageTop + page.scrollTop
    const bottom = top + rect.height
    const aboveLists = zone === 'chips'
    const justOpened = justOpenedRef.current
    justOpenedRef.current = false
    if (justOpened && page.clientHeight > 0 && bottom > page.clientHeight - VIEW_PAD) {
      // The plot alone fills the screen: read it first, then reach the buttons.
      setFocus({ zone: 'text', index: 0 })
      return
    }
    if (aboveLists && bottom <= page.clientHeight - VIEW_PAD) {
      page.scrollTop = 0
      return
    }
    if (!aboveLists) {
      // Cards: the focused line always stands in one place, under its heading.
      page.scrollTop = top - LIST_TOP
      return
    }
    if (top - VIEW_PAD < page.scrollTop) page.scrollTop = top - VIEW_PAD
    else if (bottom + VIEW_PAD > page.scrollTop + page.clientHeight) {
      page.scrollTop = bottom + VIEW_PAD - page.clientHeight
    }
  }, [open, zone, index, scrollWithFocus, similar, spirit, item])

  useWheelScroll({ containerRef: pageRef, enabled: open && isActive })
  useEventListener('wheel', event => {
    // Lists that arrive later must not pull the page back to the focus.
    setScrollWithFocus(false)
    if (event.deltaY > -24 || (pageRef.current?.scrollTop || 0) > 0) return
    event.preventDefault()
    onClose()
  }, open && isActive)

  const activate = (name: MoreZone, position: number) => {
    const from = { zone: name, index: position }
    if (name === 'chips') {
      const chip = chips[position]
      if (!chip) return
      if (chip.kind === 'director') onSelectDirector?.(chip.label, from)
      else if (chip.kind === 'actor') onSelectActor?.(chip.label, from)
      else if (chip.kind === 'genre') onSelectGenre?.(chip.genreId || 0, from)
      else {
        // The first unfolded person takes the place of this button.
        setUnfolded(true)
        move('chips', position)
      }
    } else {
      const selected = (name === 'similar' ? similar : spirit)[position]
      if (selected) onSelectItem(selected, from)
    }
  }

  const goDown = () => {
    const page = pageRef.current
    if (zone === 'text') {
      const first = zones[0]
      const element = first && itemsOf(first)[0]
      if (page && element) {
        const bottom = element.getBoundingClientRect().bottom - page.getBoundingClientRect().top
        if (bottom <= page.clientHeight) {
          move(first)
          return
        }
      }
      if (page) page.scrollTop += TEXT_STEP
      return
    }
    const items = itemsOf(zone)
    const below = stepLine(items, index, 'down')
    if (below !== null) {
      move(zone, below)
      return
    }
    const next = zones[zones.indexOf(zone) + 1]
    if (!next) return
    const column = zone === 'similar' ? index - getLine(items, index).start : 0
    move(next, Math.min(column, counts[next] - 1))
  }

  const goUp = () => {
    const page = pageRef.current
    const scrolled = (page?.scrollTop || 0) > 0
    const items = itemsOf(zone)
    const above = zone === 'text' ? null : stepLine(items, index, 'up')
    if (above !== null) {
      move(zone, above)
      return
    }
    const previous = zones[zones.indexOf(zone) - 1]
    if (zone !== 'text' && previous) {
      const previousItems = itemsOf(previous)
      const line = getLine(previousItems, counts[previous] - 1)
      const column = zone === 'spirit' ? index : 0
      move(previous, Math.min(line.start + column, line.end))
    } else if (page && scrolled) {
      setFocus({ zone: 'text', index: 0 })
      page.scrollTop -= TEXT_STEP
    } else {
      onClose()
    }
  }

  const handlers: KeyboardHandlers = {
    onBack: onClose,
    onUp: goUp,
    onDown: goDown,
    onLeft: () => {
      if (zone === 'text' || index <= getLine(itemsOf(zone), index).start) onNavigateToMenu()
      else move(zone, index - 1)
    },
    onRight: () => {
      if (zone !== 'text') move(zone, Math.min(counts[zone] - 1, index + 1))
    },
    onEnter: () => activate(zone, index)
  }
  useKeyboardNavigation(handlers, open && isActive)

  return (
    <section ref={pageRef} class="item-details-page" aria-hidden={!open}>
      <div class="item-details-body">
        <div class={`item-details-copy ${open && zone === 'text' ? 'focused' : ''}`}>
          <h2 class="ui-title item-details-title">{title}</h2>
          {shell.plot && <p class="item-plot-full">{shell.plot}</p>}
        </div>
        {open && (
          <ItemDetails
            className="item-details-facts"
            countries={shell.countries.map(country => country.title).join(', ')}
            audios={audios}
            maxAudios={audios.length}
            subtitles={subtitles}
          />
        )}
      </div>

      {open && (
        <>
          {chips.length > 0 && (
            <div class="item-chips" data-more-zone="chips">
              {chips.map((chip, position) => (
                <span
                  key={`${chip.kind}-${position}`}
                  class={`item-chip-cell ${chips[position + 1]?.kind !== chip.kind ? 'last-of-kind' : ''}`}
                >
                  {chipLabels[chip.kind] && chips[position - 1]?.kind !== chip.kind && (
                    <span class="item-chips-label">{chipLabels[chip.kind]}</span>
                  )}
                  <button
                    type="button"
                    data-more-item
                    class={`ui-pill item-chip ${zone === 'chips' && index === position ? 'focused' : ''}`}
                    onMouseEnter={() => hover('chips', position)}
                    onClick={() => activate('chips', position)}
                  >
                    {chip.label}
                  </button>
                </span>
              ))}
            </div>
          )}
          {!settled && <LoadingSpinner size="md" className="item-similar-loading" />}
          <SimilarItems
            title={t.similar}
            area="similar"
            items={similar}
            focusedIndex={zone === 'similar' ? index : null}
            onHoverItem={position => hover('similar', position)}
            onSelectItem={position => activate('similar', position)}
          />
          <SimilarItems
            title={t.similarSpirit}
            area="spirit"
            items={spirit}
            focusedIndex={zone === 'spirit' ? index : null}
            onHoverItem={position => hover('spirit', position)}
            onSelectItem={position => activate('spirit', position)}
          />
        </>
      )}

      <button type="button" class="item-details-back" onClick={onClose}>
        <span class="item-details-back-icon" aria-hidden="true" />
        <span>{t.backToSummary}</span>
      </button>
    </section>
  )
}
