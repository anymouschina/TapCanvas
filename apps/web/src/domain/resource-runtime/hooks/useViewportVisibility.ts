import React from 'react'

type UseViewportVisibilityOptions = {
  enabled?: boolean
  rootMargin?: string
  freezeOnceVisible?: boolean
}

type UseViewportVisibilityResult<T extends Element> = {
  ref: React.RefObject<T>
  isVisible: boolean
  hasEverBeenVisible: boolean
}

let canvasViewportMoving = false
let canvasNodeDragging = false
let canvasMediaMoving = false
const viewportSettledListeners = new Set<() => void>()
const viewportMotionListeners = new Set<(moving: boolean) => void>()
const mediaMotionListeners = new Set<(moving: boolean) => void>()

function notifyMediaMotionIfChanged(): void {
  const next = canvasViewportMoving || canvasNodeDragging
  if (next === canvasMediaMoving) return
  canvasMediaMoving = next
  mediaMotionListeners.forEach((listener) => listener(next))
}

export function isCanvasViewportMoving(): boolean {
  return canvasViewportMoving
}

export function setCanvasViewportMoving(moving: boolean): void {
  if (canvasViewportMoving === moving) return
  canvasViewportMoving = moving
  viewportMotionListeners.forEach((listener) => listener(moving))
  notifyMediaMotionIfChanged()
  if (!moving) viewportSettledListeners.forEach((listener) => listener())
}

export function isCanvasMediaMoving(): boolean {
  return canvasMediaMoving
}

export function setCanvasNodeDragging(dragging: boolean): void {
  if (canvasNodeDragging === dragging) return
  canvasNodeDragging = dragging
  notifyMediaMotionIfChanged()
}

export function subscribeCanvasMediaMotion(listener: (moving: boolean) => void): () => void {
  mediaMotionListeners.add(listener)
  return () => { mediaMotionListeners.delete(listener) }
}

export function subscribeCanvasViewportMotion(listener: (moving: boolean) => void): () => void {
  viewportMotionListeners.add(listener)
  return () => { viewportMotionListeners.delete(listener) }
}

export function subscribeCanvasViewportSettled(listener: () => void): () => void {
  viewportSettledListeners.add(listener)
  return () => { viewportSettledListeners.delete(listener) }
}

function parseMarginPx(margin: string): number {
  const m = parseInt(margin, 10)
  return Number.isFinite(m) ? m : 240
}

function isElementInExtendedViewport(el: Element, marginPx: number): boolean {
  try {
    const rect = el.getBoundingClientRect()
    return (
      rect.bottom > -marginPx
      && rect.top < window.innerHeight + marginPx
      && rect.right > -marginPx
      && rect.left < window.innerWidth + marginPx
    )
  } catch {
    return false
  }
}

type IntersectionTargetCallback = (entry: IntersectionObserverEntry) => void

type PooledObserverBucket = {
  ctor: typeof IntersectionObserver
  observer: IntersectionObserver
  callbacks: WeakMap<Element, Set<IntersectionTargetCallback>>
  targetCount: number
}

const pooledObserversByMargin = new Map<string, PooledObserverBucket>()

function getOrCreatePooledObserver(rootMargin: string): PooledObserverBucket {
  const existing = pooledObserversByMargin.get(rootMargin)
  if (existing && existing.ctor === IntersectionObserver) return existing
  const callbacks = new WeakMap<Element, Set<IntersectionTargetCallback>>()
  const observer = new IntersectionObserver(
    (entries) => {
      if (isCanvasViewportMoving()) return
      const latestByTarget = new Map<Element, IntersectionObserverEntry>()
      for (const entry of entries) {
        if (entry?.target) latestByTarget.set(entry.target, entry)
      }
      latestByTarget.forEach((entry, target) => {
        const targetCallbacks = callbacks.get(target)
        if (targetCallbacks) Array.from(targetCallbacks).forEach((cb) => cb(entry))
      })
    },
    { root: null, rootMargin, threshold: 0 },
  )
  const bucket: PooledObserverBucket = { ctor: IntersectionObserver, observer, callbacks, targetCount: 0 }
  pooledObserversByMargin.set(rootMargin, bucket)
  return bucket
}

