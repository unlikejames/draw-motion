// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ROLL, RollingTitle, TITLE_WORDS } from './RollingTitle'

afterEach(() => vi.useRealTimers())

describe('the banner wave follows the title (James, 3 Dec)', () => {
  it('each new word calls onRoll (the banner wave plays), and after two rounds it stops', () => {
    vi.useFakeTimers()
    const onRoll = vi.fn()
    render(<RollingTitle onRoll={onRoll} />)
    for (let i = 0; i < TITLE_WORDS.length * ROLL.rounds + 3; i++) act(() => void vi.advanceTimersByTime(ROLL.holdMs))
    expect(onRoll).toHaveBeenCalledTimes(TITLE_WORDS.length * ROLL.rounds)
  })
})
