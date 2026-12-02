import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { headStartMs, lapLengthMs, movingTimeMs, pointAt, preparePath } from '../engine'
import { halfSize } from '../editor/draw/objectHit'
import { FORMAT_SIZES } from '../render/scene'
import type { FormatId, Scene } from '../render/scene'
import { clampObject } from '../store/objectEdits'
import { TEMPLATE_IMAGES } from './images'
import { TEMPLATES, buildTemplate, closestFormat, speedFor, templateImageIds } from './templates'
import type { TemplateId } from './templates'

const FORMATS: FormatId[] = ['reel', 'post', 'wide']
const IDS = TEMPLATES.map((t) => t.id)

/** Every rule a template's scene must keep (R2.1, R2.3). Returns the broken rules (empty when valid). */
function problems(scene: Scene): string[] {
  const out: string[] = []
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x <= scene.width && y <= scene.height
  const pathIds = new Set(scene.paths.map((p) => p.id))
  if (pathIds.size !== scene.paths.length) out.push('path ids repeat')
  if (new Set(scene.objects.map((o) => o.id)).size !== scene.objects.length) out.push('object ids repeat')
  for (const p of scene.paths) {
    if (p.points.length < (p.spot ? 1 : 2)) out.push(`${p.id}: too few points`)
    if (!p.points.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y))) out.push(`${p.id}: a point is not a number`)
    // things may come in from outside the scene (a drop from above, a carousel), but every path is seen in the scene
    const along = p.points.length > 1 ? Array.from({ length: 41 }, (_, i) => pointAt(preparePath(p.points), i / 40)) : p.points
    if (!along.some((q) => inside(q.x, q.y))) out.push(`${p.id}: never inside the scene`)
    if (p.source) out.push(`${p.id}: has editable points`)
    const m = p.motion
    if (!(m.speed >= 0 && m.speed <= 100 && m.spacing >= 0 && m.spacing <= 100 && m.smoothness >= 0 && m.smoothness <= 1)) out.push(`${p.id}: motion out of range`)
    if (!p.pauses.every((q) => q.at >= 0 && q.at <= 1 && q.seconds >= 0 && q.seconds <= 600)) out.push(`${p.id}: a pause out of range`)
  }
  for (const o of scene.objects) {
    if (!pathIds.has(o.pathId)) out.push(`${o.id}: no path`)
    if (JSON.stringify(clampObject(o)) !== JSON.stringify(o)) out.push(`${o.id}: size out of range`)
    const path = scene.paths.find((p) => p.id === o.pathId)
    // (a text's width here is only a rough guess without a real font, so words sliding in are checked by their place only)
    if (!path || path.spot || path.motion.loop || o.kind === 'text') continue
    // where it comes to rest (the end of the path), the whole object is in the scene
    const end = pointAt(preparePath(path.points), path.motion.direction === 'backward' ? 0 : 1)
    const { hw, hh } = halfSize(o)
    if (!(inside(end.x - hw, end.y - hh) && inside(end.x + hw, end.y + hh))) out.push(`${o.id}: not fully in the scene where it stops`)
  }
  return out
}

describe('templates (R2)', () => {
  it('are the five cards of Figma 00, in order, with their names only (no length lines since 28 Nov)', () => {
    expect(TEMPLATES.map((t) => t.name)).toEqual(['Blank canvas', 'New this week', 'Fresh kicks', 'Glow Studio', 'Juicy burgers'])
    for (const t of TEMPLATES) expect(Object.keys(t).sort()).toEqual(['card', 'id', 'name'])
  })

  it('[PBT] every template x format is a valid scene of that format with everything inside it', () => {
    fc.assert(
      fc.property(fc.constantFrom(...IDS), fc.constantFrom(...FORMATS), (id, format) => {
        const scene = buildTemplate(id, format)
        expect([scene.width, scene.height]).toEqual([FORMAT_SIZES[format].width, FORMAT_SIZES[format].height])
        expect(problems(scene)).toEqual([])
      }),
    )
  })

  it('[PBT] a custom size uses the closest format, scaled to fit and centred, still valid', () => {
    fc.assert(
      fc.property(fc.constantFrom(...IDS), fc.integer({ min: 200, max: 4096 }), fc.integer({ min: 200, max: 4096 }), (id, width, height) => {
        const scene = buildTemplate(id, { width, height })
        expect([scene.width, scene.height]).toEqual([width, height])
        expect(problems(scene)).toEqual([])
      }),
    )
    expect(closestFormat({ width: 720, height: 1280 })).toBe('reel')
    expect(closestFormat({ width: 1200, height: 1100 })).toBe('post')
    expect(closestFormat({ width: 2560, height: 1080 })).toBe('wide')
  })

  it('the hero path of each template moves at its pace and loops: 2.8 s (in four steps), 1.4 s, 8 s and 2.2 s', () => {
    const lap = (id: TemplateId) => {
      const p = buildTemplate(id, 'reel').paths.find((q) => !q.spot && q.motion.loop)
      return p ? { s: movingTimeMs(p.motion.speed) / 1000, loop: p.motion.loop } : null
    }
    expect(lap('carousel')?.s).toBeCloseTo(2.8, 0)
    expect(lap('drop')?.s).toBeCloseTo(1.4, 0)
    expect(lap('orbit')?.s).toBeCloseTo(8, 0)
    expect(lap('winding-rise')?.s).toBeCloseTo(2.2, 0)
    for (const id of ['carousel', 'drop', 'orbit', 'winding-rise'] as const) expect(lap(id)?.loop).toBe(true)
    expect(speedFor(3)).toBe(71)
  })

  it('the carousel bags all stop together: each a quarter lap apart, holding at every quarter (Figma 506:9277-9279)', () => {
    for (const format of FORMATS) {
      const path = buildTemplate('carousel', format).paths.find((p) => !p.spot && p.motion.loop)
      if (!path) throw new Error('no bags path')
      const lap = lapLengthMs(path)
      for (const i of [1, 2, 3]) expect(headStartMs(path, i)).toBeCloseTo((i * lap) / 4, -1)
      expect(path.pauses.map((q) => q.at)).toEqual([0.25, 0.5, 0.75, 1])
    }
  })

  it('blank is an empty white scene; the others use the Figma pictures at their own proportions', () => {
    expect(buildTemplate('blank', 'post')).toEqual({ width: 1080, height: 1350, background: '#FFFFFF', paths: [], objects: [] })
    const drop = buildTemplate('drop', 'reel')
    expect(templateImageIds(drop)).toContain(TEMPLATE_IMAGES.sneaker.id)
    expect(templateImageIds(buildTemplate('winding-rise', 'wide'))).toContain(TEMPLATE_IMAGES.burger.id)
  })

  it('each call is a fresh scene (it can be a new starting document)', () => {
    const a = buildTemplate('price-tag-drop', 'reel')
    const b = buildTemplate('price-tag-drop', 'reel')
    expect(a).toEqual(b)
    expect(a).not.toBe(b)
    expect(a.paths[0]).not.toBe(b.paths[0])
  })
})
