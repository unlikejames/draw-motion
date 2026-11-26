// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageStore } from '../render/imageStore'
import { createFakeCtx } from '../render/testCtx'
import { buildTemplate } from '../templates/templates'
import editorCss from './editor.css?raw'
import { TemplateTile } from './TemplateTile'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** Every rule block whose selector names the class `name` exactly (not `name--x` or `name__x`). */
function blocksFor(name: string): { selector: string; body: string }[] {
  const out: { selector: string; body: string }[] = []
  const exact = new RegExp(`\\.${name}(?![\\w-])`)
  for (const m of editorCss.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selector = (m[1] ?? '').trim()
    if (exact.test(selector)) out.push({ selector, body: m[2] ?? '' })
  }
  return out
}

describe('Objects tray tiles keep their size (Figma 287:6183), apart from the template tiles', () => {
  it('only the tray sizes .dm-tile: 66 x 66, so four fit in a row', () => {
    const sized = blocksFor('dm-tile').filter((b) => /(^|[\s;])(width|height)\s*:/.test(b.body))
    expect(sized.map((b) => b.selector)).toEqual(['.dm-tile'])
    expect(sized[0]?.body).toMatch(/width:\s*66px/)
    expect(sized[0]?.body).toMatch(/height:\s*66px/)
    // nothing else gives the tray tile an edge, a background or a pseudo element
    expect(blocksFor('dm-tile').map((b) => b.selector).filter((s) => s !== '.dm-tile' && !/\.dm-tile(--add|__)/.test(s) && !/\.dm-tile[:[]/.test(s))).toEqual([])
  })

  it('the template tiles use their own class, dm-ttile (188 square)', () => {
    render(<TemplateTile size={{ width: 1080, height: 1920 }} scene={buildTemplate('logo-pop', 'reel')} images={new ImageStore()} version={0} playing={false} />)
    expect(document.querySelector('.dm-tile')).toBeNull()
    expect(document.querySelectorAll('[class*="dm-tile"]')).toHaveLength(0)
    expect(document.querySelector('.dm-ttile')).toBeTruthy()
    const own = blocksFor('dm-ttile').find((b) => b.selector === '.dm-ttile')
    expect(own?.body).toMatch(/width:\s*188px/)
  })
})
