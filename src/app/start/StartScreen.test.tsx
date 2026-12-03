// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../../render/testCtx'
import { ImageStore } from '../../render/imageStore'
import { buildTemplate } from '../../templates/templates'
import { TEMPLATE_IMAGES } from '../../templates/images'
import editorCss from '../../editor/editor.css?raw'
import logoSvg from './assets/logo.svg?raw'
import { App, devStartFormat } from '../EditorApp'
import fc from 'fast-check'
import { DESIGN_HEIGHT, EDGE_GROUPS, GROUND, MIN_GAP_SHARE, blockHeight, startLayout } from './startLayout'
import groundSvg from './assets/graveyard/ground.svg?raw'
import leftSvg from './assets/graveyard/left.svg?raw'
import rightSvg from './assets/graveyard/right.svg?raw'
import { MemoryStorage } from '../../store/projectStorage'
import { StartScreen, webMarkup } from './StartScreen'
import type { Opened } from './StartScreen'
import { restTime } from './TemplateCard'
import { loadTemplateImages } from '../../editor/templateImages'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup() {
  const onOpen = vi.fn<(o: Opened) => void>()
  render(<StartScreen onOpen={onOpen} images={new ImageStore()} />)
  return onOpen
}
const card = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}$`) })
const sizeChip = () => screen.getByRole('button', { name: /^Size: / })
// the size chip's menu replaces the size cards (Spec 5)
const pickSize = (label: string) => {
  fireEvent.click(sizeChip())
  fireEvent.click(screen.getByRole('menuitemradio', { name: label }))
}
// every block whose selector ends with `sel`, joined
const rule = (sel: string) => [...editorCss.matchAll(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*{([^}]*)}`, 'g'))].map((m) => m[1]).join('\n')

