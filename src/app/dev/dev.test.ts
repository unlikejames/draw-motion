import { beforeEach, describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { preparePath, rawPose } from '../../engine'
import { objectsOnPath } from '../../render/scene'
import { DEV_DEFAULTS, DEV_PATH_ID, SAMPLE_IMAGE_URL, loadSampleImage, makeDevScene, sPathPoints } from './devScene'
import { INITIAL_DEV_STATE, MAX_DEV_LOOPS, clampNumber, pickSettings, useDevStore } from './devStore'

describe('makeDevScene', () => {
  const scene = makeDevScene()

  it('is a Reel 9:16 scene at the real size (1080 x 1920)', () => {
    expect([scene.width, scene.height]).toEqual([1080, 1920])
  })

  it('has one path with one pause point in the middle', () => {
    expect(scene.paths).toHaveLength(1)
    expect(scene.paths[0].id).toBe(DEV_PATH_ID)
    expect(scene.paths[0].pauses).toEqual([{ at: 0.5, seconds: 1.5 }])
  })

  it('has three objects on the path: a picture, a shape and text', () => {
    expect(objectsOnPath(scene, DEV_PATH_ID).map((o) => o.kind)).toEqual(['image', 'shape', 'text'])
  })

  it('keeps the path and the objects inside the canvas', () => {
    for (const p of scene.paths[0].points) {
      expect(p.x).toBeGreaterThan(100)
      expect(p.x).toBeLessThan(scene.width - 100)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(scene.height)
    }
  })

  it('starts with the objects already spread along the path (spacing, not bunched)', () => {
    const path = scene.paths[0]
    const prepared = preparePath(path.points)
    const ys = [0, 1, 2].map((i) => rawPose(path, prepared, i, 0).y)
    expect(ys[0]).toBeLessThan(ys[1])
    expect(ys[1]).toBeLessThan(ys[2])
  })

  it('applies every control to the path', () => {
    const custom = makeDevScene({ feel: 'bounce', speed: 90, spacing: 30, loop: false, reverse: true, faceDirection: true, smoothness: 0.8, starStops: true })
    expect(custom.paths[0].feel).toBe('bounce')
    expect(custom.paths[0].motion).toEqual({ speed: 90, spacing: 30, loop: false, reverse: true, faceDirection: true, smoothness: 0.8 })
  })

  it('can switch the pause off for the star only', () => {
    const off = makeDevScene({ ...DEV_DEFAULTS, starStops: false })
    expect(off.paths[0].pauses).toEqual([{ at: 0.5, seconds: 1.5, overrides: { star: { stops: false } } }])
    expect(off.objects.map((o) => o.id)).toContain('star')
    expect(makeDevScene({ ...DEV_DEFAULTS, starStops: true }).paths[0].pauses[0].overrides).toBeUndefined()
  })

  it('with the star pause off, the star passes the stop while the other two hold', () => {
    const off = makeDevScene({ ...DEV_DEFAULTS, starStops: false, spacing: 0, loop: false, smoothness: 0 })
    const path = off.paths[0]
    const prepared = preparePath(path.points)
    const during = 6080 * 0.5 + 600 // speed 40 gives 6080 ms of moving time, so this is inside the pause
    const poses = off.objects.map((o, i) => rawPose(path, prepared, i, during, o.id))
    expect(poses[1].y).toBeGreaterThan(poses[0].y) // the star has moved past the stop
    expect(poses[0]).toEqual(poses[2]) // the picture and the text hold at the same place
  })

  it('makes a fresh scene each time, so changes are never shared', () => {
    expect(makeDevScene()).not.toBe(makeDevScene())
    expect(makeDevScene()).toEqual(makeDevScene())
  })

  it('draws an S: it crosses the middle line going both ways', () => {
    const xs = sPathPoints().map((p) => p.x)
    expect(Math.max(...xs)).toBeGreaterThan(800)
    expect(Math.min(...xs)).toBeLessThan(300)
  })
})

describe('sample image', () => {
  it('is a built-in picture, not an upload', () => {
    expect(SAMPLE_IMAGE_URL.startsWith('data:image/svg+xml')).toBe(true)
  })

  it('loads as a 400 x 400 entry', async () => {
    const fake = { width: 400, height: 400 } as unknown as CanvasImageSource & { width: number; height: number }
    const seen: string[] = []
    const entry = await loadSampleImage(async (src) => {
      seen.push(src)
      return fake
    })
    expect(entry).toEqual({ source: fake, width: 400, height: 400 })
    expect(seen).toEqual([SAMPLE_IMAGE_URL])
  })
})

describe('dev store', () => {
  beforeEach(() => useDevStore.getState().reset())

  it('starts with the defaults, playing, 30 fps and one loop', () => {
    const s = useDevStore.getState()
    expect(pickSettings(s)).toEqual(DEV_DEFAULTS)
    expect([s.playing, s.fps, s.loops]).toEqual([true, 30, 1])
    expect(INITIAL_DEV_STATE.playing).toBe(true)
  })

  it('sets each control', () => {
    const s = useDevStore.getState()
    s.setFeel('zip')
    s.setLoop(false)
    s.setReverse(true)
    s.setFaceDirection(true)
    s.setFps(60)
    s.setPlaying(false)
    expect(useDevStore.getState()).toMatchObject({ feel: 'zip', loop: false, reverse: true, faceDirection: true, fps: 60, playing: false })
  })

  it('reset puts everything back', () => {
    useDevStore.getState().setSpeed(10)
    useDevStore.getState().reset()
    expect(useDevStore.getState().speed).toBe(DEV_DEFAULTS.speed)
  })

  it('[PBT] keeps numbers in range, whatever is typed', () => {
    fc.assert(
      fc.property(fc.double(), (v) => {
        const s = useDevStore.getState()
        s.setSpeed(v)
        s.setSpacing(v)
        s.setSmoothness(v)
        s.setLoops(v)
        const n = useDevStore.getState()
        return (
          n.speed >= 0 && n.speed <= 100 && n.spacing >= 0 && n.spacing <= 100 && n.smoothness >= 0 && n.smoothness <= 1 &&
          Number.isInteger(n.loops) && n.loops >= 1 && n.loops <= MAX_DEV_LOOPS
        )
      }),
    )
  })

  it('clampNumber treats NaN as the low end', () => {
    expect(clampNumber(Number.NaN, 2, 5)).toBe(2)
    expect(clampNumber(9, 2, 5)).toBe(5)
  })
})
