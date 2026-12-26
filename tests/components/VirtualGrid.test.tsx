import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/preact'
import { h } from 'preact'
import { FocusPlate } from '../../src/components/FocusPlate'
import { VirtualGrid } from '../../src/components/VirtualGrid'

const ROW = 400
const items = Array.from({ length: 200 }, (_, i) => i)

/** jsdom has no layout: rows of five, 400 px high, in an 900 px scroller. */
function mockLayout() {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(40 * ROW)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(368)
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(190)
  vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
    return this.parentElement
  })
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return Math.floor(Number(this.getAttribute('data-category-index') || 0) / 5) * ROW
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const scroller = document.querySelector('.category-scroll') as HTMLElement
    const index = this.getAttribute('data-category-index')
    const top = this === scroller ? 0 : (index === null ? 0 : Math.floor(Number(index) / 5) * ROW) - scroller.scrollTop
    return { top, height: 368, bottom: top + 368, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }
  })
}

describe('VirtualGrid', () => {
  const renderItem = vi.fn((item: number, _index: number, focused: boolean) => (
    <span class={`movie-card ${focused ? 'focused' : ''}`}>{item}</span>
  ))
  const ui = (props: Partial<Parameters<typeof VirtualGrid<number>>[0]> = {}) => (
    <div class="category-scroll">
      <FocusPlate />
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
    delete (Element.prototype as Partial<Element>).animate
  })

  /** jsdom has no Web Animations. */
  function mockAnimate() {
    const glides: Array<{ element: Element; from: string; easing: string; animation: Animation }> = []
    Element.prototype.animate = function (this: Element, keyframes: unknown, options: unknown) {
      const animation = { currentTime: 0, cancel: vi.fn(), onfinish: null } as unknown as Animation
      glides.push({
        element: this,
        from: (keyframes as Array<{ transform: string }>)[0].transform,
        easing: (options as KeyframeAnimationOptions).easing as string,
        animation
      })
      return animation
    }
    return glides
  }
  const plate = () => document.querySelector('.focus-plate') as HTMLElement

  it('glides one row down, but starts at the restored card at once', () => {
    const glides = mockAnimate()
    const view = render(ui({ focusedIndex: 50 }))
    expect(scroller().scrollTop).toBe(10 * ROW)

    view.rerender(ui({ focusedIndex: 55 }))
    expect(scroller().scrollTop).toBe(11 * ROW)
    expect(glides.map(glide => glide.from)).toEqual([`translateY(${ROW}px)`])
    expect(glides[0].element.classList.contains('category-grid-container')).toBe(true)
  })

  it('keeps a held key at a constant speed, from where the content is', () => {
    const glides = mockAnimate()
    const view = render(ui())
    view.rerender(ui({ focusedIndex: 5 }))
    ;(glides[0].animation as { currentTime: number }).currentTime = 70
    view.rerender(ui({ focusedIndex: 10 }))
    // A quarter of the first row was left.
    expect(glides[1].from).toBe(`translateY(${ROW * 1.25}px)`)
    expect(glides[1].easing).toBe('linear')
    expect(glides[0].animation.cancel).toHaveBeenCalled()
  })

  it('puts the plate on the final place of the focused card at once', () => {
    mockAnimate()
    const view = render(ui())
    expect(scroller().classList.contains('plate-on')).toBe(true)
    view.rerender(ui({ focusedIndex: 5 }))
    expect(plate().style.transform).toBe(`translate(-10px, ${ROW - 10}px)`)
    expect(plate().style.height).toBe('386px')

    view.rerender(ui({ focusedIndex: -1 }))
    expect(scroller().classList.contains('plate-on')).toBe(false)
  })

  it('never moves the block of mounted cards', async () => {
    render(ui())
    scroller().scrollTop = 10 * ROW
    fireEvent.scroll(scroller())
    await frames()
    expect((document.querySelector('.category-grid') as HTMLElement).style.top).toMatch(/^0(px)?$/)
    const first = document.querySelector('[data-category-index]') as HTMLElement
    expect((document.querySelector('.grid-spacer') as HTMLElement).style.height)
      .toBe(`${Number(first.getAttribute('data-category-index')) / 5 * ROW}px`)
  })

  it('lets a wheel gesture stop the glide', () => {
    const glides = mockAnimate()
    const view = render(ui())
    view.rerender(ui({ focusedIndex: 5 }))
    ;(glides[0].animation as { currentTime: number }).currentTime = 70
    fireEvent.wheel(scroller())
    // Stays where the content was seen.
    expect(scroller().scrollTop).toBe(ROW * 0.75)
    expect(glides[0].animation.cancel).toHaveBeenCalled()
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
