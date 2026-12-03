import { describe, expect, it } from 'vitest'
import css from './motion.css?raw'
import editorCss from './editor.css?raw'

/** Every selector that animates, outside the Reduce Motion block. */
function animated(sheet: string): string[] {
  const body = sheet.split('@media (prefers-reduced-motion: reduce)')[0] ?? ''
  return (body.match(/[^{}]+\{[^}]*\banimation(-name)?:[^}]*\}/g) ?? []).flatMap((r) =>
    (r.split('{')[0].split('*/').pop() ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
}

describe('motion system (James, 3 Dec: Apple-style micro-interactions)', () => {
  it('presses use the individual scale property, so a button keeps its own transform', () => {
    expect(css).toMatch(/:active\s*{\s*scale:\s*0\.96/)
    expect(css).not.toMatch(/:active\s*{[^}]*\btransform:/)
  })

  it('stops every animation and press for Reduce Motion', () => {
    const reduced = css.split('@media (prefers-reduced-motion: reduce)')[1] ?? ''
    for (const sel of animated(css)) {
      if (/^\.dm-(topbar|right|bottombar)$/.test(sel) || /nth-child/.test(sel)) continue // delays only
      expect(reduced, sel).toContain(sel)
    }
    expect(reduced).toMatch(/transition:\s*none/)
    expect(reduced).toMatch(/scale:\s*none/)
  })

  it('opens menus only once they are placed, growing from the side they open on', () => {
    expect(css).toMatch(/\.dm-menu--shown\s*{[^}]*transform-origin:\s*top left/)
    expect(css).toMatch(/\.dm-menu--shown\[data-above='true'\]\s*{\s*transform-origin:\s*bottom left/)
  })

  it('makes menus and drop-downs two steps lighter than the panel', () => {
    expect(editorCss).toMatch(/--dm-menu-fill:\s*#2f2b28/)
    expect(editorCss).toMatch(/\.dm-menu\s*{[^}]*background:\s*var\(--dm-menu-fill\)/)
    expect(editorCss).toMatch(/\.dm-exportpop\s*{[^}]*background:\s*var\(--dm-menu-fill\)/)
    expect(editorCss).toMatch(/\.dm-fontmenu\s*{[^}]*background:\s*var\(--dm-menu-fill\)/)
    // solid, never frosted (James, 3 Dec)
    for (const sel of ['.dm-menu', '.dm-exportpop', '.dm-sizemenu', '.dm-shapemenu', '.dm-fontmenu']) {
      const rule = editorCss.match(new RegExp(sel.replace('.', '\\.') + '\\s*{[^}]*}'))?.[0] ?? ''
      expect(rule, sel).toMatch(/background:\s*var\(--dm-menu-fill\)/)
      expect(rule, sel).not.toMatch(/backdrop-filter/)
    }
  })
})
