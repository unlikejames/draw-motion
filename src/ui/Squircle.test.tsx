// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Squircle } from './Squircle'
import { FIGMA_SMOOTHING, clipPathOf, shadowReach, squirclePath } from './squirclePath'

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
