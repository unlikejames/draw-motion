// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import clouds from '../assets/night-sky-clouds.svg?raw'
import { NightSky } from './NightSky'
import { SKY_DESIGN_WIDTH, pieceStyle, placePiece } from './skyLayout'
import { SKY_PIECES } from './skyPieces'

afterEach(cleanup)

const moon = SKY_PIECES.find((p) => p.kind === 'moon')
if (!moon) throw new Error('no moon in the sky')

describe('night sky: only the clouds stretch', () => {
  it('the cloud file has the three cloud layers and nothing else, and may stretch', () => {
    expect(clouds).toContain('preserveAspectRatio="none"')
    expect((clouds.match(/<path /g) ?? []).length).toBe(3)
    expect(clouds).not.toMatch(/Moon|Star|Sparkle|Bat/)
  })

  it('the sky has every Figma piece: the moon, 14 stars, 3 sparkles and 2 bats', () => {
    const count = (kind: string) => SKY_PIECES.filter((p) => p.kind === kind).length
    expect([count('moon'), count('star'), count('sparkle'), count('bat')]).toEqual([1, 14, 3, 2])
  })

  it.each([1280, 1440, 1920])('at %i wide the moon keeps its Figma width and height, and its distance from the right edge', (windowWidth) => {
    const width = windowWidth / 0.9 // the sky is drawn at the 0.9 UI scale, so it is this wide in its own units
    const box = placePiece(moon, width)
    expect(box.width).toBeCloseTo(96.474609375, 9)
    expect(box.height).toBeCloseTo(100.458984375, 9)
    expect(box.width / box.height).toBeCloseTo(moon.w / moon.h, 12)
    expect(width - (box.left + box.width)).toBeCloseTo(SKY_DESIGN_WIDTH - moon.x - moon.w, 9)
  })

  it('[PBT] at any width no piece is stretched, and stars and bats keep their share of the width', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1000, max: 4000 }), (width) => {
        for (const p of SKY_PIECES) {
          const box = placePiece(p, width)
          expect([box.width, box.height, box.top]).toEqual([p.w, p.h, p.y])
          if (p.kind !== 'moon') expect((box.left + box.width / 2) / width).toBeCloseTo((p.x + p.w / 2) / SKY_DESIGN_WIDTH, 9)
        }
      }),
    )
  })

  it('at 1440 every piece is exactly where Figma has it', () => {
    for (const p of SKY_PIECES) expect(placePiece(p, SKY_DESIGN_WIDTH).left).toBeCloseTo(p.x, 9)
  })

  it('is drawn with each piece at its own size: the moon from the right, the rest by share of the width', () => {
    const { container } = render(<NightSky />)
    const m = container.querySelector('[data-piece="Moon"]') as SVGElement
    expect(m.getAttribute('width')).toBe(String(moon.w))
    expect(m.getAttribute('height')).toBe(String(moon.h))
    expect(parseFloat(m.style.right)).toBeCloseTo(SKY_DESIGN_WIDTH - moon.x - moon.w, 2)
    expect(m.style.left).toBe('')
    expect(container.querySelectorAll('.dm-sky__piece')).toHaveLength(SKY_PIECES.length)
    const bat = SKY_PIECES.find((p) => p.id === 'Bat')
    if (!bat) throw new Error('no bat')
    expect(pieceStyle(bat).left).toBe(`calc(${((bat.x + bat.w / 2) / SKY_DESIGN_WIDTH) * 100}% - ${bat.w / 2}px)`)
  })
})
