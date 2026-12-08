import type { Position } from '@xyflow/react'

export type WorkflowRouteNode = Readonly<{
  id: string
  x: number
  y: number
  width: number
  height: number
}>

export type WorkflowRouteEdge = Readonly<{
  id: string
  source: string
  target: string
}>

export type WorkflowEdgeRoute = Readonly<{
  path: string
  labelX: number
  labelY: number
  points: readonly Readonly<{ x: number; y: number }>[]
  detourSide: 'top' | 'bottom' | null
}>

export type WorkflowEdgeRouteInput = Readonly<{
  edgeId: string
  sourceId: string
  targetId: string
  sourceX: number
  sourceY: number
  sourcePosition: Position
  targetX: number
  targetY: number
  targetPosition: Position
  nodes: readonly WorkflowRouteNode[]
  edges: readonly WorkflowRouteEdge[]
  routeOffset: number
}>

export type WorkflowEdgeLane =
  | Readonly<{ isLong: false }>
  | Readonly<{ isLong: true; detourSide: 'top' | 'bottom'; laneY: number }>

export type WorkflowGroupRoutingLayout = Readonly<{
  laneByEdgeId: ReadonlyMap<string, WorkflowEdgeLane>
  resolveEdgeLane: (edge: WorkflowRouteEdge) => WorkflowEdgeLane
}>

export type WorkflowEdgeEndpoints = Readonly<{
  sourceX: number
  sourceY: number
  sourcePosition: Position
  targetX: number
  targetY: number
  targetPosition: Position
  routeOffset: number
}>

const DIRECT_EDGE_LANE: WorkflowEdgeLane = Object.freeze({ isLong: false })

const ROUTE_LANE_GAP = 20
const ROUTE_OUTER_MARGIN = 18
const ROUTE_CORNER_RADIUS = 8

function centerX(node: WorkflowRouteNode): number {
  return node.x + node.width / 2
}

/** Binary search: true iff any sorted centerX lies strictly in (left + 1, right - 1). */
function hasSortedCenterBetween(
  sortedCenterXs: readonly number[],
  left: number,
  right: number,
): boolean {
  const minVal = left + 1
  const maxVal = right - 1
  if (minVal >= maxVal || sortedCenterXs.length === 0) return false
  let low = 0
  let high = sortedCenterXs.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (sortedCenterXs[mid] <= minVal) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return low < sortedCenterXs.length && sortedCenterXs[low] < maxVal
}

function isLongEdgeFast(
  edge: WorkflowRouteEdge,
  nodeById: ReadonlyMap<string, WorkflowRouteNode>,
  sortedCenterXs: readonly number[],
): boolean {
  const source = nodeById.get(edge.source)
  const target = nodeById.get(edge.target)
  if (!source || !target) return false
  const left = Math.min(centerX(source), centerX(target))
  const right = Math.max(centerX(source), centerX(target))
  return hasSortedCenterBetween(sortedCenterXs, left, right)
}

function compactPoints(
  points: readonly Readonly<{ x: number; y: number }>[],
): ReadonlyArray<Readonly<{ x: number; y: number }>> {
  const deduplicated: Array<Readonly<{ x: number; y: number }>> = []
  for (const point of points) {
    const previous = deduplicated[deduplicated.length - 1]
    if (previous && previous.x === point.x && previous.y === point.y) continue
    deduplicated.push(point)
  }

  const compacted: Array<Readonly<{ x: number; y: number }>> = []
  for (const point of deduplicated) {
    const beforePrevious = compacted[compacted.length - 2]
    const previous = compacted[compacted.length - 1]
    if (beforePrevious && previous) {
      const sameHorizontal = beforePrevious.y === previous.y && previous.y === point.y
      const sameVertical = beforePrevious.x === previous.x && previous.x === point.x
      if (sameHorizontal || sameVertical) {
        compacted[compacted.length - 1] = point
        continue
      }
    }
    compacted.push(point)
  }
  return compacted
}

function roundedOrthogonalPath(
  rawPoints: readonly Readonly<{ x: number; y: number }>[],
): string {
  const points = compactPoints(rawPoints)
  const first = points[0]
  if (!first) return ''
  if (points.length === 1) return `M ${first.x},${first.y}`

  const commands = [`M ${first.x},${first.y}`]
  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1]
    const current = points[index]
    const next = points[index + 1]
    const incomingLength = Math.hypot(current.x - previous.x, current.y - previous.y)
    const outgoingLength = Math.hypot(next.x - current.x, next.y - current.y)
    const radius = Math.min(ROUTE_CORNER_RADIUS, incomingLength / 2, outgoingLength / 2)
    const beforeCorner = {
      x: current.x - Math.sign(current.x - previous.x) * radius,
      y: current.y - Math.sign(current.y - previous.y) * radius,
    }
    const afterCorner = {
      x: current.x + Math.sign(next.x - current.x) * radius,
      y: current.y + Math.sign(next.y - current.y) * radius,
    }
    commands.push(`L ${beforeCorner.x},${beforeCorner.y}`)
    commands.push(`Q ${current.x},${current.y} ${afterCorner.x},${afterCorner.y}`)
  }

  const last = points[points.length - 1]
  commands.push(`L ${last.x},${last.y}`)
  return commands.join(' ')
}

function routeBounds(nodes: readonly WorkflowRouteNode[]): Readonly<{
  top: number
  bottom: number
}> {
  if (nodes.length === 0) return { top: 0, bottom: 0 }
  let top = Infinity
  let bottom = -Infinity
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    if (node.y < top) top = node.y
    const nodeBottom = node.y + node.height
    if (nodeBottom > bottom) bottom = nodeBottom
  }
  return { top, bottom }
}

