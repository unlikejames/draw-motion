import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { MotionObject, Scene } from '../../render/scene'
import { createEditorStore } from '../../store/editorStore'
import { MAX_FONT_SIZE, MAX_SIDE, OBJECT_SHORTCUTS, SIZE_STEP, TURN_STEP_DEG, nudgeObject, nudged, objectKeyFor } from './objectKeys'
import { MIN_OBJECT_SIZE } from './transformPath'

const photo: MotionObject = { id: 'a', pathId: 'p', kind: 'image', imageId: 'i', width: 200, height: 100 }
const star: MotionObject = { id: 'b', pathId: 'p', kind: 'shape', shape: 'star', size: 80, height: 40, fill: '#000' }
const word: MotionObject = { id: 'c', pathId: 'p', kind: 'text', text: 'SALE', fontSize: 48, fontWeight: 700, fill: '#000' }
const scene: Scene = { width: 1000, height: 1000, background: '#fff', paths: [], objects: [photo, star, word] }
const press = (key: string, mod: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) => ({ key, metaKey: false, ctrlKey: false, ...mod })

describe('keyboard sizing and turning of an object (James, 2026-11-25; keys wired in task 7)', () => {
  it('+ and - make it bigger or smaller, [ and ] turn it left or right; Cmd or Ctrl keeps them for zoom', () => {
    expect(objectKeyFor(press('+'))).toBe('bigger')
    expect(objectKeyFor(press('='))).toBe('bigger')
    expect(objectKeyFor(press('-'))).toBe('smaller')
    expect(objectKeyFor(press('['))).toBe('turnLeft')
    expect(objectKeyFor(press(']'))).toBe('turnRight')
    expect(objectKeyFor(press('+', { metaKey: true }))).toBeNull()
    expect(objectKeyFor(press('-', { ctrlKey: true }))).toBeNull()
    expect(objectKeyFor(press('a'))).toBeNull()
    expect(OBJECT_SHORTCUTS.map((s) => s.keys)).toEqual(['+', '-', '[', ']'])
  })

  it('bigger and smaller keep a picture\'s and a shape\'s proportions; text changes its size', () => {
    const p = nudged(photo, 'bigger')
    expect(p).toMatchObject({ width: 200 * SIZE_STEP, height: 100 * SIZE_STEP })
    const s = nudged(star, 'smaller')
    expect(s).toMatchObject({ size: 80 / SIZE_STEP, height: 40 / SIZE_STEP })
    expect(nudged(word, 'bigger')).toMatchObject({ fontSize: 48 * SIZE_STEP })
  })

  it('never below 8 px or above 4096 px (text: 800)', () => {
    const tiny: MotionObject = { ...photo, width: MIN_OBJECT_SIZE, height: MIN_OBJECT_SIZE }
    expect(nudged(tiny, 'smaller')).toBe(tiny)
    const huge: MotionObject = { ...photo, width: MAX_SIDE, height: 100 }
    expect(nudged(huge, 'bigger')).toBe(huge)
    const big = nudged({ ...word, fontSize: 790 } as MotionObject, 'bigger')
    expect(big.kind === 'text' ? big.fontSize : 0).toBeCloseTo(MAX_FONT_SIZE, 9)
  })

  it('[ and ] turn by 15 degrees, wrapping round; back to 0 removes the field', () => {
    const left = nudged(photo, 'turnLeft')
    expect(left.rotation).toBe(-TURN_STEP_DEG)
    expect(nudged(left, 'turnRight')).not.toHaveProperty('rotation')
    expect(nudged({ ...photo, rotation: 180 } as MotionObject, 'turnRight').rotation).toBe(-165)
  })

  it('each press is one undo step, and only the chosen object changes', () => {
    const store = createEditorStore(scene)
    store.getState().edit(nudgeObject('b', 'bigger'))
    store.getState().edit(nudgeObject('b', 'turnRight'))
    expect(store.getState().undoStack).toHaveLength(2)
    expect(store.getState().document.objects[0]).toBe(photo)
    expect(store.getState().document.objects[2]).toBe(word)
    store.getState().undo()
    store.getState().undo()
    expect(store.getState().document).toEqual(scene)
    expect(nudgeObject('zz', 'bigger')(scene)).toBe(scene)
  })

  it('[PBT] any run of presses keeps sizes in 8-4096 and the turn in -180..180; turning left then right is no change', () => {
    const keys = fc.constantFrom<'bigger' | 'smaller' | 'turnLeft' | 'turnRight'>('bigger', 'smaller', 'turnLeft', 'turnRight')
    fc.assert(
      fc.property(fc.array(keys, { maxLength: 80 }), (run) => {
        let o: MotionObject = star
        for (const k of run) o = nudged(o, k)
        if (o.kind !== 'shape') throw new Error('kind changed')
        expect(Math.min(o.size, o.height ?? o.size)).toBeGreaterThanOrEqual(MIN_OBJECT_SIZE - 1e-9)
        expect(Math.max(o.size, o.height ?? o.size)).toBeLessThanOrEqual(MAX_SIDE + 1e-9)
        expect(o.rotation ?? 0).toBeGreaterThan(-180)
        expect(o.rotation ?? 0).toBeLessThanOrEqual(180)
        expect(nudged(nudged(o, 'turnLeft'), 'turnRight').rotation).toBe(o.rotation)
        expect(o.size / (o.height ?? o.size)).toBeCloseTo(2, 6)
      }),
    )
  })
})
