import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setCanvasViewportMoving } from '../hooks/useViewportVisibility'
import { useResourceRuntimeStore } from '../store/resourceRuntimeStore'
import {
  enqueueImageDecode,
  getImageDecodeQueueStats,
  resetImageDecodeQueueForTest,
} from './imageDecodeQueue'

type Deferred = {
  promise: Promise<void>
  resolve: () => void
}

function createDeferred(): Deferred {
  let resolve!: () => void
  const promise = new Promise<void>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function makeFakeImage(decodeFn: () => Promise<void>): HTMLImageElement {
  return { decode: decodeFn } as unknown as HTMLImageElement
}

describe('imageDecodeQueue', () => {
  let rafQueue: FrameRequestCallback[] = []

  beforeEach(() => {
    resetImageDecodeQueueForTest()
    setCanvasViewportMoving(false)
    useResourceRuntimeStore.setState({ maxConcurrentDecodes: 2 })
    rafQueue = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
  })

  afterEach(() => {
    resetImageDecodeQueueForTest()
    setCanvasViewportMoving(false)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const flushRaf = () => {
    const callbacks = rafQueue.splice(0, rafQueue.length)
    for (const cb of callbacks) cb(16)
  }

  it('caps concurrent decode() calls at maxConcurrentDecodes and orders by priority', async () => {
    const started: string[] = []
    const settled: string[] = []
    const deferreds = new Map<string, Deferred>()

    const enqueue = (name: string, priority: 'critical' | 'visible' | 'prefetch' | 'background') => {
      const deferred = createDeferred()
      deferreds.set(name, deferred)
      const img = makeFakeImage(() => {
        started.push(name)
        return deferred.promise
      })
      return enqueueImageDecode(img, priority, () => settled.push(name))
    }

    enqueue('bg-1', 'background')
    enqueue('prefetch-1', 'prefetch')
    enqueue('visible-1', 'visible')
    enqueue('critical-1', 'critical')

    flushRaf()
    expect(started).toEqual(['critical-1', 'visible-1'])
    expect(getImageDecodeQueueStats()).toEqual({ active: 2, pending: 2 })

    deferreds.get('critical-1')!.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(settled).toEqual(['critical-1'])

    flushRaf()
    expect(started).toEqual(['critical-1', 'visible-1', 'prefetch-1'])
    expect(getImageDecodeQueueStats()).toEqual({ active: 2, pending: 1 })

    deferreds.get('visible-1')!.resolve()
    await Promise.resolve()
    await Promise.resolve()
    flushRaf()
    expect(started).toEqual(['critical-1', 'visible-1', 'prefetch-1', 'bg-1'])

    deferreds.get('prefetch-1')!.resolve()
    deferreds.get('bg-1')!.resolve()
    await Promise.resolve()
    await Promise.resolve()
    expect(settled).toEqual(['critical-1', 'visible-1', 'prefetch-1', 'bg-1'])
    expect(getImageDecodeQueueStats()).toEqual({ active: 0, pending: 0 })
  })

  it('skips cancelled tasks before dispatch and suppresses onSettled if cancelled mid-flight', async () => {
    const started: string[] = []
    const settled: string[] = []
    const d1 = createDeferred()
    const d2 = createDeferred()
    const d3 = createDeferred()

    const h1 = enqueueImageDecode(makeFakeImage(() => { started.push('1'); return d1.promise }), 'visible', () => settled.push('1'))
    enqueueImageDecode(makeFakeImage(() => { started.push('2'); return d2.promise }), 'visible', () => settled.push('2'))
    const h3 = enqueueImageDecode(makeFakeImage(() => { started.push('3'); return d3.promise }), 'visible', () => settled.push('3'))

    h3.cancel()
    flushRaf()
    expect(started).toEqual(['1', '2'])

    h1.cancel()
    d1.resolve()
    d2.resolve()
    await Promise.resolve()
    await Promise.resolve()
    flushRaf()

    expect(started).toEqual(['1', '2'])
    expect(settled).toEqual(['2'])
  })

  it('defers non-critical decodes during viewport motion and resumes on settle', async () => {
    const started: string[] = []
    setCanvasViewportMoving(true)

    enqueueImageDecode(makeFakeImage(() => { started.push('visible'); return Promise.resolve() }), 'visible', () => {})
    enqueueImageDecode(makeFakeImage(() => { started.push('critical'); return Promise.resolve() }), 'critical', () => {})

    flushRaf()
    expect(started).toEqual(['critical'])

    setCanvasViewportMoving(false)
    flushRaf()
    expect(started).toEqual(['critical', 'visible'])
  })
})
