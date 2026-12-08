import { useStore, type Edge, type Node } from '@xyflow/react'
import { useMemo } from 'react'
import { memoizeCanvasGraphSelector } from './memoizeCanvasGraphSelector'
import { getNodeAbsPosition, getNodeSize } from '../utils/nodeBounds'
import {
  buildWorkflowEdgeRouteFromLane,
  computeWorkflowGroupRoutingLayout,
  type WorkflowEdgeLane,
  type WorkflowEdgeRoute,
  type WorkflowGroupRoutingLayout,
  type WorkflowRouteEdge,
  type WorkflowRouteNode,
} from '../workflowEdgeRouting'

type UseWorkflowEdgeRouteInput = Readonly<{
  enabled: boolean
  edgeId: string
  sourceId: string
  targetId: string
  sourceX: number
  sourceY: number
  sourcePosition: Parameters<typeof buildWorkflowEdgeRouteFromLane>[0]['sourcePosition']
  targetX: number
  targetY: number
  targetPosition: Parameters<typeof buildWorkflowEdgeRouteFromLane>[0]['targetPosition']
  routeOffset: number
}>

const DIRECT_LANE: WorkflowEdgeLane = Object.freeze({ isLong: false })
const ROOT_GROUP_KEY = ''

type WorkflowGroupBucket = {
  nodes: WorkflowRouteNode[]
  edges: WorkflowRouteEdge[]
  layout: WorkflowGroupRoutingLayout | null
}

export type WorkflowGraphRoutingIndex = Readonly<{
  resolveLane: (edgeId: string, sourceId: string, targetId: string) => WorkflowEdgeLane
  readonly buildCount: number
}>

const routingIndexCache = new WeakMap<
  readonly Node[],
  WeakMap<readonly Edge[], WorkflowGraphRoutingIndex>
>()

function nodeParentKey(node: Readonly<{ parentId?: string }> | undefined): string {
  const parentId = typeof node?.parentId === 'string' ? node.parentId.trim() : ''
  return parentId || ROOT_GROUP_KEY
}

function isWorkflowRouteNode(node: Node): boolean {
  const data = node.data && typeof node.data === 'object'
    ? node.data as Record<string, unknown>
    : null
  return data?.kind === 'workflowStage' || data?.kind === 'workflowTrigger'
}

function buildWorkflowGraphRoutingIndex(
  nodes: readonly Node[],
  edges: readonly Edge[],
): WorkflowGraphRoutingIndex {
  const nodesById = new Map<string, Node>()
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    nodesById.set(node.id, node)
  }

  const groupByKey = new Map<string, WorkflowGroupBucket>()
  const workflowNodeGroup = new Map<string, string>()

  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    if (!isWorkflowRouteNode(node)) continue
    const groupKey = nodeParentKey(node)
    workflowNodeGroup.set(node.id, groupKey)
    let bucket = groupByKey.get(groupKey)
    if (!bucket) {
      bucket = { nodes: [], edges: [], layout: null }
      groupByKey.set(groupKey, bucket)
    }
    const position = getNodeAbsPosition(node, nodesById)
    const size = getNodeSize(node, { w: 56, h: 56 })
    bucket.nodes.push({
      id: node.id,
      x: position.x,
      y: position.y,
      width: size.w,
      height: size.h,
    })
  }

  for (let index = 0; index < edges.length; index += 1) {
    const edge = edges[index]
    if (
      edge.sourceHandle?.startsWith('out-workflow:') !== true
      || edge.targetHandle?.startsWith('in-workflow:') !== true
    ) {
      continue
    }
    const sourceGroup = workflowNodeGroup.get(edge.source)
    if (sourceGroup === undefined) continue
    if (workflowNodeGroup.get(edge.target) !== sourceGroup) continue
    const bucket = groupByKey.get(sourceGroup)
    if (!bucket) continue
    bucket.edges.push({
      id: edge.id,
      source: edge.source,
      target: edge.target,
    })
  }

  let layoutBuilds = 0

  const resolveLane = (edgeId: string, sourceId: string, targetId: string): WorkflowEdgeLane => {
    const sourceNode = nodesById.get(sourceId)
    const groupKey = nodeParentKey(sourceNode)
    const bucket = groupByKey.get(groupKey)
    if (!bucket || bucket.nodes.length === 0) return DIRECT_LANE
    if (!bucket.layout) {
      bucket.layout = computeWorkflowGroupRoutingLayout(bucket.nodes, bucket.edges)
      layoutBuilds += 1
    }
    return bucket.layout.resolveEdgeLane({ id: edgeId, source: sourceId, target: targetId })
  }

  return {
    resolveLane,
    get buildCount() {
      return layoutBuilds
    },
  }
}

/**
 * Return a shared per-(nodes, edges) routing index cached via WeakMap.
 * Because each ReactFlowProvider maintains distinct `nodes` and `edges` array
 * references, concurrent providers (editable canvas + snapshot modal) remain
 * isolated while every workflow edge in the same provider shares O(N + E log E)
 * layout work once per graph snapshot.
 */
export function getWorkflowGraphRoutingIndex(
  nodes: readonly Node[],
  edges: readonly Edge[],
): WorkflowGraphRoutingIndex {
  let byEdges = routingIndexCache.get(nodes)
  if (!byEdges) {
    byEdges = new WeakMap<readonly Edge[], WorkflowGraphRoutingIndex>()
    routingIndexCache.set(nodes, byEdges)
  }
  let index = byEdges.get(edges)
  if (!index) {
    index = buildWorkflowGraphRoutingIndex(nodes, edges)
    byEdges.set(edges, index)
  }
  return index
}

function sameEdgeLane(left: WorkflowEdgeLane, right: WorkflowEdgeLane): boolean {
  if (left === right) return true
  if (!left.isLong && !right.isLong) return true
  return (
    left.isLong
    && right.isLong
    && left.detourSide === right.detourSide
    && left.laneY === right.laneY
  )
}

export function useWorkflowEdgeRoute(input: UseWorkflowEdgeRouteInput): WorkflowEdgeRoute | null {
  // Edge renderers can run in more than one React Flow instance at the same time
  // (the editable project canvas and a read-only execution snapshot modal). The
  // routing graph must therefore come from the nearest ReactFlowProvider, not
  // the application's singleton editable-canvas store.
  const selectLane = useMemo(
    () =>
      memoizeCanvasGraphSelector((state): WorkflowEdgeLane => {
        if (!input.enabled) return DIRECT_LANE
        const index = getWorkflowGraphRoutingIndex(state.nodes, state.edges)
        return index.resolveLane(input.edgeId, input.sourceId, input.targetId)
      }),
    [input.enabled, input.edgeId, input.sourceId, input.targetId],
  )
  const lane = useStore(selectLane, sameEdgeLane)

  return useMemo(() => {
    if (!input.enabled) return null
    return buildWorkflowEdgeRouteFromLane(
      {
        sourceX: input.sourceX,
        sourceY: input.sourceY,
        sourcePosition: input.sourcePosition,
        targetX: input.targetX,
        targetY: input.targetY,
        targetPosition: input.targetPosition,
        routeOffset: input.routeOffset,
      },
      lane,
    )
  }, [
    input.enabled,
    input.sourceX,
    input.sourceY,
    input.sourcePosition,
    input.targetX,
    input.targetY,
    input.targetPosition,
    input.routeOffset,
    lane,
  ])
}
