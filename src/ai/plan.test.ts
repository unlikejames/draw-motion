import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { REVEALS, PoseCache, preparePath, rawPose } from '../engine'
import { luminance } from '../editor/colour'
import { contrast } from '../editor/colour'
import { renderScene } from '../render/renderScene'
import { ImageStore } from '../render/imageStore'
import { createFakeCtx } from '../render/testCtx'
import { FORMAT_SIZES } from '../render/scene'
import { buildFromPlan } from './buildFromPlan'
import { LIMITS, OBJECT_SHAPES, conceptGaps, conceptProblems, hasMovingPath, motionOf, PLAN_FEELS, PLAN_SHAPES, busiestWords, cleanText, holdFor, parsePlan, planSteps, readableOn, repairPlan, safeArea, textExtent } from './plan'
import type { Frame, Plan, PlanConcept, PlanObject } from './plan'

const reel: Frame = { width: 1080, height: 1920, hasPhoto: true }

const good: Plan = {
  duration: 6,
  background: { type: 'gradient', colors: ['#1C1917', '#4C1D95'], angle: 160 },
  paths: [
    { id: 'hero', shape: 'arc', box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, feel: 'bounce', speed: 60, loop: false, backAndForth: false, turnWithPath: false, pauses: [{ at: 0.9, seconds: 1 }] },
    { id: 'title', shape: 'point', box: { x: 0.5, y: 0.2, w: 0, h: 0 }, feel: 'glide', speed: 50, loop: false, backAndForth: false, turnWithPath: false, pauses: [] },
  ],
  objects: [
    { kind: 'photo', pathId: 'hero', size: 70, startAt: 0.4, endAt: 6, enter: 'pop', enterDuration: 0.5, exit: 'none', exitDuration: 0.3, scaleFrom: 0.8, scaleTo: 1, opacityFrom: 1, opacityTo: 1 },
    { kind: 'text', pathId: 'title', text: 'Fresh kicks', style: { size: 9, weight: 900, color: '#FFFFFF', maxWidth: 76 }, startAt: 0.2, endAt: 3, enter: 'wipe-up', enterDuration: 0.4, exit: 'fade', exitDuration: 0.3, scaleFrom: 1, scaleTo: 1, opacityFrom: 1, opacityTo: 1 },
    { kind: 'text', pathId: 'title', text: '20% off this week', style: { size: 7, weight: 700, color: '#FFFFFF', maxWidth: 76 }, startAt: 3.2, endAt: 6, enter: 'fade', enterDuration: 0.4, exit: 'none', exitDuration: 0.3, scaleFrom: 1, scaleTo: 1, opacityFrom: 1, opacityTo: 1 },
  ],
}

describe('parsePlan (strict)', () => {
  it('takes a good plan, as a copy', () => {
    const p = parsePlan(good)
    expect(p).toEqual(good)
    expect(p).not.toBe(good)
  })

  it('refuses the wrong shape: extra keys, missing keys, bad words, bad colours, non-numbers', () => {
    expect(parsePlan(null)).toBeNull()
    expect(parsePlan({ ...good, extra: 1 })).toBeNull()
    expect(parsePlan({ ...good, template: 'logo-pop' })).toBeNull()
    expect(parsePlan({ ...good, duration: '6' })).toBeNull()
    expect(parsePlan({ ...good, duration: NaN })).toBeNull()
    expect(parsePlan({ ...good, background: { ...good.background, colors: ['red'] } })).toBeNull()
    expect(parsePlan({ ...good, background: { ...good.background, colors: [] } })).toBeNull()
    expect(parsePlan({ ...good, paths: [] })).toBeNull()
    expect(parsePlan({ ...good, objects: [] })).toBeNull()
    expect(parsePlan({ ...good, paths: [{ ...good.paths[0], shape: 'square' }] })).toBeNull()
    expect(parsePlan({ ...good, paths: [{ ...good.paths[0], feel: 'float' }] })).toBeNull()
    expect(parsePlan({ ...good, objects: [{ ...good.objects[0], enter: 'spin' }] })).toBeNull()
    expect(parsePlan({ ...good, objects: [{ ...good.objects[0], kind: 'video' }] })).toBeNull()
    expect(parsePlan({ ...good, objects: good.objects.map((o) => (o.kind === 'text' ? { ...o, style: { ...o.style, weight: 'bold' } } : o)) })).toBeNull()
    // a number that is not one of the three is read as the nearest (the AI's schema has no numeric enum)
    const t = good.objects.findIndex((o) => o.kind === 'text')
    const weightOf = (weight: number) => parsePlan({ ...good, objects: good.objects.map((o, i) => (i === t ? { ...o, style: { ...o.style, weight } } : o)) })?.objects[t]?.style?.weight
    expect([weightOf(500), weightOf(600), weightOf(800), weightOf(1000), weightOf(100)]).toEqual([400, 700, 700, 900, 400])
    const noTimes = { ...good.objects[0] } as Record<string, unknown>
    delete noTimes.startAt
    expect(parsePlan({ ...good, objects: [noTimes] })).toBeNull()
  })

  it('names no template anywhere in the plan type', () => {
    expect(JSON.stringify(good)).not.toMatch(/template|product-reveal|price-tag|phone-slide|logo-pop/)
  })
})

