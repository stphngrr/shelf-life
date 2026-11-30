// ABOUTME: Tests for choosing between the books and stats pages through the URL's query string.
// ABOUTME: Uses jsdom's real location and history objects.

import { act, renderHook, waitFor } from '@testing-library/react'
import { useCurrentPage } from './useCurrentPage.ts'

describe('useCurrentPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('shows the books by default', () => {
    const { result } = renderHook(() => useCurrentPage())

    expect(result.current[0]).toBe('books')
  })

  it('shows the stats for ?view=stats', () => {
    window.history.replaceState(null, '', '/?view=stats')

    const { result } = renderHook(() => useCurrentPage())

    expect(result.current[0]).toBe('stats')
  })

  it('treats an unknown view as the books', () => {
    window.history.replaceState(null, '', '/?view=charts')

    const { result } = renderHook(() => useCurrentPage())

    expect(result.current[0]).toBe('books')
  })

  it('opens the stats as a new history entry, keeping the filters in the hash', () => {
    window.history.replaceState(null, '', '/#years=2024')
    const { result } = renderHook(() => useCurrentPage())
    const lengthBefore = window.history.length

    act(() => result.current[1]('stats'))

    expect(result.current[0]).toBe('stats')
    expect(window.location.search).toBe('?view=stats')
    expect(window.location.hash).toBe('#years=2024')
    expect(window.history.length).toBe(lengthBefore + 1)
  })

  it('goes back to the books, with no view left in the URL', () => {
    window.history.replaceState(null, '', '/?view=stats#years=2024')
    const { result } = renderHook(() => useCurrentPage())

    act(() => result.current[1]('books'))

    expect(result.current[0]).toBe('books')
    expect(window.location.search).toBe('')
    expect(window.location.hash).toBe('#years=2024')
  })

  it('follows the back button', async () => {
    const { result } = renderHook(() => useCurrentPage())
    act(() => result.current[1]('stats'))

    act(() => window.history.back())

    await waitFor(() => expect(result.current[0]).toBe('books'))
  })
})
