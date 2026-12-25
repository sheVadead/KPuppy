import { RefObject } from 'preact'
import { MovieItem } from '../api/kinopub'
import { useGridLayout } from '../hooks'
import { MovieCard } from './MovieCard'
import { VirtualGrid } from './VirtualGrid'
import '../styles/sections.css'

/** Columns of the PosterGrid on screen; screens need it for D-pad moves. */
export function usePosterColumns(deps: unknown[]): number {
  return useGridLayout('.section-grid', 220, deps).itemsPerRow
}

interface PosterGridProps {
  items: MovieItem[]
  focusedIndex: number
  /** False while buttons or a dialog of the screen own the focus. */
  hasFocus: boolean
  itemsPerRow: number
  scrollRef: RefObject<HTMLDivElement>
  scrollToFocused: boolean
  onHover: (index: number) => void
  onSelect: (item: MovieItem, index: number) => void
}

/** Windowed poster grid that lines up with the text margins of a section screen. */
export function PosterGrid({
  items, focusedIndex, hasFocus, itemsPerRow, scrollRef, scrollToFocused, onHover, onSelect
}: PosterGridProps) {
  return (
    <div style={{ '--section-columns': itemsPerRow }}>
      <VirtualGrid
        items={items}
        focusedIndex={focusedIndex}
        itemsPerRow={itemsPerRow}
        containerClass="section-grid"
        getItemKey={item => item.id}
        renderItem={(item, index, focused) => (
          <MovieCard
            movie={item}
            focused={focused && hasFocus}
            onHover={() => onHover(index)}
            onSelect={() => onSelect(item, index)}
          />
        )}
        scrollContainerRef={scrollRef}
        scrollToFocused={scrollToFocused}
      />
    </div>
  )
}
