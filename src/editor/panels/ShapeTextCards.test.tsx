// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import { textFont } from '../../render/drawObject'
import type { MotionObject, Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { FontLibraryProvider } from '../fonts/FontContext'
import { FontLibrary, fontCssUrl, fontsInScene, searchFamilies, waitForFonts } from '../fonts/fonts'
import type { FontEnv } from '../fonts/fonts'
import { RightPanel } from './RightPanel'
import { parseSize } from './TextCard'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const star: MotionObject = { id: 'st', pathId: 'a', kind: 'shape', shape: 'star', size: 80, fill: '#6366F1', name: 'Star' }
const sale: MotionObject = { id: 'tx', pathId: 'a', kind: 'text', text: 'SALE', fontSize: 48, fontWeight: 700, fill: '#17121F', fontFamily: 'Poppins' }
const base: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'a' })], objects: [star, sale] }

/** A font environment that loads what it is told, and records the stylesheets asked for. */
function fakeEnv(fails: string[] = []): FontEnv & { urls: string[] } {
  const urls: string[] = []
  return {
    urls,
    addStylesheet: (url) => void urls.push(url),
    load: (font) => Promise.resolve(!fails.some((f) => font.includes(`"${f}"`))),
  }
}

function setup(select: string, env = fakeEnv()) {
  const store = createEditorStore(base)
  store.getState().selectObject(select)
  const fonts = new FontLibrary(env)
  render(
    <FontLibraryProvider library={fonts}>
      <EditorStoreProvider store={store}>
        <RightPanel />
      </EditorStoreProvider>
    </FontLibraryProvider>,
  )
  return { store, fonts, env }
}
const obj = (store: ReturnType<typeof createEditorStore>, id: string) => store.getState().document.objects.find((o) => o.id === id) as MotionObject

describe('Shape card (Figma 272:2512)', () => {
  it('shows the 20 shapes (the first four, then the 16 more; the chosen one on), the swatches, Turn with the path and Remove; no size or rotate fields', () => {
    setup('st')
    const shapes = within(screen.getByRole('radiogroup', { name: 'Shape' })).getAllByRole('radio')
    expect(shapes.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Square', 'Circle', 'Star', 'Triangle', 'Heart', 'Diamond', 'Pentagon', 'Hexagon', 'Octagon', 'Rounded square',
      'Pill', 'Arrow', 'Chevron', 'Plus', 'Burst', 'Sparkle', 'Bolt', 'Drop', 'Speech bubble', 'Moon',
    ])
    expect(screen.getByRole('radio', { name: 'Star' }).getAttribute('aria-checked')).toBe('true')
    const swatches = within(screen.getByRole('radiogroup', { name: 'Color' })).getAllByRole('radio')
    expect(swatches.map((r) => r.getAttribute('aria-label'))).toEqual(['White', 'Black', 'Blue', 'Golden Yellow', 'Pink', 'Green', 'Custom colour'])
    expect(screen.getByRole('radio', { name: 'Blue' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Custom colour' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('switch', { name: 'Turn with the path' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove from path' })).toBeTruthy()
    for (const gone of [/Width/, /Height/, /Rotate/]) expect(screen.queryByText(gone)).toBeNull()
  })

  it('another shape keeps the size and spot; a swatch sets the colour; one undo step each', () => {
    const { store } = setup('st')
    fireEvent.click(screen.getByRole('radio', { name: 'Triangle' }))
    expect(obj(store, 'st')).toMatchObject({ shape: 'triangle', size: 80, pathId: 'a' })
    expect(store.getState().document.objects.map((o) => o.id)).toEqual(['st', 'tx']) // same place in the train
    fireEvent.click(screen.getByRole('radio', { name: 'Green' }))
    expect(obj(store, 'st')).toMatchObject({ fill: '#22C55E' })
    expect(store.getState().undoStack).toHaveLength(2)
  })
})

