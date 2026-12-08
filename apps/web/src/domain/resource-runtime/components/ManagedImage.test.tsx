import React from 'react'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ManagedImage } from './ManagedImage'
import { resetPaintedImagesForTest } from '../services/paintedImageRegistry'
import {
  acquireVideoLease,
  getMediaSchedulerStats,
  resetMediaSchedulerForTest,
} from '../index'

const runtimeMock = vi.hoisted(() => {
  const deliver = (url: string, width?: number | null) => (width ? `${url}?w=${width}` : url)
  const rankOf = (width?: number | null) => (!width ? 5 : width <= 512 ? 2 : 3)
  const motionListeners = new Set<(moving: boolean) => void>()
  return {
    visible: true,
    ready: true,
    viewportMoving: false,
    deliver,
    rankOf,
    motionListeners,
    setViewportMoving(moving: boolean) {
      this.viewportMoving = moving
      this.motionListeners.forEach((listener) => listener(moving))
    },
  }
})

const resourceManagerMock = vi.hoisted(() => ({
  buildResourceId: vi.fn(() => 'image:original:https://example.com/cover.png'),
  describePaintTarget: vi.fn(({ url, requestedSize }: { url: string; requestedSize?: { width?: number | null } }) => ({
    sourceKey: `image:original:${url}`,
    rank: runtimeMock.rankOf(requestedSize?.width),
    deliveryUrl: runtimeMock.deliver(url, requestedSize?.width),
  })),
  recordDecodedSize: vi.fn(),
  reportImageElementFailure: vi.fn(),
}))

vi.mock('../services/resourceManager', () => ({
  resourceManager: resourceManagerMock,
  shouldPauseImageWork: (
    priority: 'critical' | 'visible' | 'prefetch' | 'background',
    state: { backgroundPaused: boolean; viewportMoving: boolean; nodeDragging: boolean },
  ) => {
    if (!state.backgroundPaused && !state.viewportMoving && !state.nodeDragging) return false
    if (state.viewportMoving) return priority !== 'critical'
    return priority === 'prefetch' || priority === 'background'
  },
}))

vi.mock('../store/resourceRuntimeStore', () => ({
  useResourceRuntimeStore: {
    getState: () => ({
      imageEntries: {},
      maxConcurrentDecodes: 2,
      viewportMoving: runtimeMock.viewportMoving,
      nodeDragging: false,
      backgroundPaused: false,
    }),
    subscribe: () => () => {},
  },
}))

vi.mock('../hooks/useViewportVisibility', () => ({
  useViewportVisibility: () => ({
    ref: { current: null },
    isVisible: runtimeMock.visible,
  }),
  isCanvasViewportMoving: () => runtimeMock.viewportMoving,
  subscribeCanvasMediaMotion: (listener: (moving: boolean) => void) => {
    runtimeMock.motionListeners.add(listener)
    return () => {
      runtimeMock.motionListeners.delete(listener)
    }
  },
  subscribeCanvasViewportSettled: (listener: () => void) => {
    const wrapped = (moving: boolean) => {
      if (!moving) listener()
    }
    runtimeMock.motionListeners.add(wrapped)
    return () => {
      runtimeMock.motionListeners.delete(wrapped)
    }
  },
}))

vi.mock('../hooks/useImageResource', () => ({
  useImageResource: ({ url, requestedSize }: { url: string; requestedSize?: { width?: number | null } }) => ({
    id: `image:original:${url}`,
    url,
    state: runtimeMock.ready ? 'ready' : 'queued',
    renderUrl: runtimeMock.ready ? runtimeMock.deliver(url, requestedSize?.width) : null,
    transport: 'direct-url',
    lastError: null,
    estimatedBytes: null,
    width: null,
    height: null,
    failurePhase: null,
    ownerCount: 1,
  }),
}))

vi.mock('./useTapCanvasUri', () => ({
  useTapCanvasUri: () => null,
}))