describe('start screen (Figma 00, R1)', () => {
  it('shows the logo, the banner with the prompt box (Reel picked) and the five template cards with their names only', () => {
    setup()
    expect(screen.getByRole('img', { name: 'Draw Motion' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'What are you making today?' })).toBeTruthy()
    // the rotating example takes the placeholder's place while the box is empty (Figma 394:12228)
    expect(screen.getByRole('textbox', { name: 'Describe your post' }).getAttribute('placeholder')).toBe('')
    // the size chip replaces the size cards
    expect(screen.queryByRole('radiogroup', { name: 'Format' })).toBeNull()
    expect(sizeChip().textContent).toBe('Reel 9:16')
    fireEvent.click(sizeChip())
    expect(screen.getAllByRole('menuitemradio').map((i) => i.getAttribute('aria-label') ?? i.textContent)).toEqual(['Reel 9:16', 'Post 4:5', 'Wide 16:9', 'Custom size…'])
    fireEvent.keyDown(screen.getByRole('menu', { name: 'Size' }), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.queryByText(/Best for/)).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Start with a template' })).toBeTruthy()
    const cards = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(cards).toEqual(['Blank canvas', 'New this week', 'Fresh kicks', 'Glow Studio', 'Juicy burgers'])
  })

  it('every tile is a 188 square with a flat screen at the picked size; Blank is a dashed outline with a +', () => {
    setup()
    const mockups = () => [...document.querySelectorAll('.dm-start__cards .dm-ttile')].map((t) => t.getAttribute('data-mockup'))
    expect(mockups()).toEqual(['blank', 'reel', 'reel', 'reel', 'reel'])
    const blank = () => document.querySelector('.dm-start__cards .dm-ttile__blank') as SVGElement
    const outline = () => ({ width: `${blank().getAttribute('width')}px`, height: `${blank().getAttribute('height')}px` })
    expect([outline().width, outline().height]).toEqual(['90px', '160px'])
    // Figma 400:12546: 1.5 px white 35% inside, dashes 5 and gaps 4
    expect(blank().querySelector('rect')?.getAttribute('stroke-dasharray')).toBe('5 4')
    expect(document.querySelectorAll('.dm-ttile__ig--reel')).toHaveLength(4)
    expect(document.querySelectorAll('.dm-ttile__round')).toHaveLength(12)
    pickSize('Post 4:5')
    expect(mockups()).toEqual(['blank', 'post', 'post', 'post', 'post'])
    expect([outline().width, outline().height]).toEqual(['124px', '155px'])
    pickSize('Wide 16:9')
    expect(mockups()).toEqual(['blank', 'wide', 'wide', 'wide', 'wide'])
    expect([outline().width, outline().height]).toEqual(['160px', '90px'])
    // the screens the templates are drawn in (Figma 310:624, 312:5840, 312:6260)
    const screens = [...document.querySelectorAll('.dm-start__cards .dm-ttile__screen')].map((s) => [(s as HTMLElement).style.width, (s as HTMLElement).style.height])
    expect(screens[0]).toEqual(['140px', '79px'])
    expect(rule('.dm-ttile')).toMatch(/width:\s*188px[\s\S]*height:\s*188px[\s\S]*border-radius:\s*14px/)
    expect(rule('.dm-ttile')).toMatch(/--dm-ttile-fill:\s*var\(--dm-panel\)/)
    expect(rule('.dm-ttile__inner')).toMatch(/background:\s*var\(--dm-ttile-fill\)/)
    // Figma 400:12545: the tile has the 6 px white 5% ring and no edge, on the smoothed outline; the card around it has none
    expect(rule('.dm-ttile__ring')).toMatch(/fill:\s*rgb\(255 255 255 \/ 5%\)/)
    const tile = document.querySelector('.dm-start__cards .dm-ttile') as HTMLElement
    const ringSvg = tile.querySelector('.dm-ttile__ring') as SVGElement
    expect([ringSvg.getAttribute('width'), ringSvg.style.left]).toEqual(['200', '-6px'])
    expect((tile.querySelector('.dm-ttile__inner') as HTMLElement).style.clipPath).toMatch(/^path\(/)
    expect(editorCss).toMatch(/--dm-tile-ring:\s*0 0 0 6px rgb\(255 255 255 \/ 5%\)/)
    expect(rule('.dm-tcard__button')).not.toMatch(/box-shadow/)
    expect(editorCss).not.toMatch(/\.dm-ttile--hover::after/)
  })

  it('clicking a card opens that template at the size the chip picked', () => {
    const onOpen = setup()
    pickSize('Wide 16:9')
    expect(sizeChip().textContent).toBe('Wide 16:9')
    fireEvent.click(sizeChip())
    expect(screen.getByRole('menuitemradio', { name: 'Wide 16:9' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('menuitemradio', { name: 'Reel 9:16' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(sizeChip())
    fireEvent.click(card('Fresh kicks'))
    expect(onOpen).toHaveBeenCalledWith({ template: 'drop', scene: buildTemplate('drop', 'wide') })
    fireEvent.click(card('Blank canvas'))
    expect(onOpen.mock.calls[1]?.[0].scene).toMatchObject({ width: 1920, height: 1080, paths: [], objects: [] })
  })

  it('"Custom…" in the size menu opens the Custom size window (Figma 321:6020); "Use this size" sets the size and is remembered', () => {
    const onOpen = vi.fn<(o: Opened) => void>()
    const kept = new Map<string, string>()
    const memory = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
    render(<StartScreen onOpen={onOpen} images={new ImageStore()} memory={memory} />)
    pickSize('Custom size…')
    const win = within(screen.getByRole('dialog', { name: 'Custom size' }))
    // no rule line under the boxes (James, 27 Nov)
    expect(win.queryByText(/Between 200 and 3,840/)).toBeNull()
    // the preview box has no caption under it (James, 27 Nov)
    expect(win.queryByText('1200 × 800 · 3:2')).toBeNull()
    expect(document.querySelector('.dm-customwin__preview .dm-customwin__shape')).not.toBeNull()
    expect(document.querySelector('.dm-customwin__preview')?.textContent).toBe('')
    fireEvent.change(win.getByLabelText('Width in pixels'), { target: { value: '1081' } })
    // odd rounds up to even; leaving the box shows the real number
    fireEvent.blur(win.getByLabelText('Width in pixels'))
    expect((win.getByLabelText('Width in pixels') as HTMLInputElement).value).toBe('1082')
    fireEvent.click(win.getByRole('button', { name: 'Use this size' }))
    expect(onOpen).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Custom size' })).toBeNull()
    // the chip shows the size; the tiles use the closest shape, and a tile opens at that size
    expect(sizeChip().textContent).toBe('1082 × 800')
    expect(document.querySelector('.dm-start__cards .dm-ttile:not([data-mockup="blank"])')?.getAttribute('data-mockup')).toBe('wide')
    fireEvent.click(card('Blank canvas'))
    expect(onOpen).toHaveBeenCalledWith({ template: 'blank', scene: buildTemplate('blank', { width: 1082, height: 800 }) })
    // a new start screen remembers the last size in the window
    cleanup()
    render(<StartScreen onOpen={onOpen} images={new ImageStore()} memory={memory} />)
    pickSize('Custom size…')
    expect((screen.getByLabelText('Width in pixels') as HTMLInputElement).value).toBe('1082')
  })

  it('hovering or focusing a template card shows the purple edge and "Use template"', () => {
    setup()
    fireEvent.pointerEnter(card('New this week'))
    expect(within(card('New this week')).getByText('Use template')).toBeTruthy()
    expect(card('New this week').querySelector('.dm-ttile--hover')).toBeTruthy()
    fireEvent.pointerLeave(card('New this week'))
    expect(screen.queryByText('Use template')).toBeNull()
    expect(card('New this week').querySelector('.dm-ttile--hover')).toBeNull()
    fireEvent.focus(card('Juicy burgers'))
    expect(within(card('Juicy burgers')).getByTestId('template-hover')).toBeTruthy()
    fireEvent.pointerEnter(card('Blank canvas'))
    expect(within(card('Blank canvas')).getByText('Use template')).toBeTruthy()
  })

  it('the logo is the Figma file 307:24158 with the wordmark as outlines and no background', () => {
    expect(logoSvg).toMatch(/viewBox="0 0 171 51"/)
    expect(logoSvg).not.toMatch(/<text|font-family|<image/)
    expect(logoSvg).not.toMatch(/fill="#1E1E1E"|fill="#404040"/)
    expect(logoSvg).toMatch(/id="Draw Motion" d="M/)
  })

  it('with projects kept, the row is two tabs, Your projects (first, with a blank tile) and Templates, with Open file… on its line; a card opens its project', () => {
    setup()
    expect(screen.queryByRole('tab', { name: 'Your projects' })).toBeNull()
    cleanup()
    const onOpenProject = vi.fn()
    const project = {
      version: 1 as const,
      scenes: [{ id: 's1', name: "Mary's sneaker reel", scene: buildTemplate('drop', 'reel'), hiddenPathIds: [] }],
      currentSceneId: 's1',
      moreOptionsOpen: false,
      recentColours: [],
      savedAt: 1_000_000 - 5 * 60_000,
    }
    render(
      <StartScreen onOpen={vi.fn()} images={new ImageStore()} projects={[{ id: 'p1', project, images: new ImageStore() }]} onOpenProject={onOpenProject} onOpenFile={async () => null} now={() => 1_000_000} />,
    )
    expect(screen.getByRole('tab', { name: 'Your projects' }).getAttribute('aria-selected')).toBe('true')
    const section = screen.getByRole('tab', { name: 'Your projects' }).closest('section') as HTMLElement
    expect(within(section).getByRole('button', { name: 'Blank canvas' })).toBeTruthy()
    expect(within(section).getByText("Mary's sneaker reel")).toBeTruthy()
    expect(within(section).getByText('Edited 5 min ago')).toBeTruthy()
    expect(within(section).getByRole('button', { name: 'Open file…' })).toBeTruthy()
    fireEvent.click(within(section).getByRole('button', { name: "Mary's sneaker reel, edited 5 min ago" }))
    expect(onOpenProject).toHaveBeenCalledWith('p1')
    fireEvent.click(screen.getByRole('tab', { name: 'Templates' }))
    expect(within(section).getByRole('button', { name: 'Juicy burgers' })).toBeTruthy()
    expect(within(section).queryByText("Mary's sneaker reel")).toBeNull()
  })

  it('a still card shows where the motion comes to rest', () => {
    expect(restTime(3000)).toBe(2999)
    expect(restTime(0)).toBe(0)
  })

  it('has the Figma sizes and colours', () => {
    expect(rule('.dm-start__band')).toMatch(/border-radius:\s*32px/)
    expect(rule('.dm-start__band')).toMatch(/linear-gradient\(to bottom, #6366f1 0%, #6200e1 115.7%\)/)
    expect(rule('.dm-start__title')).toMatch(/font:\s*800 40px\/48px/)
    expect(rule('.dm-start__band')).toMatch(/height:\s*276px/)
    // the prompt box (360:7868) sits above the spider webs: it has its own layer, the webs none
    expect(rule('.dm-describe')).toMatch(/z-index:\s*1/)
    expect(rule('.dm-start__web')).not.toMatch(/z-index/)
    // the cards are 41 under the heading's text and the tile 12 above its name at every window height
    expect(rule('.dm-start__headrow')).toMatch(/height:\s*47px[\s\S]*margin-bottom:\s*27\.5px/)
    expect(rule('.dm-tcard__button')).toMatch(/gap:\s*12px/)
    expect(rule('.dm-tcard__use')).toMatch(/width:\s*156px/)
    expect(rule('.dm-tcard__use')).toMatch(/background:\s*#6b3fd8/)
    expect(rule('.dm-start__cards')).toMatch(/gap:\s*16px/)
    // the right web is the left one flipped (Figma 102:698); the graveyard gets its own room under the cards (y 794, 230 high)
    expect(rule('.dm-start__web--right')).toMatch(/transform:\s*scaleX\(-1\)/)
  })

  it('the spider, pumpkin and star on each web dangle a long way on their threads, each at its own pace; still with reduced motion', () => {
    setup()
    for (const side of ['left', 'right'] as const) {
      const webEl = document.querySelector(`.dm-start__web--${side}`) as Element
      expect(webEl.querySelectorAll('.dm-web-hang')).toHaveLength(3)
      expect(webEl.querySelectorAll('.dm-web-thread')).toHaveLength(3)
      expect(webEl.innerHTML).toContain(`_dm-web-${side}`)
      expect(webEl.innerHTML).not.toContain('_18_598')
    }
    // each thread ends where its spider, pumpkin or star hangs
    expect(webMarkup('left')).toMatch(/class="dm-web-thread dm-web-thread--spider" id="Vector" d="M160\.03 73\.9141V103\.914"/)
    expect(webMarkup('left')).toMatch(/class="dm-web-thread dm-web-thread--pumpkin" d="M108\.623 150\.512V196\.512"/)
    expect(webMarkup('left')).toMatch(/class="dm-web-thread dm-web-thread--star" d="M63\.2696 188\.9V210\.9"/)
    // the thread stretches by exactly the distance its hanger drops (threads 30, 46 and 22 long; drops 18, 14 and 12 px; James, 3 Dec)
    const drop = (k: string) => Number(new RegExp(`\\.dm-web-hang--${k},[^{]*{\\s*--dm-bob-drop:\\s*([\\d.]+)px;\\s*--dm-bob-stretch:\\s*([\\d.]+)`).exec(editorCss)?.[1])
    const stretch = (k: string) => Number(new RegExp(`\\.dm-web-hang--${k},[^{]*{\\s*--dm-bob-drop:\\s*[\\d.]+px;\\s*--dm-bob-stretch:\\s*([\\d.]+)`).exec(editorCss)?.[1])
    expect([drop('spider'), drop('pumpkin'), drop('star')]).toEqual([18, 14, 12])
    expect(stretch('spider')).toBeCloseTo(48 / 30, 3)
    expect(stretch('pumpkin')).toBeCloseTo(60 / 46, 3)
    expect(stretch('star')).toBeCloseTo(34 / 22, 3)
    // six different paces and starts
    const times = [...editorCss.matchAll(/--dm-bob-time:\s*([\d.]+)s;\s*--dm-bob-delay:\s*(-?[\d.]+)s/g)].map((m) => [m[1], m[2]])
    expect(times).toEqual([['4.2', '-1.1'], ['2.4', '-0.3'], ['3.2', '-1.7'], ['3.8', '-2.9'], ['2.8', '-0.9'], ['3.6', '-2.5']])
    expect(editorCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.dm-web-hang,\s*\.dm-web-thread\s*{\s*animation:\s*none !important/)
  })
})

describe('the start screen never scrolls (James, 2026-11-27; replaces "short windows scroll")', () => {
  it('the page is exactly the window and clips, both ways', () => {
    const r = rule('.dm-start')
    expect(r).toMatch(/(^|[\s;])height:\s*100vh/)
    expect(r).toMatch(/overflow:\s*hidden/)
    expect(r).not.toMatch(/min-height|padding-bottom/)
  })

  it('at 1440 x 831 it is exactly Figma 360:7525: no shrinking, no offset, the block ends on the ground', () => {
    expect(startLayout(1440, DESIGN_HEIGHT)).toEqual({ gap: 1, scale: 1, offset: 0 })
    expect(blockHeight(startLayout(1440, DESIGN_HEIGHT)) + GROUND).toBeCloseTo(DESIGN_HEIGHT, 6)
  })

  it('a taller window keeps Figma size and centres the block; the graveyard stays at the bottom', () => {
    const tall = startLayout(1440, 1024)
    expect([tall.gap, tall.scale]).toEqual([1, 1])
    expect(tall.offset).toBeCloseTo((1024 - DESIGN_HEIGHT) / 2, 6)
    expect(rule('.dm-start__graves')).toMatch(/bottom:\s*0/) // the ground and both groups share this rule
  })

  it('a shorter window shrinks the gaps first, then everything; tiles stay about 150 px or more', () => {
    // 1430 x 757: only the gaps shrink
    const mid = startLayout(1430, 757)
    expect(mid.scale).toBe(1)
    expect(mid.gap).toBeLessThan(1)
    expect(mid.gap).toBeGreaterThan(MIN_GAP_SHARE)
    // 1280 x 720: the gaps shrink, and the row narrows just enough to clear the edge groups
    const small = startLayout(1280, 720)
    expect(small.gap).toBeLessThan(1)
    expect(small.scale * 188).toBeGreaterThanOrEqual(150)
    // a very short window: the gaps reach their least, then everything shrinks
    const short = startLayout(1440, 600)
    expect(short.gap).toBe(MIN_GAP_SHARE)
    expect(short.scale).toBeLessThan(1)
  })

  it('[PBT] from 1280 x 720 up, the names always end above the full graveyard, nothing is bigger than Figma, and the width fits', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1280, max: 3840 }), fc.integer({ min: 720, max: 2400 }), (w, h) => {
        const l = startLayout(w, h)
        expect(l.scale).toBeLessThanOrEqual(1)
        expect(l.gap).toBeLessThanOrEqual(1)
        // the block (logo to the template names and the gap under them) fits above the ground strip
        expect(blockHeight(l) + GROUND).toBeLessThanOrEqual(h + 1e-6)
        // the 1004 px template row fits across and stays clear of the two edge groups
        expect(1004 * l.scale).toBeLessThanOrEqual(w - 2 * EDGE_GROUPS.right.width + 1e-6)
      }),
    )
  })

  it('uses its own graveyard (Figma 333:6305): the ground strip and two edge groups, exported without backgrounds', () => {
    setup()
    const imgs = [...document.querySelectorAll('.dm-start img[aria-hidden="true"]')].map((i) => i.getAttribute('class'))
    expect(imgs).toEqual(expect.arrayContaining(['dm-start__ground', 'dm-start__graves dm-start__graves--left', 'dm-start__graves dm-start__graves--right']))
    expect(document.querySelector('.dm-start .dm-graveyard')).toBeNull()
    for (const svg of [groundSvg, leftSvg, rightSvg]) expect(svg).not.toMatch(/fill="#1E1E1E"|fill="#404040"/)
    expect(groundSvg).toMatch(/viewBox="0 0 1440 30"/)
    expect(leftSvg).toMatch(/viewBox="0 0 157 120"/)
    expect(rightSvg).toMatch(/viewBox="0 0 170 172"/)
  })

  it('the start screen sets the sizes on the page from the window', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 720 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1280 })
    setup()
    const main = screen.getByRole('main', { name: 'Start' })
    const l = startLayout(1280, 720)
    expect(main.style.getPropertyValue('--dm-start-k')).toBe(String(l.scale))
    expect(main.style.getPropertyValue('--dm-start-gap')).toBe(String(l.gap))
    expect(rule('.dm-start__main')).toMatch(/zoom:\s*var\(--dm-start-k, 1\)/)
    expect(rule('.dm-start__band')).toMatch(/margin:\s*calc\(21\.4px \* var\(--dm-start-gap, 1\)\)/)
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 768 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
  })

  it('dev links can open the start screen with Post or Wide picked', () => {
    expect(devStartFormat('?start=1&format=post')).toBe('post')
    expect(devStartFormat('?start=1&format=wide')).toBe('wide')
    expect(devStartFormat('?format=wide')).toBe('reel')
  })
})

describe('the app', () => {
  it('opens on the start screen; a template opens the editor with a fresh history (R2.4)', async () => {
    render(<App storage={new MemoryStorage()} />)
    expect(await screen.findByRole('heading', { name: 'What are you making today?' })).toBeTruthy()
    fireEvent.click(card('Glow Studio'))
    expect(screen.queryByRole('heading', { name: 'What are you making today?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Undo' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: /^Path 1$/ })).toBeTruthy()
  })
})

describe('template pictures', () => {
  it('load from the files in the app, once each, only those asked for; a broken one is left out', async () => {
    const images = new ImageStore()
    const seen: string[] = []
    const fake = { width: 1, height: 1 } as unknown as HTMLImageElement
    await loadTemplateImages(images, [TEMPLATE_IMAGES.phone.id, TEMPLATE_IMAGES.sneaker.id], async (src) => {
      seen.push(src)
      if (src === TEMPLATE_IMAGES.sneaker.url) throw new Error('broken')
      return fake
    })
    expect(seen).toHaveLength(2)
    expect(images.get(TEMPLATE_IMAGES.phone.id)).toEqual({ source: fake, width: 422, height: 900 })
    expect(images.has(TEMPLATE_IMAGES.sneaker.id)).toBe(false)
    await act(() => loadTemplateImages(images, [TEMPLATE_IMAGES.phone.id], async (src) => (seen.push(src), fake)))
    expect(seen).toHaveLength(2) // already there
  })
})
