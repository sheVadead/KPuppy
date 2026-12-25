import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/preact'
import { useCalmValue } from '../../src/hooks/useCalmValue'

describe('useCalmValue', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 10_000 }) })
  afterEach(() => { vi.useRealTimers() })

  const setup = () => renderHook(({ value }) => useCalmValue(value), { initialProps: { value: 'a' } })
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

  it('follows single changes at once', () => {
    const { result, rerender } = setup()
    rerender({ value: 'b' })
    expect(result.current).toBe('b')
    wait(300)
    rerender({ value: 'c' })
    expect(result.current).toBe('c')
  })

  it('shows only the last value of a fast run, after it ends', () => {
    const { result, rerender } = setup()
    for (const value of ['b', 'c', 'd', 'e']) {
      rerender({ value })
      wait(100)
      expect(result.current).toBe('b')
    }
    wait(100)
    expect(result.current).toBe('e')
  })

  it('does not go back to an old value when the run returns to the shown one', () => {
    const { result, rerender } = setup()
    rerender({ value: 'b' })
    wait(50)
    rerender({ value: 'c' })
    wait(50)
    rerender({ value: 'b' })
    wait(500)
    expect(result.current).toBe('b')
  })
})