describe('Text card (Figma 272:2513)', () => {
  it('shows the words, then Style (font, size, weight, colour, align), On screen, Appear and Leave', () => {
    setup('tx')
    expect((screen.getByLabelText('Text') as HTMLInputElement).value).toBe('SALE')
    expect(screen.getByRole('button', { name: 'Font: Poppins' })).toBeTruthy()
    expect(screen.getByRole('spinbutton', { name: 'Text size' }).textContent).toBe('48')
    expect(screen.getByRole('radio', { name: 'Bold', checked: true })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Text colour' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Centre', checked: true })).toBeTruthy()
    expect(screen.getByText('On screen')).toBeTruthy()
    expect(screen.queryByText(/capitals|uppercase/i)).toBeNull()
  })

  it('typing changes the scene at once and is one undo step when the field is left', () => {
    const { store } = setup('tx')
    const field = screen.getByLabelText('Text')
    fireEvent.focus(field)
    fireEvent.change(field, { target: { value: 'SAL' } })
    fireEvent.change(field, { target: { value: 'SALE 50%' } })
    expect(obj(store, 'tx')).toMatchObject({ text: 'SALE 50%' })
    fireEvent.blur(field)
    expect(store.getState().undoStack).toHaveLength(1)
    act(() => store.getState().undo())
    expect(obj(store, 'tx')).toMatchObject({ text: 'SALE' })
  })

  it('the size stepper: normal sizes, steps of 2, 12-200, one undo step each', () => {
    const { store } = setup('tx')
    fireEvent.click(screen.getByRole('button', { name: 'More Text size' }))
    expect(obj(store, 'tx')).toMatchObject({ fontSize: 50 })
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Text size' }), { key: 'ArrowDown' })
    expect(obj(store, 'tx')).toMatchObject({ fontSize: 48 })
    expect(parseSize('2')).toBe(8)
  })

  it('weight and align write the fields the plan writes', () => {
    const { store } = setup('tx')
    fireEvent.click(screen.getByRole('radio', { name: 'Black' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Left' }))
    expect(obj(store, 'tx')).toMatchObject({ fontWeight: 900, textAlign: 'left' })
    fireEvent.click(screen.getByRole('radio', { name: 'Yellow' }))
    expect(obj(store, 'tx')).toMatchObject({ fill: '#FACC15' })
    act(() => store.getState().undo())
    expect(obj(store, 'tx')).toMatchObject({ fill: '#17121F' })
  })
})

describe('Font menu (Figma 258:5828)', () => {
  it('opens with the search, Popular in their own typeface (the chosen one ticked), then All fonts alphabetically', async () => {
    const { env } = setup('tx')
    fireEvent.click(screen.getByRole('button', { name: 'Font: Poppins' }))
    expect(screen.getByRole('searchbox', { name: 'Search all Google Fonts' })).toBeTruthy()
    const popular = within(screen.getByRole('listbox', { name: 'Popular' })).getAllByRole('option')
    expect(popular.map((o) => o.textContent)).toEqual(['Inter', 'Poppins', 'Bebas Neue', 'Playfair Display', 'Pacifico'])
    expect(popular[1]?.getAttribute('aria-selected')).toBe('true')
    expect(popular[2]?.style.fontFamily).toContain('Bebas Neue')
    await waitFor(() => expect(within(screen.getByRole('listbox', { name: 'All fonts' })).getAllByRole('option').length).toBeGreaterThan(1500))
    const all = within(screen.getByRole('listbox', { name: 'All fonts' })).getAllByRole('option').map((o) => o.textContent ?? '')
    expect(all[0]).toBe('ABeeZee')
    // the popular fonts are fetched when shown; Inter is bundled
    expect(env.urls.some((u) => u.includes('family=Bebas+Neue:wght@400&'))).toBe(true)
    expect(env.urls.some((u) => u.includes('family=Inter'))).toBe(false)
  })

  it('the search filters both sections; picking a font sets it (one undo step) and closes the menu', async () => {
    const { store } = setup('tx')
    fireEvent.click(screen.getByRole('button', { name: 'Font: Poppins' }))
    await waitFor(() => expect(within(screen.getByRole('listbox', { name: 'All fonts' })).getAllByRole('option').length).toBeGreaterThan(1))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lobster' } })
    expect(screen.queryByRole('listbox', { name: 'Popular' })).toBeNull()
    const found = within(screen.getByRole('listbox', { name: 'All fonts' })).getAllByRole('option')
    expect(found.every((o) => /lobster/i.test(o.textContent ?? ''))).toBe(true)
    fireEvent.click(found[0] as HTMLElement)
    expect(obj(store, 'tx')).toMatchObject({ fontFamily: 'Lobster', fontWeight: 400 })
    expect(screen.queryByRole('dialog', { name: 'Font' })).toBeNull()
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('Escape closes it without a change', () => {
    const { store } = setup('tx')
    fireEvent.click(screen.getByRole('button', { name: 'Font: Poppins' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Font' })).toBeNull()
    expect(store.getState().undoStack).toHaveLength(0)
    expect(store.getState().selectedObjectId).toBe('tx') // Escape did not also leave the card
  })
})

describe('fonts', () => {
  it('builds the Google Fonts address with every weight the family has', () => {
    expect(fontCssUrl('Poppins', [700, 400])).toBe('https://fonts.googleapis.com/css2?family=Poppins:wght@400;700&display=swap')
    expect(fontCssUrl('Playfair Display', [700, 400])).toBe('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;1,400;1,700&display=swap')
    expect(searchFamilies([['Abel', [400]], ['Lobster', [400]]], '  LOB ')).toEqual([['Lobster', [400]]])
  })

  it('the canvas draws a font that is missing in Inter; odd names stay one safe string', () => {
    expect(textFont({ fontWeight: 700, fontSize: 48, fontFamily: 'Poppins' })).toBe('700 48px "Poppins", Inter, sans-serif')
    expect(textFont({ fontWeight: 400, fontSize: 12 })).toBe('400 12px Inter, sans-serif')
    expect(textFont({ fontWeight: 400, fontSize: 12, fontFamily: 'Bad"; x' })).toBe('400 12px "Bad; x", Inter, sans-serif')
  })

  it('export waits for every font the scenes use and names the ones that fell back to Inter', async () => {
    const fonts = new FontLibrary(fakeEnv(['Pacifico']))
    const other: Scene = { ...base, objects: [{ ...sale, id: 't2', fontFamily: 'Pacifico' }, { ...sale, id: 't3', fontFamily: 'Inter' }] }
    expect(fontsInScene(other)).toEqual(['Pacifico'])
    await expect(waitForFonts(fonts, [base, other])).resolves.toEqual(['Pacifico'])
    expect(fonts.isReady('Poppins')).toBe(true)
    expect(fonts.isReady('Pacifico')).toBe(false)
  })

  it('a font that never answers counts as missing after the time limit', async () => {
    vi.useFakeTimers()
    const fonts = new FontLibrary({ addStylesheet: () => undefined, load: () => new Promise(() => undefined) })
    const done = fonts.load('Poppins')
    await vi.advanceTimersByTimeAsync(9000)
    await expect(done).resolves.toBe(false)
  })

  it('a name Google Fonts does not have is not fetched', async () => {
    const env = fakeEnv()
    const fonts = new FontLibrary(env)
    await expect(fonts.load('No Such Font 123')).resolves.toBe(false)
    expect(env.urls).toEqual([])
  })
})
