import type { Node } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import {
  computeOrthAvoidPath,
  getObstacleSpatialGrid,
  ORTH_OBSTACLE_MARGIN_X,
  ORTH_OBSTACLE_MARGIN_Y,
  queryOrthEdgeObstacles,
} from './obstacleSpatialGrid'

function makeNode(id: string, x: number, y: number, width: number, height: number): Node {
  return {
    id,
    position: { x, y },
    width,
    height,
    data: {},
  }
}

describe('obstacleSpatialGrid', () => {
  it('shares one spatial grid per nodes array reference via WeakMap', () => {
    const nodes: Node[] = [
      makeNode('a', 0, 0, 180, 96),
      makeNode('b', 400, 0, 180, 96),
    ]
    const first = getObstacleSpatialGrid(nodes)
    const second = getObstacleSpatialGrid(nodes)
    expect(second).toBe(first)

    const nextNodes = [...nodes]
    const rebuilt = getObstacleSpatialGrid(nextNodes)
    expect(rebuilt).not.toBe(first)
    expect(rebuilt.size).toBe(2)
  })

  it('returns exact intersecting obstacles including oversized nodes and ignores distant nodes', () => {
    const nodes: Node[] = [
      makeNode('src', 0, 0, 180, 96),
      makeNode('blocker', 260, 10, 140, 100),
      makeNode('dst', 520, 0, 180, 96),
      makeNode('distant', 5000, 5000, 180, 96),
      makeNode('giant-group', -200, -200, 4000, 4000),
    ]

    const result = queryOrthEdgeObstacles(nodes, 180, 48, 520, 48)
    const ids = result.obstacles.map((ob) => ob.id)

    expect(ids).toEqual(['src', 'blocker', 'dst', 'giant-group'])
    expect(ids).not.toContain('distant')

    // Brute-force verification against expanded AABB
    const minX = Math.min(180, 520) - ORTH_OBSTACLE_MARGIN_X
    const maxX = Math.max(180, 520) + ORTH_OBSTACLE_MARGIN_X
    const minY = Math.min(48, 48) - ORTH_OBSTACLE_MARGIN_Y
    const maxY = Math.max(48, 48) + ORTH_OBSTACLE_MARGIN_Y
    const bruteIds = nodes
      .filter((n) => {
        const w = n.width ?? 180
        const h = n.height ?? 96
        return !(n.position.x + w < minX || n.position.x > maxX || n.position.y + h < minY || n.position.y > maxY)
      })
      .map((n) => n.id)
    expect(ids).toEqual(bruteIds)
  })

  it('produces an identical signature when a distant node moves, and updates when a nearby node moves', () => {
    const baseNodes: Node[] = [
      makeNode('src', 0, 0, 180, 96),
      makeNode('mid', 260, 10, 140, 100),
      makeNode('dst', 520, 0, 180, 96),
      makeNode('far', 2500, 2500, 180, 96),
    ]

    const before = queryOrthEdgeObstacles(baseNodes, 180, 48, 520, 48)

    // Move distant node far outside the edge AABB
    const movedFarNodes: Node[] = baseNodes.map((n) =>
      n.id === 'far' ? { ...n, position: { x: 2620, y: 2540 } } : n,
    )
    const afterFarMove = queryOrthEdgeObstacles(movedFarNodes, 180, 48, 520, 48)
    expect(afterFarMove.signature).toBe(before.signature)

    // Move nearby blocker inside the edge AABB
    const movedNearNodes: Node[] = baseNodes.map((n) =>
      n.id === 'mid' ? { ...n, position: { x: 300, y: 10 } } : n,
    )
    const afterNearMove = queryOrthEdgeObstacles(movedNearNodes, 180, 48, 520, 48)
    expect(afterNearMove.signature).not.toBe(before.signature)

    const [pathBefore] = computeOrthAvoidPath({
      sourceId: 'src',
      targetId: 'dst',
      sourceX: 180,
      sourceY: 48,
      targetX: 520,
      targetY: 48,
      obstacles: before.obstacles,
    })
    const [pathAfter] = computeOrthAvoidPath({
      sourceId: 'src',
      targetId: 'dst',
      sourceX: 180,
      sourceY: 48,
      targetX: 520,
      targetY: 48,
      obstacles: afterNearMove.obstacles,
    })
    expect(pathBefore).toContain('M 180,')
    expect(pathAfter).toContain('M 180,')
  })
})