function observeViewportIntersection(
  element: Element,
  rootMargin: string,
  callback: IntersectionTargetCallback,
): () => void {
  const bucket = getOrCreatePooledObserver(rootMargin)
  let targetCallbacks = bucket.callbacks.get(element)
  if (!targetCallbacks) {
    targetCallbacks = new Set<IntersectionTargetCallback>()
    bucket.callbacks.set(element, targetCallbacks)
    bucket.targetCount += 1
    bucket.observer.observe(element)
  }
  targetCallbacks.add(callback)

  let active = true
  return () => {
    if (!active) return
    active = false
    const currentCallbacks = bucket.callbacks.get(element)
    if (!currentCallbacks) return
    currentCallbacks.delete(callback)
    if (currentCallbacks.size > 0) return
    bucket.callbacks.delete(element)
    bucket.observer.unobserve(element)
    bucket.targetCount = Math.max(0, bucket.targetCount - 1)
    if (bucket.targetCount === 0) {
      bucket.observer.disconnect()
      if (pooledObserversByMargin.get(rootMargin) === bucket) {
        pooledObserversByMargin.delete(rootMargin)
      }
    }
  }
}

export function useViewportVisibility<T extends Element>(
  options?: UseViewportVisibilityOptions,
): UseViewportVisibilityResult<T> {
  const enabled = options?.enabled !== false
  const rootMargin = options?.rootMargin ?? '240px'
  const freezeOnceVisible = options?.freezeOnceVisible === true
  const ref = React.useRef<T | null>(null)
  const observedNodeRef = React.useRef<T | null>(null)
  const measuredNodeRef = React.useRef<T | null>(null)
  const frozenVisibleRef = React.useRef(false)
  const [nodeSwapVersion, setNodeSwapVersion] = React.useState(0)
  const [isVisible, setIsVisible] = React.useState(false)
  const [hasEverBeenVisible, setHasEverBeenVisible] = React.useState(false)
  const isFrozenVisible = freezeOnceVisible && hasEverBeenVisible

  React.useLayoutEffect(() => {
    const node = ref.current
    if (node !== observedNodeRef.current) {
      const hadPrevious = observedNodeRef.current !== null
      observedNodeRef.current = node
      if (hadPrevious) setNodeSwapVersion((version) => version + 1)
    }
    if (!enabled || isCanvasViewportMoving() || !node || (freezeOnceVisible && frozenVisibleRef.current)) return
    if (measuredNodeRef.current === node) return
    measuredNodeRef.current = node
    if (isElementInExtendedViewport(node, parseMarginPx(rootMargin))) {
      if (freezeOnceVisible) frozenVisibleRef.current = true
      setIsVisible(true)
      setHasEverBeenVisible(true)
    }
  })

  React.useEffect(() => {
    if (!enabled) {
      frozenVisibleRef.current = false
      setIsVisible(false)
      setHasEverBeenVisible(false)
      return
    }
    if (isFrozenVisible || (freezeOnceVisible && frozenVisibleRef.current)) return
    const node = ref.current
    if (!node) {
      setIsVisible(false)
      return
    }
    if (typeof IntersectionObserver === 'undefined') {
      if (freezeOnceVisible) frozenVisibleRef.current = true
      setIsVisible(true)
      setHasEverBeenVisible(true)
      return
    }

    let unobserve: (() => void) | null = null
    let unsubscribeSettled: (() => void) | null = null
    const teardown = () => {
      unobserve?.()
      unobserve = null
      unsubscribeSettled?.()
      unsubscribeSettled = null
    }

    const latchVisibility = (nextVisible: boolean) => {
      if (nextVisible) {
        if (freezeOnceVisible) {
          frozenVisibleRef.current = true
          teardown()
        }
        setHasEverBeenVisible(true)
      }
      setIsVisible(nextVisible)
    }

    const applyMeasuredVisibility = () => {
      const el = ref.current
      if (!el) return
      latchVisibility(isElementInExtendedViewport(el, parseMarginPx(rootMargin)))
    }

    if (!isCanvasViewportMoving()) {
      applyMeasuredVisibility()
      if (freezeOnceVisible && frozenVisibleRef.current) return
    }

    unobserve = observeViewportIntersection(node, rootMargin, (entry) => {
      latchVisibility(Boolean(entry.isIntersecting || (entry.intersectionRatio ?? 0) > 0))
    })
    unsubscribeSettled = subscribeCanvasViewportSettled(applyMeasuredVisibility)
    return teardown
  }, [enabled, freezeOnceVisible, isFrozenVisible, nodeSwapVersion, rootMargin])

  return { ref, isVisible: isFrozenVisible ? true : isVisible, hasEverBeenVisible }
}
