import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { useKeyboardNavigation } from '../hooks'
import { isPointerActive } from '../utils/pointerActivity'

export interface CinemaMenu {
  title: string
  hint?: string
  content?: ComponentChildren
  options: { label: string; run: () => void; checked?: boolean }[]
  back: () => void
}

export function CinemaDialog({ menu, active }: { menu: CinemaMenu; active: boolean }) {
  const [index, setIndex] = useState(() => Math.max(0, menu.options.findIndex(o => o.checked)))
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = list.current
    const row = box?.children[index] as HTMLElement | undefined
    if (!box || !row) return
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight
    }
  }, [index])
  useKeyboardNavigation({
    onUp: () => setIndex(Math.max(0, index - 1)),
    onDown: () => setIndex(Math.min(menu.options.length - 1, index + 1)),
    onBack: menu.back,
    onEnter: () => menu.options[index]?.run()
  }, active)
  return (
    <div class="ui-dim" onClick={menu.back}>
      <div class="ui-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <h2 class="ui-dialog-title">{menu.title}</h2>
        {menu.hint && <p class="ui-hint">{menu.hint}</p>}
        {menu.content}
        <div class="cinema-choices" ref={list}>
          {menu.options.map((option, i) => (
            <button type="button" key={i}
              class={`ui-option ${option.checked ? 'checked' : ''} ${index === i ? 'focused' : ''}`}
              onMouseEnter={() => { if (isPointerActive()) setIndex(i) }}
              onClick={option.run}>{option.label}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
