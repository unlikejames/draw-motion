import type { Scene } from '../../render/scene'

/**
 * The editor step tour (James, 2026-11-27; Figma 337:6407, 337:8385, 337:10343, 337:12321, 337:14299, bubble 336:7334).
 * Every number here is read from those frames, in Figma units (the editor's chrome is drawn at UI_SCALE, so the tour is too).
 */

export type TourTarget = 'draw' | 'add' | 'image' | 'feel' | 'pause' | 'export'

export interface TourStep {
  target: TourTarget
  title: string
  text: string
  /** Where the bubble sits next to the spotlight ring. */
  side: 'right' | 'left' | 'below'
  /** Space between the ring and the bubble. */
  gap: number
  /** right and left: the bubble's top minus the ring's top. */
  offset: number
  /** right and left: the pointer's tip, down from the bubble's top. below: the pointer is centred. */
  tip: number
  /** The ghost's top-left corner inside the bubble, and whether it is drawn mirrored (steps 1 and 5). */
  ghost: { left: number; top: number; flip: boolean }
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    target: 'draw',
    title: 'Draw how it moves',
    // Figma "Apple look" 11 (400:25646 ring, 400:25648 bubble): the ring round the Draw segment, the bubble 26 to its right
    // and 11 below its top; the pointer points at the ring's middle (Figma's pointer sits 13 px higher, over the bubble's
    // top edge: VISUAL_CHECK)
    text: 'Pick "Draw", then drag on the scene. Your product will follow the line you draw.',
    side: 'right',
    gap: 26,
    offset: 11,
    tip: 10,
    // Figma gives a mirrored layer's x at its right edge (285.76); its left edge is 65.36 less
    ghost: { left: 220.4, top: -30, flip: true },
  },
  {
    // the Image, Text and Shape buttons in the top bar (James, 2 Dec): placed like the Export step, below its target
    target: 'add',
    title: 'Add text, shapes and pictures',
    text: 'Put a picture, words or a shape in the scene. Right-click one to put it on a path.',
    side: 'below',
    gap: 22,
    offset: 0,
    tip: 0,
    ghost: { left: 217.14, top: -32, flip: true },
  },
  {
    target: 'image',
    title: 'Add your product',
    text: 'Click Image and choose your photo. It rides along this path.',
    side: 'left',
    gap: 28,
    offset: 41,
    tip: 26,
    ghost: { left: 216.64, top: -32, flip: false },
  },
  {
    target: 'feel',
    title: 'Pick a feel',
    text: 'Glide, Bounce, Zip or Steady changes how it moves. Try one and watch the scene.',
    side: 'left',
    gap: 28,
    offset: -3.4,
    tip: 40,
    ghost: { left: 216.64, top: -31.6, flip: false },
  },
  {
    target: 'pause',
    title: 'Add a pause',
    text: 'Click a spot on the path and your product stops there for a moment. Great for showing it off.',
    side: 'left',
    gap: 28,
    offset: -14,
    tip: 40,
    ghost: { left: 216.64, top: -32.2, flip: false },
  },
  {
    target: 'export',
    title: 'Play, then export',
    text: 'Press play on the bar below to watch it. When you like it, Export makes your MP4.',
    side: 'below',
    gap: 22,
    offset: 0,
    tip: 0,
    ghost: { left: 217.14, top: -32, flip: true },
  },
]

/** Bubble width, ring spacing and pointer size (Figma 336:7334, 337:8337, 337:8353). */
export const BUBBLE_WIDTH = 300
export const RING_PAD = 6
/** The pointer: a triangle with a 14 base that reaches 9 out of the bubble (3 more are tucked under it). */
export const POINTER = { base: 14, depth: 12, out: 9 }

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** The spotlight ring: the target with RING_PAD around it. */
export function ringBox(target: Box): Box {
  return { x: target.x - RING_PAD, y: target.y - RING_PAD, w: target.w + 2 * RING_PAD, h: target.h + 2 * RING_PAD }
}

/** The four dim rectangles around the ring, covering a window of `view` size (Figma: black at 55%). */
export function dimBoxes(ring: Box, view: { width: number; height: number }): Box[] {
  const bottom = ring.y + ring.h
  const right = ring.x + ring.w
  return [
    { x: 0, y: 0, w: view.width, h: Math.max(0, ring.y) },
    { x: 0, y: bottom, w: view.width, h: Math.max(0, view.height - bottom) },
    { x: 0, y: ring.y, w: Math.max(0, ring.x), h: ring.h },
    { x: right, y: ring.y, w: Math.max(0, view.width - right), h: ring.h },
  ]
}

/** The bubble's top-left corner next to the ring, as in the step's Figma frame. */
export function bubbleAt(step: TourStep, ring: Box): { x: number; y: number } {
  if (step.side === 'right') return { x: ring.x + ring.w + step.gap, y: ring.y + step.offset }
  if (step.side === 'left') return { x: ring.x - step.gap - BUBBLE_WIDTH, y: ring.y + step.offset }
  return { x: ring.x + ring.w / 2 - BUBBLE_WIDTH / 2, y: ring.y + ring.h + step.gap }
}

/** What the tour watches to move on by itself: counts in the scene on the canvas and each path's feel. */
export interface TourProgress {
  paths: number
  images: number
  objects: number
  pauses: number
  feels: Readonly<Record<string, string>>
}

export function progressOf(scene: Scene): TourProgress {
  return {
    paths: scene.paths.length,
    images: scene.objects.filter((o) => o.kind === 'image').length,
    objects: scene.objects.length,
    pauses: scene.paths.reduce((n, p) => n + p.pauses.length, 0),
    feels: Object.fromEntries(scene.paths.map((p) => [p.id, p.feel])),
  }
}

/** True when the user has done the step's action since `start`. Export is watched by its click, not the scene. */
export function stepDone(target: TourTarget, start: TourProgress, now: TourProgress): boolean {
  if (target === 'draw') return now.paths > start.paths
  if (target === 'add') return now.objects > start.objects
  if (target === 'image') return now.images > start.images
  if (target === 'pause') return now.pauses > start.pauses
  if (target === 'feel') return Object.entries(now.feels).some(([id, feel]) => id in start.feels && start.feels[id] !== feel)
  return false
}
