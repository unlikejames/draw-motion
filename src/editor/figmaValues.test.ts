import { describe, expect, it } from 'vitest'
import css from './editor.css?raw'
import { LABEL_SPACE } from './canvas/view'
import { makeSampleScene } from './sampleScene'

/**
 * Spot checks that the stylesheet still carries the numbers read from Figma (get_design_context).
 * Each line names the Figma node it comes from. If Figma changes, read the node again and update both.
 */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const found = new RegExp(`(?:^|\\n)${escaped}\\s*{([^}]*)}`).exec(css)
  if (!found) throw new Error(`no rule for ${selector}`)
  return found[1] ?? ''
}

describe('values copied from Figma', () => {
  it('dot grid 85:599: 2px round #5E5E5E dots every 32px, the first 12px from the top left, behind everything', () => {
    const r = rule('.dm-grid')
    expect(r).toMatch(/#5e5e5e 0 1px/i)
    expect(r).toMatch(/background-size:\s*calc\(32px \* var\(--dm-grid-z\) \* var\(--dm-ui-scale\)\)/)
    expect(r).toMatch(/radial-gradient\(\s*circle at calc\(13px \* var\(--dm-grid-z\) \* var\(--dm-ui-scale\)\)/) // the dot's centre: 12px + 1px
    expect(css.indexOf('.dm-grid {')).toBeLessThan(css.indexOf('.dm-graveyard {'))
  })

  it('left panel (Apple look 419:12195): 240 wide, 10 from the corner, 28 px corners, padding 12, 20 between sections, no lines', () => {
    const tab = rule('.dm-left')
    expect(tab).toMatch(/top:\s*10px/)
    expect(tab).toMatch(/left:\s*10px/)
    expect(tab).toMatch(/width:\s*240px/)
    expect(rule('.dm-left__bg')).toMatch(/background:\s*#565252/)
    expect(tab).toMatch(/border-radius:\s*var\(--dm-side-panel-radius\)/)
    expect(css).toMatch(/--dm-side-panel-radius:\s*28px/)
    // 66 high, 8 above the logo (James, 4 Dec: at 50, then 58, the ghost's pen sat too near the top edge)
    expect(rule('.dm-left__home')).toMatch(/height:\s*66px/)
    expect(rule('.dm-left__home')).toMatch(/padding:\s*8px 20px 0/)
    const r = rule('.dm-left__panel')
    expect(r).toMatch(/border-radius:\s*var\(--dm-side-panel-radius\)/)
    expect(r).toMatch(/padding:\s*12px;/)
    expect(r).toMatch(/gap:\s*20px/)
    // the logo tooltip is the shared ghost tooltip (src/ui Tooltip, black at 90%; tested in ui.test.tsx)
    expect(rule('.dm-home__tip')).toMatch(/left:\s*187px/)
  })

  it('Move / Draw (Apple look 419:12200): a segmented control, 3 px inset and gap, the tabs 34 high .dm-pill, 18 px icons, Medium 13; active #6b3fd8', () => {
    const list = rule('.dm-tools__list')
    expect(list).toMatch(/gap:\s*var\(--dm-seg-inset\)/)
    expect(list).toMatch(/padding:\s*var\(--dm-seg-inset\)/)
    expect(list).toMatch(/height:\s*40px/)
    const r = rule('.dm-tool')
    expect(r).toMatch(/--h:\s*34px/)
    expect(r).toMatch(/--icon:\s*18px/)
    expect(r).toMatch(/width:\s*100%/)
    expect(r).toMatch(/font:\s*500 13px\/16px/)
    expect(css).toMatch(/\.dm-tool--active,\s*\.dm-tool--active:hover\s*{[^}]*background:\s*#6b3fd8/)
  })

  it('preset tiles 275:21416: 45 x 45, 12 apart, 24px icon on #efe9e1, 10px corners; the name 6 px under, Inter Medium 11 #a8a29e', () => {
    expect(rule('.dm-shapes')).toMatch(/gap:\s*12px/)
    expect(rule('.dm-ready__label')).toMatch(/font:\s*600 12px/)
    expect(rule('.dm-shape__slot')).toMatch(/gap:\s*6px;[^}]*width:\s*45px/)
    expect(rule('.dm-shape__name')).toMatch(/color:\s*var\(--dm-panel-muted\);[^}]*font:\s*500 11px/)
    const r = rule('.dm-shape')
    expect(r).toMatch(/width:\s*45px;[^}]*height:\s*45px/)
    expect(r).toMatch(/border-radius:\s*10px/)
    expect(r).toMatch(/background:\s*var\(--dm-cream\)/)
    expect(css).toMatch(/--dm-cream:\s*#efe9e1/i)
  })

  it('Paths row (Apple look 419:12287): 48 high, 6 and 8 sides, 8 apart, 216 wide list 2 apart, 12px corners; selected violet fill; hover #3c3835; 44 x 32 thumbnail', () => {
    const r = rule('.dm-row')
    expect(r).toMatch(/gap:\s*8px/)
    expect(rule('.dm-stack__list')).toMatch(/width:\s*216px/)
    expect(r).toMatch(/height:\s*48px/)
    expect(r).toMatch(/padding:\s*0 8px 0 6px/)
    expect(r).toMatch(/border-radius:\s*12px/)
    expect(css).toMatch(/\.dm-row--selected,\s*\.dm-row--selected:hover\s*{\s*background:\s*rgb\(107 63 216 \/ 32%\)/)
    expect(css).toMatch(/\.dm-row:hover,\s*\.dm-row--lifted\s*{[^}]*background:\s*#3c3835/)
    expect(rule('.dm-thumb')).toMatch(/width:\s*44px;[^}]*height:\s*32px;[^}]*border-radius:\s*8px;[^}]*background:\s*var\(--dm-cream\)/)
    expect(rule('.dm-thumb--faded')).toMatch(/opacity:\s*0\.4/)
    expect(rule('.dm-stack__list')).toMatch(/gap:\s*2px/)
    expect(rule('.dm-stack__title')).toMatch(/font:\s*700 16px/)
  })

  it('top bar (Apple look 400:19823): 16px gap, 8 and 10 padding, 20 / 28 / 28 / 20 corners, no shadow; 40px #efe9e1 buttons with 12px corners; Export a 42 px pill', () => {
    const r = rule('.dm-topbar')
    expect(r).toMatch(/padding:\s*8px 10px/)
    expect(r).toMatch(/border-radius:\s*var\(--dm-topbar-radius\)/)
    expect(r).not.toMatch(/box-shadow/)
    expect(css).toMatch(/--dm-topbar-radius:\s*20px 28px 28px 20px/)
    expect(rule('.dm-topbar__bg')).toMatch(/z-index:\s*-1;[^}]*background:\s*var\(--dm-panel\)/)
    expect(rule('.dm-pill.dm-export')).toMatch(/--h:\s*42px;[^}]*--icon:\s*24px;[^}]*inset 0 0 0 1px var\(--dm-accent-pressed\)/)
    const b = rule('.dm-round-button')
    expect(b).toMatch(/width:\s*40px/)
    expect(b).toMatch(/height:\s*40px/)
    expect(b).toMatch(/background:\s*var\(--dm-cream\)/)
    // Figma 182:17929: default #EFE9E1, hover #A7A19D, pressed #857F7B
    expect(rule('.dm-round-button:hover:not(:disabled)')).toMatch(/background:\s*#a7a19d/i)
    expect(rule('.dm-round-button:active:not(:disabled)')).toMatch(/background:\s*#857f7b/i)
    // Top bar (new) 287:4718: 16 px gaps; the divider 287:4719 is a 1 x 24 line, white at 15%
    expect(r).toMatch(/gap:\s*16px/)
    expect(r).not.toMatch(/border:/)
    const line = rule('.dm-topbar__divider')
    expect(line).toMatch(/width:\s*1px/)
    expect(line).toMatch(/height:\s*24px/)
    expect(line).toMatch(/background:\s*rgb\(255 255 255 \/ 15%\)/)
    // greyed out with nothing to undo or redo: the icon at 35%, the button stays cream
    expect(rule('.dm-round-button:disabled')).not.toMatch(/background|opacity/)
    expect(rule('.dm-round-button:disabled')).not.toMatch(/background|opacity/)
    expect(rule('.dm-round-button:disabled img')).toMatch(/opacity:\s*0\.35/)
  })

  it('Export button 26:1194: indigo with a #4f46e5 border, 18/28 medium text, 6 and 8 padding', () => {
    const r = rule('.dm-export')
    expect(r).toMatch(/background:\s*var\(--dm-accent\)/)
    expect(r).toMatch(/border:\s*1px solid var\(--dm-accent-pressed\)/)
    expect(r).toMatch(/font:\s*500 18px\/28px/)
    expect(r).toMatch(/padding:\s*6px 8px/)
  })

  it('Export popover 287:6527, as the Apple dark menu (James, 3 Dec): 300 wide, solid, radius 14, 34 px rows, 8 px under the bar', () => {
    const r = rule('.dm-exportpop')
    expect(r).toMatch(/width:\s*300px/)
    expect(r).toMatch(/background:\s*var\(--dm-menu-fill\)/)
    expect(r).not.toMatch(/backdrop-filter/)
    expect(r).toMatch(/border-radius:\s*14px/)
    expect(r).toMatch(/padding:\s*6px/)
    expect(r).toMatch(/box-shadow:\s*var\(--dm-menu-shadow\)/)
    expect(r).toMatch(/top:\s*calc\(100% \+ 8px\)/)
    expect(r).toMatch(/left:\s*50%/)
    expect(rule('.dm-exportpop__row')).toMatch(/height:\s*34px/)
    expect(rule('.dm-exportpop__row')).toMatch(/border-radius:\s*8px/)
    expect(rule('.dm-exportpop__row--all')).toMatch(/font-weight:\s*600/)
  })

  it('top bar and bottom bar sit 10px from the window edge (James, 2026-11-23)', () => {
    expect(rule('.dm-topbar')).toMatch(/top:\s*10px/)
    expect(rule('.dm-bottombar')).toMatch(/bottom:\s*10px/)
  })

  it('bottom bar 50:1793: 476 x 100, dark rim 485 wide, the buttons centred at 27 down, 6 apart', () => {
    const r = rule('.dm-bottombar')
    expect(r).toMatch(/width:\s*476px/)
    expect(r).toMatch(/height:\s*100px/)
    expect(rule('.dm-bottombar__rim')).toMatch(/width:\s*485px/)
    const p = rule('.dm-bottombar__panel')
    expect(p).toMatch(/top:\s*27px/)
    // three buttons since Play from start (608:13859, James 3 Dec): 6 apart, centred between the reels
    expect(p).toMatch(/left:\s*50%/)
    expect(p).toMatch(/transform:\s*translateX\(-50%\)/)
    expect(p).toMatch(/gap:\s*6px/)
    expect(rule('.dm-reel')).toMatch(/width:\s*72px/)
  })

  it('scene label 18:3610: 12px medium #a8a29e, 14px film icon, 6px gap; 8px between the label and the scene; the scene is white', () => {
    const l = rule('.dm-stage__label')
    expect(l).toMatch(/font:\s*500 12px/)
    expect(l).toMatch(/gap:\s*6px/)
    expect(LABEL_SPACE).toBe(15 + 8)
    expect(String(makeSampleScene().background).toUpperCase()).toBe('#FFFFFF')
  })

  it('right column: 320 wide, 10 from the corner, 12 between cards; cards pad 12 with 28px corners (Apple look 400:19588)', () => {
    const r = rule('.dm-right')
    expect(r).toMatch(/width:\s*320px/)
    expect(r).toMatch(/top:\s*10px/)
    expect(r).toMatch(/right:\s*10px/)
    expect(r).toMatch(/max-height:\s*calc\(100vh - 20px\)/)
    expect(r).toMatch(/gap:\s*12px/)
    expect(rule('.dm-card')).toMatch(/padding:\s*12px/)
    expect(rule('.dm-panel')).toMatch(/border-radius:\s*var\(--dm-side-panel-radius\)/)
    expect(rule('.dm-panel')).not.toMatch(/box-shadow/)
  })

  it('panel title 36:1628: Inter extra bold 18 on a 28px line, 4px above and below', () => {
    const r = rule('.dm-panel__title')
    expect(r).toMatch(/font:\s*800 18px\/28px/)
    expect(r).toMatch(/padding:\s*4px 0/)
  })

  it('Path card 33:1802: 66px tiles in a #404040 tray with 6px padding and gaps, dashed add tiles', () => {
    expect(rule('.dm-tile')).toMatch(/width:\s*66px/)
    expect(rule('.dm-tile')).toMatch(/height:\s*66px/)
    expect(rule('.dm-tray')).toMatch(/padding:\s*6px/)
    expect(rule('.dm-tray__list')).toMatch(/gap:\s*6px/)
    expect(rule('.dm-tile--add')).toMatch(/border:\s*1px dashed/)
  })

  it('sliders: 8px bar, 18px knob with a hairline #d6d3d1 edge, fill ends at the knob', () => {
    expect(css).toMatch(/slider-runnable-track[^{]*{[^}]*height:\s*8px/)
    expect(css).toMatch(/slider-thumb[^{]*{[^}]*width:\s*18px[^}]*height:\s*18px/)
    expect(css).toMatch(/border:\s*0\.5px solid #d6d3d1/)
  })

  it('Feel card 88:2375: tiles take equal shares with 8px gaps, 8 and 6 padding, 10px corners, 14 semibold names', () => {
    expect(rule('.dm-feels')).toMatch(/gap:\s*8px/)
    const r = rule('.dm-feel')
    expect(r).toMatch(/flex:\s*1/)
    expect(r).toMatch(/padding:\s*8px 6px/)
    expect(r).toMatch(/border-radius:\s*10px/)
    expect(rule('.dm-feel__name')).toMatch(/font:\s*600 14px/)
    expect(rule('.dm-feel--selected')).toMatch(/background:\s*var\(--dm-accent\)/)
  })

  it('Pause card 137:2578: rows pad 6 and 8 with a 28px thumb, chip on #57534e, stepper buttons 36px', () => {
    expect(rule('.dm-pause-row')).toMatch(/padding:\s*6px 8px/)
    expect(rule('.dm-pause-row__thumb')).toMatch(/width:\s*28px/)
    expect(rule('.dm-chip')).toMatch(/padding:\s*4px 10px/)
    expect(css).toMatch(/--dm-stone-600:\s*#57534e/i)
    expect(rule('.dm-stepper__button')).toMatch(/width:\s*36px/)
    expect(rule('.dm-stepper__number')).toMatch(/font:\s*700 20px/)
  })

  it('Motion panel 33:1888: #565252 drawer, 18px inner corners, 16 and 12 padding with 26px between switches', () => {
    expect(rule('.dm-motion')).toMatch(/background:\s*#565252/i)
    expect(rule('.dm-motion__panel')).toMatch(/border-radius:\s*18px/)
    const c = rule('.dm-motion__controls')
    expect(c).toMatch(/padding:\s*16px 12px/)
    expect(c).toMatch(/gap:\s*26px/)
    expect(rule('.dm-switch')).toMatch(/width:\s*39px/)
  })
})
