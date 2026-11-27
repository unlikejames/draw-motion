// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CUSTOM_MAX, CUSTOM_MIN, helpText, keepRatio, loadLastCustom, parseSide, previewBox, previewLabel, ratioLabel, saveLastCustom, snapSide } from './customSize'
import { CustomSizeWindow } from './CustomSizeWindow'

afterEach(() => cleanup())

function setup(initial = { width: 1200, height: 800 }) {
  const onUse = vi.fn()
  const onClose = vi.fn()
  render(<CustomSizeWindow initial={initial} onUse={onUse} onClose={onClose} />)
  const width = () => screen.getByLabelText('Width in pixels') as HTMLInputElement
  const height = () => screen.getByLabelText('Height in pixels') as HTMLInputElement
  const use = () => screen.getByRole('button', { name: 'Use this size' }) as HTMLButtonElement
  return { onUse, onClose, width, height, use }
}

describe('Custom size rules (Figma 321:6020)', () => {
  it('a side is a whole number from 200 to 3,840; odd rounds up to even', () => {
    expect(parseSide('1200')).toBe(1200)
    expect(parseSide(' 1081 ')).toBe(1082)
    expect(parseSide('3,839')).toBe(3840)
    expect(parseSide('199')).toBeNull()
    expect(parseSide('3841')).toBeNull()
    expect(parseSide('12.5')).toBeNull()
    expect(parseSide('')).toBeNull()
    expect(parseSide('abc')).toBeNull()
  })

  it('[PBT] any accepted side is even and inside the limits, and never more than 1 above what was typed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 20000 }), (n) => {
        const s = parseSide(String(n))
        if (n < CUSTOM_MIN || n > CUSTOM_MAX) expect(s).toBeNull()
        else {
          const v = s as number
          expect(v % 2).toBe(0)
          expect(v).toBeGreaterThanOrEqual(n)
          expect(v - n).toBeLessThanOrEqual(1)
          expect(v).toBeLessThanOrEqual(CUSTOM_MAX)
        }
      }),
    )
  })

  it('snapSide: out of range snaps to the nearest limit, odd rounds up to even, only a non-number is null', () => {
    expect(snapSide('150')).toBe(200)
    expect(snapSide('0')).toBe(200)
    expect(snapSide('9000')).toBe(3840)
    expect(snapSide('1081')).toBe(1082)
    expect(snapSide('3,839')).toBe(3840)
    expect(snapSide('')).toBeNull()
    expect(snapSide('abc')).toBeNull()
    expect(snapSide('12.5')).toBeNull()
  })

  it('[PBT] any whole number snaps to an even side inside the limits; inside them it matches parseSide', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), (n) => {
        const s = snapSide(String(n)) as number
        expect(s % 2).toBe(0)
        expect(s).toBeGreaterThanOrEqual(CUSTOM_MIN)
        expect(s).toBeLessThanOrEqual(CUSTOM_MAX)
        if (n < CUSTOM_MIN) expect(s).toBe(CUSTOM_MIN)
        else if (n > CUSTOM_MAX) expect(s).toBe(CUSTOM_MAX)
        else expect(s).toBe(parseSide(String(n)))
      }),
    )
  })

  it('names the ratio and fits the preview', () => {
    expect(ratioLabel(1200, 800)).toBe('3:2')
    expect(ratioLabel(1920, 1080)).toBe('16:9')
    expect(ratioLabel(1082, 800)).toBe('1.35:1')
    expect(ratioLabel(800, 1082)).toBe('1:1.35')
    expect(previewLabel({ width: 1200, height: 800 })).toBe('1200 × 800 · 3:2')
    expect(previewBox({ width: 1200, height: 800 })).toEqual({ width: 165, height: 110 }) // Figma 321:6284
    expect(helpText(null)).toBe('Between 200 and 3,840 px.')
  })

  it('[PBT] the preview always fits its room and keeps the shape', () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 1920 }), fc.integer({ min: 100, max: 1920 }), (a, b) => {
        const size = { width: a * 2, height: b * 2 }
        const p = previewBox(size)
        expect(p.width).toBeLessThanOrEqual(344)
        expect(p.height).toBeLessThanOrEqual(110)
        if (p.width > 20 && p.height > 20) expect(Math.abs(p.width / p.height - size.width / size.height)).toBeLessThan(0.12 * (size.width / size.height))
      }),
    )
  })

  it('keeps the ratio inside the limits', () => {
    expect(keepRatio('width', 1800, 1.5)).toBe(1200)
    expect(keepRatio('height', 1000, 1.5)).toBe(1500)
    expect(keepRatio('width', 3840, 0.1)).toBe(CUSTOM_MAX)
  })

  it('remembers the last size; a broken memory is ignored', () => {
    const kept = new Map<string, string>()
    const memory = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
    expect(loadLastCustom(memory)).toBeNull()
    saveLastCustom({ width: 1200, height: 800 }, memory)
    expect(loadLastCustom(memory)).toEqual({ width: 1200, height: 800 })
    kept.set('draw-motion:last-custom-size', '{oops')
    expect(loadLastCustom(memory)).toBeNull()
    expect(loadLastCustom({ getItem: () => { throw new Error('private') } })).toBeNull()
  })
})

