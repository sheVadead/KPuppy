import { LoadingSpinner } from './LoadingSpinner'

interface GridPlaceholderProps {
  itemsPerRow: number
  cardWidth?: number
  focused?: boolean
  containerClass?: string
}

/** Empty card boxes while a grid loads. Focus waits where the first card will appear. */
export function GridPlaceholder({
  itemsPerRow,
  cardWidth,
  focused = true,
  containerClass = 'category-grid'
}: GridPlaceholderProps) {
  return (
    <div
      class={containerClass}
      role="status"
      style={cardWidth ? { '--card-width': `${cardWidth}px` } as Record<string, string> : undefined}
    >
      {Array.from({ length: itemsPerRow * 3 }, (_, index) => (
        <div key={index}>
          <div class={`grid-ghost ${focused && index === 0 ? 'focused' : ''}`}>
            <div class="grid-ghost-poster">{index === 0 && <LoadingSpinner />}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

interface GridMessageProps {
  message: string
  action: string
  focused: boolean
  onAction: () => void
  onHover?: () => void
}

/** Empty and error states always offer one button, so focus is never lost. */
export function GridMessage({ message, action, focused, onAction, onHover }: GridMessageProps) {
  return (
    <div class="category-empty">
      <p class="category-empty-text" role="status">{message}</p>
      <button
        type="button"
        class={`ui-button ${focused ? 'focused' : ''}`}
        onMouseEnter={onHover}
        onClick={onAction}
      >
        {action}
      </button>
    </div>
  )
}
