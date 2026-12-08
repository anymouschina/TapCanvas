import type { ResourcePriority } from '../model/resourceTypes'

export type MediaVideoTier = 'foreground' | 'interactive' | 'ambient'

export type MediaVideoLeaseCallbacks = {
  onSuspend: () => void
  onResume: () => void
}

export type MediaVideoLeaseHandle = {
  id: string
  markReady: () => void
  markBuffering: () => void
  release: () => void
}

export type ImagePermitHandle = {
  release: () => void
}

export type MediaSchedulerStats = {
  activeForegroundVideos: number
  bufferingForegroundVideos: number
  activeInteractiveVideos: number
  activeAmbientVideos: number
  activeImagePermits: number
  pendingImagePermits: number
}

type VideoLeaseRecord = {
  id: string
  tier: MediaVideoTier
  callbacks: MediaVideoLeaseCallbacks
  suspended: boolean
  buffering: boolean
  released: boolean
}

type QueuedImagePermit = {
  id: number
  priority: ResourcePriority
  enqueuedAt: number
  cancelled: boolean
  grant: (handle: ImagePermitHandle) => void
}

const IMAGE_PRIORITY_RANK: Record<ResourcePriority, number> = {
  critical: 0,
  visible: 1,
  prefetch: 2,
  background: 3,
}

const MAX_CONCURRENT_IMAGE_PERMITS = 6
const FOREGROUND_BUFFERING_CRITICAL_CAP = 2
const FOREGROUND_READY_THROTTLED_CAP = 2

const videoLeases = new Map<string, VideoLeaseRecord>()
const preemptionListeners = new Set<() => void>()
const pendingImagePermits: QueuedImagePermit[] = []

let nextVideoLeaseSeq = 1
let nextImagePermitSeq = 1
let activeImagePermits = 0

function countVideoTier(tier: MediaVideoTier, onlyBuffering = false): number {
  let count = 0
  videoLeases.forEach((lease) => {
    if (lease.released || lease.tier !== tier) return
    if (onlyBuffering && !lease.buffering) return
    count += 1
  })
  return count
}

export function isVideoTierPreempted(tier: MediaVideoTier): boolean {
  if (tier === 'foreground') return false
  if (countVideoTier('foreground') > 0) return true
  if (tier === 'ambient' && countVideoTier('interactive') > 0) return true
  return false
}

function notifyPreemptionListeners(): void {
  Array.from(preemptionListeners).forEach((listener) => listener())
}

function reconcileVideoLeases(): void {
  const toSuspend: VideoLeaseRecord[] = []
  const toResume: VideoLeaseRecord[] = []

  videoLeases.forEach((lease) => {
    if (lease.released) return
    const shouldSuspend = isVideoTierPreempted(lease.tier)
    if (shouldSuspend && !lease.suspended) {
      lease.suspended = true
      toSuspend.push(lease)
    } else if (!shouldSuspend && lease.suspended) {
      lease.suspended = false
      toResume.push(lease)
    }
  })

  for (const lease of toSuspend) {
    if (!lease.released) lease.callbacks.onSuspend()
  }
  for (const lease of toResume) {
    if (!lease.released) lease.callbacks.onResume()
  }
}

function resolveImageConcurrencyCap(priority: ResourcePriority): number {
  const activeForeground = countVideoTier('foreground')
  if (activeForeground === 0) {
    return MAX_CONCURRENT_IMAGE_PERMITS
  }
  const bufferingForeground = countVideoTier('foreground', true)
  if (bufferingForeground > 0) {
    return priority === 'critical' ? FOREGROUND_BUFFERING_CRITICAL_CAP : 0
  }
  if (priority === 'critical') return MAX_CONCURRENT_IMAGE_PERMITS
  if (priority === 'visible' || priority === 'prefetch') return FOREGROUND_READY_THROTTLED_CAP
  return 0
}

function canGrantImagePermit(priority: ResourcePriority): boolean {
  const cap = resolveImageConcurrencyCap(priority)
  return cap > 0 && activeImagePermits < cap
}

function createPermitHandle(): ImagePermitHandle {
  let released = false
  activeImagePermits += 1
  return {
    release: () => {
      if (released) return
      released = true
      activeImagePermits = Math.max(0, activeImagePermits - 1)
      pumpImagePermitQueue()
    },
  }
}

function insertOrderedPermit(item: QueuedImagePermit): void {
  let index = pendingImagePermits.length
  while (index > 0) {
    const prev = pendingImagePermits[index - 1]!
    const byPriority = IMAGE_PRIORITY_RANK[item.priority] - IMAGE_PRIORITY_RANK[prev.priority]
    if (byPriority > 0 || (byPriority === 0 && item.id >= prev.id)) break
    index -= 1
  }
  pendingImagePermits.splice(index, 0, item)
}

