import { describe, it, expect, vi } from 'vitest'
import { createGridNavigationHandlers } from '../../src/hooks/gridNavigation'

function grid(itemCount: number, focusedIndex: number) {
  const setFocusedIndex = vi.fn()
  const onBottomEdge = vi.fn()
  const handlers = createGridNavigationHandlers({ itemCount, itemsPerRow: 5, focusedIndex, setFocusedIndex, onBottomEdge })
  return { handlers, setFocusedIndex, onBottomEdge }
}

describe('createGridNavigationHandlers', () => {
  it('does not move Right in an empty grid', () => {
    const { handlers, setFocusedIndex } = grid(0, 0)
    handlers.onRight?.()
    expect(setFocusedIndex).not.toHaveBeenCalled()
  })

  it('moves Down to the last card of a shorter last row', () => {
    const { handlers, setFocusedIndex, onBottomEdge } = grid(7, 4)
    handlers.onDown?.()
    expect(setFocusedIndex).toHaveBeenCalledWith(6)
    expect(onBottomEdge).not.toHaveBeenCalled()
  })

  it('reports the bottom edge on the last row, short or full', () => {
    for (const [count, index] of [[7, 5], [10, 9]]) {
      const { handlers, setFocusedIndex, onBottomEdge } = grid(count, index)
      handlers.onDown?.()
      expect(setFocusedIndex).not.toHaveBeenCalled()
      expect(onBottomEdge).toHaveBeenCalledTimes(1)
    }
  })
})
