import '../styles/category.css'

export type RemoteKey = 'red' | 'green' | 'yellow' | 'blue'

/** LG Magic Remote marks its colour keys with one to four dots. */
const KEY_DOTS: Record<RemoteKey, [number, number][]> = {
  red: [[18, 12]],
  green: [[13, 12], [23, 12]],
  yellow: [[18, 7], [12, 17], [24, 17]],
  blue: [[13, 7], [23, 7], [13, 17], [23, 17]]
}

export function KeyHint({ color, label }: { color: RemoteKey; label: string }) {
  return (
    <span class="ui-hint key-hint">
      <svg class={`key-hint-key ${color}`} width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">
        {KEY_DOTS[color].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3" />)}
      </svg>
      {label}
    </span>
  )
}