describe('ManagedImage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetPaintedImagesForTest()
    resetMediaSchedulerForTest()
    runtimeMock.visible = true
    runtimeMock.ready = true
    runtimeMock.viewportMoving = false
    runtimeMock.motionListeners.clear()
  })

  it('mounts only one image when source and direct render URL are identical', async () => {
    const { container } = render(
      <React.StrictMode>
        <ManagedImage className="cover" src="https://example.com/cover.png" alt="cover" />
      </React.StrictMode>,
    )

    await waitFor(() => {
      expect(container.querySelectorAll('img')).toHaveLength(1)
    })
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/cover.png')
  })

  it('records a native image failure and does not remount the broken URL', async () => {
    const onError = vi.fn()
    const { container, rerender } = render(
      <ManagedImage
        className="cover"
        src="https://example.com/cover.png"
        alt="cover"
        onError={onError}
      />,
    )

    const image = await waitFor(() => {
      const element = container.querySelector('img')
      expect(element).not.toBeNull()
      return element as HTMLImageElement
    })
    fireEvent.error(image)

    await waitFor(() => {
      expect(container.querySelector('img[src="https://example.com/cover.png"]')).toBeNull()
    })
    rerender(
      <ManagedImage
        className="cover"
        src="https://example.com/cover.png"
        alt="cover"
        onError={onError}
      />,
    )
    expect(container.querySelector('img[src="https://example.com/cover.png"]')).toBeNull()
    expect(resourceManagerMock.reportImageElementFailure).toHaveBeenCalledWith(
      'image:original:https://example.com/cover.png',
      'https://example.com/cover.png',
    )
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('remounts an already painted image without loading flash while its resource is still gated', async () => {
    const src = 'https://example.com/cover.png'
    const first = render(<ManagedImage className="cover" src={src} alt="cover" requestedSize={{ width: 750 }} />)
    const image = await waitFor(() => {
      const element = first.container.querySelector(`img[src="${src}?w=750"]`)
      expect(element).not.toBeNull()
      return element as HTMLImageElement
    })
    fireEvent.load(image)
    first.unmount()

    runtimeMock.visible = false
    runtimeMock.ready = false
    const second = render(<ManagedImage className="cover" src={src} alt="cover" requestedSize={{ width: 512 }} />)

    expect(second.container.querySelector('.tc-managed-image-wrap--loading')).toBeNull()
    expect(second.container.querySelectorAll('img')).toHaveLength(1)
    expect(second.container.querySelector('img')).toHaveAttribute('src', `${src}?w=750`)
  })

  it('keeps painted pixels when zooming out lowers the requested width', async () => {
    const src = 'https://example.com/cover.png'
    const { container, rerender } = render(
      <ManagedImage className="cover" src={src} alt="cover" requestedSize={{ width: 750 }} />,
    )
    const image = await waitFor(() => {
      const element = container.querySelector(`img[src="${src}?w=750"]`)
      expect(element).not.toBeNull()
      return element as HTMLImageElement
    })
    fireEvent.load(image)

    rerender(<ManagedImage className="cover" src={src} alt="cover" requestedSize={{ width: 512 }} />)

    await waitFor(() => {
      expect(container.querySelectorAll('img')).toHaveLength(1)
    })
    expect(container.querySelector('img')).toHaveAttribute('src', `${src}?w=750`)
  })

  it('never starts a full-size original download while the resource is still queued', () => {
    runtimeMock.ready = false
    const src = 'https://example.com/cover.png'
    const { container } = render(<ManagedImage className="cover" src={src} alt="cover" requestedSize={{ width: 512 }} />)

    expect(container.querySelector(`img[src="${src}"]`)).toBeNull()
    expect(container.querySelector(`img[src="${src}?w=512"]`)).not.toBeNull()
  })

  it('keeps already-painted images painted during viewport motion while deferring new uncached images until settle', async () => {
    const paintedSrc = 'https://example.com/painted.png'
    const first = render(<ManagedImage className="cover" src={paintedSrc} alt="painted" requestedSize={{ width: 750 }} />)
    const paintedImg = await waitFor(() => {
      const element = first.container.querySelector(`img[src="${paintedSrc}?w=750"]`)
      expect(element).not.toBeNull()
      return element as HTMLImageElement
    })
    fireEvent.load(paintedImg)

    runtimeMock.setViewportMoving(true)

    expect(first.container.querySelector(`img[src="${paintedSrc}?w=750"]`)).not.toBeNull()

    const uncachedSrc = 'https://example.com/uncached.png'
    const second = render(<ManagedImage className="cover" src={uncachedSrc} alt="uncached" requestedSize={{ width: 512 }} />)
    expect(second.container.querySelector(`img[src="${uncachedSrc}?w=512"]`)).toBeNull()

    act(() => {
      runtimeMock.setViewportMoving(false)
    })
    await waitFor(() => {
      expect(second.container.querySelector(`img[src="${uncachedSrc}?w=512"]`)).not.toBeNull()
    })
  })

  it('pauses non-critical uncached images while a foreground video is buffering and releases permits on load', async () => {
    const foreground = acquireVideoLease('foreground', { onSuspend: vi.fn(), onResume: vi.fn() })
    const src = 'https://example.com/paused-during-p0.png'
    const { container } = render(
      <ManagedImage className="cover" src={src} alt="paused" priority="visible" requestedSize={{ width: 512 }} />,
    )

    expect(container.querySelector(`img[src="${src}?w=512"]`)).toBeNull()
    expect(getMediaSchedulerStats().pendingImagePermits).toBe(1)

    act(() => {
      foreground.markReady()
    })

    const img = await waitFor(() => {
      const el = container.querySelector(`img[src="${src}?w=512"]`)
      expect(el).not.toBeNull()
      return el as HTMLImageElement
    })
    expect(getMediaSchedulerStats().activeImagePermits).toBe(1)

    fireEvent.load(img)
    expect(getMediaSchedulerStats().activeImagePermits).toBe(0)
    foreground.release()
  })
})
