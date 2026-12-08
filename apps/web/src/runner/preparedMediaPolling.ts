import type { Node } from '@xyflow/react'
import { useRFStore } from '../canvas/store'
import { isWorkflowOwnedMediaNodeData } from './mediaTaskRuntime'
import { syncGenericVideoNodeOnce, syncImageNodeOnce } from './remoteRunner'

/**
 * Canvas pending media polling scheduler:
 * - Caps concurrent polling requests via round-robin batching so large canvases
 *   with many active image/video nodes never saturate browser connection pools.
 * - Throttles polling while the tab is hidden and resumes immediately on focus.
 */
export const PREPARED_MEDIA_POLL_INTERVAL_MS = 4000
export const PREPARED_MEDIA_HIDDEN_POLL_INTERVAL_MS = 20_000
export const PREPARED_MEDIA_POLL_INITIAL_DELAY_MS = 1000
export const MAX_CONCURRENT_MEDIA_POLL = 2

function trimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asNodeDataRecord(node: Node): Record<string, unknown> {
  return node.data && typeof node.data === 'object' ? (node.data as Record<string, unknown>) : {}
}

export function pickRoundRobinBatch(
  candidateIds: readonly string[],
  inFlightIds: ReadonlySet<string>,
  cursor: number,
  maxConcurrent: number,
): { selected: string[]; nextCursor: number } {
  const total = candidateIds.length
  if (total === 0 || maxConcurrent <= 0) return { selected: [], nextCursor: 0 }
  const availableSlots = Math.max(0, maxConcurrent - inFlightIds.size)
  if (availableSlots === 0) return { selected: [], nextCursor: cursor % total }

  const start = ((cursor % total) + total) % total
  const selected: string[] = []
  let scanned = 0
  let idx = start
  while (scanned < total && selected.length < availableSlots) {
    const id = candidateIds[idx]!
    idx = (idx + 1) % total
    scanned += 1
    if (!inFlightIds.has(id)) selected.push(id)
  }
  return { selected, nextCursor: idx }
}

export function isManualPendingMediaNode(node: Node): boolean {
  const data = asNodeDataRecord(node)
  const status = trimmedString(data.status)
  if (status !== 'running' && status !== 'queued') return false
  if (isWorkflowOwnedMediaNodeData(data)) return false
  if (trimmedString(data.kind) === 'video') {
    return trimmedString(data.videoTaskId).length > 0
  }
  return trimmedString(data.imageTaskId).length > 0
}

export function hasPendingManualMediaNodesInList(nodes: readonly Node[]): boolean {
  for (let index = 0; index < nodes.length; index += 1) {
    if (isManualPendingMediaNode(nodes[index]!)) return true
  }
  return false
}

type PollCandidates = Readonly<{
  genericVideoIds: string[]
  genericImageIds: string[]
}>

function collectPollCandidates(nodes: readonly Node[]): PollCandidates {
  const genericVideoIds: string[] = []
  const genericImageIds: string[] = []

  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]!
    const nodeId = trimmedString(node.id)
    if (!nodeId) continue
    const data = asNodeDataRecord(node)
    const status = trimmedString(data.status)
    if (status !== 'running' && status !== 'queued') continue
    // Workflow-created media is owned by the durable execution reconciler.
    // The generic browser poller is only for manually submitted media nodes.
    if (isWorkflowOwnedMediaNodeData(data)) continue
    if (trimmedString(data.kind) === 'video') {
      if (trimmedString(data.videoTaskId)) genericVideoIds.push(nodeId)
      continue
    }
    if (trimmedString(data.imageTaskId)) genericImageIds.push(nodeId)
  }
  return { genericVideoIds, genericImageIds }
}

export type StartPendingMediaPollingOptions = Readonly<{
  videoSyncing: Set<string>
  imageSyncing: Set<string>
  intervalMs?: number
  initialDelayMs?: number
  maxConcurrent?: number
}>

export function startPendingMediaPolling(options: StartPendingMediaPollingOptions): () => void {
  const intervalMs = options.intervalMs ?? PREPARED_MEDIA_POLL_INTERVAL_MS
  const initialDelayMs = options.initialDelayMs ?? PREPARED_MEDIA_POLL_INITIAL_DELAY_MS
  const maxConcurrent = options.maxConcurrent ?? MAX_CONCURRENT_MEDIA_POLL
  let videoCursor = 0
  let imageCursor = 0
  let lastHiddenTickAt = 0
  let disposed = false

  const dispatchGeneric = (
    candidateIds: readonly string[],
    inFlight: Set<string>,
    cursor: number,
    syncFn: (nodeId: string, get: typeof useRFStore.getState) => Promise<void>,
  ): number => {
    const batch = pickRoundRobinBatch(candidateIds, inFlight, cursor, maxConcurrent)
    for (const nodeId of batch.selected) {
      inFlight.add(nodeId)
      void syncFn(nodeId, useRFStore.getState).finally(() => {
        inFlight.delete(nodeId)
      })
    }
    return batch.nextCursor
  }

  const tick = () => {
    if (disposed) return
    if (typeof document !== 'undefined' && document.hidden) {
      const now = Date.now()
      if (now - lastHiddenTickAt < PREPARED_MEDIA_HIDDEN_POLL_INTERVAL_MS) return
      lastHiddenTickAt = now
    }
    const state = useRFStore.getState()
    const { genericVideoIds, genericImageIds } = collectPollCandidates(state.nodes || [])
    if (genericVideoIds.length > 0) {
      videoCursor = dispatchGeneric(genericVideoIds, options.videoSyncing, videoCursor, syncGenericVideoNodeOnce)
    }
    if (genericImageIds.length > 0) {
      imageCursor = dispatchGeneric(genericImageIds, options.imageSyncing, imageCursor, syncImageNodeOnce)
    }
  }

  const onVisibilityChange = () => {
    if (!disposed && typeof document !== 'undefined' && !document.hidden) {
      tick()
    }
  }

  const initialTimer = window.setTimeout(tick, initialDelayMs)
  const intervalTimer = window.setInterval(tick, intervalMs)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange)
  }

  return () => {
    disposed = true
    window.clearTimeout(initialTimer)
    window.clearInterval(intervalTimer)
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }
}
