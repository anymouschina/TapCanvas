import { useCallback, useRef, useState } from 'react'
import type { Edge } from '@xyflow/react'
import { shouldUseCanvasOverviewLod } from '../canvasPerformancePolicy'
import { shouldHideEdgesAtZoom } from '../utils/extremeZoomEdgeVisibility'

const suspendedEdges: never[] = []

/** Render projection only: never remove edges from the canonical graph. */
export function projectCanvasEdges<T extends Edge>(edges: T[], suspended: boolean): T[] {
  return suspended ? suspendedEdges : edges
}

export type CanvasDetailLevel = Readonly<{
  overview: boolean
  edgesSuspended: boolean
}>

export function useCanvasDetailLevel(heavyCanvas: boolean) {
  const [detail, setDetail] = useState<CanvasDetailLevel>({ overview: false, edgesSuspended: false })
  const detailRef = useRef<CanvasDetailLevel>(detail)
  const movingRef = useRef(false)
  const zoomRef = useRef(1)
  const heavyRef = useRef(heavyCanvas)
  heavyRef.current = heavyCanvas

  const updateZoom = useCallback((zoom: number) => {
    zoomRef.current = zoom
    if (movingRef.current) return
    const previous = detailRef.current
    const next: CanvasDetailLevel = {
      overview: shouldUseCanvasOverviewLod({
        heavyCanvas: heavyRef.current,
        zoom,
        currentlyOverview: previous.overview,
      }),
      edgesSuspended: shouldHideEdgesAtZoom(zoom, previous.edgesSuspended),
    }
    if (next.overview === previous.overview && next.edgesSuspended === previous.edgesSuspended) return
    detailRef.current = next
    setDetail(next)
  }, [])

  const beginMovement = useCallback(() => {
    movingRef.current = true
  }, [])

  // Called by the viewport's debounced move-end, independent of animation frames.
  const settleMovement = useCallback(() => {
    movingRef.current = false
    updateZoom(zoomRef.current)
  }, [updateZoom])

  return { detail, detailRef, updateZoom, beginMovement, settleMovement }
}
