import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { projectCanvasEdges, useCanvasDetailLevel } from './useCanvasDetailLevel'

describe('settled canvas detail', () => {
  it('keeps both levels stable throughout a gesture and applies only the final zoom', () => {
    const { result } = renderHook(() => useCanvasDetailLevel(true))
    act(() => result.current.updateZoom(0.08))
    const overview = result.current.detail
    act(() => {
      result.current.beginMovement()
      for (const zoom of [0.2, 0.4, 0.3, 0.6]) result.current.updateZoom(zoom)
    })
    expect(result.current.detail).toBe(overview)
    act(() => result.current.settleMovement())
    expect(result.current.detail).toEqual({ overview: false, edgesSuspended: false })
  })

  it('retains hysteresis and ignores transient threshold crossings', () => {
    const { result } = renderHook(() => useCanvasDetailLevel(true))
    act(() => result.current.updateZoom(0.3))
    const overview = result.current.detail
    act(() => {
      result.current.beginMovement()
      result.current.updateZoom(0.6)
      result.current.beginMovement()
      result.current.updateZoom(0.34)
      result.current.settleMovement()
    })
    expect(result.current.detail).toBe(overview)
    act(() => result.current.updateZoom(0.37))
    expect(result.current.detail).toEqual({ overview: true, edgesSuspended: false })
    act(() => result.current.updateZoom(0.4))
    expect(result.current.detail.overview).toBe(false)
  })

  it('uses the latest graph size on settle and handles programmatic zoom without a gesture', () => {
    const { result, rerender } = renderHook(({ heavy }) => useCanvasDetailLevel(heavy), { initialProps: { heavy: true } })
    act(() => {
      result.current.updateZoom(0.2)
      result.current.beginMovement()
    })
    rerender({ heavy: false })
    expect(result.current.detail.overview).toBe(true)
    act(() => result.current.settleMovement())
    expect(result.current.detail).toEqual({ overview: false, edgesSuspended: true })
    act(() => result.current.updateZoom(1))
    expect(result.current.detail.edgesSuspended).toBe(false)
  })

  it('unmounts rendered edges without mutating the graph and restores the latest edges', () => {
    const original = [{ id: 'a-b', source: 'a', target: 'b', selected: true }]
    const suspended = projectCanvasEdges(original, true)
    expect(suspended).toEqual([])
    const edited = [...original, { id: 'b-c', source: 'b', target: 'c', selected: false }]
    expect(projectCanvasEdges(edited, true)).toBe(suspended)
    expect(projectCanvasEdges(edited, false)).toBe(edited)
    expect(original).toEqual([{ id: 'a-b', source: 'a', target: 'b', selected: true }])
  })
})