function directRoute(input: WorkflowEdgeEndpoints): WorkflowEdgeRoute {
  // Adjacent dependencies stay on the main-flow corridor. A straight segment is
  // intentional here: the layered layout may place the two endpoints on
  // neighboring rows, and inserting an elbow would make a local edge look like
  // a skip-layer detour. Long dependencies are routed through outer rails below.
  const points = [
    { x: input.sourceX, y: input.sourceY },
    { x: input.targetX, y: input.targetY },
  ]
  return {
    path: roundedOrthogonalPath(points),
    labelX: (input.sourceX + input.targetX) / 2,
    labelY: (input.sourceY + input.targetY) / 2,
    points,
    detourSide: null,
  }
}

function laneForRouteIndex(
  routeIndex: number,
  bounds: Readonly<{ top: number; bottom: number }>,
): WorkflowEdgeLane {
  const detourSide = routeIndex % 2 === 0 ? 'top' : 'bottom'
  const sideLane = Math.floor(routeIndex / 2) + 1
  const laneY = detourSide === 'top'
    ? bounds.top - ROUTE_OUTER_MARGIN - sideLane * ROUTE_LANE_GAP
    : bounds.bottom + ROUTE_OUTER_MARGIN + sideLane * ROUTE_LANE_GAP
  return { isLong: true, detourSide, laneY }
}

/**
 * Compute all workflow edge lanes for a group in a single O(N log N + E log E) pass.
 * Callers can then resolve any edge's lane in O(1) via `laneByEdgeId` / `resolveEdgeLane`.
 */
export function computeWorkflowGroupRoutingLayout(
  nodes: readonly WorkflowRouteNode[],
  edges: readonly WorkflowRouteEdge[],
): WorkflowGroupRoutingLayout {
  const nodeById = new Map<string, WorkflowRouteNode>()
  const sortedCenterXs = new Array<number>(nodes.length)
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    nodeById.set(node.id, node)
    sortedCenterXs[index] = centerX(node)
  }
  sortedCenterXs.sort((a, b) => a - b)

  const longEdges: WorkflowRouteEdge[] = []
  for (let index = 0; index < edges.length; index += 1) {
    const edge = edges[index]
    if (isLongEdgeFast(edge, nodeById, sortedCenterXs)) {
      longEdges.push(edge)
    }
  }

  longEdges.sort((left, right) => {
    const leftSource = nodeById.get(left.source)
    const rightSource = nodeById.get(right.source)
    const leftTarget = nodeById.get(left.target)
    const rightTarget = nodeById.get(right.target)
    return (leftSource ? centerX(leftSource) : 0) - (rightSource ? centerX(rightSource) : 0)
      || (leftTarget ? centerX(leftTarget) : 0) - (rightTarget ? centerX(rightTarget) : 0)
      || left.id.localeCompare(right.id)
  })

  const bounds = routeBounds(nodes)
  const laneByEdgeId = new Map<string, WorkflowEdgeLane>()
  for (let index = 0; index < longEdges.length; index += 1) {
    laneByEdgeId.set(longEdges[index].id, laneForRouteIndex(index, bounds))
  }
  for (let index = 0; index < edges.length; index += 1) {
    const edge = edges[index]
    if (!laneByEdgeId.has(edge.id)) {
      laneByEdgeId.set(edge.id, DIRECT_EDGE_LANE)
    }
  }

  const resolveEdgeLane = (edge: WorkflowRouteEdge): WorkflowEdgeLane => {
    const cached = laneByEdgeId.get(edge.id)
    if (cached) return cached
    if (!isLongEdgeFast(edge, nodeById, sortedCenterXs)) return DIRECT_EDGE_LANE
    return laneForRouteIndex(0, bounds)
  }

  return { laneByEdgeId, resolveEdgeLane }
}

/** Construct a concrete SVG route from precomputed lane metadata in O(1). */
export function buildWorkflowEdgeRouteFromLane(
  input: WorkflowEdgeEndpoints,
  lane: WorkflowEdgeLane,
): WorkflowEdgeRoute {
  if (!lane.isLong) return directRoute(input)
  const direction = input.sourceX <= input.targetX ? 1 : -1
  const sourceLeadX = input.sourceX + direction * input.routeOffset
  const targetLeadX = input.targetX - direction * input.routeOffset
  const points = compactPoints([
    { x: input.sourceX, y: input.sourceY },
    { x: sourceLeadX, y: input.sourceY },
    { x: sourceLeadX, y: lane.laneY },
    { x: targetLeadX, y: lane.laneY },
    { x: targetLeadX, y: input.targetY },
    { x: input.targetX, y: input.targetY },
  ])

  return {
    path: roundedOrthogonalPath(points),
    labelX: (sourceLeadX + targetLeadX) / 2,
    labelY: lane.laneY,
    points,
    detourSide: lane.detourSide,
  }
}

/**
 * Route adjacent layers directly and move every skip-layer dependency onto its own outer rail.
 * Alternating rails keep interleaving dependencies on opposite sides of the main flow. A unique
 * lane per edge prevents the long horizontal overlaps produced by React Flow's default midpoint.
 */
export function computeWorkflowEdgeRoute(input: WorkflowEdgeRouteInput): WorkflowEdgeRoute {
  const layout = computeWorkflowGroupRoutingLayout(input.nodes, input.edges)
  const lane = layout.resolveEdgeLane({
    id: input.edgeId,
    source: input.sourceId,
    target: input.targetId,
  })
  return buildWorkflowEdgeRouteFromLane(input, lane)
}
