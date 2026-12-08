import type { ResourcePriority } from '../model/resourceTypes'
import {
  isCanvasViewportMoving,
  subscribeCanvasViewportSettled,
} from '../hooks/useViewportVisibility'
import { useResourceRuntimeStore } from '../store/resourceRuntimeStore'

export type DecodeTaskHandle = {
  cancel: () => void
}

type QueuedDecodeTask = {
  id: number
  target: HTMLImageElement
  priority: ResourcePriority
  enqueuedAt: number
  onSettled: () => void
  cancelled: boolean
}

const PRIORITY_RANK: Record<ResourcePriority, number> = {
  critical: 0,
  visible: 1,
  prefetch: 2,
  background: 3,
}

const DEFAULT_MAX_CONCURRENT_DECODES = 2
const FRAME_DISPATCH_BUDGET_MS = 4

const pendingQueue: QueuedDecodeTask[] = []
let activeDecodeCount = 0
let nextTaskId = 1
let scheduledFrameId: number | null = null
let scheduledTimerId: ReturnType<typeof setTimeout> | null = null
let unsubscribeSettled: (() => void) | null = null

function readMaxConcurrentDecodes(): number {
  const configured = useResourceRuntimeStore.getState?.()?.maxConcurrentDecodes
  if (typeof configured === 'number' && Number.isFinite(configured) && configured >= 1) {
    return Math.floor(configured)
  }
  return DEFAULT_MAX_CONCURRENT_DECODES
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function compareTasks(left: QueuedDecodeTask, right: QueuedDecodeTask): number {
  const byPriority = PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority]
  if (byPriority !== 0) return byPriority
  return left.enqueuedAt - right.enqueuedAt || left.id - right.id
}

function insertOrdered(task: QueuedDecodeTask): void {
  let index = pendingQueue.length
  while (index > 0 && compareTasks(task, pendingQueue[index - 1]!) < 0) {
    index -= 1
  }
  pendingQueue.splice(index, 0, task)
}

function shouldDeferForMotion(priority: ResourcePriority): boolean {
  return isCanvasViewportMoving() && PRIORITY_RANK[priority] > PRIORITY_RANK.critical
}

function ensureSettledSubscription(): void {
  if (unsubscribeSettled) return
  unsubscribeSettled = subscribeCanvasViewportSettled(() => {
    unsubscribeSettled?.()
    unsubscribeSettled = null
    if (pendingQueue.length > 0) schedulePump()
  })
}

function schedulePump(): void {
  if (scheduledFrameId !== null || scheduledTimerId !== null) return
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    scheduledFrameId = window.requestAnimationFrame(() => {
      scheduledFrameId = null
      pumpQueue()
    })
    return
  }
  scheduledTimerId = setTimeout(() => {
    scheduledTimerId = null
    pumpQueue()
  }, 0)
}

function findNextRunnableIndex(): number {
  for (let index = 0; index < pendingQueue.length; index += 1) {
    const candidate = pendingQueue[index]
    if (!candidate) continue
    if (candidate.cancelled) {
      pendingQueue.splice(index, 1)
      index -= 1
      continue
    }
    if (shouldDeferForMotion(candidate.priority)) {
      ensureSettledSubscription()
      continue
    }
    return index
  }
  return -1
}

function pumpQueue(): void {
  const maxConcurrent = readMaxConcurrentDecodes()
  const frameStart = nowMs()

  while (activeDecodeCount < maxConcurrent && pendingQueue.length > 0) {
    const nextIndex = findNextRunnableIndex()
    if (nextIndex < 0) break

    const [task] = pendingQueue.splice(nextIndex, 1)
    if (!task || task.cancelled) continue

    if (typeof task.target.decode !== 'function') {
      task.onSettled()
      if (nowMs() - frameStart >= FRAME_DISPATCH_BUDGET_MS) break
      continue
    }

    activeDecodeCount += 1
    let decodePromise: Promise<void>
    try {
      decodePromise = task.target.decode()
    } catch {
      decodePromise = Promise.resolve()
    }

    const finalize = () => {
      activeDecodeCount = Math.max(0, activeDecodeCount - 1)
      if (!task.cancelled) {
        task.onSettled()
      }
      if (pendingQueue.length > 0) {
        schedulePump()
      }
    }

    void decodePromise.then(finalize, finalize)

    if (nowMs() - frameStart >= FRAME_DISPATCH_BUDGET_MS) break
  }

  if (pendingQueue.length > 0 && activeDecodeCount < maxConcurrent) {
    const hasImmediateWork = pendingQueue.some((task) => !task.cancelled && !shouldDeferForMotion(task.priority))
    if (hasImmediateWork) {
      schedulePump()
    } else {
      ensureSettledSubscription()
    }
  }
}

export function enqueueImageDecode(
  target: HTMLImageElement,
  priority: ResourcePriority,
  onSettled: () => void,
): DecodeTaskHandle {
  const task: QueuedDecodeTask = {
    id: nextTaskId++,
    target,
    priority,
    enqueuedAt: nowMs(),
    onSettled,
    cancelled: false,
  }
  insertOrdered(task)
  schedulePump()

  return {
    cancel: () => {
      if (task.cancelled) return
      task.cancelled = true
      const idx = pendingQueue.indexOf(task)
      if (idx >= 0) pendingQueue.splice(idx, 1)
    },
  }
}

export function getImageDecodeQueueStats(): { active: number; pending: number } {
  return {
    active: activeDecodeCount,
    pending: pendingQueue.length,
  }
}

export function resetImageDecodeQueueForTest(): void {
  pendingQueue.length = 0
  activeDecodeCount = 0
  nextTaskId = 1
  if (scheduledFrameId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(scheduledFrameId)
  }
  scheduledFrameId = null
  if (scheduledTimerId !== null) {
    clearTimeout(scheduledTimerId)
  }
  scheduledTimerId = null
  unsubscribeSettled?.()
  unsubscribeSettled = null
}