describe('Custom size window', () => {
  it('shows the title, Width and Height in px, the ratio button, the rule, the preview and the two buttons', () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'Custom size' }).getAttribute('aria-modal')).toBe('true')
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    expect(screen.getAllByText('px')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Keep the ratio' }).getAttribute('aria-pressed')).toBe('false')
    // the preview box, with no caption under it (James, 27 Nov)
    expect(document.querySelector('.dm-customwin__preview .dm-customwin__shape')).not.toBeNull()
    expect(screen.queryByText('1200 × 800 · 3:2')).toBeNull()
    expect(document.querySelector('.dm-customwin__label')).toBeNull()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })

  it('the preview redraws as you type; no rule line and no error message under the boxes (James, 27 Nov)', () => {
    const { width, height, use } = setup()
    fireEvent.change(width(), { target: { value: '1920' } })
    fireEvent.change(height(), { target: { value: '1080' } })
    expect(screen.queryByText('1920 × 1080 · 16:9')).toBeNull()
    const shape = document.querySelector('.dm-customwin__shape') as HTMLElement
    expect([shape.style.width, shape.style.height]).toEqual(['196px', '110px'])
    expect(screen.queryByText(/Between 200 and 3,840/)).toBeNull()
    expect(document.querySelector('.dm-customwin__help')).toBeNull()
    expect(screen.getByRole('dialog').getAttribute('aria-describedby')).toBeNull()
    // too small: no message, and the button still works
    fireEvent.change(height(), { target: { value: '150' } })
    expect(use().disabled).toBe(false)
    expect(height().getAttribute('aria-invalid')).toBe('false')
    // only a box with no number at all turns the button off
    fireEvent.change(height(), { target: { value: '' } })
    expect(use().disabled).toBe(true)
  })

  it('a size out of range snaps to the nearest limit when you leave the box, and the preview follows', () => {
    const { width, height } = setup()
    fireEvent.change(height(), { target: { value: '150' } })
    fireEvent.blur(height())
    expect(height().value).toBe('200')
    fireEvent.change(width(), { target: { value: '9000' } })
    fireEvent.blur(width())
    expect(width().value).toBe('3840')
    const shape = document.querySelector('.dm-customwin__shape') as HTMLElement
    const want = previewBox({ width: 3840, height: 200 })
    expect([shape.style.width, shape.style.height]).toEqual([`${want.width}px`, `${want.height}px`])
    // an odd number shows as the even one it becomes; a number in range is left alone
    fireEvent.change(width(), { target: { value: '1081' } })
    fireEvent.blur(width())
    expect(width().value).toBe('1082')
    fireEvent.change(width(), { target: { value: '1200' } })
    fireEvent.blur(width())
    expect(width().value).toBe('1200')
  })

  it('"Use this size" and Enter snap too, so nobody gets stuck', () => {
    const { width, height, use, onUse } = setup()
    fireEvent.change(width(), { target: { value: '50' } })
    fireEvent.change(height(), { target: { value: '5000' } })
    fireEvent.click(use())
    expect(onUse).toHaveBeenLastCalledWith({ width: 200, height: 3840 })
    expect([width().value, height().value]).toEqual(['200', '3840'])
    fireEvent.change(width(), { target: { value: '99999' } })
    fireEvent.keyDown(width(), { key: 'Enter' })
    expect(onUse).toHaveBeenLastCalledWith({ width: 3840, height: 3840 })
  })

  it('with the ratio kept, the other side follows the snapped number when you leave the box', () => {
    const { width, height } = setup() // 1200 x 800, 3:2
    fireEvent.click(screen.getByRole('button', { name: 'Keep the ratio' }))
    fireEvent.change(width(), { target: { value: '18' } }) // half typed: the height does not jump
    expect(height().value).toBe('800')
    fireEvent.blur(width())
    expect(width().value).toBe('200')
    expect(height().value).toBe('200') // 200 / 1.5 = 133, held at the 200 limit
  })

  it('Enter uses the size, Escape closes, the x and Cancel close', () => {
    const { width, onUse, onClose } = setup()
    fireEvent.keyDown(width(), { key: 'Enter' })
    expect(onUse).toHaveBeenCalledWith({ width: 1200, height: 800 })
    fireEvent.keyDown(width(), { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('keeping the ratio changes the other side as you type', () => {
    const { width, height } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Keep the ratio' }))
    expect(screen.getByRole('button', { name: 'Keep the ratio' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(width(), { target: { value: '1800' } })
    expect(height().value).toBe('1200')
    fireEvent.change(height(), { target: { value: '400' } })
    expect(width().value).toBe('600')
  })

  it('Tab stays inside the window', () => {
    const { width } = setup()
    const use = screen.getByRole('button', { name: 'Use this size' })
    use.focus()
    fireEvent.keyDown(use, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(document.activeElement as Element, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(use)
    expect(width()).toBeTruthy()
  })
})
