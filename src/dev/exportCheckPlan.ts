import { designPlan } from '../../server/mockDesigner'
import { parsePlan, repairPlan } from '../ai/plan'
import type { Plan, PlanObject } from '../ai/plan'
import type { Scene } from '../render/scene'
import type { SceneEdit } from '../store/documentEdits'
import { revealFor, updateLook } from '../store/lookEdits'
import { updateObject } from '../store/objectEdits'
import { setBackgroundColour, setBackgroundKind, setGradientAngle } from '../store/sceneEdits'

/** The stand-in designer's sneaker prompt: wipe, pop, fade, scale, and a hook that leaves early. */
export const CHECK_PROMPT = 'Make a bouncy reel for my new sneakers, 20% off this week'
export const GIF_CHECK_FPS = 15

/** The designer's plan, plus an opacity change on the photo (the designer never sets one; the check needs it). */
export function checkPlan(frame: { width: number; height: number }): Plan {
  const raw = designPlan({ prompt: CHECK_PROMPT, size: 'reel', hasPhoto: true })
  const parsed = parsePlan(JSON.parse(JSON.stringify(raw)))
  if (!parsed) throw new Error('the plan does not parse')
  const withOpacity = { ...parsed, objects: parsed.objects.map((o) => (o.kind === 'photo' ? { ...o, opacityFrom: 0.6, opacityTo: 1 } : o)) }
  return repairPlan(withOpacity, { ...frame, hasPhoto: true }).plan
}

/** The moments to compare, on the GIF's 15 fps grid (so both exports have a frame there): each look under way. */
export function checkTimes(plan: Plan): { label: string; gifFrame: number }[] {
  const texts = plan.objects.filter((o) => o.kind === 'text')
  const hook = texts[0]
  const photo = plan.objects.find((o) => o.kind === 'photo')
  // the last thing to pop in (the "Shop now" button), so the four moments are spread over the scene
  const popLast = [...plan.objects].reverse().find((o) => o.enter === 'pop')
  const snap = (s: number) => Math.round(s * GIF_CHECK_FPS)
  const mid = (o: PlanObject | undefined, at: 'enter' | 'exit') =>
    // a quarter of the way in (half way, an eased wipe is 83% done and the cut is above the letters)
    o ? (at === 'enter' ? o.startAt + o.enterDuration / 4 : o.endAt - o.exitDuration / 2) : plan.duration / 2
  return [
    { label: `hook ${hook?.enter ?? '?'} in`, gifFrame: snap(mid(hook, 'enter')) },
    { label: `photo ${photo?.enter ?? '?'}, scale and opacity`, gifFrame: snap(mid(photo, 'enter')) },
    { label: `hook ${hook?.exit ?? '?'} out (leaves early)`, gifFrame: snap(mid(hook, 'exit')) },
    { label: `button ${popLast?.enter ?? '?'} in`, gifFrame: snap(mid(popLast, 'enter')) },
  ]
}

/** How far two pictures are apart: the mean difference per colour channel (0-255), and the % of clearly different pixels. */
export function difference(a: { width: number; height: number; data: ArrayLike<number> }, b: { data: ArrayLike<number> }): { mean: number; off: number } {
  let sum = 0
  let off = 0
  const n = a.width * a.height
  for (let i = 0; i < a.data.length; i += 4) {
    const dr = Math.abs((a.data[i] ?? 0) - (b.data[i] ?? 0))
    const dg = Math.abs((a.data[i + 1] ?? 0) - (b.data[i + 1] ?? 0))
    const db = Math.abs((a.data[i + 2] ?? 0) - (b.data[i + 2] ?? 0))
    sum += dr + dg + db
    if (Math.max(dr, dg, db) > 48) off++
  }
  return { mean: Math.round((sum / (3 * n)) * 100) / 100, off: Math.round((off / n) * 10000) / 100 }
}

/**
 * The same scene changed by hand, with the very edit functions the manual controls call (docs/design/manual-controls.md):
 * a gradient background with an angle, the photo fades in slowly (Slow takes) and pops out with size and opacity changing,
 * and the hook is bigger, Black, left-aligned, in a see-through yellow, and wipes in from the left.
 */
export function handChanged(scene: Scene): Scene {
  const photo = scene.objects.find((o) => o.kind === 'image')
  const hook = scene.objects.find((o) => o.kind === 'text')
  if (!photo || !hook) throw new Error('the check scene needs a photo and a text')
  const edits: SceneEdit[] = [
    setBackgroundKind('gradient'),
    setBackgroundColour('from', '#FFF1F2'),
    setBackgroundColour('to', '#6B3FD8'),
    setGradientAngle(45),
    updateLook(photo.id, { startAt: 0.5, endAt: 5, enter: revealFor('fade', undefined), enterDuration: 0.8, exit: revealFor('pop', undefined), exitDuration: 0.4, scaleFrom: 0.8, scaleTo: 1.2, opacityFrom: 0.5, opacityTo: 1 }),
    updateObject(hook.id, { fontSize: 120, fontWeight: 900, textAlign: 'left', fill: '#FACC15CC' }),
    updateLook(hook.id, { startAt: 1, endAt: 4.5, enter: revealFor('wipe', undefined), enterDuration: 0.8, exit: revealFor('fade', undefined), exitDuration: 0.4 }),
  ]
  return edits.reduce((s, e) => e(s), scene)
}

/** Four moments for the hand-changed scene, on the GIF grid: each change under way. */
export function handTimes(): { label: string; gifFrame: number }[] {
  const snap = (s: number) => Math.round(s * GIF_CHECK_FPS)
  return [
    { label: 'photo fades in slowly (Slow), size 80%→120%, opacity 50%→100%', gifFrame: snap(0.7) },
    { label: 'hook wipes in from the left, Black, left-aligned, yellow at 80%', gifFrame: snap(1.2) },
    { label: 'gradient at 45°, photo and hook mid-run', gifFrame: snap(3.0) },
    { label: 'photo pops out at 5 s while the hook has gone', gifFrame: snap(4.85) },
  ]
}
