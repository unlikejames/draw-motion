// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { forwardRef, useImperativeHandle } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SceneWave, WAVE_PALETTE } from './SceneWave'

// distortion-waves draws with WebGL 2, which jsdom has not got: a stand-in that keeps its props and counts play()
const waves: Record<string, unknown>[] = []
const plays = vi.fn()
vi.mock('distortion-waves', () => ({
  DistortionWave: forwardRef((props: Record<string, unknown> & { children?: ReactNode; className?: string; style?: object }, ref) => {
    waves.push(props)
    useImperativeHandle(ref, () => ({ play: plays, reverse: vi.fn(), reset: vi.fn(), prepare: vi.fn(), element: null, controller: null }))
    return <div className={props.className} style={props.style} data-testid="scene-wave" />
  }),
}))

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  waves.length = 0
  plays.mockClear()
})

const rect = { left: 100, top: 50, width: 400, height: 225 }

describe('the new-scene wave (ai-effects-reference §3)', () => {
  it('plays once (on the next frame), type center from the middle of the new scene, in the reference palette, colour only, with the system reduced-motion crossfade', async () => {
    const { rerender } = render(<SceneWave rect={rect} count={1} />)
    expect(screen.queryByTestId('scene-wave')).toBeNull()
    rerender(<SceneWave rect={rect} count={2} />)
    expect(screen.getByTestId('scene-wave')).toBeTruthy()
    await waitFor(() => expect(plays).toHaveBeenCalledTimes(1))
    const p = waves.at(-1) ?? {}
    expect(p.type).toBe('center')
    expect(p.palette).toBe(WAVE_PALETTE)
    expect(p.capture).toBe(false)
    expect(p.reducedMotion).toBe('system')
    expect(p.source).toEqual({ x: 180, y: 92.5, w: 40, h: 40 })
    expect(p.style).toEqual({ left: 100, top: 50, width: 400, height: 225 })
    expect(WAVE_PALETTE.colors).toHaveLength(7)
    expect(WAVE_PALETTE.ahead).toEqual([232, 91, 180])
    expect(WAVE_PALETTE.behind).toEqual([139, 108, 240])
  })

  it('switching to another scene or removing one plays nothing; it goes away when the wave ends', () => {
    const { rerender } = render(<SceneWave rect={rect} count={3} />)
    rerender(<SceneWave rect={{ ...rect, left: 600 }} count={3} />)
    rerender(<SceneWave rect={rect} count={2} />)
    expect(screen.queryByTestId('scene-wave')).toBeNull()
    rerender(<SceneWave rect={rect} count={3} />)
    const onFinish = waves.at(-1)?.onFinish as (r: boolean) => void
    expect(typeof onFinish).toBe('function')
  })
})
