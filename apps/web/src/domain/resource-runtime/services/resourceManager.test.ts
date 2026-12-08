import { afterEach, describe, expect, it, vi } from 'vitest'
import * as resourceCache from './resourceCache'
import { resourceManager } from './resourceManager'
import { useResourceRuntimeStore } from '../store/resourceRuntimeStore'

describe('resourceManager coalesced diagnostics rebuild', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    useResourceRuntimeStore.setState({
      imageEntries: {},
      queuedImageIds: [],
      queuedDecodeIds: [],
      activeDownloads: 0,
      viewportMoving: false,
      nodeDragging: false,
      backgroundPaused: false,
    })
  })

  it('coalesces burst image state transitions into a single animation-frame diagnostics rebuild', async () => {
    const rebuildSpy = vi.spyOn(resourceCache, 'rebuildResourceRuntimeDiagnostics')

    const ids: Array<string | null> = []
    for (let i = 0; i < 10; i += 1) {
      ids.push(
        resourceManager.acquireImage({
          url: `https://example.com/burst-${i}.png`,
          priority: 'visible',
          requestedSize: { width: 512 },
        }),
      )
    }

    // Synchronous burst triggers 0 synchronous diagnostics rebuilds.
    expect(rebuildSpy).toHaveBeenCalledTimes(0)

    await new Promise((resolve) => setTimeout(resolve, 40))

    expect(rebuildSpy).toHaveBeenCalledTimes(1)

    rebuildSpy.mockClear()
    for (const id of ids) {
      resourceManager.recordDecodedSize(id, 512, 512)
    }
    expect(rebuildSpy).toHaveBeenCalledTimes(0)

    await new Promise((resolve) => setTimeout(resolve, 40))

    expect(rebuildSpy).toHaveBeenCalledTimes(1)
    expect(useResourceRuntimeStore.getState().diagnostics.totalEstimatedBytes).toBe(10 * 512 * 512 * 4)
  })

  it('returns actual removed count and revokes objectUrl outside setState on releaseNodeResources', () => {
    const originalRevoke = URL.revokeObjectURL
    const revokeSpy = vi.fn()
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeSpy,
    })
    try {
      const id = resourceManager.acquireImage({
        url: 'https://example.com/evict-test.png',
        priority: 'visible',
        requestedSize: { width: 256 },
        owner: { ownerSurface: 'task-node-main-image', ownerNodeId: 'node-1', ownerRequestKey: 'req-1' },
      })
      expect(id).toBeTruthy()
      useResourceRuntimeStore.setState((state) => ({
        ...state,
        imageEntries: {
          ...state.imageEntries,
          [id!]: {
            ...state.imageEntries[id!],
            decoded: {
              blob: null,
              renderUrl: 'blob:evict-test',
              objectUrl: 'blob:evict-test',
              imageBitmap: null,
              width: 256,
              height: 256,
              transport: 'object-url',
            },
          },
        },
      }))

      expect(resourceManager.releaseNodeResources('missing-node')).toBe(0)
      expect(resourceManager.releaseNodeResources('node-1')).toBe(1)
      expect(revokeSpy).toHaveBeenCalledWith('blob:evict-test')
      expect(resourceManager.releaseNodeResources('node-1')).toBe(0)
    } finally {
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        writable: true,
        value: originalRevoke,
      })
    }
  })
})
