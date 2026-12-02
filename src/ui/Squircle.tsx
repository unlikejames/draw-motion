import { Fragment, forwardRef, useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react'
import { FIGMA_SMOOTHING, clipPathOf, parseBoxShadow, shadowReach, squirclePath } from './squirclePath'
import type { SquircleRadius, SquircleShadow } from './squirclePath'

type Tag = 'div' | 'section' | 'aside' | 'header' | 'form' | 'span' | 'li' | 'nav'

export interface SquircleStroke {
  readonly width: number
  readonly color: string
  /** SVG dash pattern, e.g. "5 4" */
  readonly dash?: string
}

export interface SquircleProps extends HTMLAttributes<HTMLElement> {
  readonly as?: Tag
  /** The corner radius; unset, the box's own CSS border-radius (each corner) is used. */
  readonly radius?: SquircleRadius
  readonly smoothing?: number
  /** An inside stroke drawn on the same outline (a CSS border would keep square-ish corners). */
  readonly stroke?: SquircleStroke
  /** Drop shadows that follow the outline (clip-path would cut a CSS box-shadow off). 'css': the box's own CSS
   * box-shadow is read and drawn this way (its inset shadows stay CSS). */
  readonly shadows?: readonly SquircleShadow[] | 'css'
  readonly children?: ReactNode
}

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly bx: number
  readonly by: number
  readonly z: string
  /** The box's own CSS zoom (the UI scale): its offsets are in zoomed units, so the shadow takes the same zoom. */
  readonly zoom: number
  readonly r: readonly [number, number, number, number]
  readonly css: readonly SquircleShadow[]
}

const sameBox = (a: Box, b: Box) =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.bx === b.bx && a.by === b.by && a.z === b.z && a.zoom === b.zoom && a.r.join() === b.r.join() && JSON.stringify(a.css) === JSON.stringify(b.css)

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value)
  else if (ref) (ref as { current: T | null }).current = value
}

/**
 * A box with Figma's smoothed corners (figma-squircle, 60% smoothing): the outline is a clip-path that follows the box's
 * size, the stroke an SVG on the same outline, and the shadows an SVG just behind the box that draws only what falls
 * outside it. Pills keep a plain border-radius and do not use this.
 */
export const Squircle = forwardRef<HTMLElement, SquircleProps>(function Squircle(
  { as = 'div', radius, smoothing = FIGMA_SMOOTHING, stroke, shadows, style, children, ...rest },
  ref,
) {
  const el = useRef<HTMLElement | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const id = useId().replace(/:/g, '')

  const fromCss = shadows === 'css'
  const measure = useCallback(() => {
    const node = el.current
    if (!node) return
    // the stroke and the shadow are placed against the box, so a static box becomes relative (it keeps its place); the
    // shadow takes the box's z-index and comes first, so it paints just under it
    if (fromCss) node.style.boxShadow = ''
    const cs = getComputedStyle(node)
    if (cs.position === 'static') node.style.position = 'relative'
    let css: readonly SquircleShadow[] = []
    if (fromCss) {
      // the CSS shadow is read, then drawn on the outline instead (the inset ones stay)
      const parsed = parseBoxShadow(cs.boxShadow)
      css = parsed.outer
      node.style.boxShadow = parsed.inset || 'none'
    }
    const px = (v: string) => parseFloat(v) || 0
    const r = [px(cs.borderTopLeftRadius), px(cs.borderTopRightRadius), px(cs.borderBottomRightRadius), px(cs.borderBottomLeftRadius)] as const
    const next: Box = { x: node.offsetLeft, y: node.offsetTop, w: node.offsetWidth, h: node.offsetHeight, bx: node.clientLeft, by: node.clientTop, z: cs.zIndex, zoom: parseFloat((cs as CSSStyleDeclaration & { zoom?: string }).zoom ?? '1') || 1, r, css }
    setBox((b) => (b && sameBox(b, next) ? b : next))
  }, [fromCss])

  useLayoutEffect(() => {
    measure()
    const node = el.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    if (node.offsetParent) ro.observe(node.offsetParent)
    return () => ro.disconnect()
  }, [measure, rest.className])

  const d = box ? squirclePath(box.w, box.h, radius ?? box.r, smoothing) : ''
  const Comp = as as 'div'
  const clip: CSSProperties = d ? { clipPath: clipPathOf(d) } : {}
  const drawn = fromCss ? (box?.css ?? []) : (shadows ?? [])
  const reach = drawn.length ? shadowReach(drawn) : 0

  return (
    <>
      {drawn.length && box && d ? (
        <svg
          className="dm-sq-shadow"
          aria-hidden="true"
          width={box.w}
          height={box.h}
          style={{ position: 'absolute', left: box.x, top: box.y, overflow: 'visible', pointerEvents: 'none', zIndex: box.z === 'auto' ? undefined : box.z, ...(box.zoom !== 1 ? { zoom: box.zoom } : {}) }}
        >
          <defs>
            <filter id={`${id}-f`} filterUnits="userSpaceOnUse" x={-reach} y={-reach} width={box.w + reach * 2} height={box.h + reach * 2} colorInterpolationFilters="sRGB">
              {/* filter steps must be direct children of <filter>, so each shadow is a fragment */}
              {drawn.map((s, i) => {
                const spread = s.spread ?? 0
                return (
                  <Fragment key={i}>
                    {spread !== 0 ? <feMorphology in="SourceAlpha" operator={spread > 0 ? 'dilate' : 'erode'} radius={Math.abs(spread)} result={`m${i}`} /> : null}
                    <feOffset in={spread !== 0 ? `m${i}` : 'SourceAlpha'} dx={s.x} dy={s.y} result={`o${i}`} />
                    <feGaussianBlur in={`o${i}`} stdDeviation={s.blur / 2} result={`b${i}`} />
                    <feFlood floodColor={s.color} result={`c${i}`} />
                    <feComposite in={`c${i}`} in2={`b${i}`} operator="in" result={`s${i}`} />
                  </Fragment>
                )
              })}
              <feMerge result="all">
                {drawn.map((_, i) => (
                  <feMergeNode key={i} in={`s${drawn.length - 1 - i}`} />
                ))}
              </feMerge>
              {/* like box-shadow, nothing is drawn under the box itself */}
              <feComposite in="all" in2="SourceAlpha" operator="out" />
            </filter>
          </defs>
          <path d={d} fill="#000" filter={`url(#${id}-f)`} />
        </svg>
      ) : null}
      <Comp
        {...rest}
        ref={(node: HTMLElement | null) => {
          el.current = node
          assignRef(ref, node)
        }}
        data-squircle=""
        style={{ ...style, ...clip }}
      >
        {children}
        {stroke && box && d ? (
          <svg
            className="dm-sq-stroke"
            aria-hidden="true"
            width={box.w}
            height={box.h}
            style={{ position: 'absolute', left: -box.bx, top: -box.by, pointerEvents: 'none', zIndex: 6 }}
          >
            {/* twice the width: the clip cuts the outer half off, so it reads as an inside stroke */}
            <path d={d} fill="none" stroke={stroke.color} strokeWidth={stroke.width * 2} strokeDasharray={stroke.dash} />
          </svg>
        ) : null}
      </Comp>
    </>
  )
})
