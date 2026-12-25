import '../styles/sections.css'

const COLORS = ['red', 'green', 'yellow', 'blue'] as const

/** LG Magic Remote marks its colour keys with 1 to 4 dots. */
export function RemoteKeyDots({ color }: { color: (typeof COLORS)[number] }) {
  const count = COLORS.indexOf(color) + 1
  return (
    <span class={`key-dots key-dots-${color}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => <span key={i} class="key-dot" />)}
    </span>
  )
}
