import { act, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GameTimer from './GameTimer'

const START = new Date('2026-11-01T12:00:00.000Z')
/** Server-style deadline: microsecond precision, `seconds` after START. */
const deadlineIn = (seconds: number) =>
  new Date(START.getTime() + seconds * 1000).toISOString().replace('Z', '123Z')

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
})

afterEach(() => {
  vi.useRealTimers()
})

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('GameTimer', () => {
  it('shows the seconds remaining until the server deadline', () => {
    render(<GameTimer deadlineAt={deadlineIn(30)} />)
    expect(screen.getByTestId('timer-seconds')).toHaveTextContent('30s')

    advance(10_000)
    expect(screen.getByTestId('timer-seconds')).toHaveTextContent('20s')
  })

  it('shows a placeholder while there is no deadline', () => {
    render(<GameTimer deadlineAt={null} />)
    expect(screen.getByRole('timer')).toHaveTextContent('--')
  })

  it('fires onExpire exactly once, with the exact deadline string, when time runs out', () => {
    const onExpire = vi.fn()
    const deadline = deadlineIn(3)
    render(<GameTimer deadlineAt={deadline} onExpire={onExpire} />)

    advance(2_800)
    expect(onExpire).not.toHaveBeenCalled()

    advance(400)
    expect(onExpire).toHaveBeenCalledTimes(1)
    expect(onExpire).toHaveBeenCalledWith(deadline) // untouched, microseconds included

    advance(10_000) // keeps running in the background: still only one event
    expect(onExpire).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('timer-seconds')).toHaveTextContent('0s')
  })

  it('clears its interval after expiry', () => {
    render(<GameTimer deadlineAt={deadlineIn(1)} onExpire={vi.fn()} />)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    advance(1_500)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cleans up its timer when unmounted mid-countdown', () => {
    const onExpire = vi.fn()
    const { unmount } = render(<GameTimer deadlineAt={deadlineIn(30)} onExpire={onExpire} />)
    expect(vi.getTimerCount()).toBe(1)

    unmount()
    expect(vi.getTimerCount()).toBe(0)

    advance(60_000)
    expect(onExpire).not.toHaveBeenCalled()
  })

  it('does not create overlapping intervals or double-fire under React Strict Mode', () => {
    const onExpire = vi.fn()
    render(
      <StrictMode>
        <GameTimer deadlineAt={deadlineIn(2)} onExpire={onExpire} />
      </StrictMode>,
    )
    // Strict Mode mounts, unmounts and re-mounts the effect: still one live interval.
    expect(vi.getTimerCount()).toBe(1)

    advance(3_000)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('fires immediately (once) when mounted with a deadline that already passed', () => {
    const onExpire = vi.fn()
    render(
      <StrictMode>
        <GameTimer deadlineAt={deadlineIn(-5)} onExpire={onExpire} />
      </StrictMode>,
    )
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('arms a new one-shot expiry for each new deadline', () => {
    const onExpire = vi.fn()
    const first = deadlineIn(2)
    const { rerender } = render(<GameTimer deadlineAt={first} onExpire={onExpire} />)
    advance(2_500)
    expect(onExpire).toHaveBeenCalledTimes(1)

    const second = deadlineIn(5)
    rerender(<GameTimer deadlineAt={second} onExpire={onExpire} />)
    expect(screen.getByTestId('timer-seconds')).toHaveTextContent(/[0-9]s/)
    advance(3_000)
    expect(onExpire).toHaveBeenCalledTimes(2)
    expect(onExpire).toHaveBeenLastCalledWith(second)
  })

  it('recomputes from the clock after a throttled background tab wakes up', () => {
    render(<GameTimer deadlineAt={deadlineIn(30)} />)

    // The tab slept for 20s: the system clock moved but no interval ticks ran.
    vi.setSystemTime(new Date(START.getTime() + 20_000))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(screen.getByTestId('timer-seconds')).toHaveTextContent('10s')
  })
})
