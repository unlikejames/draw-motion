import type { Plan } from './plan'

/** A small valid plan for tests: a hook-less offer line on a still point, and a bold shape riding an arc. */
export const samplePlan: Plan = {
  duration: 6,
  background: { type: 'solid', colors: ['#1C1917'], angle: 0 },
  paths: [
    { id: 'offer', shape: 'point', box: { x: 0.5, y: 0.7, w: 0, h: 0 }, feel: 'glide', speed: 50, loop: false, backAndForth: false, turnWithPath: false, pauses: [] },
    { id: 'hero', shape: 'arc', box: { x: 0.35, y: 0.4, w: 0.3, h: 0.1 }, feel: 'bounce', speed: 60, loop: false, backAndForth: false, turnWithPath: false, pauses: [] },
  ],
  objects: [
    {
      kind: 'text',
      pathId: 'offer',
      text: '20% off',
      style: { size: 12, weight: 800, color: '#FFFFFF', uppercase: true, maxWidth: 76 },
      startAt: 0.5,
      endAt: 5,
      enter: 'pop',
      enterDuration: 0.4,
      exit: 'fade',
      exitDuration: 0.3,
      scaleFrom: 1,
      scaleTo: 1,
      opacityFrom: 1,
      opacityTo: 1,
    },
    { kind: 'photo', pathId: 'hero', size: 40, startAt: 0.2, endAt: 6, enter: 'pop', enterDuration: 0.4, exit: 'none', exitDuration: 0.3, scaleFrom: 1, scaleTo: 1, opacityFrom: 1, opacityTo: 1 },
    { kind: 'shape', pathId: 'hero', shape: 'burst', color: '#FBBF24', size: 40, startAt: 0, endAt: 6, enter: 'fade', enterDuration: 0.4, exit: 'none', exitDuration: 0.3, scaleFrom: 1, scaleTo: 1, opacityFrom: 1, opacityTo: 1 },
  ],
}
