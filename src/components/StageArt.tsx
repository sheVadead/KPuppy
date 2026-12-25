import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { useDecodedImage } from '../hooks/useDecodedImage'

export interface ArtSource {
  url: string
  /** A portrait poster is shown whole instead of being cropped to the stage. */
  portrait?: boolean
}

interface ArtLayer {
  key: string
  portrait: boolean
  /** Emptied after drawing, so the full-size bitmap can be freed. */
  source: { image: HTMLImageElement | null }
}

/** Slightly longer than the fade in stage.css. */
const FADE_MS = 240

function drawArt(canvas: HTMLCanvasElement, image: HTMLImageElement, portrait: boolean): void {
  const width = canvas.clientWidth || 1056
  const height = canvas.clientHeight || 584
  canvas.width = width
  canvas.height = height
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    return
  }
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  if (!ctx || !iw || !ih) return
  if (portrait) {
    const scale = Math.min(width / iw, height / ih)
    ctx.drawImage(image, (width - iw * scale) / 2, 0, iw * scale, ih * scale)
    return
  }
  const scale = Math.max(width / iw, height / ih)
  const sourceWidth = width / scale
  const sourceHeight = height / scale
  ctx.drawImage(image, (iw - sourceWidth) / 2, (ih - sourceHeight) * 0.18, sourceWidth, sourceHeight, 0, 0, width, height)
}

function StageArtLayer({ layer }: { layer: ArtLayer }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const { image } = layer.source
    if (canvasRef.current && image) drawArt(canvasRef.current, image, layer.portrait)
    layer.source.image = null
  }, [layer])
  return <canvas class="stage-art" ref={canvasRef} />
}

function ArtPreload({ url, onSettled }: { url: string; onSettled: (image: HTMLImageElement | null) => void }) {
  const { image, ready } = useDecodedImage(url)
  const onSettledRef = useRef(onSettled)
  onSettledRef.current = onSettled
  useEffect(() => {
    if (ready) onSettledRef.current(image)
  }, [ready, image])
  return null
}

interface StageArtProps {
  /** Identifies the title the sources belong to. */
  id: number | null
  /** Tried in order. Null = not known yet: keep what is shown. */
  sources: ArtSource[] | null
}

/**
 * Follows the banner pipeline (.cursor/rules/webos-image-rendering.mdc): off-DOM
 * preload, then a new stage-sized canvas per picture. A reused canvas would not
 * change the DOM, and webOS would drop the repaint.
 */
export function StageArt({ id, sources }: StageArtProps) {
  const [layers, setLayers] = useState<ArtLayer[]>([])
  const [failures, setFailures] = useState<{ id: number | null; count: number }>({ id: null, count: 0 })
  const failed = failures.id === id ? failures.count : 0
  const source = sources ? sources[failed] : undefined
  const key = source ? `${id}:${source.url}` : ''
  const shownKey = layers.length > 0 ? layers[layers.length - 1].key : ''
  const exhausted = Boolean(sources && !source)

  useEffect(() => {
    if (exhausted) setLayers(prev => (prev.length ? [] : prev))
  }, [exhausted])

  useEffect(() => {
    if (layers.length < 2) return
    const timer = window.setTimeout(() => setLayers(prev => prev.slice(-1)), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [layers])

  return (
    <div class="stage-screen">
      {layers.map(layer => <StageArtLayer key={layer.key} layer={layer} />)}
      {source && key !== shownKey && (
        <ArtPreload
          key={`preload:${key}`}
          url={source.url}
          onSettled={image => {
            if (!image) {
              setFailures({ id, count: failed + 1 })
              return
            }
            setLayers(prev => prev
              .filter(layer => layer.key !== key)
              .slice(-1)
              .concat({ key, portrait: Boolean(source.portrait), source: { image } }))
          }}
        />
      )}
    </div>
  )
}
