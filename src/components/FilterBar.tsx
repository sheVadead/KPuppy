import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { KeyboardHandlers } from '../hooks'
import { isPointerActive } from '../utils/pointerActivity'
import '../styles/category.css'

export interface FilterDef {
  id: string
  /** What the filter is; replaced by `value` while it narrows the list. */
  label: string
  value?: string
  active?: boolean
  /** Without options the pill is a plain button. */
  options?: string[]
  selected?: number
  /** Long lists open as a table, so Left/Right cross them quickly. */
  columns?: number
  onSelect: (index: number) => void
}

interface FilterBarEdges {
  onLeft?: () => void
  onRight?: () => void
  onUp?: () => void
  onDown?: () => void
  onBack?: () => void
}

export interface FilterBarState {
  focusedIndex: number
  /** Focused option of the open dropdown; null while it is closed. */
  optionIndex: number | null
  focusFilter: (index: number) => void
  setOptionIndex: (index: number | null) => void
  open: (index: number) => void
  choose: (option: number) => void
  getHandlers: (edges: FilterBarEdges) => KeyboardHandlers
}

/** Focus and dropdown state of a filter row; the screen decides what lies around it. */
export function useFilterBar(filters: FilterDef[]): FilterBarState {
  // By id, not index: pills come and go ("reset", types loaded later).
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [optionIndex, setOptionIndex] = useState<number | null>(null)
  const focusedIndex = Math.max(0, filters.findIndex(filter => filter.id === focusedId))
  const current = filters[focusedIndex]

  const focusFilter = useCallback((index: number) => {
    const filter = filters[index]
    if (filter) setFocusedId(filter.id)
  }, [filters])

  const open = useCallback((index: number) => {
    const filter = filters[index]
    if (!filter) return
    setFocusedId(filter.id)
    if (filter.options) setOptionIndex(Math.max(0, filter.selected || 0))
    else filter.onSelect(0)
  }, [filters])

  const choose = (option: number) => {
    setOptionIndex(null)
    current?.onSelect(option)
  }

  const getHandlers = (edges: FilterBarEdges): KeyboardHandlers => {
    if (optionIndex !== null && current?.options) {
      const last = current.options.length - 1
      const columns = current.columns || 1
      const column = optionIndex % columns
      return {
        onUp: () => setOptionIndex(optionIndex >= columns ? optionIndex - columns : optionIndex),
        onDown: () => {
          const sameRow = Math.floor(optionIndex / columns) === Math.floor(last / columns)
          setOptionIndex(sameRow ? optionIndex : Math.min(last, optionIndex + columns))
        },
        onLeft: () => setOptionIndex(column > 0 ? optionIndex - 1 : optionIndex),
        onRight: () => setOptionIndex(column < columns - 1 && optionIndex < last ? optionIndex + 1 : optionIndex),
        onEnter: () => choose(optionIndex),
        onBack: () => setOptionIndex(null)
      }
    }
    return {
      onLeft: () => (focusedIndex > 0 ? focusFilter(focusedIndex - 1) : edges.onLeft?.()),
      onRight: () => (focusedIndex < filters.length - 1 ? focusFilter(focusedIndex + 1) : edges.onRight?.()),
      onUp: () => edges.onUp?.(),
      onDown: () => edges.onDown?.(),
      onEnter: () => open(focusedIndex),
      onBack: edges.onBack
    }
  }

  return { focusedIndex, optionIndex, focusFilter, setOptionIndex, open, choose, getHandlers }
}

function FilterDropdown({ filter, bar, anchor }: {
  filter: FilterDef
  bar: FilterBarState
  anchor: HTMLElement | null
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const { optionIndex } = bar
  const columns = filter.columns || 1

  // Under its pill, but never past the right edge of the row.
  useLayoutEffect(() => {
    const panel = panelRef.current
    const row = panel?.offsetParent as HTMLElement | null
    if (!panel || !row || !anchor) return
    const left = Math.min(anchor.offsetLeft, row.clientWidth - panel.offsetWidth)
    panel.style.left = `${Math.max(0, left)}px`
    // The row can wrap, so measure the pill and not the row.
    panel.style.top = `${anchor.offsetTop + anchor.offsetHeight + 10}px`
  }, [anchor, filter.id, filter.options?.length])

  useEffect(() => {
    const panel = panelRef.current
    const option = panel?.querySelector('.ui-option.focused') as HTMLElement | null
    if (!panel || !option) return
    const pad = 10
    if (option.offsetTop - pad < panel.scrollTop) {
      panel.scrollTop = option.offsetTop - pad
    } else if (option.offsetTop + option.offsetHeight + pad > panel.scrollTop + panel.clientHeight) {
      panel.scrollTop = option.offsetTop + option.offsetHeight + pad - panel.clientHeight
    }
  }, [optionIndex, filter.options?.length])

  return (
    <>
      <div class="filter-bar-shade" onClick={() => bar.setOptionIndex(null)} />
      <div ref={panelRef} class={`ui-panel filter-bar-panel columns-${columns}`} role="listbox">
        {filter.options?.map((label, index) => (
          <button
            key={index}
            type="button"
            class={`ui-option ${index === (filter.selected || 0) ? 'checked' : ''} ${index === optionIndex ? 'focused' : ''}`}
            onMouseEnter={() => { if (isPointerActive()) bar.setOptionIndex(index) }}
            onClick={() => bar.choose(index)}
          >
            <span class="filter-bar-option">{label}</span>
          </button>
        ))}
      </div>
    </>
  )
}

interface FilterBarProps {
  filters: FilterDef[]
  bar: FilterBarState
  /** The row owns the focus. */
  focused: boolean
  /** The pointer moved the focus here. */
  onFocus: () => void
}

export function FilterBar({ filters, bar, focused, onFocus }: FilterBarProps) {
  const pillRefs = useRef<Record<string, HTMLElement | null>>({})
  const openFilter = focused && bar.optionIndex !== null ? filters[bar.focusedIndex] : null

  return (
    <div class="category-filters">
      {filters.map((filter, index) => (
        <button
          key={filter.id}
          ref={node => { pillRefs.current[filter.id] = node }}
          type="button"
          data-filter={filter.id}
          class={`category-filter ${filter.active ? 'active' : ''} ${focused && bar.focusedIndex === index ? 'focused' : ''}`}
          onMouseEnter={() => {
            if (!isPointerActive()) return
            onFocus()
            bar.focusFilter(index)
          }}
          onClick={() => {
            onFocus()
            bar.open(index)
          }}
        >
          <span class="category-filter-value">{filter.value || filter.label}</span>
          {filter.options && <span class="category-filter-arrow" />}
        </button>
      ))}
      {openFilter && (
        <FilterDropdown filter={openFilter} bar={bar} anchor={pillRefs.current[openFilter.id]} />
      )}
    </div>
  )
}
