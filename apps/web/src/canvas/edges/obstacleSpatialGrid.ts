import type { Node } from '@xyflow/react'
import { getNodeAbsPosition, getNodeSize } from '../utils/nodeBounds'

export type ObstacleRect = Readonly<{
  id: string
  x: number
  y: number
  w: number
  h: number
}>

export type ObstacleQueryResult = Readonly<{
  obstacles: readonly ObstacleRect[]
  signature: string
}>

export type ObstacleSpatialGrid = Readonly<{
  queryAABB: (minX: number, minY: number, maxX: number, maxY: number) => ObstacleQueryResult
  readonly size: number
}>

export const OBSTACLE_GRID_CELL_SIZE = 256
export const ORTH_OBSTACLE_MARGIN_X = 180
export const ORTH_OBSTACLE_MARGIN_Y = 90

const MAX_CELLS_PER_OBSTACLE = 64

export const EMPTY_OBSTACLE_QUERY: ObstacleQueryResult = Object.freeze({
  obstacles: Object.freeze([]),
  signature: '',
})

type IndexedObstacle = ObstacleRect & Readonly<{ order: number }>

const spatialGridCache = new WeakMap<readonly Node[], ObstacleSpatialGrid>()

function cellKey(cx: number, cy: number): string {
  return `${cx},${cy}`
}

function rectsIntersect(
  ob: ObstacleRect,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): boolean {
  return !(ob.x + ob.w < minX || ob.x > maxX || ob.y + ob.h < minY || ob.y > maxY)
}

function buildObstacleSpatialGrid(nodes: readonly Node[]): ObstacleSpatialGrid {
  const nodesById = new Map<string, Node>()
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    nodesById.set(node.id, node)
  }

  const cells = new Map<string, IndexedObstacle[]>()
  const oversized: IndexedObstacle[] = []
  const count = nodes.length

  for (let index = 0; index < count; index += 1) {
    const node = nodes[index]
    const pos = getNodeAbsPosition(node, nodesById)
    const { w, h } = getNodeSize(node, { w: 180, h: 96 })
    const obstacle: IndexedObstacle = { id: node.id, x: pos.x, y: pos.y, w, h, order: index }

    const minCx = Math.floor(pos.x / OBSTACLE_GRID_CELL_SIZE)
    const maxCx = Math.floor((pos.x + w) / OBSTACLE_GRID_CELL_SIZE)
    const minCy = Math.floor(pos.y / OBSTACLE_GRID_CELL_SIZE)
    const maxCy = Math.floor((pos.y + h) / OBSTACLE_GRID_CELL_SIZE)
    const spanCells = (maxCx - minCx + 1) * (maxCy - minCy + 1)

    if (spanCells > MAX_CELLS_PER_OBSTACLE) {
      oversized.push(obstacle)
      continue
    }

    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        const key = cellKey(cx, cy)
        let bucket = cells.get(key)
        if (!bucket) {
          bucket = []
          cells.set(key, bucket)
        }
        bucket.push(obstacle)
      }
    }
  }

  const queryAABB = (
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
  ): ObstacleQueryResult => {
    if (count === 0) return EMPTY_OBSTACLE_QUERY

    const minCx = Math.floor(minX / OBSTACLE_GRID_CELL_SIZE)
    const maxCx = Math.floor(maxX / OBSTACLE_GRID_CELL_SIZE)
    const minCy = Math.floor(minY / OBSTACLE_GRID_CELL_SIZE)
    const maxCy = Math.floor(maxY / OBSTACLE_GRID_CELL_SIZE)

    const seen = new Set<number>()
    const matched: IndexedObstacle[] = []

    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        const bucket = cells.get(cellKey(cx, cy))
        if (!bucket) continue
        for (let index = 0; index < bucket.length; index += 1) {
          const ob = bucket[index]
          if (seen.has(ob.order)) continue
          seen.add(ob.order)
          if (rectsIntersect(ob, minX, minY, maxX, maxY)) {
            matched.push(ob)
          }
        }
      }
    }

    for (let index = 0; index < oversized.length; index += 1) {
      const ob = oversized[index]
      if (seen.has(ob.order)) continue
      seen.add(ob.order)
      if (rectsIntersect(ob, minX, minY, maxX, maxY)) {
        matched.push(ob)
      }
    }

    if (matched.length === 0) return EMPTY_OBSTACLE_QUERY
    if (matched.length > 1) matched.sort((a, b) => a.order - b.order)

    let signature = ''
    for (let index = 0; index < matched.length; index += 1) {
      const ob = matched[index]
      if (index > 0) signature += '|'
      signature += `${ob.id}:${ob.x},${ob.y},${ob.w},${ob.h}`
    }

    return { obstacles: matched, signature }
  }

  return { queryAABB, size: count }
}

