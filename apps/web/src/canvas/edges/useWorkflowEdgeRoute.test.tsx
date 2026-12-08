// @vitest-environment jsdom

import React from 'react'
import { renderHook } from '@testing-library/react'
import { Position, ReactFlowProvider, type Edge, type Node } from '@xyflow/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useRFStore } from '../store'
import {
  buildWorkflowEdgeRouteFromLane,
  computeWorkflowEdgeRoute,
  type WorkflowRouteEdge,
  type WorkflowRouteNode,
} from '../workflowEdgeRouting'
import { getWorkflowGraphRoutingIndex, useWorkflowEdgeRoute } from './useWorkflowEdgeRoute'

const SOURCE_ID = 'source'
const MIDDLE_ID = 'middle'
const TARGET_ID = 'target'
const EDGE_ID = 'source-to-target'

const nodes: Node[] = [
  { id: SOURCE_ID, position: { x: 0, y: 0 }, width: 56, height: 56, data: { kind: 'workflowStage' } },
  { id: MIDDLE_ID, position: { x: 120, y: 0 }, width: 56, height: 56, data: { kind: 'workflowStage' } },
  { id: TARGET_ID, position: { x: 240, y: 0 }, width: 56, height: 56, data: { kind: 'workflowStage' } },
]

const edges: Edge[] = [{
  id: EDGE_ID,
  source: SOURCE_ID,
  target: TARGET_ID,
  sourceHandle: 'out-workflow:result',
  targetHandle: 'in-workflow:result',
}]

const editableCanvasGraphBeforeTest = {
  nodes: useRFStore.getState().nodes,
  edges: useRFStore.getState().edges,
}

function SnapshotFlowProvider(props: React.PropsWithChildren): React.JSX.Element {
  return (
    <ReactFlowProvider initialNodes={nodes} initialEdges={edges}>
      {props.children}
    </ReactFlowProvider>
  )
}

describe('useWorkflowEdgeRoute', () => {
  afterEach(() => {
    useRFStore.setState(editableCanvasGraphBeforeTest)
  })

  it('routes from the nearest React Flow instance instead of the editable-canvas singleton', () => {
    useRFStore.setState({ nodes: [], edges: [] })

    const { result } = renderHook(() => useWorkflowEdgeRoute({
      enabled: true,
      edgeId: EDGE_ID,
      sourceId: SOURCE_ID,
      targetId: TARGET_ID,
      sourceX: 56,
      sourceY: 28,
      sourcePosition: Position.Right,
      targetX: 240,
      targetY: 28,
      targetPosition: Position.Left,
      routeOffset: 8,
    }), { wrapper: SnapshotFlowProvider })

    expect(result.current?.detourSide).toBe('top')
    expect(result.current?.points).toHaveLength(6)
    expect(result.current?.points.some((point) => point.y < 0)).toBe(true)
  })

  it('computes group routing once per (nodes, edges) snapshot and matches computeWorkflowEdgeRoute identically', () => {
    const multiNodes: Node[] = [
      { id: 'n1', position: { x: 0, y: 0 }, width: 56, height: 56, data: { kind: 'workflowTrigger' } },
      { id: 'n2', position: { x: 160, y: 0 }, width: 56, height: 56, data: { kind: 'workflowStage' } },
      { id: 'n3', position: { x: 320, y: 0 }, width: 56, height: 56, data: { kind: 'workflowStage' } },
      { id: 'n4', position: { x: 480, y: 0 }, width: 56, height: 56, data: { kind: 'workflowStage' } },
    ]
    const multiEdges: Edge[] = [
      { id: 'e-12', source: 'n1', target: 'n2', sourceHandle: 'out-workflow:a', targetHandle: 'in-workflow:a' },
      { id: 'e-13', source: 'n1', target: 'n3', sourceHandle: 'out-workflow:a', targetHandle: 'in-workflow:a' },
      { id: 'e-14', source: 'n1', target: 'n4', sourceHandle: 'out-workflow:a', targetHandle: 'in-workflow:a' },
      { id: 'e-24', source: 'n2', target: 'n4', sourceHandle: 'out-workflow:a', targetHandle: 'in-workflow:a' },
    ]

    const firstIndex = getWorkflowGraphRoutingIndex(multiNodes, multiEdges)
    const secondIndex = getWorkflowGraphRoutingIndex(multiNodes, multiEdges)
    expect(secondIndex).toBe(firstIndex)

    const routeNodes: WorkflowRouteNode[] = multiNodes.map((n) => ({
      id: n.id,
      x: n.position.x,
      y: n.position.y,
      width: 56,
      height: 56,
    }))
    const routeEdges: WorkflowRouteEdge[] = multiEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
    }))

    for (const edge of multiEdges) {
      const src = multiNodes.find((n) => n.id === edge.source)!
      const dst = multiNodes.find((n) => n.id === edge.target)!
      const endpoints = {
        sourceX: src.position.x + 56,
        sourceY: src.position.y + 28,
        sourcePosition: Position.Right,
        targetX: dst.position.x,
        targetY: dst.position.y + 28,
        targetPosition: Position.Left,
        routeOffset: 8,
      }
      const lane = firstIndex.resolveLane(edge.id, edge.source, edge.target)
      const cachedRoute = buildWorkflowEdgeRouteFromLane(endpoints, lane)
      const referenceRoute = computeWorkflowEdgeRoute({
        edgeId: edge.id,
        sourceId: edge.source,
        targetId: edge.target,
        ...endpoints,
        nodes: routeNodes,
        edges: routeEdges,
      })
      expect(cachedRoute).toEqual(referenceRoute)
    }

    // Group layout was built exactly once across all 4 edge lookups
    expect(firstIndex.buildCount).toBe(1)

    // Distinct provider snapshot gets an isolated index
    const isolatedIndex = getWorkflowGraphRoutingIndex([...multiNodes], [...multiEdges])
    expect(isolatedIndex).not.toBe(firstIndex)
  })
})
