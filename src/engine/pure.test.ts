import { describe, expect, it } from 'vitest'
import * as engine from './index'

// Source text of every engine file (tests and helpers excluded), read with Vite's ?raw import.
const all = import.meta.glob<string>('./*.ts', { query: '?raw', import: 'default', eager: true })
const files = Object.entries(all).filter(([name]) => !/\.test\.ts$/.test(name) && !name.endsWith('testHelpers.ts'))
const sources = files.map(([name]) => name)

const banned: [string, RegExp][] = [
  ['React', /from\s+['"]react/],
  ['react-dom', /from\s+['"]react-dom/],
  ['a store', /from\s+['"](zustand|\.\.\/store)/],
  ['the document', /\bdocument\./],
  ['the window', /\bwindow\./],
  ['canvas types', /\b(HTMLCanvasElement|CanvasRenderingContext2D|OffscreenCanvas|HTMLElement|ImageBitmap)\b/],
  ['animation frames', /requestAnimationFrame/],
  ['the clock', /\b(Date\.now|performance\.now)\b/],
  ['random numbers', /Math\.random/],
]

describe('engine stays pure', () => {
  it('has source files to check', () => {
    expect(sources.length).toBeGreaterThan(5)
  })

  for (const file of sources) {
    it(`${file} has no React, DOM, clock or random numbers`, () => {
      const text = all[file]
      const hits = banned.filter(([, re]) => re.test(text)).map(([name]) => name)
      expect(hits).toEqual([])
    })
  }

  it('does not use explicit any', () => {
    for (const file of sources) {
      expect(all[file]).not.toMatch(/:\s*any\b|<any>|as any\b/)
    }
  })
})

describe('engine public exports', () => {
  it('exposes the main functions', () => {
    for (const name of ['preparePath', 'pointAt', 'angleAt', 'applyFeel', 'timelineAt', 'rawPose', 'smoothedPose', 'PoseCache']) {
      expect(typeof (engine as Record<string, unknown>)[name]).toBe('function')
    }
  })
})