function pumpImagePermitQueue(): void {
  let index = 0
  while (index < pendingImagePermits.length) {
    const candidate = pendingImagePermits[index]
    if (!candidate) break
    if (candidate.cancelled) {
      pendingImagePermits.splice(index, 1)
      continue
    }
    if (!canGrantImagePermit(candidate.priority)) {
      index += 1
      continue
    }
    pendingImagePermits.splice(index, 1)
    const handle = createPermitHandle()
    candidate.grant(handle)
  }
}

export function acquireVideoLease(
  tier: MediaVideoTier,
  callbacks: MediaVideoLeaseCallbacks,
): MediaVideoLeaseHandle {
  const id = `video-lease-${nextVideoLeaseSeq++}`
  const record: VideoLeaseRecord = {
    id,
    tier,
    callbacks,
    suspended: false,
    buffering: tier === 'foreground',
    released: false,
  }
  videoLeases.set(id, record)
  reconcileVideoLeases()
  notifyPreemptionListeners()
  pumpImagePermitQueue()

  return {
    id,
    markReady: () => {
      if (record.released || !record.buffering) return
      record.buffering = false
      notifyPreemptionListeners()
      pumpImagePermitQueue()
    },
    markBuffering: () => {
      if (record.released || record.buffering) return
      record.buffering = true
      notifyPreemptionListeners()
    },
    release: () => {
      if (record.released) return
      record.released = true
      record.buffering = false
      videoLeases.delete(id)
      reconcileVideoLeases()
      notifyPreemptionListeners()
      pumpImagePermitQueue()
    },
  }
}

export function subscribeVideoPreemption(listener: () => void): () => void {
  preemptionListeners.add(listener)
  return () => {
    preemptionListeners.delete(listener)
  }
}

export function abortVideoElement(video: HTMLVideoElement | null | undefined): void {
  if (!video) return
  try {
    video.pause()
  } catch {
    // Ignore pause failures on detached or mock media elements.
  }
  try {
    video.removeAttribute('src')
  } catch {
    // Ignore attribute removal failures.
  }
  try {
    if (typeof video.load === 'function') {
      video.load()
    }
  } catch {
    // jsdom throws NotImplemented on HTMLMediaElement.prototype.load().
  }
}

/**
 * Acquires an image load permit. Grants synchronously when a slot is immediately available
 * so uncontended images incur zero async/render delay; queues by priority otherwise.
 * Returns a cancel/release function safe to call in React effect cleanup.
 */
export function acquireImagePermit(
  priority: ResourcePriority,
  onGranted: (handle: ImagePermitHandle) => void,
): () => void {
  if (canGrantImagePermit(priority)) {
    const handle = createPermitHandle()
    onGranted(handle)
    return () => handle.release()
  }

  let grantedHandle: ImagePermitHandle | null = null
  const item: QueuedImagePermit = {
    id: nextImagePermitSeq++,
    priority,
    enqueuedAt: Date.now(),
    cancelled: false,
    grant: (handle) => {
      if (item.cancelled) {
        handle.release()
        return
      }
      grantedHandle = handle
      onGranted(handle)
    },
  }
  insertOrderedPermit(item)

  return () => {
    item.cancelled = true
    const idx = pendingImagePermits.indexOf(item)
    if (idx >= 0) pendingImagePermits.splice(idx, 1)
    if (grantedHandle) {
      grantedHandle.release()
      grantedHandle = null
    }
  }
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('Image permit request aborted', 'AbortError')
  }
  const error = new Error('Image permit request aborted')
  error.name = 'AbortError'
  return error
}

export function requestImagePermit(
  priority: ResourcePriority,
  signal?: AbortSignal,
): Promise<ImagePermitHandle> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError())
  }
  return new Promise<ImagePermitHandle>((resolve, reject) => {
    let settled = false
    let cancelPending: (() => void) | null = null

    const onAbort = () => {
      if (settled) return
      settled = true
      cancelPending?.()
      reject(createAbortError())
    }

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true })
    }

    cancelPending = acquireImagePermit(priority, (handle) => {
      if (settled) {
        handle.release()
        return
      }
      settled = true
      if (signal) signal.removeEventListener('abort', onAbort)
      resolve(handle)
    })
  })
}

export function getMediaSchedulerStats(): MediaSchedulerStats {
  return {
    activeForegroundVideos: countVideoTier('foreground'),
    bufferingForegroundVideos: countVideoTier('foreground', true),
    activeInteractiveVideos: countVideoTier('interactive'),
    activeAmbientVideos: countVideoTier('ambient'),
    activeImagePermits,
    pendingImagePermits: pendingImagePermits.length,
  }
}

export function resetMediaSchedulerForTest(): void {
  videoLeases.clear()
  preemptionListeners.clear()
  pendingImagePermits.length = 0
  activeImagePermits = 0
  nextVideoLeaseSeq = 1
  nextImagePermitSeq = 1
}
