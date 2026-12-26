import { ComponentChildren, Ref, RefObject } from 'preact'
import { VirtualGrid } from './VirtualGrid'
import { FocusPlate } from './FocusPlate'
import { GridPlaceholder } from './GridStates'

interface GridScreenProps<T> {
  title: string
  /** Small text after the title (how many titles there are). */
  count?: string
  loading: boolean
  items: T[]
  focusedIndex: number
  itemsPerRow: number
  renderItem: (item: T, index: number, focused: boolean) => ComponentChildren
  getItemKey: (item: T, index: number) => string | number
  emptyMessage?: string
  /** Shown instead of the grid (empty or error state with its own button). */
  message?: ComponentChildren
  containerRef?: Ref<HTMLDivElement>
  /** Below the title row (filters, etc.). Stays pinned above the scroll area. */
  header?: ComponentChildren
  /** Right side of the title row (sort actions, etc.). */
  trailing?: ComponentChildren
  footer?: ComponentChildren
  /** Right of the grid; does not scroll with it. */
  aside?: ComponentChildren
  cardWidth?: number
  scrollToFocused?: boolean
  onEndReached?: () => void
  /** False while focus is outside the grid (filters, menu bar). */
  gridFocused?: boolean
}

/** Puts the focused row where the first row stands. */
const ROW_ANCHOR = 16

export function GridScreen<T>({
  title,
  count,
  loading,
  items,
  focusedIndex,
  itemsPerRow,
  renderItem,
  getItemKey,
  emptyMessage,
  message,
  containerRef,
  header,
  trailing,
  footer,
  aside,
  cardWidth,
  scrollToFocused = true,
  onEndReached,
  gridFocused = true
}: GridScreenProps<T>) {
  const renderBody = () => {
    if (loading) {
      return <GridPlaceholder itemsPerRow={itemsPerRow} cardWidth={cardWidth} focused={gridFocused} />
    }
    if (message) return message
    return (
      <VirtualGrid
        items={items}
        focusedIndex={focusedIndex}
        itemsPerRow={itemsPerRow}
        renderItem={(item, index, focused) => renderItem(item, index, focused && gridFocused)}
        getItemKey={getItemKey}
        emptyMessage={emptyMessage}
        cardWidth={cardWidth}
        scrollContainerRef={containerRef as RefObject<HTMLElement> | undefined}
        scrollToFocused={scrollToFocused}
        anchorOffset={ROW_ANCHOR}
        onEndReached={onEndReached}
      />
    )
  }

  return (
    <div class="category-screen category-screen--chrome">
      <div class="category-chrome">
        <div class="category-chrome-bar">
          <h1 class="category-title">
            {title}
            {count && <span class="ui-count">{count}</span>}
          </h1>
          {trailing}
        </div>
        {header}
      </div>
      <div class="category-body">
        <div class="category-scroll" ref={containerRef}>
          <FocusPlate />
          {renderBody()}
          {footer}
        </div>
        {aside}
      </div>
    </div>
  )
}
