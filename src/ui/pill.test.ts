import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pillSpacing } from './pill'

const css = readFileSync(new URL('../editor/editor.css', import.meta.url), 'utf8')

describe('the shared pill (James, 28 Nov)', () => {
  it('a 32 px chip, Medium 13/16, 16 px icon: 8 on the icon side, 16.4 on the label side, 9.7 between', () => {
    const s = pillSpacing({ h: 32, fontSize: 13, lineHeight: 16, icon: 16 })
    expect(s.iconSide).toBeCloseTo(8, 5)
    expect(s.labelSide).toBeCloseTo(16.43, 2)
    expect(s.gap).toBeCloseTo(9.73, 1)
    expect(s.radius).toBe(16)
  })

  it('a 48 px main button, Medium 15/18, 20 px icon', () => {
    const s = pillSpacing({ h: 48, fontSize: 15, lineHeight: 18, icon: 20 })
    expect(s.py).toBe(15)
    expect(s.radius).toBe(24)
    expect(s.iconSide).toBeCloseTo(14, 5)
    expect(s.labelSide).toBeCloseTo(15 + 24 * (1 - Math.PI / 4), 5)
    expect(s.gap).toBe(15)
  })

  it('the stylesheet uses the same sums', () => {
    const rule = css.slice(css.indexOf('.dm-pill {'), css.indexOf('}', css.indexOf('.dm-pill {')))
    expect(rule).toMatch(/--py:\s*calc\(\(var\(--h\) - 1lh\) \/ 2\)/)
    expect(rule).toMatch(/--px:\s*1em/)
    expect(rule).toMatch(/--pill:\s*calc\(var\(--py\) \+ 0\.5lh\)/)
    expect(rule).toMatch(/gap:\s*max\(var\(--py\), var\(--px\) - \(1lh - 1cap\) \/ 2\)/)
    expect(css).toMatch(/\.dm-pill > \.dm-pill__icon:first-child \{\s*margin-inline-start:\s*calc\(\(var\(--h\) - var\(--icon\)\) \/ 2 - var\(--px\)\)/)
    expect(css).toMatch(/\.dm-pill > \.dm-pill__label:last-child \{\s*margin-inline-end:\s*calc\(var\(--r\) \* \(1 - pi \/ 4\) \* var\(--r\) \/ var\(--pill\)\)/)
    expect(css).not.toMatch(/corner-shape/)
  })
})
