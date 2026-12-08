import type {
  AcquireImageResourceInput,
  DecodedImageResource,
  ImageResourceEntry,
  ImageResourceId,
  ObjectUrlRevokeReason,
  ResourceCachePolicy,
  ResourceFailurePhase,
  ResourceKind,
  ResourceOwner,
  ResourcePriority,
  ResourceRequestedSize,
  ResourceTrimReason,
  ResourceVariantKey,
} from '../model/resourceTypes'
import { DEFAULT_REQUESTED_SIZE } from '../model/resourceTypes'
import {
  estimateDecodedImageBytes,
  rebuildResourceRuntimeDiagnostics,
} from './resourceCache'
import { buildBudgetTrimPlan, buildTrimPlanForReason } from './resourceReaper'
import { buildImageDeliveryUrl } from './imageUrlTransform'
import { forgetPaintedImage } from './paintedImageRegistry'
import { useResourceRuntimeStore, type ResourceRuntimeState } from '../store/resourceRuntimeStore'

export type ImagePaintTarget = {
  sourceKey: string
  rank: number
  deliveryUrl: string
}

export type ResourceWorkPauseState = Pick<ResourceRuntimeState, 'backgroundPaused' | 'viewportMoving' | 'nodeDragging'>

const PRIORITY_ORDER: Record<ResourcePriority, number> = {
  critical: 0,
  visible: 1,
  prefetch: 2,
  background: 3,
}

const WIDTH_BUCKET_RANK: Record<string, number> = {
  w256: 1,
  w512: 2,
  w1024: 3,
  w2048: 4,
  'w-orig': 5,
  '': 5,
}

const RELEASE_GRACE_MS = 15_000
const BUDGET_TRIM_DEBOUNCE_MS = 300

const pendingReleases = new Map<ImageResourceId, ReturnType<typeof setTimeout>>()
let budgetTrimTimer: ReturnType<typeof setTimeout> | null = null
let diagnosticsRebuildScheduled = false
let diagnosticsRebuildFrameId: number | null = null
let diagnosticsRebuildTimerId: ReturnType<typeof setTimeout> | null = null

function cancelScheduledDiagnosticsRebuild(): void {
  if (
    diagnosticsRebuildFrameId !== null
    && typeof window !== 'undefined'
    && typeof window.cancelAnimationFrame === 'function'
  ) {
    window.cancelAnimationFrame(diagnosticsRebuildFrameId)
  }
  diagnosticsRebuildFrameId = null
  if (diagnosticsRebuildTimerId !== null) {
    clearTimeout(diagnosticsRebuildTimerId)
    diagnosticsRebuildTimerId = null
  }
}

function flushDiagnosticsRebuild(): void {
  if (!diagnosticsRebuildScheduled) return
  diagnosticsRebuildScheduled = false
  cancelScheduledDiagnosticsRebuild()
  useResourceRuntimeStore.setState((state) => ({
    ...state,
    diagnostics: rebuildResourceRuntimeDiagnostics(state.imageEntries, state.diagnostics),
  }))
}

function scheduleDiagnosticsRebuild(): void {
  if (diagnosticsRebuildScheduled) return
  diagnosticsRebuildScheduled = true
  const run = () => {
    diagnosticsRebuildFrameId = null
    diagnosticsRebuildTimerId = null
    if (!diagnosticsRebuildScheduled) return
    flushDiagnosticsRebuild()
  }
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    diagnosticsRebuildFrameId = window.requestAnimationFrame(run)
  } else {
    diagnosticsRebuildTimerId = setTimeout(run, 0)
  }
}

function scheduleBudgetTrim(): void {
  if (budgetTrimTimer !== null) return
  budgetTrimTimer = setTimeout(() => {
    budgetTrimTimer = null
    flushDiagnosticsRebuild()
    const state = useResourceRuntimeStore.getState()
    if (state.diagnostics.totalEstimatedBytes > state.maxEstimatedBytes) {
      resourceManager.trimToBudget('budget-exceeded')
    }
  }, BUDGET_TRIM_DEBOUNCE_MS)
}

function rankPriority(priority: ResourcePriority): number {
  return PRIORITY_ORDER[priority]
}

