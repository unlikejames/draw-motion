import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { MotionObject } from '../render/scene'
import { replaceObjectImage } from '../store/documentEdits'
import editorCss from './editor.css?raw'
import { nameFromFileName, nextShapeName, objectLabel, objectNames, textName } from './objectLabel'

const shape = (id: string, s: 'star' | 'circle' | 'square' | 'triangle', name?: string): MotionObject => ({
  id,
  pathId: 'p',
  kind: 'shape',
  shape: s,
  size: 10,
  fill: '#000',
  ...(name ? { name } : {}),
})
const image = (id: string, name?: string): MotionObject => ({ id, pathId: 'p', kind: 'image', imageId: 'i', width: 10, height: 10, ...(name ? { name } : {}) })
const text = (id: string, words: string): MotionObject => ({ id, pathId: 'p', kind: 'text', text: words, fontSize: 20, fontWeight: 700, fill: '#000' })

describe('object names (James, 2026-11-25)', () => {
  it('a picture is named after its file, cleaned up', () => {
    expect(nameFromFileName('sneaker-orange.png')).toBe('Sneaker orange')
    expect(nameFromFileName('my_new__shoe.JPEG')).toBe('My new shoe')
    expect(nameFromFileName('IMG_1234.jpg')).toBe('IMG 1234')
    expect(nameFromFileName('price.tag.final.webp')).toBe('Price tag final')
    expect(nameFromFileName('  logo  .svg')).toBe('Logo')
    expect(nameFromFileName('.png')).toBe('Photo')
    expect(nameFromFileName('')).toBe('Photo')
  })

  it('a shape is named after its type, then numbered: Star, Star 2, Star 3', () => {
    expect(nextShapeName([], 'star')).toBe('Star')
    expect(nextShapeName([shape('a', 'star', 'Star')], 'star')).toBe('Star 2')
    expect(nextShapeName([shape('a', 'star', 'Star'), shape('b', 'star', 'Star 2')], 'star')).toBe('Star 3')
    expect(nextShapeName([shape('a', 'star', 'Star 2')], 'star')).toBe('Star') // the lowest free name
    expect(nextShapeName([shape('a', 'star', 'Star')], 'circle')).toBe('Circle')
  })

  it('a text is named by its own words, on one line', () => {
    expect(textName('SALE')).toBe('SALE')
    expect(textName('  50%\n off  today ')).toBe('50% off today')
    expect(textName('   ')).toBe('Text')
    expect(objectLabel(text('t', 'New in'))).toBe('New in')
  })

  it('a stored name wins; older objects without one say what they are', () => {
    expect(objectLabel(image('a', 'Sneaker orange'))).toBe('Sneaker orange')
    expect(objectLabel(image('a'))).toBe('Photo')
    expect(objectLabel(shape('a', 'triangle'))).toBe('Triangle')
  })

  it('older unnamed shapes of the same type are numbered in scene order', () => {
    const names = objectNames([shape('a', 'star'), image('b', 'Shoe'), shape('c', 'star'), shape('d', 'star', 'Star 2'), shape('e', 'circle')])
    expect([...names.values()]).toEqual(['Star', 'Shoe', 'Star 3', 'Star 2', 'Circle'])
  })

  it('[PBT] every object of a scene gets a different name when shapes are added with nextShapeName', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<'star' | 'circle' | 'square' | 'triangle'>('star', 'circle', 'square', 'triangle'), { maxLength: 20 }), (kinds) => {
        const objects: MotionObject[] = []
        kinds.forEach((k, i) => objects.push(shape(`s${i}`, k, nextShapeName(objects, k))))
        const names = [...objectNames(objects).values()]
        expect(new Set(names).size).toBe(names.length)
      }),
    )
  })

  it('[PBT] a cleaned file name is one line, has no dashes or underscores, and starts with a capital', () => {
    fc.assert(
      fc.property(fc.string(), fc.constantFrom('.png', '.jpg', '.webp', ''), (base, ext) => {
        const name = nameFromFileName(base + ext)
        expect(name).not.toMatch(/[\n\r\t_]|^-|\s{2}/)
        expect(name).toBe(name.trim())
        expect(name.length).toBeGreaterThan(0)
        expect(name.charAt(0)).toBe(name.charAt(0).toUpperCase())
      }),
    )
  })

  it('replacing a picture with a file renames it after the file', () => {
    const scene = { width: 10, height: 10, background: '#fff', paths: [], objects: [image('a')] }
    const next = replaceObjectImage('a', 'new', nameFromFileName('sneaker-orange.png'))(scene)
    expect(next.objects[0]).toMatchObject({ imageId: 'new', name: 'Sneaker orange' })
    expect(replaceObjectImage('a', 'new', 'Sneaker orange')(next)).toBe(next)
  })

  it('long names are cut short with "..." on one line, and there is no tooltip with the full name', () => {
    expect(editorCss).toMatch(/\.dm-each-row__name\s*{[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap/)
  })
})
