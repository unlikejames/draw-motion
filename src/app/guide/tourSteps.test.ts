import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import type { Scene } from '../../render/scene'
import { BUBBLE_WIDTH, TOUR_STEPS, bubbleAt, dimBoxes, progressOf, ringBox, stepDone } from './tourSteps'

/** The Figma targets (each ring minus 6 px) and where each frame puts the bubble. */
const FIGMA = [
  // step 1: the bubble 26 right of the ring; since the Apple-style tip (617:13979, 3 Dec) 2 above its top, so the pointer
  // meets the ring's middle
  { target: { x: 22, y: 126, w: 216, h: 40 }, ring: { x: 16, y: 120, w: 228, h: 52 }, bubble: { x: 270, y: 118 } },
  // the Image, Text and Shape buttons (James, 2 Dec; no Figma frame): centred below, like Export
  { target: { x: 560, y: 23, w: 140, h: 42 }, ring: { x: 554, y: 17, w: 152, h: 54 }, bubble: { x: 480, y: 93 } },
  { target: { x: 1128, y: 91, w: 66, h: 66 }, ring: { x: 1122, y: 85, w: 78, h: 78 }, bubble: { x: 794, y: 126 } },
  { target: { x: 1122, y: 348, w: 68, h: 61.2 }, ring: { x: 1116, y: 342, w: 80, h: 73.2 }, bubble: { x: 788, y: 338.6 } },
  { target: { x: 1122, y: 479.2, w: 296, h: 40 }, ring: { x: 1116, y: 473.2, w: 308, h: 52 }, bubble: { x: 788, y: 459.2 } },
  { target: { x: 727, y: 23, w: 107, h: 42 }, ring: { x: 721, y: 17, w: 119, h: 54 }, bubble: { x: 630.5, y: 93 } },
]

describe('the step tour layout matches the five Figma frames', () => {
  it('targets in order: Draw a path, the Add buttons, Image, the feel, Add a pause, Export; the texts from Figma', () => {
    expect(TOUR_STEPS.map((s) => s.target)).toEqual(['draw', 'add', 'image', 'feel', 'pause', 'export'])
    expect(TOUR_STEPS.map((s) => s.title)).toEqual(['Draw the motion', 'Add text, shapes and pictures', 'Add your product', 'Pick a feel', 'Add a pause', 'Export your video'])
  })

  it('ring 6 px around the target, bubble where each frame has it', () => {
    TOUR_STEPS.forEach((step, i) => {
      const f = FIGMA[i]
      if (!f) throw new Error('missing frame')
      const ring = ringBox(f.target)
      for (const k of ['x', 'y', 'w', 'h'] as const) expect(ring[k]).toBeCloseTo(f.ring[k], 5)
      const b = bubbleAt(step, ring)
      expect(b.x).toBeCloseTo(f.bubble.x, 5)
      expect(b.y).toBeCloseTo(f.bubble.y, 5)
    })
  })

  it('the ghost: over the top-right corner, mirrored on the steps whose bubble sits right or below, facing the other way on the Path panel steps', () => {
    expect(TOUR_STEPS.map((s) => s.ghost.flip)).toEqual([true, true, false, false, false, true])
    // inside the bubble's width, over its right part, half above its top edge
    for (const s of TOUR_STEPS) {
      expect(s.ghost.left).toBeGreaterThan(BUBBLE_WIDTH / 2)
      expect(s.ghost.left + 65.36).toBeLessThanOrEqual(BUBBLE_WIDTH)
      expect(s.ghost.top).toBeLessThan(-29)
    }
  })

  it('[PBT] the four dim boxes and the ring tile the window exactly, with no overlap', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1300 }), fc.integer({ min: 0, max: 900 }), fc.integer({ min: 1, max: 300 }), fc.integer({ min: 1, max: 200 }), (x, y, w, h) => {
        const view = { width: 1600, height: 1138 }
        const ring = { x, y, w, h }
        const boxes = [...dimBoxes(ring, view), ring]
        const area = boxes.reduce((n, b) => n + b.w * b.h, 0)
        expect(area).toBe(view.width * view.height)
        // the ring is never dimmed
        for (const d of dimBoxes(ring, view)) {
          const overlapW = Math.min(d.x + d.w, x + w) - Math.max(d.x, x)
          const overlapH = Math.min(d.y + d.h, y + h) - Math.max(d.y, y)
          expect(overlapW <= 0 || overlapH <= 0).toBe(true)
        }
      }),
    )
  })

  it('[PBT] the bubble never covers its ring', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: TOUR_STEPS.length - 1 }), fc.integer({ min: 0, max: 1300 }), fc.integer({ min: 0, max: 900 }), fc.integer({ min: 1, max: 300 }), fc.integer({ min: 1, max: 200 }), (i, x, y, w, h) => {
        const step = TOUR_STEPS[i]
        if (!step) return
        const ring = { x, y, w, h }
        const b = bubbleAt(step, ring)
        const apart = b.x >= x + w || b.x + BUBBLE_WIDTH <= x || b.y >= y + h
        expect(apart).toBe(true)
      }),
    )
  })
})

describe('a step moves on when the user does it', () => {
  const scene = (paths: Scene['paths'], objects: Scene['objects'] = []): Scene => ({ width: 1080, height: 1920, background: '#fff', paths, objects })
  const a = makePath({ id: 'a', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] })

  it('draw: a new path; image: a new image; pause: a new pause; feel: a path changes feel; export: never by the scene', () => {
    const before = progressOf(scene([a]))
    const b = makePath({ id: 'b', points: [{ x: 0, y: 0 }, { x: 0, y: 100 }] })
    expect(stepDone('draw', before, progressOf(scene([a, b])))).toBe(true)
    expect(stepDone('draw', before, progressOf(scene([a])))).toBe(false)
    const image = { id: 'o', pathId: 'a', kind: 'image' as const, imageId: 'i', width: 100, height: 100 }
    expect(stepDone('image', before, progressOf(scene([a], [image as unknown as Scene['objects'][number]])))).toBe(true)
    // add: any new object, a free text counts
    const text = { id: 't', pathId: '', kind: 'text' as const }
    expect(stepDone('add', before, progressOf(scene([a], [text as unknown as Scene['objects'][number]])))).toBe(true)
    expect(stepDone('add', before, progressOf(scene([a, b])))).toBe(false)
    expect(stepDone('pause', before, progressOf(scene([{ ...a, pauses: [{ at: 0.5, seconds: 1 }] }])))).toBe(true)
    const other = a.feel === 'zip' ? 'glide' : 'zip'
    expect(stepDone('feel', before, progressOf(scene([{ ...a, feel: other }])))).toBe(true)
    // a new path with its own feel is not "picking a feel"
    expect(stepDone('feel', before, progressOf(scene([a, b])))).toBe(false)
    expect(stepDone('export', before, progressOf(scene([a, b])))).toBe(false)
  })
})
