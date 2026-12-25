import { useEffect, useRef } from 'preact/hooks'

/**
 * The address never changes, so its QR code is stored instead of an encoder.
 * Version 2-M (25x25) of exactly AUTH_QR_URL; one hex number per row.
 * After changing the address, regenerate: `segno "<url>" -e m`.
 */
export const AUTH_QR_URL = 'https://kino.watch/device'
const ROWS = [
  0x1fc697f, 0x1041341, 0x175605d, 0x1757a5d, 0x175b95d, 0x1058e41, 0x1fd557f, 0x0012700, 0x17cdf7c,
  0x141a122, 0x0a5973b, 0x130a2d1, 0x0c5bed7, 0x17a112a, 0x134d7bb, 0x1505531, 0x16ddff4, 0x0019518,
  0x1fc8d57, 0x105811b, 0x1755ff4, 0x175abdf, 0x175c10d, 0x10477b9, 0x1fd9ebf
]
const SIZE = ROWS.length
/** Whole pixels per module keep the edges sharp; four modules of quiet zone. */
const MODULE = 10
const QUIET = 4
const SIDE = (SIZE + QUIET * 2) * MODULE

export function AuthQr() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let context: CanvasRenderingContext2D | null | undefined = null
    try {
      context = canvasRef.current?.getContext('2d')
    } catch {
      return
    }
    if (!context) return
    context.fillStyle = '#fff'
    context.fillRect(0, 0, SIDE, SIDE)
    context.fillStyle = '#000'
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        if ((ROWS[y] >> (SIZE - 1 - x)) & 1) {
          context.fillRect((x + QUIET) * MODULE, (y + QUIET) * MODULE, MODULE, MODULE)
        }
      }
    }
  }, [])

  return <canvas ref={canvasRef} class="auth-qr" width={SIDE} height={SIDE} role="img" aria-label={AUTH_QR_URL} />
}
