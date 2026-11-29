// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Squircle } from './Squircle'
import { FIGMA_SMOOTHING, clipPathOf, movePath, parseBoxShadow, ringPath, shadowReach, squirclePath } from './squirclePath'

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number)

describe('squirclePath (figma-squircle, 60% smoothing)', () => {
  it('uses Figma\'s 60% smoothing and gives a closed outline with real numbers for any box', () => {
    expect(FIGMA_SMOOTHING).toBe(0.6)
    const d = squirclePath(720, 120, 20)
    expect(d.trim().startsWith('M')).toBe(true)
    expect(d).toMatch(/Z\s*$/)
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1200 }), fc.integer({ min: 1, max: 900 }), fc.integer({ min: 0, max: 60 }), (w, h, r) => {
        const p = squirclePath(w, h, r)
        expect(p).not.toMatch(/NaN|Infinity/)
        expect(numbers(p).length).toBeGreaterThan(4)
        expect(p).toMatch(/Z\s*$/)
      }),
      { numRuns: 60 },
    )
  })

  it('an empty box has no outline; per-corner radii work (the top bar is 20 / 28 / 28 / 20)', () => {
    expect(squirclePath(0, 10, 4)).toBe('')
    expect(squirclePath(300, 56, [20, 28, 28, 20])).not.toBe(squirclePath(300, 56, 28))
    expect(clipPathOf('M0 0Z')).toBe("path('M0 0Z')")
    expect(clipPathOf('')).toBe('')
  })

  it('the shadow filter reaches past the offset and blur', () => {
    expect(shadowReach([{ x: 0, y: 12, blur: 32, spread: -8, color: '#000' }])).toBeGreaterThanOrEqual(12 + 32)
  })
})

describe('the helpers', () => {
  it('parseBoxShadow reads the browser\'s computed form; inset ones stay CSS', () => {
    expect(parseBoxShadow('rgba(0, 0, 0, 0.5) 0px 20px 48px 0px')).toEqual({ outer: [{ x: 0, y: 20, blur: 48, spread: 0, color: 'rgba(0, 0, 0, 0.5)' }], inset: '' })
    const two = parseBoxShadow('rgba(255, 255, 255, 0.1) 0px 0px 0px 0.5px inset, rgba(0, 0, 0, 0.4) 0px 16px 40px -6px')
    expect(two.inset).toBe('rgba(255, 255, 255, 0.1) 0px 0px 0px 0.5px inset')
    expect(two.outer).toEqual([{ x: 0, y: 16, blur: 40, spread: -6, color: 'rgba(0, 0, 0, 0.4)' }])
    expect(parseBoxShadow('none')).toEqual({ outer: [], inset: '' })
  })

  it('movePath moves only the absolute points; ringPath is the bigger outline then the box\'s own, moved in', () => {
    expect(movePath('M 10 0 c 1 2 3 4 5 6 L 20 5 Z', 6, 6)).toBe('M 16 6 c 1 2 3 4 5 6 L 26 11 Z')
    const ring = ringPath(188, 188, 14, 6)
    expect(ring.startsWith(squirclePath(200, 200, 20))).toBe(true)
    expect(ring.endsWith(movePath(squirclePath(188, 188, 14), 6, 6))).toBe(true)
  })
})

describe('<Squircle>', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    cleanup()
  })

  it('clips the box to the outline, draws the stroke inside and the shadow under it', () => {
    const { container } = render(
      <Squircle className="box" radius={20} stroke={{ width: 1.5, color: '#b9a4f5' }} shadows={[{ x: 0, y: 12, blur: 32, spread: -8, color: 'rgb(41 10 115 / 35%)' }]}>
        hi
      </Squircle>,
    )
    const box = container.querySelector<HTMLElement>('.box')
    // jsdom rewrites the numbers (20.0000 → 20), so compare the start of the outline
    expect(box?.style.clipPath).toMatch(/^path\(["']M 168 0 c 11\.2011 0 16\.8016 0 21\.0798 2\.1799/)
    expect(squirclePath(200, 100, 20).startsWith('M 168 0 c 11.2011')).toBe(true)
    expect(box?.style.position).toBe('relative')
    const stroke = box?.querySelector('.dm-sq-stroke path')
    expect(stroke?.getAttribute('stroke-width')).toBe('3')
    expect(stroke?.getAttribute('stroke')).toBe('#b9a4f5')
    const shadow = container.querySelector('.dm-sq-shadow')
    expect(shadow?.nextElementSibling).toBe(box)
    expect(shadow?.querySelector('feMorphology')?.getAttribute('operator')).toBe('erode')
    expect(shadow?.querySelector('feGaussianBlur')?.getAttribute('stdDeviation')).toBe('16')
    expect(shadow?.getAttribute('aria-hidden')).toBe('true')
    expect(box?.textContent).toBe('hi')
  })

  it("shadows='css' and no radius: the window's own CSS shadow and corners are used", () => {
    const sheet = document.createElement('style')
    sheet.textContent = '.win { border-radius: 38px; box-shadow: rgba(0, 0, 0, 0.5) 0px 20px 48px 0px; }'
    document.head.appendChild(sheet)
    const { container } = render(
      <Squircle className="win" shadows="css">
        w
      </Squircle>,
    )
    const win = container.querySelector<HTMLElement>('.win')
    expect(win?.style.boxShadow).toBe('none')
    const start = squirclePath(200, 100, 38).split(' c ')[0] ?? ''
    expect(start).not.toBe(squirclePath(200, 100, 0).split(' ')[0])
    expect(win?.style.clipPath).toMatch(new RegExp(`^path\\(["']${start}`))
    expect(container.querySelector('.dm-sq-shadow feOffset')?.getAttribute('dy')).toBe('20')
    sheet.remove()
  })

  it('passes the ref and other props through', () => {
    const ref = { current: null as HTMLElement | null }
    const { getByRole } = render(
      <Squircle as="section" ref={ref} radius={38} role="dialog" aria-label="Win">
        x
      </Squircle>,
    )
    expect(ref.current).toBe(getByRole('dialog', { name: 'Win' }))
    expect(ref.current?.tagName).toBe('SECTION')
  })
})
