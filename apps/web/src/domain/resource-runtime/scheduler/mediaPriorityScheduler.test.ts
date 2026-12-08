import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  abortVideoElement,
  acquireImagePermit,
  acquireVideoLease,
  getMediaSchedulerStats,
  isVideoTierPreempted,
  requestImagePermit,
  resetMediaSchedulerForTest,
  subscribeVideoPreemption,
  type ImagePermitHandle,
} from '../index'

describe('mediaPriorityScheduler', () => {
  afterEach(() => {
    resetMediaSchedulerForTest()
    vi.restoreAllMocks()
  })

  it('preempts interactive and ambient leases when foreground acquires and resumes in tier order on release', () => {
    const events: string[] = []
    const ambient = acquireVideoLease('ambient', {
      onSuspend: () => events.push('ambient:suspend'),
      onResume: () => events.push('ambient:resume'),
    })
    expect(isVideoTierPreempted('ambient')).toBe(false)

    const interactive = acquireVideoLease('interactive', {
      onSuspend: () => events.push('interactive:suspend'),
      onResume: () => events.push('interactive:resume'),
    })
    expect(events).toEqual(['ambient:suspend'])
    expect(isVideoTierPreempted('ambient')).toBe(true)
    expect(isVideoTierPreempted('interactive')).toBe(false)

    const foreground = acquireVideoLease('foreground', {
      onSuspend: () => events.push('foreground:suspend'),
      onResume: () => events.push('foreground:resume'),
    })
    expect(events).toEqual(['ambient:suspend', 'interactive:suspend'])
    expect(isVideoTierPreempted('interactive')).toBe(true)
    expect(isVideoTierPreempted('foreground')).toBe(false)

    foreground.release()
    expect(events).toEqual(['ambient:suspend', 'interactive:suspend', 'interactive:resume'])
    expect(isVideoTierPreempted('interactive')).toBe(false)
    expect(isVideoTierPreempted('ambient')).toBe(true)

    interactive.release()
    expect(events).toEqual(['ambient:suspend', 'interactive:suspend', 'interactive:resume', 'ambient:resume'])
    expect(isVideoTierPreempted('ambient')).toBe(false)

    ambient.release()
  })

  it('immediately suspends a newly acquired ambient lease while foreground is active and notifies subscribers', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeVideoPreemption(listener)

    const foreground = acquireVideoLease('foreground', { onSuspend: vi.fn(), onResume: vi.fn() })
    const ambientSuspend = vi.fn()
    const ambientResume = vi.fn()
    const ambient = acquireVideoLease('ambient', { onSuspend: ambientSuspend, onResume: ambientResume })

    expect(ambientSuspend).toHaveBeenCalledTimes(1)
    expect(ambientResume).toHaveBeenCalledTimes(0)
    expect(listener).toHaveBeenCalled()

    foreground.release()
    expect(ambientResume).toHaveBeenCalledTimes(1)

    ambient.release()
    unsubscribe()
  })

  it('caps normal image permits at 6 and dispatches queued permits in strict priority order', () => {
    const held: ImagePermitHandle[] = []
    for (let i = 0; i < 6; i += 1) {
      acquireImagePermit('visible', (h) => held.push(h))
    }
    expect(getMediaSchedulerStats().activeImagePermits).toBe(6)

    const order: string[] = []
    acquireImagePermit('background', (h) => { order.push('background'); h.release() })
    acquireImagePermit('prefetch', (h) => { order.push('prefetch'); h.release() })
    acquireImagePermit('visible', (h) => { order.push('visible'); h.release() })
    acquireImagePermit('critical', (h) => { order.push('critical'); h.release() })

    expect(order).toEqual([])
    expect(getMediaSchedulerStats().pendingImagePermits).toBe(4)

    held[0]!.release()
    expect(order).toEqual(['critical', 'visible', 'prefetch', 'background'])
    expect(getMediaSchedulerStats().pendingImagePermits).toBe(0)

    for (let i = 1; i < held.length; i += 1) held[i]!.release()
    expect(getMediaSchedulerStats().activeImagePermits).toBe(0)
  })

  it('pauses visible/prefetch/background image permits during P0 buffering, allows 2 critical slots, throttles to 2 on markReady, and restores 6 on release', () => {
    const foreground = acquireVideoLease('foreground', { onSuspend: vi.fn(), onResume: vi.fn() })
    expect(getMediaSchedulerStats().bufferingForegroundVideos).toBe(1)

    const granted: string[] = []
    const handles: ImagePermitHandle[] = []
    const record = (label: string) => (h: ImagePermitHandle) => {
      granted.push(label)
      handles.push(h)
    }

    acquireImagePermit('critical', record('critical-1'))
    acquireImagePermit('critical', record('critical-2'))
    acquireImagePermit('critical', record('critical-3'))
    acquireImagePermit('visible', record('visible-1'))
    acquireImagePermit('visible', record('visible-2'))
    acquireImagePermit('visible', record('visible-3'))
    acquireImagePermit('background', record('background-1'))

    expect(granted).toEqual(['critical-1', 'critical-2'])

    handles.shift()!.release()
    handles.shift()!.release()
    expect(granted).toEqual(['critical-1', 'critical-2', 'critical-3'])

    handles.shift()!.release()
    foreground.markReady()

    expect(granted).toEqual(['critical-1', 'critical-2', 'critical-3', 'visible-1', 'visible-2'])
    expect(getMediaSchedulerStats().activeImagePermits).toBe(2)

    foreground.release()
    expect(granted).toEqual([
      'critical-1',
      'critical-2',
      'critical-3',
      'visible-1',
      'visible-2',
      'visible-3',
      'background-1',
    ])

    for (const h of handles) h.release()
    expect(getMediaSchedulerStats().activeImagePermits).toBe(0)
  })

  it('supports AbortSignal on requestImagePermit', async () => {
    const preAborted = new AbortController()
    preAborted.abort()
    await expect(requestImagePermit('visible', preAborted.signal)).rejects.toMatchObject({ name: 'AbortError' })

    const foreground = acquireVideoLease('foreground', { onSuspend: vi.fn(), onResume: vi.fn() })
    const controller = new AbortController()
    const pending = requestImagePermit('visible', controller.signal)
    expect(getMediaSchedulerStats().pendingImagePermits).toBe(1)

    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(getMediaSchedulerStats().pendingImagePermits).toBe(0)

    foreground.release()
  })

  it('safely pauses, removes src, and calls load in abortVideoElement even when load throws', () => {
    const pause = vi.fn()
    const removeAttribute = vi.fn()
    const load = vi.fn(() => {
      throw new Error('Not implemented in jsdom')
    })
    const fakeVideo = { pause, removeAttribute, load } as unknown as HTMLVideoElement

    expect(() => abortVideoElement(fakeVideo)).not.toThrow()
    expect(pause).toHaveBeenCalledTimes(1)
    expect(removeAttribute).toHaveBeenCalledWith('src')
    expect(load).toHaveBeenCalledTimes(1)

    expect(() => abortVideoElement(null)).not.toThrow()
    expect(() => abortVideoElement(undefined)).not.toThrow()
  })
})