/**
 * Return a shared 2D spatial hash grid for `nodes`, cached by array reference
 * via WeakMap so all OrthTypedEdge instances share one O(N) build per update.
 */
export function getObstacleSpatialGrid(nodes: readonly Node[]): ObstacleSpatialGrid {
  let grid = spatialGridCache.get(nodes)
  if (!grid) {
    grid = buildObstacleSpatialGrid(nodes)
    spatialGridCache.set(nodes, grid)
  }
  return grid
}

export function queryOrthEdgeObstacles(
  nodes: readonly Node[],
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
): ObstacleQueryResult {
  const minX = Math.min(sourceX, targetX) - ORTH_OBSTACLE_MARGIN_X
  const maxX = Math.max(sourceX, targetX) + ORTH_OBSTACLE_MARGIN_X
  const minY = Math.min(sourceY, targetY) - ORTH_OBSTACLE_MARGIN_Y
  const maxY = Math.max(sourceY, targetY) + ORTH_OBSTACLE_MARGIN_Y
  return getObstacleSpatialGrid(nodes).queryAABB(minX, minY, maxX, maxY)
}

function orthPathAvoid(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  obstacles: readonly ObstacleRect[],
): readonly [string, number, number] {
  const dir = sx < tx ? 1 : -1
  const steps = [0, 1, -1, 2, -2, 3, -3]
  const blockedVertical = (mx: number, y1: number, y2: number): boolean => {
    const top = Math.min(y1, y2)
    const bottom = Math.max(y1, y2)
    for (let index = 0; index < obstacles.length; index += 1) {
      const ob = obstacles[index]
      if (mx >= ob.x && mx <= ob.x + ob.w) {
        const oy1 = ob.y
        const oy2 = ob.y + ob.h
        if (!(bottom < oy1 || top > oy2)) return true
      }
    }
    return false
  }
  const centerX = Math.round((sx + tx) / 2)
  // Single-bend try
  for (const s of steps) {
    const mx = centerX + s * 40 * dir
    if (!blockedVertical(mx, sy, ty)) {
      const d1 = `M ${sx},${sy} L ${mx},${sy} L ${mx},${ty} L ${tx},${ty}`
      return [d1, mx, Math.round((sy + ty) / 2)] as const
    }
  }
  // Multi-bend: find two clear verticals near source/target
  let mx1: number | null = null
  let mx2: number | null = null
  for (const s of steps) {
    const cand = sx + s * 60 * dir
    if (!blockedVertical(cand, sy, ty)) {
      mx1 = cand
      break
    }
  }
  for (const s of steps) {
    const cand = tx + s * -60 * dir
    if (!blockedVertical(cand, sy, ty)) {
      mx2 = cand
      break
    }
  }
  if (mx1 !== null && mx2 !== null) {
    const midY = Math.round((sy + ty) / 2)
    const d2 = `M ${sx},${sy} L ${mx1},${sy} L ${mx1},${midY} L ${mx2},${midY} L ${mx2},${ty} L ${tx},${ty}`
    return [d2, Math.round((mx1 + mx2) / 2), midY] as const
  }
  // Fallback straight orth
  const d = `M ${sx},${sy} L ${centerX},${sy} L ${centerX},${ty} L ${tx},${ty}`
  return [d, centerX, Math.round((sy + ty) / 2)] as const
}

export function computeOrthAvoidPath(input: Readonly<{
  sourceId: string
  targetId: string
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  obstacles: readonly ObstacleRect[]
}>): readonly [string, number, number] {
  const { sourceId, targetId, sourceX, sourceY, targetX, targetY, obstacles } = input
  const intersectsH = (y: number, x1: number, x2: number): boolean => {
    const minX = Math.min(x1, x2)
    const maxX = Math.max(x1, x2)
    for (let index = 0; index < obstacles.length; index += 1) {
      const ob = obstacles[index]
      if (ob.id === sourceId || ob.id === targetId) continue
      const oy1 = ob.y
      const oy2 = ob.y + ob.h
      const ox1 = ob.x
      const ox2 = ob.x + ob.w
      if (y >= oy1 && y <= oy2) {
        if (!(maxX < ox1 || minX > ox2)) return true
      }
    }
    return false
  }
  let sy = sourceY
  let ty = targetY
  const midX = (sourceX + targetX) / 2
  const steps = [0, 1, -1, 2, -2, 3, -3]
  for (const k of steps) {
    const y = sourceY + k * 30
    if (!intersectsH(y, sourceX, midX)) {
      sy = y
      break
    }
  }
  for (const k of steps) {
    const y = targetY + k * 30
    if (!intersectsH(y, targetX, midX)) {
      ty = y
      break
    }
  }
  return orthPathAvoid(sourceX, sy, targetX, ty, obstacles)
}