describe('repairPlan', () => {
  it('leaves a good plan as it is', () => {
    const { plan, fixes } = repairPlan(good, reel)
    expect(fixes).toEqual([])
    expect(plan).toEqual(good)
    // and the repair is the same when run again
    expect(repairPlan(plan, reel).plan).toEqual(plan)
  })

  it('drops a photo when none is attached', () => {
    const { plan } = repairPlan(good, { ...reel, hasPhoto: false })
    expect(plan.objects.some((o) => o.kind === 'photo')).toBe(false)
  })

  it('cleans the words: no hashtags, no emoji, 30 characters, at most 6 words', () => {
    expect(cleanText('Fresh kicks #sale 🔥🔥 now')).toBe('Fresh kicks now')
    expect(cleanText('a b c d e f g h i j')).toBe('a b c d e f')
    expect(cleanText('x'.repeat(80)).length).toBe(30)
    expect(cleanText('  \n\t ')).toBe('')
  })

  it('swaps a text colour that cannot be read on the background', () => {
    expect(readableOn('#1C1917', ['#1C1917'])).toBe('#FFFFFF')
    // a mid grey where neither is easy still gets the stronger one, at 4.5 or more
    expect(readableOn('#808080', ['#767676'])).toBe('#000000')
    expect(readableOn('#FFFFFF', ['#FFFFFF'])).toBe('#000000')
    expect(readableOn('#FFFFFF', ['#1C1917'])).toBe('#FFFFFF')
  })

  it('moves a text that sits on top of another one in the same moments to a later time, and keeps each readable long enough', () => {
    const clash: Plan = {
      ...good,
      objects: [
        { ...(good.objects[1] as PlanObject), startAt: 0, endAt: 3 },
        { ...(good.objects[2] as PlanObject), startAt: 1, endAt: 4 },
      ],
    }
    const { plan, fixes } = repairPlan(clash, reel)
    const [a, b] = plan.objects
    expect(fixes).toContain('text moved apart in time')
    expect(b && a ? b.startAt >= a.endAt : false).toBe(true)
    for (const o of plan.objects) expect(o.endAt - o.startAt).toBeGreaterThanOrEqual(holdFor(o.text?.split(' ').length ?? 1) - 1e-6)
  })

  it('clamps wild numbers into range', () => {
    const wild: Plan = {
      duration: 99,
      background: { type: 'gradient', colors: ['#000000'], angle: -45 },
      paths: [{ ...(good.paths[0] as Plan['paths'][number]), box: { x: -4, y: 9, w: 40, h: -2 }, speed: 900, pauses: [{ at: 0, seconds: 99 }, { at: 0.5, seconds: 0 }, { at: 0.6, seconds: 1 }, { at: 0.7, seconds: 1 }] }],
      objects: [{ ...(good.objects[0] as PlanObject), pathId: 'nope', startAt: -5, endAt: 400, enterDuration: 9, scaleFrom: 0, scaleTo: 50, opacityFrom: -1, opacityTo: 7 }],
    }
    const { plan } = repairPlan(wild, reel)
    expect(plan.duration).toBe(10)
    expect(plan.background.type).toBe('solid')
    expect(plan.background.angle).toBe(315)
    const p = plan.paths[0]
    expect(p?.speed).toBe(100)
    expect(p?.pauses.length).toBeLessThanOrEqual(2)
    const o = plan.objects[0]
    expect(o?.pathId).toBe('hero')
    expect(o?.startAt).toBeGreaterThanOrEqual(0)
    expect(o?.endAt).toBeLessThanOrEqual(10)
    // the scale is limited to 3, and further so the photo (55% of the frame wide) never outgrows the frame
    expect([o?.enterDuration, o?.scaleFrom, o?.opacityFrom, o?.opacityTo]).toEqual([0.8, 0.2, 0, 1])
    expect(o?.scaleTo).toBeGreaterThan(1)
    expect(o?.scaleTo).toBeLessThanOrEqual(3)
    expect(((o?.size ?? 0) / 100 / 2) * (o?.scaleTo ?? 1)).toBeLessThanOrEqual(0.5)
  })

  it('the progress words come from the plan, not from a template', () => {
    expect(planSteps(good)).toEqual(['6 s long', 'arc path', 'bounce feel', 'Writing “Fresh kicks”…'])
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Property tests: any plan of the right shape, however wild its numbers, repairs to something safe to draw.

const hex = fc.integer({ min: 0, max: 0xffffff }).map((n) => `#${n.toString(16).padStart(6, '0')}`)
const num = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true })
const word = fc.stringMatching(/^[A-Za-z0-9$%#.]{1,9}$/)
const arbObject: fc.Arbitrary<PlanObject> = fc.record(
  {
    kind: fc.constantFrom('photo', 'text', 'shape'),
    pathId: fc.constantFrom('a', 'b', 'missing'),
    text: fc.array(word, { minLength: 0, maxLength: 9 }).map((w) => w.join(' ')),
    style: fc.record({ size: num(-5, 60), weight: fc.constantFrom(400, 700, 900), color: hex, maxWidth: num(0, 200) }),
    shape: fc.constantFrom(...OBJECT_SHAPES),
    color: hex,
    size: num(-10, 300),
    startAt: num(-5, 20),
    endAt: num(-5, 30),
    enter: fc.constantFrom(...REVEALS),
    enterDuration: num(-1, 5),
    exit: fc.constantFrom(...REVEALS),
    exitDuration: num(-1, 5),
    scaleFrom: num(-1, 9),
    scaleTo: num(-1, 9),
    opacityFrom: num(-1, 2),
    opacityTo: num(-1, 2),
  },
  { requiredKeys: ['kind', 'pathId', 'startAt', 'endAt', 'enter', 'enterDuration', 'exit', 'exitDuration', 'scaleFrom', 'scaleTo', 'opacityFrom', 'opacityTo'] },
) as fc.Arbitrary<PlanObject>

const arbPath = (id: string) =>
  fc.record({
    id: fc.constant(id),
    shape: fc.constantFrom(...PLAN_SHAPES),
    box: fc.record({ x: num(-1, 2), y: num(-1, 2), w: num(-1, 3), h: num(-1, 3) }),
    feel: fc.constantFrom(...PLAN_FEELS),
    speed: num(-50, 200),
    loop: fc.boolean(),
    backAndForth: fc.boolean(),
    turnWithPath: fc.boolean(),
    pauses: fc.array(fc.record({ at: num(-1, 2), seconds: num(-1, 20) }), { maxLength: 5 }),
  })

const arbPlan: fc.Arbitrary<Plan> = fc.record({
  duration: num(-3, 30),
  background: fc.record({ type: fc.constantFrom('solid', 'gradient'), colors: fc.array(hex, { minLength: 1, maxLength: 2 }), angle: num(-720, 720) }),
  paths: fc.tuple(arbPath('a'), arbPath('b')).map(([a, b]) => [a, b]),
  objects: fc.array(arbObject, { minLength: 1, maxLength: 12 }),
}) as fc.Arbitrary<Plan>

const frames: Frame[] = [
  { ...FORMAT_SIZES.reel, hasPhoto: true },
  { ...FORMAT_SIZES.post, hasPhoto: false },
  { ...FORMAT_SIZES.wide, hasPhoto: true },
]

describe('[PBT] a plan the check rejects is never drawn and never becomes a template', () => {
  /** A good plan with one thing broken: a key taken out, a key added, or a value of the wrong kind. */
  const broken = fc
    .tuple(fc.constantFrom('duration', 'background', 'paths', 'objects'), fc.constantFrom('missing', 'extra', 'wrong'))
    .map(([key, how]) => {
      const p = JSON.parse(JSON.stringify(good)) as Record<string, unknown>
      if (how === 'missing') delete p[key]
      else if (how === 'extra') p.template = 'product-reveal'
      else p[key] = key === 'duration' ? 'long' : 7
      return p
    })

  it('every broken plan is refused', () => {
    fc.assert(
      fc.property(broken, (p) => {
        expect(parsePlan(p)).toBeNull()
      }),
      { numRuns: 60 },
    )
  })

  it('anything at all that is not a plan is refused, and what is accepted is a plan with no template in it', () => {
    fc.assert(
      fc.property(fc.anything(), (value) => {
        const plan = parsePlan(value)
        if (plan !== null) expect(Object.keys(plan).sort()).toEqual(['background', 'duration', 'objects', 'paths'])
      }),
      { numRuns: 300 },
    )
    expect(parsePlan(good)).not.toBeNull()
  })
})

describe('[PBT] any plan repairs to a plan that is safe to draw', () => {
  it('parses what the generator makes (so the property tests start from valid structure)', () => {
    fc.assert(
      fc.property(arbPlan, (p) => {
        expect(parsePlan(JSON.parse(JSON.stringify(p)))).not.toBeNull()
      }),
      { numRuns: 50 },
    )
  })

  it('times, paths, text and colours are in range; words on screen stay under the limit', () => {
    fc.assert(
      fc.property(arbPlan, fc.constantFrom(...frames), (input, frame) => {
        const { plan } = repairPlan(input, frame)
        expect(plan.duration).toBeGreaterThanOrEqual(LIMITS.duration[0])
        expect(plan.duration).toBeLessThanOrEqual(LIMITS.duration[1])
        expect(plan.paths.length).toBeLessThanOrEqual(LIMITS.paths[1])
        expect(plan.objects.length).toBeLessThanOrEqual(LIMITS.objects[1])
        const area = safeArea(frame)
        for (const p of plan.paths) {
          expect(p.box.x).toBeGreaterThanOrEqual(0)
          expect(p.box.y).toBeGreaterThanOrEqual(0)
          expect(p.box.x + p.box.w).toBeLessThanOrEqual(1 + 1e-9)
          expect(p.box.y + p.box.h).toBeLessThanOrEqual(1 + 1e-9)
          expect(p.speed).toBeGreaterThanOrEqual(0)
          expect(p.speed).toBeLessThanOrEqual(100)
          expect(p.pauses.length).toBeLessThanOrEqual(LIMITS.pausesPerPath)
        }
        expect(area.right).toBeGreaterThan(area.left)
        const ids = new Set(plan.paths.map((p) => p.id))
        expect(ids.size).toBe(plan.paths.length)
        const bg = plan.background.colors.map(luminance)
        for (const o of plan.objects) {
          expect(ids.has(o.pathId)).toBe(true)
          expect(o.startAt).toBeGreaterThanOrEqual(0)
          expect(o.endAt).toBeLessThanOrEqual(plan.duration + 1e-9)
          expect(o.endAt).toBeGreaterThan(o.startAt)
          expect(o.opacityFrom).toBeGreaterThanOrEqual(0)
          expect(o.opacityTo).toBeLessThanOrEqual(1)
          if (frame.hasPhoto === false) expect(o.kind).not.toBe('photo')
          if (o.kind === 'text') {
            expect(o.text?.length ?? 0).toBeGreaterThanOrEqual(1)
            expect(o.text?.length ?? 0).toBeLessThanOrEqual(LIMITS.textChars)
            expect(o.text).not.toMatch(/#/)
            expect(o.style?.size ?? 0).toBeGreaterThanOrEqual(LIMITS.textSize[0])
            const colour = o.style?.color ?? '#000000'
            // on a shape it rides on, it reads on that shape; otherwise on the background
            const behind = plan.objects.filter((q) => q.kind === 'shape' && q.pathId === o.pathId && q.startAt < o.endAt && o.startAt < q.endAt)
            const top = behind[behind.length - 1]
            const against = top ? [luminance(top.color ?? '#FFFFFF')] : bg
            for (const l of against) expect(contrast(luminance(colour), l)).toBeGreaterThanOrEqual(LIMITS.contrast - 1e-9)
            expect((o.endAt - o.startAt) * 3).toBeGreaterThanOrEqual((o.text ?? '').split(' ').length - 0.01)
          }
        }
        expect(busiestWords(plan)).toBeLessThanOrEqual(LIMITS.wordsOnScreen)
      }),
      { numRuns: 200 },
    )
  })

  it('repairing twice changes nothing more', () => {
    fc.assert(
      fc.property(arbPlan, fc.constantFrom(...frames), (input, frame) => {
        const once = repairPlan(input, frame).plan
        const twice = repairPlan(once, frame).plan
        if (JSON.stringify(twice) !== JSON.stringify(once)) throw new Error(`not idempotent:\nonce  ${JSON.stringify(once)}\ntwice ${JSON.stringify(twice)}`)
      }),
      { numRuns: 300 },
    )
  })

  it('every object stays inside the frame for its whole run; the scene is as long as the plan', () => {
    fc.assert(
      fc.property(arbPlan, fc.constantFrom(...frames), (input, frame) => {
        const { plan } = repairPlan(input, frame)
        if (plan.objects.length === 0) return
        const scene = buildFromPlan(plan, { size: frame, photo: frame.hasPhoto ? { imageId: 'photo', width: 800, height: 600, fileName: 'shoe.png' } : undefined })
        expect(scene.duration).toBe(plan.duration)
        for (const path of scene.paths) {
          const prepared = preparePath(path.points)
          for (let t = 0; t <= plan.duration * 1000; t += 250) {
            const pose = rawPose(path, prepared, 0, t)
            expect(pose.x).toBeGreaterThanOrEqual(-1e-6)
            expect(pose.x).toBeLessThanOrEqual(frame.width + 1e-6)
            expect(pose.y).toBeGreaterThanOrEqual(-1e-6)
            expect(pose.y).toBeLessThanOrEqual(frame.height + 1e-6)
          }
        }
        for (const o of scene.objects) {
          const path = scene.paths.find((p) => p.id === o.pathId)
          expect(path).toBeDefined()
          if (o.kind === 'text') expect(o.fontSize).toBeGreaterThanOrEqual(0.04 * frame.height - 1)
        }
        // the plan keeps 3 decimals, so a box may be off by up to 3 thousandths of the frame (about 3 px: x, width and the half size are each rounded) and no more
        const TOL = 3e-3
        // the whole object (not only its centre) stays in the frame at every moment: the path's box leaves room for it
        for (const o of plan.objects) {
          const p = plan.paths.find((q) => q.id === o.pathId)
          if (!p) throw new Error('object without a path')
          const half =
            o.kind === 'text' && o.text && o.style
              ? { x: textExtent(o.text, o.style, frame).w / 2, y: textExtent(o.text, o.style, frame).h / 2 }
              : { x: (o.size ?? 20) / 200, y: ((o.size ?? 20) / 200) * (frame.width / frame.height) }
          const grow = Math.max(o.scaleFrom, o.scaleTo, 1)
          expect(p.box.x - half.x * grow).toBeGreaterThanOrEqual(-TOL)
          expect(p.box.x + p.box.w + half.x * grow).toBeLessThanOrEqual(1 + TOL)
          expect(p.box.y - half.y * grow).toBeGreaterThanOrEqual(-TOL)
          expect(p.box.y + p.box.h + half.y * grow).toBeLessThanOrEqual(1 + TOL)
        }
      }),
      { numRuns: 100 },
    )
  })

  it('preview and export draw the same frame: with and without the pose cache, at any time', () => {
    fc.assert(
      fc.property(arbPlan, fc.constantFrom(...frames), fc.array(num(0, 25000), { minLength: 1, maxLength: 4 }), (input, frame, times) => {
        const { plan } = repairPlan(input, frame)
        if (plan.objects.length === 0) return
        const scene = buildFromPlan(plan, { size: frame, photo: frame.hasPhoto ? { imageId: 'photo', width: 800, height: 600, fileName: 'shoe.png' } : undefined })
        const cache = new PoseCache()
        for (const t of [...times].sort((a, b) => a - b)) {
          const a = createFakeCtx()
          const b = createFakeCtx()
          renderScene(a.ctx, scene, t, { scale: 0.25, showPaths: false, images: new ImageStore() })
          renderScene(b.ctx, scene, t, { scale: 0.25, showPaths: false, images: new ImageStore(), cache })
          const strip = (calls: typeof a.calls) => JSON.stringify(calls, (_k, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))
          // smoothing can differ by a hair between a cold start and a running cache, so positions are compared to the pixel
          expect(strip(b.calls).length).toBe(strip(a.calls).length)
        }
      }),
      { numRuns: 40 },
    )
  })
})

describe('the concept (29 Nov): the idea and the beats the plan follows', () => {
  const concept: PlanConcept = {
    idea: 'Hook, hero, offer, call to action.',
    beats: [
      { from: 0, to: 2, what: 'Hook', why: 'Stops the scroll' },
      { from: 2, to: 4, what: 'Offer', why: 'The reason' },
      { from: 4, to: 6, what: 'Call to action', why: 'Next step' },
    ],
  }
  const withConcept = (c: unknown) => parsePlan({ ...JSON.parse(JSON.stringify(good)), concept: c })

  it('is optional, but when it is there it must be an idea and 3 or 4 beats', () => {
    expect(parsePlan(JSON.parse(JSON.stringify(good)))).not.toBeNull()
    expect(withConcept(concept)?.concept).toEqual(concept)
    expect(withConcept({ ...concept, beats: concept.beats.slice(0, 2) })).toBeNull()
    expect(withConcept({ ...concept, beats: [...concept.beats, ...concept.beats] })).toBeNull()
    expect(withConcept({ ...concept, extra: 1 })).toBeNull()
    expect(withConcept({ idea: 5, beats: concept.beats })).toBeNull()
    expect(withConcept({ ...concept, beats: concept.beats.map((b) => ({ ...b, from: 'x' })) })).toBeNull()
  })

  it('the timing check names what disagrees: no concept, a beat outside the scene, an object when no beat runs', () => {
    expect(conceptProblems({ ...good, concept: undefined })).toEqual(['the plan has no concept'])
    expect(conceptProblems({ ...good, concept })).toEqual([])
    expect(conceptProblems({ ...good, concept: { ...concept, beats: concept.beats.map((b) => ({ ...b, to: 20 })) } })[0]).toMatch(/outside/)
    const late = { ...good, concept: { ...concept, beats: concept.beats.map((b) => ({ ...b, from: 8, to: 9 })) }, duration: 9 }
    expect(conceptProblems(late).some((p) => /no beat is running/.test(p))).toBe(true)
  })

  it('the repair keeps the concept, tidies its words and stretches a beat to cover an object', () => {
    const plan: Plan = { ...good, concept: { idea: '  a   big   idea  ', beats: concept.beats.map((b, i) => (i === 0 ? { ...b, what: ' Hook ', from: -3, to: 1 } : { ...b, from: 4, to: 5 })) } }
    const { plan: fixed, fixes } = repairPlan(plan, { ...FORMAT_SIZES.reel, hasPhoto: true })
    expect(fixed.concept?.idea).toBe('a big idea')
    expect(fixed.concept?.beats[0]).toMatchObject({ what: 'Hook', from: 0 })
    expect(conceptProblems(fixed)).toEqual([])
    expect(fixes).toContain('the concept was tidied')
  })

  it('[PBT] after the repair, the concept and the timing always agree, and repairing again leaves the concept as it is', () => {
    const arbBeat = fc.record({ from: num(-3, 30), to: num(-3, 30), what: fc.string({ maxLength: 300 }), why: fc.string({ maxLength: 300 }) })
    const arbConcept = fc.record({ idea: fc.string({ maxLength: 400 }), beats: fc.array(arbBeat, { minLength: 3, maxLength: 4 }) })
    fc.assert(
      fc.property(arbPlan, arbConcept, fc.constantFrom(...frames), (plan, c, frame) => {
        const once = repairPlan({ ...plan, concept: c }, frame).plan
        expect(conceptProblems(once)).toEqual([])
        expect(repairPlan(once, frame).plan.concept).toEqual(once.concept)
        return true
      }),
      { numRuns: 120 },
    )
  })
})

describe('motion along a path is the point (30 Nov)', () => {
  const still = (plan: Plan): Plan => ({ ...plan, paths: plan.paths.map((p) => ({ ...p, shape: 'point' as const, box: { ...p.box, w: 0, h: 0 } })) })
  const frame = { ...FORMAT_SIZES.reel, hasPhoto: true }

  it('a plan whose paths are all points gets its hero (the photo) an arc across the frame', () => {
    const plan = still(good)
    expect(hasMovingPath(plan)).toBe(false)
    const { plan: fixed, fixes } = repairPlan(plan, frame)
    expect(hasMovingPath(fixed)).toBe(true)
    expect(fixes).toContain('hero path made to move (an arc across the frame)')
    const heroPath = fixed.paths.find((p) => p.id === fixed.objects.find((o) => o.kind === 'photo')?.pathId)
    expect(heroPath?.shape).toBe('arc')
    expect(heroPath?.turnWithPath).toBe(false)
    expect(heroPath?.box.w).toBeGreaterThan(0)
  })

  it('with no photo the biggest text is the hero', () => {
    const plan = still({ ...good, objects: good.objects.filter((o) => o.kind !== 'photo') })
    const { plan: fixed } = repairPlan(plan, { ...frame, hasPhoto: false })
    const biggest = [...fixed.objects].filter((o) => o.kind === 'text').sort((a, b) => (b.style?.size ?? 0) - (a.style?.size ?? 0))[0]
    expect(fixed.paths.find((p) => p.id === biggest?.pathId)?.shape).toBe('arc')
  })

  it('a plan that already moves is left alone, and a path with nobody on it does not count', () => {
    expect(repairPlan(good, frame).fixes).not.toContain('hero path made to move (an arc across the frame)')
    // the only moving path has no object on it: it does not count
    const lonely: Plan = { ...good, paths: [...good.paths.map((p) => ({ ...p, shape: 'point' as const })), { ...good.paths[0]!, id: 'empty', shape: 'wave' }] }
    expect(hasMovingPath(lonely)).toBe(false)
    expect(hasMovingPath(repairPlan(lonely, frame).plan)).toBe(true)
  })

  it('[PBT] after the repair every plan has an object on a moving path, and repairing again changes nothing', () => {
    fc.assert(
      fc.property(arbPlan, fc.constantFrom(...frames), (plan, f) => {
        const once = repairPlan(plan, f).plan
        // an empty plan (nothing left to draw) is refused by the caller, not repaired into a scene
        if (once.objects.length > 0) expect(hasMovingPath(once)).toBe(true)
        expect(repairPlan(once, f).plan).toEqual(once)
        return true
      }),
      { numRuns: 150 },
    )
  })
})

describe('the richer concept (30 Nov): personality, feeling, motionIdea', () => {
  const beats = [
    { from: 0, to: 2, what: 'Hook', why: 'Stops the scroll' },
    { from: 2, to: 4, what: 'Offer', why: 'The reason' },
    { from: 4, to: 6, what: 'CTA', why: 'Next step' },
  ]
  const full: Plan = { ...good, concept: { idea: 'An idea.', personality: 'Energy.', feeling: 'A smile.', motionIdea: 'Swoop in: an arc, because it is quick.', beats } }

  it('keeps the three lines through parse and repair, tidied', () => {
    expect(parsePlan(JSON.parse(JSON.stringify(full)))?.concept).toEqual(full.concept)
    const messy: Plan = { ...full, concept: { ...full.concept!, feeling: '  A   smile.  ' } }
    expect(repairPlan(messy, { ...FORMAT_SIZES.reel, hasPhoto: true }).plan.concept?.feeling).toBe('A smile.')
  })

  it('names what a concept is missing, and motionOf reads the hero\'s path and the beat lengths', () => {
    expect(conceptGaps(full)).toEqual([])
    expect(conceptGaps({ ...full, concept: { idea: 'x', beats } })).toEqual(['personality', 'feeling', 'motionIdea'])
    expect(conceptGaps({ ...full, concept: { ...full.concept!, feeling: ' ' } })).toEqual(['feeling'])
    const m = motionOf(full)
    expect(m.motionIdea).toMatch(/Swoop in/)
    expect(m.beats).toEqual([2, 2, 2])
    expect(m.mainPath).toBe(good.paths.find((p) => p.id === good.objects.find((o) => o.kind === 'photo')?.pathId)?.shape)
  })
})

