import React from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isCanvasMediaMoving,
  isCanvasViewportMoving,
  setCanvasNodeDragging,
  setCanvasViewportMoving,
  subscribeCanvasMediaMotion,
  subscribeCanvasViewportMotion,
  useViewportVisibility,
} from './useViewportVisibility'

describe('shared canvas viewport movement state', () => {
  afterEach(() => {
    cleanup()
    setCanvasViewportMoving(false)
    setCanvasNodeDragging(false)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('tracks movement without mutating the document root', () => {
    setCanvasViewportMoving(true)

    expect(isCanvasViewportMoving()).toBe(true)
    expect(document.documentElement.hasAttribute('data-canvas-viewport-moving')).toBe(false)

    setCanvasViewportMoving(false)
    expect(isCanvasViewportMoving()).toBe(false)
  })

  it('notifies media owners only when the movement state changes', () => {
    const states: boolean[] = []
    const unsubscribe = subscribeCanvasViewportMotion((moving) => states.push(moving))

    setCanvasViewportMoving(true)
    setCanvasViewportMoving(true)
    setCanvasViewportMoving(false)
    unsubscribe()
    setCanvasViewportMoving(true)

    expect(states).toEqual([true, false])
  })

  it('keeps media paused until both viewport motion and node dragging have settled', () => {
    const states: boolean[] = []
    const unsubscribe = subscribeCanvasMediaMotion((moving) => states.push(moving))

    setCanvasViewportMoving(true)
    setCanvasNodeDragging(true)
    setCanvasViewportMoving(false)
    expect(isCanvasMediaMoving()).toBe(true)
    setCanvasNodeDragging(false)

    expect(isCanvasMediaMoving()).toBe(false)
    expect(states).toEqual([true, false])
    unsubscribe()
  })

  it('does not strand a visible virtualized image when movement settles between effects', async () => {
    class SilentIntersectionObserver {
      disconnect(): void {}
      observe(): void {}
      takeRecords(): IntersectionObserverEntry[] { return [] }
      unobserve(): void {}
      readonly root = null
      readonly rootMargin = '0px'
      readonly thresholds = [0]
    }
    vi.stubGlobal('IntersectionObserver', SilentIntersectionObserver)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 100,
      top: 100,
      left: 100,
      right: 300,
      bottom: 300,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    })
    setCanvasViewportMoving(true)

    function Harness() {
      const visibility = useViewportVisibility<HTMLDivElement>({ enabled: true })
      React.useLayoutEffect(() => {
        setCanvasViewportMoving(false)
      }, [])
      return React.createElement('div', {
        ref: visibility.ref,
        className: 'viewport-visibility-race-harness',
        'data-visible': visibility.isVisible ? 'true' : 'false',
      })
    }

    const view = render(React.createElement(Harness))

    await waitFor(() => {
      expect(view.container.firstElementChild?.getAttribute('data-visible')).toBe('true')
    })

    act(() => setCanvasViewportMoving(false))
  })

  it('measures the final rect instead of replaying a stale intersection from mid-pan', async () => {
    let callback: IntersectionObserverCallback | null = null
    let observer: IntersectionObserver | null = null
    class ControlledIntersectionObserver implements IntersectionObserver {
      constructor(nextCallback: IntersectionObserverCallback) {
        callback = nextCallback
        observer = this
      }
      disconnect(): void {}
      observe(): void {}
      takeRecords(): IntersectionObserverEntry[] { return [] }
      unobserve(): void {}
      readonly root = null
      readonly rootMargin = '0px'
      readonly thresholds = [0]
    }
    vi.stubGlobal('IntersectionObserver', ControlledIntersectionObserver)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 100,
      top: 100,
      left: 100,
      right: 300,
      bottom: 300,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    })
    setCanvasViewportMoving(true)

    function Harness() {
      const visibility = useViewportVisibility<HTMLDivElement>({ enabled: true })
      return React.createElement('div', {
        ref: visibility.ref,
        className: 'viewport-visibility-stale-entry-harness',
        'data-visible': visibility.isVisible ? 'true' : 'false',
      })
    }

    const view = render(React.createElement(Harness))
    const staleEntry = {
      isIntersecting: false,
      intersectionRatio: 0,
    } as IntersectionObserverEntry

    act(() => {
      callback?.([staleEntry], observer as IntersectionObserver)
      setCanvasViewportMoving(false)
    })

    await waitFor(() => {
      expect(view.container.firstElementChild?.getAttribute('data-visible')).toBe('true')
    })
  })

  it('pools IntersectionObserver instances by rootMargin and disconnects when empty', () => {
    const created: Array<{
      rootMargin: string
      observed: Element[]
      unobserved: Element[]
      disconnected: number
    }> = []

    class PoolingIntersectionObserver implements IntersectionObserver {
      readonly root = null
      readonly rootMargin: string
      readonly thresholds = [0]
      private readonly record: {
        rootMargin: string
        observed: Element[]
        unobserved: Element[]
        disconnected: number
      }

      constructor(_cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.rootMargin = options?.rootMargin ?? '0px'
        this.record = {
          rootMargin: this.rootMargin,
          observed: [],
          unobserved: [],
          disconnected: 0,
        }
        created.push(this.record)
      }

      observe(target: Element): void {
        this.record.observed.push(target)
      }

      unobserve(target: Element): void {
        this.record.unobserved.push(target)
      }

      disconnect(): void {
        this.record.disconnected += 1
      }

      takeRecords(): IntersectionObserverEntry[] {
        return []
      }
    }

    vi.stubGlobal('IntersectionObserver', PoolingIntersectionObserver)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 5000,
      y: 5000,
      top: 5000,
      left: 5000,
      right: 5200,
      bottom: 5200,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    })

    function Item({ margin }: { margin: string }) {
      const visibility = useViewportVisibility<HTMLDivElement>({
        enabled: true,
        rootMargin: margin,
        freezeOnceVisible: true,
      })
      return React.createElement('div', { ref: visibility.ref })
    }

    const view = render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(Item, { margin: '360px' }),
        React.createElement(Item, { margin: '360px' }),
        React.createElement(Item, { margin: '360px' }),
        React.createElement(Item, { margin: '240px' }),
      ),
    )

    expect(created).toHaveLength(2)
    expect(created[0]?.rootMargin).toBe('360px')
    expect(created[0]?.observed).toHaveLength(3)
    expect(created[1]?.rootMargin).toBe('240px')
    expect(created[1]?.observed).toHaveLength(1)

    view.unmount()

    expect(created[0]?.unobserved).toHaveLength(3)
    expect(created[0]?.disconnected).toBe(1)
    expect(created[1]?.unobserved).toHaveLength(1)
    expect(created[1]?.disconnected).toBe(1)
  })

  it('unsubscribes and avoids getBoundingClientRect on subsequent settles once freezeOnceVisible latches', async () => {
    let ioCallback: IntersectionObserverCallback | null = null
    let ioInstance: IntersectionObserver | null = null
    const unobserved: Element[] = []
    let disconnected = 0

    class LatchIntersectionObserver implements IntersectionObserver {
      readonly root = null
      readonly rootMargin: string
      readonly thresholds = [0]

      constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        ioCallback = cb
        ioInstance = this
        this.rootMargin = options?.rootMargin ?? '0px'
      }

      observe(): void {}

      unobserve(target: Element): void {
        unobserved.push(target)
      }

      disconnect(): void {
        disconnected += 1
      }

      takeRecords(): IntersectionObserverEntry[] {
        return []
      }
    }

    vi.stubGlobal('IntersectionObserver', LatchIntersectionObserver)
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 5000,
      y: 5000,
      top: 5000,
      left: 5000,
      right: 5200,
      bottom: 5200,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    })

    function Harness() {
      const visibility = useViewportVisibility<HTMLDivElement>({
        enabled: true,
        rootMargin: '360px',
        freezeOnceVisible: true,
      })
      return React.createElement('div', {
        ref: visibility.ref,
        'data-visible': visibility.isVisible ? 'true' : 'false',
      })
    }

    const view = render(React.createElement(Harness))
    const element = view.container.firstElementChild as HTMLDivElement
    expect(element.getAttribute('data-visible')).toBe('false')

    act(() => {
      ioCallback?.(
        [
          {
            target: element,
            isIntersecting: true,
            intersectionRatio: 1,
          } as unknown as IntersectionObserverEntry,
        ],
        ioInstance as IntersectionObserver,
      )
    })

    await waitFor(() => {
      expect(element.getAttribute('data-visible')).toBe('true')
    })

    expect(unobserved).toContain(element)
    expect(disconnected).toBe(1)

    rectSpy.mockClear()

    act(() => {
      setCanvasViewportMoving(true)
      setCanvasViewportMoving(false)
      setCanvasViewportMoving(true)
      setCanvasViewportMoving(false)
    })

    expect(rectSpy).not.toHaveBeenCalled()
  })
})
