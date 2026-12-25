/** Colour-key mark. LG Magic Remote: red=1, green=2, yellow=3, blue=4 dots. */
export function RemoteKeyDots({ count }: { count: 1 | 2 | 3 | 4 }) {
  return (
    <span class={`remote-key-dots dots-${count}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} class="remote-key-dot" />
      ))}
    </span>
  )
}
