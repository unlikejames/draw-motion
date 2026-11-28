import { useEffect, useRef } from 'react'

/**
 * The diamond dot loader (docs/design/ai-effects-reference, Figma "AI loader / dot path" 390:9002): a 7 x 7 grid of rounded
 * dots masked to a diamond, with a bright head riding an S path through it at about 10 cells a second and a trail of 6
 * cells. It replaces every spinner where the AI works. With reduced motion it shows one still frame.
 */
export const GRID = 7
/** The cells inside the diamond: |x - 3| + |y - 3| <= 3. */
export const DIAMOND_CELLS: readonly (readonly [number, number])[] = (() => {
  const cells: [number, number][] = []
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (Math.abs(x - 3) + Math.abs(y - 3) <= 3) cells.push([x, y])
  return cells
})()
/** The S the head rides. */
export const DIAMOND_PATH: readonly (readonly [number, number])[] = [
  [3, 0], [2, 1], [1, 2], [2, 3], [3, 3], [4, 3], [5, 4], [4, 5], [3, 6], [2, 5], [1, 4], [2, 3], [3, 3], [4, 3], [5, 2], [4, 1],
]
export const CELLS_PER_SECOND = 10
export const TRAIL = 6

/** How bright each lit cell is at `seconds` (1 for the head, less along the trail), keyed "x,y". */
export function litCells(seconds: number): Map<string, number> {
  const head = Math.floor(seconds * CELLS_PER_SECOND) % DIAMOND_PATH.length
  const lit = new Map<string, number>()
  for (let k = 0; k <= TRAIL; k++) {
    const cell = DIAMOND_PATH[(head - k + DIAMOND_PATH.length * 4) % DIAMOND_PATH.length]
    if (!cell) continue
    const key = `${cell[0]},${cell[1]}`
    const b = 1 - k * 0.14
    if ((lit.get(key) ?? 0) < b) lit.set(key, b)
  }
  return lit
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function drawFrame(ctx: CanvasRenderingContext2D, size: number, pad: number, seconds: number) {
  const cell = size / GRID
  ctx.clearRect(-pad, -pad, size + pad * 2, size + pad * 2)
  const lit = litCells(seconds)
  const head = DIAMOND_PATH[Math.floor(seconds * CELLS_PER_SECOND) % DIAMOND_PATH.length] ?? [3, 3]
  // a soft violet haze behind the head
  const hx = head[0] * cell + cell / 2
  const hy = head[1] * cell + cell / 2
  const haze = ctx.createRadialGradient(hx, hy, 0, hx, hy, size * 0.7) as CanvasGradient | undefined
  if (haze) {
    haze.addColorStop(0, 'rgba(160,120,255,0.35)')
    haze.addColorStop(1, 'rgba(139,108,240,0)')
    ctx.fillStyle = haze
    ctx.fillRect(-pad, -pad, size + pad * 2, size + pad * 2)
  }
  for (const [x, y] of DIAMOND_CELLS) {
    const b = lit.get(`${x},${y}`) ?? 0
    const s = cell * 0.78
    const px = x * cell + (cell - s) / 2
    const py = y * cell + (cell - s) / 2
    if (b > 0.95) {
      ctx.shadowColor = '#E6DAFF'
      ctx.shadowBlur = 16
      ctx.fillStyle = '#FFFFFF'
    } else if (b > 0.7) {
      ctx.shadowColor = '#F07CFF'
      ctx.shadowBlur = 14
      ctx.fillStyle = '#FF9CF8'
    } else if (b > 0) {
      ctx.shadowColor = '#9B6BFF'
      ctx.shadowBlur = 12
      ctx.fillStyle = `rgba(176,140,255,${0.65 + 0.35 * b})`
    } else {
      ctx.shadowBlur = 0
      ctx.fillStyle = 'rgba(130,95,240,0.40)'
    }
    ctx.beginPath()
    if (typeof ctx.roundRect === 'function') ctx.roundRect(px, py, s, s, s * 0.32)
    else ctx.rect(px, py, s, s)
    ctx.fill()
    if (b > 0) {
      // the second pass is the bloom
      ctx.shadowBlur = b > 0.95 ? 30 : 20
      ctx.fill()
    }
  }
}

export function DiamondLoader({ size = 16 }: { size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || typeof ctx.createRadialGradient !== 'function') return
    const dpr = 2
    const pad = size * 0.5
    canvas.width = (size + pad * 2) * dpr
    canvas.height = (size + pad * 2) * dpr
    ctx.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr)
    if (reducedMotion()) {
      drawFrame(ctx, size, pad, 0)
      return
    }
    let raf = 0
    const tick = (now: number) => {
      drawFrame(ctx, size, pad, now / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [size])
  // the glow runs past the dots, so the canvas is twice the size and pulled back by half
  return <canvas ref={ref} className="dm-diamond" aria-hidden="true" style={{ width: size * 2, height: size * 2, margin: -size / 2 }} />
}
