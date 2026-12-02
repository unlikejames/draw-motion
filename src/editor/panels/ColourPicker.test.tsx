// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import type { MotionObject, Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import { hexToHsv, hsvToHex, joinColour, parseHex, splitColour, withRecent } from '../colour'
import editorCss from '../editor.css?raw'
import { RightPanel } from './RightPanel'

afterEach(cleanup)

const star: MotionObject = { id: 'st', pathId: 'a', kind: 'shape', shape: 'star', size: 80, fill: '#6366F1', name: 'Star' }
const base: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'a' })], objects: [star] }
const fill = (store: ReturnType<typeof createEditorStore>) => {
  const o = store.getState().document.objects[0]
  return o?.kind === 'shape' && typeof o.fill === 'string' ? o.fill : ''
}

function setup() {
  const store = createEditorStore(base)
  store.getState().selectObject('st')
  render(
    <EditorStoreProvider store={store}>
      <RightPanel />
    </EditorStoreProvider>,
  )
  return store
}
const openPicker = () => fireEvent.click(screen.getByRole('radio', { name: 'Custom colour' }))
const hexField = () => screen.getByLabelText('Hex colour') as HTMLInputElement

describe('colour maths', () => {
  it('reads 3 or 6 digits with or without #; ignores anything else', () => {
    expect(parseHex('f97316')).toBe('#F97316')
    expect(parseHex('#abc')).toBe('#AABBCC')
    expect(parseHex(' #0EA5E9 ')).toBe('#0EA5E9')
    for (const bad of ['', '#12', '12345', '#ggg', 'red', '#1234567']) expect(parseHex(bad)).toBeNull()
  })

  it('property: hex to hue, saturation and brightness and back is the same colour', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), (n) => {
        const hex = `#${n.toString(16).padStart(6, '0').toUpperCase()}`
        return hsvToHex(hexToHsv(hex)) === hex
      }),
    )
  })

  it('recent colours: newest first, no repeats, at most 6', () => {
    let list: string[] = []
    for (const c of ['#111111', '#222222', '#111111', '#333333', '#444444', '#555555', '#666666', '#777777']) list = withRecent(list, c)
    expect(list).toEqual(['#777777', '#666666', '#555555', '#444444', '#333333', '#111111'])
    expect(withRecent(list, 'nope')).toEqual(list)
  })
})

describe('opacity in colours', () => {
  it('reads and writes 8-digit colours; a solid colour stays 6 digits', () => {
    expect(parseHex('#11223380')).toBe('#11223380')
    expect(parseHex('#112233FF')).toBe('#112233')
    expect(splitColour('#11223380')?.alpha).toBeCloseTo(0.5, 1)
    expect(joinColour('#112233', 1)).toBe('#112233')
    expect(joinColour('#112233', 0.5)).toBe('#11223380')
  })
  it('property: joining then splitting keeps the colour and the opacity to 1/255', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), fc.integer({ min: 0, max: 255 }), (n, a) => {
        const hex = `#${n.toString(16).padStart(6, '0').toUpperCase()}`
        const back = splitColour(joinColour(hex, a / 255))
        return back !== null && back.hex === hex && Math.abs(back.alpha - a / 255) < 1 / 255
      }),
    )
  })
})

