// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button, Slider } from '../ui'

afterEach(cleanup)

describe('component test tooling', () => {
  it('renders a button and reacts to a click', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Press me</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Press me' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('Slider can hide its number and still tells screen readers the value', () => {
    render(<Slider label="Speed" value={40} min={0} max={100} onChange={() => undefined} format={(v) => `${v} percent`} hideValue />)
    const input = screen.getByRole('slider', { name: 'Speed' })
    expect(input.getAttribute('aria-valuetext')).toBe('40 percent')
    expect(screen.queryByText('40 percent')).toBeNull()
  })
})
