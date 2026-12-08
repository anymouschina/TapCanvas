import { describe, expect, it } from 'vitest'
import { viewportMoved } from './viewportMotion'

describe('viewportMoved', () => {
  it('ignores sub-pixel jitter and zero-displacement taps', () => {
    const start = { x: 100, y: 200, zoom: 1 }
    expect(viewportMoved(start, { x: 100, y: 200, zoom: 1 })).toBe(false)
    expect(viewportMoved(start, { x: 100.4, y: 199.6, zoom: 1.0005 })).toBe(false)
  })

  it('detects real translation and zoom gestures', () => {
    const start = { x: 100, y: 200, zoom: 1 }
    expect(viewportMoved(start, { x: 101, y: 200, zoom: 1 })).toBe(true)
    expect(viewportMoved(start, { x: 100, y: 199, zoom: 1 })).toBe(true)
    expect(viewportMoved(start, { x: 100, y: 200, zoom: 1.005 })).toBe(true)
    expect(viewportMoved({ x: 0, y: 0, zoom: 0.2 }, { x: 0, y: 0, zoom: 0.2005 })).toBe(true)
  })
})