describe('Custom colour picker (Figma 256:5707)', () => {
  it('opens beside the card with the square, the hue bar, the preview and the hex field', () => {
    setup()
    openPicker()
    expect(screen.getByRole('dialog', { name: 'Custom colour' })).toBeTruthy()
    expect(screen.getByRole('slider', { name: 'Opacity' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
    expect(screen.getByRole('slider', { name: 'Saturation and brightness' })).toBeTruthy()
    expect(screen.getByRole('slider', { name: 'Hue' })).toBeTruthy()
    expect(hexField().value).toBe('#6366F1')
    expect(screen.queryByText('Recent')).toBeNull() // nothing picked yet
  })

  it('typing a hex colour shows at once; a bad one is ignored and the last good colour stays', () => {
    const store = setup()
    openPicker()
    fireEvent.change(hexField(), { target: { value: 'f97316' } })
    fireEvent.keyDown(hexField(), { key: 'Enter' })
    expect(fill(store)).toBe('#F97316')
    fireEvent.change(hexField(), { target: { value: 'orange' } })
    fireEvent.blur(hexField())
    expect(fill(store)).toBe('#F97316')
    expect(hexField().value).toBe('#F97316')
  })

  it('arrow keys move the square and the hue (Shift: bigger steps)', () => {
    const store = setup()
    openPicker()
    fireEvent.change(hexField(), { target: { value: '#808080' } })
    fireEvent.keyDown(hexField(), { key: 'Enter' })
    const square = screen.getByRole('slider', { name: 'Saturation and brightness' })
    fireEvent.keyDown(square, { key: 'ArrowUp', shiftKey: true })
    expect(hexToHsv(fill(store)).v).toBeCloseTo(0.6, 1)
    fireEvent.keyDown(square, { key: 'ArrowRight', shiftKey: true })
    expect(hexToHsv(fill(store)).s).toBeCloseTo(0.1, 1)
    const hue = screen.getByRole('slider', { name: 'Hue' })
    fireEvent.keyDown(hue, { key: 'ArrowRight', shiftKey: true })
    expect(screen.getByRole('slider', { name: 'Hue' }).getAttribute('aria-valuenow')).toBe('10')
  })

  it('the whole pick is one undo step when it closes; Escape closes it; the colour goes to Recent', () => {
    const store = setup()
    openPicker()
    for (const c of ['#111111', '#F97316', '#0EA5E9']) {
      fireEvent.change(hexField(), { target: { value: c } })
      fireEvent.keyDown(hexField(), { key: 'Enter' })
    }
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Custom colour' })).toBeNull()
    expect(store.getState().undoStack).toHaveLength(1)
    expect(store.getState().recentColours).toEqual(['#0EA5E9'])
    expect(store.getState().selectedObjectId).toBe('st') // Escape closed only the picker
    expect(screen.getByRole('radio', { name: 'Custom colour' }).getAttribute('aria-checked')).toBe('true')
    act(() => store.getState().undo())
    expect(fill(store)).toBe('#6366F1')
  })

  it('opacity: the field and the arrows change it, and the colour gets an alpha; Done closes it as one undo step', () => {
    const store = setup()
    openPicker()
    const field = screen.getByLabelText('Opacity percent') as HTMLInputElement
    fireEvent.change(field, { target: { value: '50%' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(fill(store)).toBe('#6366F180')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Opacity' }), { key: 'ArrowRight', shiftKey: true })
    expect(field.value).toBe('60%')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: 'Custom colour' })).toBeNull()
    expect(store.getState().undoStack).toHaveLength(1)
  })

  it('no eyedropper button where the browser has none', () => {
    setup()
    openPicker()
    expect(screen.queryByRole('button', { name: 'Pick a colour from the screen' })).toBeNull()
  })

  it('a press outside closes it; a recent colour can be picked again', () => {
    const store = setup()
    act(() => store.getState().addRecentColour('#E11D48'))
    openPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Recent colour #E11D48' }))
    expect(fill(store)).toBe('#E11D48')
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog', { name: 'Custom colour' })).toBeNull()
    expect(store.getState().undoStack).toHaveLength(1)
  })
})

describe('picker look (Figma 469:9272)', () => {
  it('has no shadow box of its own: the shadow is a drop-shadow on a wrapper, and Done is #404040', () => {
    setup()
    openPicker()
    expect(document.querySelector('.dm-sq-shadow')).toBeNull()
    expect(document.querySelector('.dm-cp-wrap .dm-cp')).not.toBeNull()
    expect(editorCss).toMatch(/\.dm-pill\.dm-cp__done\s*{[^}]*background:\s*#404040/)
    expect(editorCss).toMatch(/\.dm-cp-wrap\s*{[^}]*filter:\s*drop-shadow/)
  })
})
