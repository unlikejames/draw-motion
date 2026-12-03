import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useEditorStoreApi } from '../../store/StoreContext'
import { UI_SCALE } from '../../editor/uiScale'
import { addShapePath } from '../../editor/ToolsPanel'
import ghost from './assets/tour-ghost.svg'
import { BUBBLE_WIDTH, POINTER, TOUR_STEPS, bubbleAt, progressOf, ringBox, stepDone } from './tourSteps'
import type { Box, TourProgress } from './tourSteps'

/** Anything that covers the editor (a window on the shared dim, the Export popover): the tour waits behind it. */
const COVERED = '.dm-dim, .dm-exportpop'

interface Seen {
  ring: Box | null
  covered: boolean
  view: { width: number; height: number }
}

function same(a: Seen, b: Seen): boolean {
  const r = (x: Box | null) => (x ? `${Math.round(x.x * 4)},${Math.round(x.y * 4)},${Math.round(x.w * 4)},${Math.round(x.h * 4)}` : '')
  return r(a.ring) === r(b.ring) && a.covered === b.covered && a.view.width === b.view.width && a.view.height === b.view.height
}

/** Measures the step's target in Figma units (screen pixels / UI_SCALE), every frame while the tour is open. */
function measure(target: string): Seen {
  const view = { width: window.innerWidth / UI_SCALE, height: window.innerHeight / UI_SCALE }
  const covered = document.querySelector(COVERED) !== null
  const el = document.querySelector(`[data-tour="${target}"]`)
  if (!el) return { ring: null, covered, view }
  const r = el.getBoundingClientRect()
  return { ring: ringBox({ x: r.left / UI_SCALE, y: r.top / UI_SCALE, w: r.width / UI_SCALE, h: r.height / UI_SCALE }), covered, view }
}

/**
 * The editor tips (James, 3 Dec, Figma 617:13979: "Tour tip — Apple version", after Apple's TipKit): one small tip at a
 * time beside its target, with a pointer. Each moves on by itself when the user does it (a path drawn, something added, a
 * feel picked, a pause added, Export opened); there is no count, no dots, no Skip or Next, and no dim: the editor stays
 * usable around it. The × closes that tip only and the next one shows (James, 3 Dec); after the last, the tips are done. The ghost says hello on the first tip only. It waits while a window or
 * the Export popover is open, and is never part of an export (the export draws the scene only).
 */
export function EditorTour({ onDone }: { onDone: () => void }) {
  const store = useEditorStoreApi()
  const [at, setAt] = useState(0)
  const step = TOUR_STEPS[at] ?? TOUR_STEPS[0]
  const start = useRef<TourProgress>(progressOf(store.getState().document))
  const [seen, setSeen] = useState<Seen>(() => measure(step.target))

  // The starter Arc the tour added, if it did (James, 27 Nov).
  const starter = useRef<string | null>(null)

  /**
   * Skip, or Done on the last step: the tour takes back what it added itself, so a blank project is a blank white scene
   * again. The starter Arc goes, with no undo step left behind. Never the user's own work: their paths stay, and if they
   * put an object or a pause on the starter Arc it has become theirs and stays too.
   */
  const finish = useCallback(() => {
    const id = starter.current
    starter.current = null
    const path = id ? store.getState().document.paths.find((p) => p.id === id) : undefined
    const used = path ? path.pauses.length > 0 || store.getState().document.objects.some((o) => o.pathId === path.id) : true
    if (id && !used) store.getState().forgetPath(id)
    onDone()
  }, [onDone, store])

  const go = useCallback(
    (next: number) => {
      if (next >= TOUR_STEPS.length) return finish()
      start.current = progressOf(store.getState().document)
      setAt(next)
    },
    [finish, store],
  )

  // Steps 2 to 4 point into the Path panel, so all five steps always show (James, 27 Nov): with a path, select it (the
  // selected one, or the first); with none at all (a blank canvas, Next on step 1 without drawing), add the starter Arc,
  // the same one the Arc preset adds, in the middle of the scene and selected. It is a normal path: one undo removes it.
  useLayoutEffect(() => {
    if (step.target === 'draw' || step.target === 'export' || document.querySelector(`[data-tour="${step.target}"]`)) return
    const { document: scene, selectedPathId } = store.getState()
    const path = scene.paths.find((p) => p.id === selectedPathId) ?? scene.paths[0]
    // selecting the path also closes an object's card, so the Path panel shows
    if (path) store.getState().selectPath(path.id)
    else {
      addShapePath(store, 'arc')
      starter.current = store.getState().selectedPathId
    }
  }, [step, store])

  // Follow the target as panels change (every frame, and whenever the page changes) and the window resizes.
  useEffect(() => {
    let frame = 0
    const update = () => {
      const now = measure(step.target)
      setSeen((was) => (same(was, now) ? was : now))
    }
    const tick = () => {
      update()
      frame = requestAnimationFrame(tick)
    }
    if (typeof requestAnimationFrame === 'function') tick()
    else update()
    const changes = new MutationObserver(update)
    changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', update)
    return () => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
      changes.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [step])

  // Move on when the step is done in the scene (a path drawn, an image added, a feel picked, a pause added).
  useEffect(
    () =>
      store.subscribe((state) => {
        if (stepDone(step.target, start.current, progressOf(state.document))) go(at + 1)
      }),
    [store, step, at, go],
  )

  // A click on a feel (even the one already picked) finishes step 3; opening Export finishes the tour.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null
      if (step.target === 'feel' && el?.closest('.dm-feel')) go(at + 1)
      if (step.target === 'export' && el?.closest('[data-tour="export"]')) onDone()
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [step, at, go, onDone])

  if (seen.covered || !seen.ring) return null
  const ring = seen.ring
  const bubble = bubbleAt(step, ring)
  const pointer: CSSProperties =
    step.side === 'below'
      ? { left: BUBBLE_WIDTH / 2 - POINTER.base / 2, top: -POINTER.out, width: POINTER.base, height: POINTER.depth }
      : { [step.side === 'right' ? 'left' : 'right']: -POINTER.out, top: step.tip - POINTER.base / 2, width: POINTER.depth, height: POINTER.base }
  const titleId = 'dm-tour-title'

  return (
    <div className="dm-tour" data-step={at + 1}>
      <div
        className={at === 0 ? 'dm-tour__bubble dm-tour__bubble--hello' : 'dm-tour__bubble'}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby="dm-tour-text"
        style={{ left: bubble.x, top: bubble.y }}
      >
        <span className={`dm-tour__pointer dm-tour__pointer--${step.side}`} style={pointer} aria-hidden="true" />
        {at === 0 ? <img className="dm-tour__ghostimg" src={ghost} alt="" width={40} height={39} aria-hidden="true" /> : null}
        <div className="dm-tour__words">
          <h2 id={titleId} className="dm-tour__title">
            {step.title}
          </h2>
          <p id="dm-tour-text" className="dm-tour__text">
            {step.text}
          </p>
        </div>
        <button type="button" className="dm-tour__close" aria-label="Close this tip" onClick={() => go(at + 1)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M7 7l6 6M13 7l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}
