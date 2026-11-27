import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { FORMAT_SIZES } from '../render/scene'
import { buildTemplate } from '../templates/templates'
import { FEELS, PATHS, SIZES, TEMPLATE_IDS } from './recipe'
import type { Recipe } from './recipe'
import { RECIPE_PAUSE_SECONDS, buildFromRecipe } from './buildFromRecipe'

const recipeArb: fc.Arbitrary<Recipe> = fc.record({
  size: fc.constantFrom(...SIZES),
  template: fc.constantFrom(...TEMPLATE_IDS),
  path: fc.constantFrom(...PATHS),
  feel: fc.constantFrom(...FEELS),
  pauses: fc.array(fc.double({ min: 0.01, max: 0.99, noNaN: true }), { maxLength: 2 }),
  texts: fc.array(fc.constantFrom('20% off', '₦3,500', 'New in', 'Back in stock'), { maxLength: 3 }),
})
const photo = { imageId: 'user-photo-1', width: 800, height: 600, fileName: 'red-shoe.jpg' }
const sizeArb = fc.option(fc.record({ width: fc.integer({ min: 200, max: 3840 }), height: fc.integer({ min: 200, max: 3840 }) }), { nil: undefined })

describe('buildFromRecipe (R3.3)', () => {
  it('[PBT] every recipe builds a valid scene', () => {
    fc.assert(
      fc.property(recipeArb, sizeArb, fc.boolean(), (recipe, size, withPhoto) => {
        const scene = buildFromRecipe(recipe, { size, photo: withPhoto ? photo : undefined })
        expect({ width: scene.width, height: scene.height }).toEqual(size ?? FORMAT_SIZES[recipe.size])
        const first = scene.paths[0]
        expect(first).toBeDefined()
        if (!first) return
        expect(first.feel).toBe(recipe.feel)
        expect(first.points.length).toBeGreaterThanOrEqual(2)
        expect(first.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true)
        expect(first.source).toBeDefined()
        for (const at of recipe.pauses) expect(first.pauses).toContainEqual({ at, seconds: RECIPE_PAUSE_SECONDS })
        expect(first.pauses.every((p, i, all) => p.at >= 0 && p.at <= 1 && (i === 0 || (all[i - 1]?.at ?? 0) <= p.at))).toBe(true)
        // every object rides on a real path, ids are unique
        const pathIds = new Set(scene.paths.map((p) => p.id))
        expect(scene.objects.every((o) => pathIds.has(o.pathId))).toBe(true)
        expect(new Set(scene.objects.map((o) => o.id)).size).toBe(scene.objects.length)
        // every line is there
        const texts = scene.objects.flatMap((o) => (o.kind === 'text' ? [o.text] : []))
        for (const t of recipe.texts) expect(texts).toContain(t)
        if (withPhoto) expect(scene.objects.some((o) => o.kind === 'image' && o.imageId === photo.imageId)).toBe(true)
      }),
    )
  })

  it('the template keeps its look; its path takes the recipe shape', () => {
    const r: Recipe = { size: 'reel', template: 'price-tag-drop', path: 'arc', feel: 'zip', pauses: [], texts: ['₦3,500'] }
    const scene = buildFromRecipe(r)
    const tpl = buildTemplate('price-tag-drop', 'reel')
    expect(scene.background).toBe(tpl.background)
    expect(scene.paths[0]?.id).toBe(tpl.paths[0]?.id)
    expect(scene.paths[0]?.motion).toEqual(tpl.paths[0]?.motion)
    expect(scene.paths[0]?.source?.kind).toBeDefined()
    // the tag's end hold stays
    expect(scene.paths[0]?.pauses).toEqual(tpl.paths[0]?.pauses)
    // the price is replaced, not added
    expect(scene.objects.filter((o) => o.kind === 'text').map((o) => (o.kind === 'text' ? o.text : ''))).toEqual(['₦3,500'])
    expect(scene.objects).toHaveLength(tpl.objects.length)
  })

  it('blank gets the path; extra lines ride on it in a colour that shows', () => {
    const scene = buildFromRecipe({ size: 'post', template: 'blank', path: 'circle', feel: 'glide', pauses: [0.5], texts: ['Hello'] })
    expect(scene.paths).toHaveLength(1)
    const text = scene.objects[0]
    expect(text).toMatchObject({ kind: 'text', text: 'Hello', pathId: scene.paths[0]?.id, fill: '#17121F' })
    const dark = buildFromRecipe({ size: 'reel', template: 'product-reveal', path: 'arc', feel: 'glide', pauses: [], texts: ['New in'] })
    expect(dark.objects.find((o) => o.kind === 'text')).toMatchObject({ fill: '#FFFFFF' })
  })

  it('the photo takes the first picture’s place and size, keeping its own shape', () => {
    const tpl = buildTemplate('product-reveal', 'reel')
    const shoe = tpl.objects[0]
    const scene = buildFromRecipe({ size: 'reel', template: 'product-reveal', path: 'arc', feel: 'glide', pauses: [], texts: [] }, { photo })
    const placed = scene.objects[0]
    expect(scene.objects).toHaveLength(tpl.objects.length)
    if (placed?.kind !== 'image' || shoe?.kind !== 'image') throw new Error('expected pictures')
    expect(placed.imageId).toBe(photo.imageId)
    expect(placed.id).toBe(shoe.id)
    expect(Math.max(placed.width, placed.height)).toBeCloseTo(Math.max(shoe.width, shoe.height), 0)
    expect(placed.width / placed.height).toBeCloseTo(800 / 600, 2)
    expect(placed.name).toBeTruthy()
  })
})
