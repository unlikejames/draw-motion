import fc from 'fast-check'
import type { Anchor, Point } from '../../engine'

export const pointArb: fc.Arbitrary<Point> = fc.record({ x: fc.integer({ min: 0, max: 1000 }), y: fc.integer({ min: 0, max: 1000 }) })
const handleArb: fc.Arbitrary<Point | undefined> = fc.option(fc.record({ x: fc.integer({ min: -200, max: 200 }), y: fc.integer({ min: -200, max: 200 }) }), { nil: undefined })

/** A random anchor: corner or smooth, with or without handles (smooth ones get a straight-through pair). */
export const anchorArb: fc.Arbitrary<Anchor> = fc.tuple(pointArb, handleArb, handleArb, fc.boolean()).map(([p, i, o, smooth]) => {
  const a: Anchor = { p, smooth }
  if (smooth && o) {
    a.out = o
    a.in = { x: -o.x * 0.7, y: -o.y * 0.7 }
  } else {
    if (i) a.in = i
    if (o) a.out = o
  }
  return a
})

/** Anchors with distinct positions, 2 to 8 of them. */
export const anchorsArb: fc.Arbitrary<Anchor[]> = fc
  .array(anchorArb, { minLength: 2, maxLength: 8 })
  .filter((list) => new Set(list.map((a) => `${a.p.x},${a.p.y}`)).size === list.length)