export function shouldPauseImageWork(priority: ResourcePriority, state: ResourceWorkPauseState): boolean {
  if (!state.backgroundPaused && !state.viewportMoving && !state.nodeDragging) return false
  if (state.viewportMoving) return rankPriority(priority) > rankPriority('critical')
  return rankPriority(priority) > rankPriority('visible')
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeRequestedSize(value?: Partial<ResourceRequestedSize>): ResourceRequestedSize {
  return {
    width: typeof value?.width === 'number' && Number.isFinite(value.width) && value.width > 0 ? Math.round(value.width) : null,
    height: typeof value?.height === 'number' && Number.isFinite(value.height) && value.height > 0 ? Math.round(value.height) : null,
    dpr: typeof value?.dpr === 'number' && Number.isFinite(value.dpr) && value.dpr > 0 ? value.dpr : DEFAULT_REQUESTED_SIZE.dpr,
    fit: value?.fit ?? DEFAULT_REQUESTED_SIZE.fit,
  }
}

function normalizeCachePolicy(policy?: ResourceCachePolicy): ResourceCachePolicy {
  return policy ?? 'viewport'
}

function normalizeKind(kind?: ResourceKind): ResourceKind {
  return kind ?? 'image'
}

function normalizeVariantKey(kind: ResourceKind, variantKey?: ResourceVariantKey): ResourceVariantKey {
  if (variantKey) return variantKey
  if (kind === 'thumbnail') return 'thumbnail'
  if (kind === 'preview') return 'preview'
  if (kind === 'videoFrame') return 'video-frame'
  return 'original'
}

function normalizeOwner(owner: AcquireImageResourceInput['owner']): ResourceOwner | null {
  if (!owner?.ownerSurface) return null
  return {
    ownerNodeId: normalizeString(owner.ownerNodeId) || null,
    ownerSurface: owner.ownerSurface,
    ownerRequestKey: normalizeString(owner.ownerRequestKey) || `${owner.ownerSurface}:${Date.now()}`,
  }
}

function hashString(value: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

function buildCanonicalUrl(url: string): string {
  const normalized = normalizeString(url)
  if (!normalized) return ''
  if (normalized.startsWith('blob:')) return `blob:${normalized}`
  if (normalized.startsWith('data:')) {
    const comma = normalized.indexOf(',')
    const prefix = normalized.slice(0, Math.min(comma > 0 ? comma : 48, 48))
    return `${prefix}:len-${normalized.length}:hash-${hashString(normalized)}`
  }
  try {
    const parsed = new URL(normalized)
    const kept = [...parsed.searchParams.entries()]
      .filter(([key]) => !key.toLowerCase().startsWith('utm_') && key.toLowerCase() !== 't')
      .sort(([a], [b]) => a.localeCompare(b))
    parsed.search = ''
    for (const [k, v] of kept) parsed.searchParams.append(k, v)
    return parsed.toString()
  } catch {
    return normalized
  }
}

function quantizeWidthBucket(width: number | null | undefined): string {
  if (!width || !Number.isFinite(width) || width <= 0) return ''
  if (width <= 256) return 'w256'
  if (width <= 512) return 'w512'
  if (width <= 1024) return 'w1024'
  if (width <= 2048) return 'w2048'
  return 'w-orig'
}

function buildImageSourceKey(kind: ResourceKind, canonicalUrl: string, variantKey: ResourceVariantKey): string {
  return `${kind}:${variantKey}:${canonicalUrl}`
}

function buildImageResourceId(
  kind: ResourceKind,
  canonicalUrl: string,
  variantKey: ResourceVariantKey,
  widthBucket: string,
): ImageResourceId {
  return `${kind}:${variantKey}${widthBucket ? `:${widthBucket}` : ''}:${canonicalUrl}`
}

function buildDirectDecoded(renderUrl: string, prev?: DecodedImageResource | null): DecodedImageResource {
  return {
    blob: null,
    objectUrl: null,
    imageBitmap: null,
    width: prev?.width ?? 0,
    height: prev?.height ?? 0,
    renderUrl,
    transport: 'direct-url',
  }
}

function recordFailure(entry: ImageResourceEntry, phase: ResourceFailurePhase, message: string): ImageResourceEntry {
  const at = Date.now()
  return {
    ...entry,
    state: 'failed',
    failureReason: message,
    lastFailure: { phase, at, message },
    lastAccessAt: at,
    decoded: null,
  }
}

function updateEntry(id: ImageResourceId, updater: (entry: ImageResourceEntry) => ImageResourceEntry): void {
  let updated = false
  useResourceRuntimeStore.setState((state) => {
    const current = state.imageEntries[id]
    if (!current) return state
    const next = updater(current)
    if (next === current) return state
    updated = true
    return {
      ...state,
      imageEntries: { ...state.imageEntries, [id]: next },
    }
  })
  if (updated) scheduleDiagnosticsRebuild()
}

function removeEntries(ids: ImageResourceId[], reason: ObjectUrlRevokeReason, trimReason: ResourceTrimReason | null): number {
  const uniqueIds = Array.from(new Set(ids))
  if (uniqueIds.length === 0) return 0

  let removedCount = 0
  const bitmapsToClose: ImageBitmap[] = []
  const objectUrlsToRevoke: string[] = []
  useResourceRuntimeStore.setState((state) => {
    const nextEntries: Record<ImageResourceId, ImageResourceEntry> = { ...state.imageEntries }
    let revokedCount = 0
    for (const id of uniqueIds) {
      const entry = nextEntries[id]
      if (!entry) continue
      if (entry.decoded?.imageBitmap) bitmapsToClose.push(entry.decoded.imageBitmap)
      if (entry.decoded?.objectUrl) {
        objectUrlsToRevoke.push(entry.decoded.objectUrl)
        revokedCount += 1
      }
      delete nextEntries[id]
      removedCount += 1
    }
    if (removedCount === 0) return state
    return {
      ...state,
      imageEntries: nextEntries,
      diagnostics: {
        ...state.diagnostics,
        revokedObjectUrlCount: state.diagnostics.revokedObjectUrlCount + revokedCount,
        revokedObjectUrlByReason: revokedCount > 0
          ? {
              ...state.diagnostics.revokedObjectUrlByReason,
              [reason]: state.diagnostics.revokedObjectUrlByReason[reason] + revokedCount,
            }
          : state.diagnostics.revokedObjectUrlByReason,
        trimmedResourceCount: state.diagnostics.trimmedResourceCount + (trimReason ? removedCount : 0),
        lruTrimCount: state.diagnostics.lruTrimCount + (trimReason === 'lru' ? removedCount : 0),
        lastTrimReason: trimReason ?? state.diagnostics.lastTrimReason,
      },
    }
  })

  for (const bitmap of bitmapsToClose) bitmap.close()
  for (const objectUrl of objectUrlsToRevoke) URL.revokeObjectURL(objectUrl)

  if (removedCount > 0) scheduleDiagnosticsRebuild()
  return removedCount
}

function mergeOwner(currentOwners: ResourceOwner[], nextOwner: ResourceOwner | null): ResourceOwner[] {
  if (!nextOwner) return currentOwners
  const exists = currentOwners.some((owner) => (
    owner.ownerRequestKey === nextOwner.ownerRequestKey
    && owner.ownerSurface === nextOwner.ownerSurface
    && owner.ownerNodeId === nextOwner.ownerNodeId
  ))
  return exists ? currentOwners : [...currentOwners, nextOwner]
}

export const resourceManager = {
  buildResourceId(
    input: Pick<AcquireImageResourceInput, 'url' | 'kind' | 'variantKey' | 'requestedSize'>,
  ): ImageResourceId | null {
    const url = normalizeString(input.url)
    if (!url) return null
    const kind = normalizeKind(input.kind)
    const requestedSize = normalizeRequestedSize(input.requestedSize)
    return buildImageResourceId(
      kind,
      buildCanonicalUrl(url),
      normalizeVariantKey(kind, input.variantKey),
      quantizeWidthBucket(requestedSize.width),
    )
  },

  describePaintTarget(
    input: Pick<AcquireImageResourceInput, 'url' | 'kind' | 'variantKey' | 'requestedSize'>,
  ): ImagePaintTarget | null {
    const url = normalizeString(input.url)
    if (!url) return null
    const kind = normalizeKind(input.kind)
    const requestedSize = normalizeRequestedSize(input.requestedSize)
    return {
      sourceKey: buildImageSourceKey(kind, buildCanonicalUrl(url), normalizeVariantKey(kind, input.variantKey)),
      rank: WIDTH_BUCKET_RANK[quantizeWidthBucket(requestedSize.width)] ?? 5,
      deliveryUrl: buildImageDeliveryUrl(url, { width: requestedSize.width }),
    }
  },

  acquireImage(input: AcquireImageResourceInput): ImageResourceId | null {
    const url = normalizeString(input.url)
    if (!url) return null
    const kind = normalizeKind(input.kind)
    const canonicalUrl = buildCanonicalUrl(url)
    const variantKey = normalizeVariantKey(kind, input.variantKey)
    const requestedSize = normalizeRequestedSize(input.requestedSize)
    const id = buildImageResourceId(kind, canonicalUrl, variantKey, quantizeWidthBucket(requestedSize.width))
    const deliveryUrl = buildImageDeliveryUrl(url, { width: requestedSize.width })
    const priority = input.priority ?? 'visible'
    const owner = normalizeOwner(input.owner)
    const ts = Date.now()

    if (pendingReleases.has(id)) {
      clearTimeout(pendingReleases.get(id)!)
      pendingReleases.delete(id)
    }

    const existing = useResourceRuntimeStore.getState().imageEntries[id]
    if (existing) {
      updateEntry(id, (current) => ({
        ...current,
        refCount: current.refCount + 1,
        descriptor: {
          ...current.descriptor,
          priority: rankPriority(priority) < rankPriority(current.descriptor.priority)
            ? priority
            : current.descriptor.priority,
          requestedSize,
          cachePolicy: normalizeCachePolicy(input.cachePolicy),
        },
        owners: mergeOwner(current.owners, owner),
        lastAccessAt: ts,
        state: 'ready',
        decoded: current.decoded ?? buildDirectDecoded(deliveryUrl),
        failureReason: null,
        lastFailure: null,
      }))
      return id
    }

    const entry: ImageResourceEntry = {
      id,
      descriptor: {
        id,
        kind,
        url,
        canonicalUrl,
        variantKey,
        priority,
        requestedSize,
        cachePolicy: normalizeCachePolicy(input.cachePolicy),
      },
      state: 'ready',
      refCount: 1,
      lastAccessAt: ts,
      createdAt: ts,
      estimatedBytes: null,
      failureReason: null,
      lastFailure: null,
      owners: owner ? [owner] : [],
      decoded: buildDirectDecoded(deliveryUrl),
    }
    useResourceRuntimeStore.setState((state) => ({
      ...state,
      imageEntries: { ...state.imageEntries, [id]: entry },
    }))
    scheduleDiagnosticsRebuild()
    return id
  },

  updateImagePriority(id: ImageResourceId | null, priority: ResourcePriority): void {
    if (!id) return
    updateEntry(id, (current) => {
      if (rankPriority(priority) >= rankPriority(current.descriptor.priority)) {
        return { ...current, lastAccessAt: Date.now() }
      }
      return {
        ...current,
        descriptor: { ...current.descriptor, priority },
        lastAccessAt: Date.now(),
      }
    })
  },

  releaseImage(id: ImageResourceId | null, ownerRequestKey?: string | null, revokeReason: ObjectUrlRevokeReason = 'manual-release'): void {
    if (!id) return
    const entry = useResourceRuntimeStore.getState().imageEntries[id]
    if (!entry) return
    const filterOwners = (owners: ResourceOwner[]) => (
      ownerRequestKey ? owners.filter((owner) => owner.ownerRequestKey !== ownerRequestKey) : owners
    )
    if (entry.refCount > 1) {
      updateEntry(id, (current) => ({
        ...current,
        refCount: Math.max(0, current.refCount - 1),
        owners: filterOwners(current.owners),
        lastAccessAt: Date.now(),
      }))
      return
    }
    updateEntry(id, (current) => ({
      ...current,
      refCount: 0,
      owners: filterOwners(current.owners),
      state: 'released',
      lastAccessAt: Date.now(),
    }))
    if (pendingReleases.has(id)) clearTimeout(pendingReleases.get(id)!)
    pendingReleases.set(id, setTimeout(() => {
      pendingReleases.delete(id)
      const current = useResourceRuntimeStore.getState().imageEntries[id]
      if (current && current.refCount <= 0) {
        removeEntries([id], revokeReason, null)
      }
    }, RELEASE_GRACE_MS))
  },

  releaseNodeResources(nodeId: string): number {
    const trimmedNodeId = normalizeString(nodeId)
    if (!trimmedNodeId) return 0
    const resourceIds = Object.values(useResourceRuntimeStore.getState().imageEntries)
      .filter((entry) => entry.owners.some((owner) => owner.ownerNodeId === trimmedNodeId))
      .map((entry) => entry.id)
    return removeEntries(resourceIds, 'manual-release', null)
  },

  invalidateResource(id: ImageResourceId | null): void {
    if (!id) return
    const existing = useResourceRuntimeStore.getState().imageEntries[id]
    if (!existing) return
    const { kind, canonicalUrl, variantKey, url, requestedSize } = existing.descriptor
    forgetPaintedImage(buildImageSourceKey(kind, canonicalUrl, variantKey))
    const deliveryUrl = buildImageDeliveryUrl(url, { width: requestedSize?.width ?? null })
    updateEntry(id, (current) => ({
      ...current,
      state: 'ready',
      decoded: buildDirectDecoded(deliveryUrl),
      failureReason: null,
      lastFailure: null,
      estimatedBytes: null,
      lastAccessAt: Date.now(),
    }))
  },

  trimToBudget(reason: ResourceTrimReason): number {
    flushDiagnosticsRebuild()
    const state = useResourceRuntimeStore.getState()
    const plan = reason === 'budget-exceeded'
      ? buildBudgetTrimPlan(state.imageEntries, state.maxEstimatedBytes, state.diagnostics.totalEstimatedBytes)
      : buildTrimPlanForReason(state.imageEntries, reason, 8)
    if (plan.resourceIds.length === 0) return 0
    return removeEntries(plan.resourceIds, 'reaper-trim', plan.reason)
  },

  replaceLocalPreview(currentLocalResourceId: ImageResourceId | null): void {
    if (!currentLocalResourceId) return
    removeEntries([currentLocalResourceId], 'upload-replacement', null)
  },

  pauseBackgroundLoading(): void {
    useResourceRuntimeStore.setState((state) => ({ ...state, backgroundPaused: true }))
  },

  resumeBackgroundLoading(): void {
    useResourceRuntimeStore.setState((state) => ({ ...state, backgroundPaused: false }))
  },

  recordDecodedSize(id: ImageResourceId | null, width: number, height: number): void {
    if (!id || !Number.isFinite(width) || !Number.isFinite(height)) return
    updateEntry(id, (current) => {
      if (!current.decoded) return current
      const estimatedBytes = estimateDecodedImageBytes(width, height)
      if (
        current.decoded.width === width
        && current.decoded.height === height
        && current.estimatedBytes === estimatedBytes
      ) return current
      return {
        ...current,
        decoded: { ...current.decoded, width, height },
        estimatedBytes,
        lastAccessAt: Date.now(),
      }
    })
    scheduleBudgetTrim()
  },

  reportImageElementFailure(id: ImageResourceId | null, failedRenderUrl: string): void {
    if (!id || !failedRenderUrl) return
    updateEntry(id, (current) => {
      if (current.decoded?.renderUrl !== failedRenderUrl) return current
      return recordFailure(current, 'attach', `Image element failed to load: ${failedRenderUrl}`)
    })
  },

  setViewportMoving(nextViewportMoving: boolean): void {
    useResourceRuntimeStore.setState((state) => ({
      ...state,
      viewportMoving: nextViewportMoving,
      backgroundPaused: nextViewportMoving,
    }))
  },

  setViewportZoom(nextZoom: number): void {
    const viewportZoom = Number.isFinite(nextZoom) && nextZoom > 0 ? nextZoom : 1
    useResourceRuntimeStore.setState((state) => ({
      ...state,
      viewportZoom,
      viewportEpoch: state.viewportEpoch + 1,
    }))
  },

  setNodeDragging(nextNodeDragging: boolean): void {
    useResourceRuntimeStore.setState((state) => ({
      ...state,
      nodeDragging: nextNodeDragging,
      backgroundPaused: nextNodeDragging,
    }))
  },
}
