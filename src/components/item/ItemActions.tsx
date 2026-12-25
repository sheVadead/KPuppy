import { useEffect, useRef } from 'preact/hooks'
import { LoadingSpinner } from '../LoadingSpinner'
import { isPointerActive } from '../../utils/pointerActivity'

export interface ItemActionOption {
  key: string
  label: string
  meta?: string
  checked: boolean
}

export interface ItemAction {
  id: string
  label: string
  value?: string
  icon?: 'play'
  buttonClass?: string
  labelClass?: string
  busy?: boolean
  /** Opens a list of these instead of acting at once. */
  options?: ItemActionOption[]
  onOption?: (index: number) => void
  run?: () => void
}

interface ItemActionsProps {
  actions: ItemAction[]
  focusedId: string | null
  menu: { id: string; index: number } | null
  onHover: (id: string) => void
  onRun: (action: ItemAction) => void
  onMenuHover: (index: number) => void
  onMenuSelect: (index: number) => void
  onMenuClose: () => void
}

function ActionMenu({ options, index, onHover, onSelect }: {
  options: ItemActionOption[]
  index: number
  onHover: (index: number) => void
  onSelect: (index: number) => void
}) {
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const list = listRef.current
    const option = list?.children[index] as HTMLElement | undefined
    if (!list || !option) return
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
    const overflow = option.offsetTop + option.offsetHeight - list.clientHeight
    if (overflow > list.scrollTop) list.scrollTop = overflow
  }, [index])

  return (
    <div class="ui-panel item-menu">
      <div class="item-menu-list" ref={listRef}>
        {options.map((option, i) => (
          <button
            key={option.key}
            type="button"
            class={`ui-option ${option.checked ? 'checked' : ''} ${i === index ? 'focused' : ''}`}
            onMouseEnter={() => { if (isPointerActive()) onHover(i) }}
            onClick={() => onSelect(i)}
          >
            <span class="item-menu-label">{option.label}</span>
            {option.meta && <span class="item-menu-meta">{option.meta}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The one row of buttons of a title page. */
export function ItemActions({ actions, focusedId, menu, onHover, onRun, onMenuHover, onMenuSelect, onMenuClose }: ItemActionsProps) {
  return (
    <div class="item-actions">
      {menu && <div class="item-menu-backdrop" onClick={onMenuClose} />}
      {actions.map(action => (
        <div key={action.id} class="item-action" data-action={action.id}>
          <button
            type="button"
            class={`ui-button ${action.buttonClass || ''} ${focusedId === action.id ? 'focused' : ''}`}
            aria-busy={action.busy}
            onMouseEnter={() => { if (isPointerActive()) onHover(action.id) }}
            onClick={() => onRun(action)}
          >
            {action.busy
              ? <LoadingSpinner size="sm" className="item-action-spinner" />
              : action.icon === 'play' && <span class="item-action-play" aria-hidden="true" />}
            <span class={`item-action-label ${action.labelClass || ''}`}>{action.label}</span>
            {action.value && <span class="ui-button-value">{action.value}</span>}
            {action.options && <span class="item-action-caret" aria-hidden="true" />}
          </button>
          {menu?.id === action.id && action.options && (
            <ActionMenu options={action.options} index={menu.index} onHover={onMenuHover} onSelect={onMenuSelect} />
          )}
        </div>
      ))}
    </div>
  )
}
