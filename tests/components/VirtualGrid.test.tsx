import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { h } from 'preact'
import { VirtualGrid } from '../../src/components/VirtualGrid'

const ROW = 400
const items = Array.from({ length: 200 }, (_, i) => i)

/** jsdom has no layout: rows of five, 400 px high, in an 900 px scroller. */
function mockLayout() {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(40 * ROW)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const scroller = document.querySelector('.category-scroll') as HTMLElement
    const index = this.getAttribute('data-category-index')
    const top = this === scroller ? 0 : (index === null ? 0 : Math.floor(Number(index) / 5) * ROW) - scroller.scrollTop
    return { top, height: 368, bottom: top + 368, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }
  })
}

describe('VirtualGrid', () => {
  const renderItem = vi.fn((item: number, _index: number, focused: boolean) => (
    <span class={focused ? 'on' : ''}>{item}</span>
  ))
  const ui = (props: Partial<Parameters<typeof VirtualGrid<number>>[0]> = {}) => (
    <div class="category-scroll">
      <VirtualGrid
        items={items}
        focusedIndex={0}
        itemsPerRow={5}
        itemHeight={ROW}
        renderItem={renderItem}
        getItemKey={item => item}
        anchorOffset={0}
        {...props}
      />
    </div>
  )
  const scroller = () => document.querySelector('.category-scroll') as HTMLElement
  const frames = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 40)) })

  beforeEach(() => {
    renderItem.mockClear()
    mockLayout()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('glides one row down, but starts at the restored card at once', async () => {
    const view = render(ui({ focusedIndex: 50 }))
    expect(scroller().scrollTop).toBe(10 * ROW)

    view.rerender(ui({ focusedIndex: 55 }))
    expect(scroller().scrollTop).toBeLessThan(11 * ROW)
    await waitFor(() => expect(scroller().scrollTop).toBe(11 * ROW))
  })

  it('lets a wheel gesture stop the glide', async () => {
    const view = render(ui())
    view.rerender(ui({ focusedIndex: 5 }))
    fireEvent.wheel(scroller())
    const stopped = scroller().scrollTop
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 200)) })
    expect(scroller().scrollTop).toBe(stopped)
    expect(stopped).toBeLessThan(ROW)
  })

  it('does not scroll to a card focused by the pointer', () => {
    const view = render(ui())
    view.rerender(ui({ focusedIndex: 10, scrollToFocused: false }))
    expect(scroller().scrollTop).toBe(0)
  })

  it('re-renders while scrolling only when a row enters or leaves', async () => {
    render(ui())
    await frames()
    renderItem.mockClear()

    scroller().scrollTop = 60
    fireEvent.scroll(scroller())
    await frames()
    expect(renderItem).not.toHaveBeenCalled()

    scroller().scrollTop = 10 * ROW
    fireEvent.scroll(scroller())
    await frames()
    expect(renderItem).toHaveBeenCalled()
    // 3 visible rows and 3 buffer rows on each side; the focused row 0 stays reachable.
    expect(document.querySelector('[data-category-index="50"]')).not.toBeNull()
  })

  it('keeps a wheel-scrolled list in place when a page is appended', async () => {
    const view = render(ui({ items: items.slice(0, 100) }))
    scroller().scrollTop = 7 * ROW
    fireEvent.scroll(scroller())
    await frames()
    view.rerender(ui({ items }))
    await frames()
    expect(scroller().scrollTop).toBe(7 * ROW)
  })

  it('asks for more once near the end and again after each page', async () => {
    const onEndReached = vi.fn()
    const view = render(ui({ items: items.slice(0, 50), onEndReached }))
    await frames()
    expect(onEndReached).not.toHaveBeenCalled()

    scroller().scrollTop = 5 * ROW
    fireEvent.scroll(scroller())
    await frames()
    expect(onEndReached).toHaveBeenCalledTimes(1)
    view.rerender(ui({ items: items.slice(0, 55), onEndReached }))
    await frames()
    expect(onEndReached).toHaveBeenCalledTimes(2)
  })
})
