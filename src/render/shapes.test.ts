import { describe, expect, it } from 'vitest'
import { OUTLINES, OUTLINE_KINDS, outlineSteps, shapeAspect, traceOutline } from './shapes'

describe('the 16 more shapes (James, 2 Dec)', () => {
  it('16 outlines, each closed and inside its 100 x 100 box, touching all four sides', () => {
    expect(OUTLINE_KINDS).toHaveLength(16)
    for (const kind of OUTLINE_KINDS) {
      const steps = outlineSteps(OUTLINES[kind].d)
      expect(steps[0]?.op).toBe('M')
      expect(steps[steps.length - 1]?.op).toBe('Z')
      const xs: number[] = []
      const ys: number[] = []
      for (const s of steps) {
        if (s.op === 'M' || s.op === 'L') {
          xs.push(s.x)
          ys.push(s.y)
        } else if (s.op === 'C') {
          xs.push(s.c[4] ?? 0)
          ys.push(s.c[5] ?? 0)
        }
      }
      expect(Math.min(...xs), kind).toBeCloseTo(0, 0)
      expect(Math.max(...xs), kind).toBeCloseTo(100, 0)
      expect(Math.min(...ys), kind).toBeCloseTo(0, 0)
      expect(Math.max(...ys), kind).toBeCloseTo(100, 0)
    }
  })

  it('traces in the object box centred on 0, 0', () => {
    const seen: [number, number][] = []
    const ctx = { beginPath() {}, closePath() {}, moveTo: (x: number, y: number) => void seen.push([x, y]), lineTo: (x: number, y: number) => void seen.push([x, y]), bezierCurveTo() {} }
    traceOutline(ctx, 'diamond', 200, 100)
    expect(seen).toEqual([[0, -50], [100, 0], [0, 50], [-100, 0]])
  })

  it('a pill starts wide, a drop tall, the rest square', () => {
    expect(shapeAspect('pill')).toBeLessThan(1)
    expect(shapeAspect('drop')).toBeGreaterThan(1)
    expect(shapeAspect('star')).toBe(1)
  })
})
