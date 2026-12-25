import { useEffect, useRef } from 'preact/hooks'
import { useDecodedImage } from '../../hooks'
import { LoadingSpinner } from '../LoadingSpinner'

/** Draw the poster cover-cropped onto a screen-sized canvas (replaces
 * `object-fit: cover; object-position: center 18%` on the old <img>). */
function drawBannerCover(canvas: HTMLCanvasElement, image: HTMLImageElement): void {
  const width = canvas.clientWidth || 1920
  const height = canvas.clientHeight || 1080
  canvas.width = width
  canvas.height = height
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    return
  }
  if (!ctx || !iw || !ih) return
  const scale = Math.max(width / iw, height / ih)
  const sourceWidth = width / scale
  const sourceHeight = height / scale
  const sourceX = (iw - sourceWidth) / 2
  const sourceY = (ih - sourceHeight) * 0.18
  ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height)
}

interface ItemBannerProps {
  /** Landscape art only: list posters are portrait and must not be stretched here. */
  posterUrl: string | null
  /** The full title, and with it the art address, is still loading. */
  waiting: boolean
  series: boolean
}

/**
 * Full-screen art behind a title. The stages are deliberate and tuned on real
 * TVs, see .cursor/rules/webos-image-rendering.mdc before changing them.
 */
export function ItemBanner({ posterUrl, waiting, series }: ItemBannerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { image, ready } = useDecodedImage(posterUrl)

  // Downscale the poster to screen size: the webOS compositor stalls forever
  // (frozen frame until a key press) when asked to rasterize huge bitmaps.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !image) return
    drawBannerCover(canvas, image)
  }, [image])

  // The canvas mounts only after useDecodedImage pre-decoded the art off-DOM,
  // so the mount both paints instantly and forces the invalidation webOS drops.
  const pending = posterUrl ? !ready : waiting

  return (
    <div class={`item-banner ${series ? 'item-banner-series' : ''}`}>
      {pending && (
        <div class="item-banner-loading" aria-hidden="true">
          <LoadingSpinner size="md" />
        </div>
      )}
      {posterUrl && ready && image && (
        <canvas ref={canvasRef} class="item-banner-image" data-src={posterUrl} />
      )}
    </div>
  )
}
