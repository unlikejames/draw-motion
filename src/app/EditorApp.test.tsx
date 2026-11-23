// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { makeSampleScene } from '../editor/sampleScene'
import { objectsOnPath } from '../render/scene'
import { EditorApp } from './EditorApp'
import { routeFor } from './routes'

afterEach(cleanup)

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
}

describe('routes', () => {
  it('sends /dev to the dev page and everything else to the editor', () => {
    expect(routeFor('/dev')).toBe('dev')
    expect(routeFor('/dev/')).toBe('dev')
    expect(routeFor('/')).toBe('editor')
    expect(routeFor('/anything')).toBe('editor')
  })
})

describe('sample scene', () => {
  const scene = makeSampleScene()

  it('has the dev path first and two sample paths', () => {
    expect(scene.paths).toHaveLength(3)
    expect(scene.paths[0]?.id).toBe('dev-path')
    expect(scene.paths[0]?.pauses).toHaveLength(1)
  })

  it('has unique ids and every object sits on a path that exists', () => {
    const pathIds = scene.paths.map((p) => p.id)
    expect(new Set(pathIds).size).toBe(pathIds.length)
    const objectIds = scene.objects.map((o) => o.id)
    expect(new Set(objectIds).size).toBe(objectIds.length)
    for (const o of scene.objects) expect(pathIds).toContain(o.pathId)
    for (const id of pathIds) expect(objectsOnPath(scene, id).length).toBeGreaterThan(0)
  })

  it('keeps every path point inside the canvas', () => {
    for (const p of scene.paths) {
      for (const pt of p.points) {
        expect(pt.x).toBeGreaterThanOrEqual(0)
        expect(pt.x).toBeLessThanOrEqual(scene.width)
        expect(pt.y).toBeGreaterThanOrEqual(0)
        expect(pt.y).toBeLessThanOrEqual(scene.height)
      }
    }
  })
})

describe('EditorApp', () => {
  it('shows the editor on a desktop-sized window', () => {
    setWidth(1440)
    render(<EditorApp />)
    expect(screen.getByRole('main')).toBeTruthy()
    expect(screen.queryByText(/open Draw Motion on a desktop/i)).toBeNull()
  })

  it('shows a friendly note under 1280 pixels, and the editor again when the window grows', () => {
    setWidth(900)
    render(<EditorApp />)
    expect(screen.getByText(/open Draw Motion on a desktop/i)).toBeTruthy()
    act(() => {
      setWidth(1400)
      window.dispatchEvent(new Event('resize'))
    })
    expect(screen.queryByText(/open Draw Motion on a desktop/i)).toBeNull()
  })
})
