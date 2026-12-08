import type { ImageResourceEntry } from '../model/resourceTypes'
import type { ResourceRuntimeDiagnostics } from '../store/resourceRuntimeStore'

export function estimateImageResourceBytes(blobSize: number | null | undefined): number | null {
  if (typeof blobSize !== 'number' || !Number.isFinite(blobSize) || blobSize <= 0) return null
  return Math.trunc(blobSize)
}

export function estimateDecodedImageBytes(width: number, height: number): number | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  return Math.round(width * height * 4)
}

export function countReadyObjectUrls(entries: Record<string, ImageResourceEntry>): number {
  return Object.values(entries).reduce((count, entry) => {
    if (entry.decoded?.objectUrl && entry.state === 'ready') return count + 1
    return count
  }, 0)
}

export function countReadyBitmaps(entries: Record<string, ImageResourceEntry>): number {
  return Object.values(entries).reduce((count, entry) => {
    if (entry.decoded?.imageBitmap && entry.state === 'ready') return count + 1
    return count
  }, 0)
}

export function sumEstimatedBytes(entries: Record<string, ImageResourceEntry>): number {
  return Object.values(entries).reduce((total, entry) => {
    if (typeof entry.estimatedBytes !== 'number' || !Number.isFinite(entry.estimatedBytes) || entry.estimatedBytes <= 0) {
      return total
    }
    return total + entry.estimatedBytes
  }, 0)
}

export function rebuildResourceRuntimeDiagnostics(
  entries: Record<string, ImageResourceEntry>,
  previous: ResourceRuntimeDiagnostics,
): ResourceRuntimeDiagnostics {
  const failureByPhase: ResourceRuntimeDiagnostics['failureByPhase'] = {
    fetch: 0,
    decode: 0,
    attach: 0,
    release: 0,
  }
  let readyObjectUrlCount = 0
  let readyBitmapCount = 0
  let totalEstimatedBytes = 0
  let failureCount = 0

  for (const key in entries) {
    const entry = entries[key]
    if (!entry) continue
    const phase = entry.lastFailure?.phase
    if (phase) {
      failureByPhase[phase] += 1
      failureCount += 1
    }
    if (entry.state === 'ready' && entry.decoded) {
      if (entry.decoded.objectUrl) readyObjectUrlCount += 1
      if (entry.decoded.imageBitmap) readyBitmapCount += 1
    }
    if (
      typeof entry.estimatedBytes === 'number'
      && Number.isFinite(entry.estimatedBytes)
      && entry.estimatedBytes > 0
    ) {
      totalEstimatedBytes += entry.estimatedBytes
    }
  }

  return {
    ...previous,
    readyObjectUrlCount,
    readyBitmapCount,
    totalEstimatedBytes,
    failureCount,
    failureByPhase,
  }
}
