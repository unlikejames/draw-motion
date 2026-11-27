import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { makePath } from '../engine/testHelpers'
import { ImageStore } from './imageStore'
import { LINE_MIN_DIFFERENCE, PATH_LINE_COLOR, PATH_LINE_ON_PURPLE, colourDifference, pathLineColour } from './lineColour'
import { renderScene } from './renderScene'
import type { Scene } from './scene'
import { createFakeCtx } from './testCtx'

describe('the path line colour by the scene background (James, 2026-11-27)', () => {
  it('white on the purple itself and on purples close to it; the purple everywhere else', () => {
    expect(pathLineColour('#6366F1')).toBe(PATH_LINE_ON_PURPLE)
    expect(pathLineColour('#6366f1')).toBe(PATH_LINE_ON_PURPLE)
    expect(pathLineColour('#5B5FEF')).toBe(PATH_LINE_ON_PURPLE)
    expect(pathLineColour('#6B3FD8')).toBe(PATH_LINE_ON_PURPLE) // the brand purple is close too
    for (const other of ['#FFFFFF', '#EFE9E1', '#000000', '#1C1917', '#F97316', '#22C55E', '#FBBF24', '#1E1B4B']) {
      expect(pathLineColour(other)).toBe(PATH_LINE_COLOR)
    }
  })

  it('a gradient gets the white line when either of its colours is close to the purple', () => {
    expect(pathLineColour({ kind: 'linear', angle: 135, from: '#6366F1', to: '#000000' })).toBe(PATH_LINE_ON_PURPLE)
    expect(pathLineColour({ kind: 'linear', angle: 135, from: '#FFFFFF', to: '#F97316' })).toBe(PATH_LINE_COLOR)
  })

  it('[PBT] the line is white exactly when the background is closer than the cut-off to the purple', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), (n) => {
        const hex = `#${n.toString(16).padStart(6, '0')}`
        const close = colourDifference(hex, PATH_LINE_COLOR) < LINE_MIN_DIFFERENCE
        expect(pathLineColour(hex)).toBe(close ? PATH_LINE_ON_PURPLE : PATH_LINE_COLOR)
      }),
    )
  })

  it('[PBT] the colour difference is 0 for the same colour and the same both ways', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), fc.integer({ min: 0, max: 0xffffff }), (a, b) => {
        const ha = `#${a.toString(16).padStart(6, '0')}`
        const hb = `#${b.toString(16).padStart(6, '0')}`
        expect(colourDifference(ha, ha)).toBeCloseTo(0, 9)
        expect(colourDifference(ha, hb)).toBeCloseTo(colourDifference(hb, ha), 9)
      }),
    )
  })

  const scene = (background: string): Scene => ({
    width: 1000,
    height: 1000,
    background,
    paths: [makePath({ id: 'p', points: [{ x: 100, y: 100 }, { x: 900, y: 600 }], pauses: [{ at: 0.5, seconds: 1 }] })],
    objects: [],
  })
  const strokes = (bg: string, showPaths = true) => {
    const { ctx, calls } = createFakeCtx()
    renderScene(ctx, scene(bg), 0, { scale: 1, showPaths, images: new ImageStore() })
    return calls
  }

  it('renderScene draws the dashed line white on a purple scene and purple elsewhere; the pause marker stays purple', () => {
    const onPurple = strokes('#6366F1')
    const dash = onPurple.findIndex((c) => c[0] === 'setLineDash' && (c[1] as number[]).length === 2)
    const lineColour = [...onPurple.slice(0, dash)].reverse().find((c) => c[0] === 'set:strokeStyle')
    expect(lineColour?.[1]).toBe('#FFFFFF')
    expect(onPurple).toContainEqual(['set:fillStyle', '#6366F1']) // the marker disc, unchanged
    const onLight = strokes('#EFE9E1')
    expect(onLight.filter((c) => c[0] === 'set:strokeStyle' && c[1] === '#6366F1')).toHaveLength(1)
    // the export never draws a line, white or purple
    expect(strokes('#6366F1', false).some((c) => c[0] === 'setLineDash')).toBe(false)
  })
})
