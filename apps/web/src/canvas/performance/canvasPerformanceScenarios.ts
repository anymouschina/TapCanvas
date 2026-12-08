import type { Edge, Node } from '@xyflow/react'
import { hostedAssetUrl } from '../../config/objectStorageAssets'
import type { TaskNodeData } from '../nodes/taskNodeSchema'
import { workflowPortHandleId } from '../workflowCanvasPorts'
import { WORKFLOW_ICON_NODE_SIZE } from '../workflowNodeGeometry'

export const DEFAULT_NODE_COUNT = 1000
export const DEFAULT_MULTI_DRAG_COUNT = 20
export const GRID_COLUMNS = 40
export const NODE_WIDTH = 320
export const NODE_HEIGHT = 180
export const COLUMN_GAP = 48
export const ROW_GAP = 64
export const LOW_ZOOM_MIN = 0.15
export const LOW_ZOOM_MAX = 0.3

const HARNESS_IMAGES = [
  '/storyboard-recipes/cinematic-narrative.jpg',
  '/storyboard-recipes/anime-op.jpg',
  '/storyboard-recipes/product-ad.jpg',
  '/storyboard-recipes/choreography-grid.jpg',
  '/storyboard-recipes/character-intro.jpg',
  '/storyboard-recipes/luxury-pitchdeck.jpg',
  '/storyboard-recipes/editorial-8panel.jpg',
  '/storyboard-recipes/game-ui-concept.jpg',
] as const

const WORKFLOW_STATUSES = ['idle', 'running', 'succeeded'] as const

export type PerformanceNode = Node<TaskNodeData, 'taskNode'>
export type PerformanceEdge = Edge<Record<string, unknown>, 'typed' | 'orth'>
export type HarnessScenario = 'performance' | 'text-nodes' | 'workflow-nodes' | 'reference-nodes'
export type HarnessEdgeMode = 'none' | 'typed' | 'orth' | 'workflow' | 'reference' | 'mixed'
export type BenchmarkPhase = 'pan' | 'lowZoomPan' | 'zoom' | 'focusedZoom' | 'drag' | 'multiDrag'

export const HARNESS_EDGE_MODES: readonly HarnessEdgeMode[] = [
  'none',
  'typed',
  'orth',
  'workflow',
  'reference',
  'mixed',
]

export const BENCHMARK_PHASES: readonly BenchmarkPhase[] = [
  'pan',
  'lowZoomPan',
  'zoom',
  'focusedZoom',
  'drag',
  'multiDrag',
]

export type SlowFrameSample = {
  intervalMs: number
  progress: number
  hasFocus: boolean
  visibilityState: DocumentVisibilityState
}

export type PhaseMetrics = {
  fps: number
  frameCount: number
  p50Ms: number
  p95Ms: number
  p99Ms: number
  maxMs: number
  jankFrames: number
  longTaskCount: number | null
  longTaskMaxMs: number | null
  mountedNodes: number
  mountedEdges: number
  mountedImages: number
  updateMaxMs: number
  slowFrames: SlowFrameSample[]
}

export type BenchmarkReport = {
  nodeCount: number
  edgeCount: number
  edgeMode: HarnessEdgeMode
  multiDragCount: number
  phases: Record<BenchmarkPhase, PhaseMetrics>
}

export type HarnessConfig = {
  nodeCount: number
  scenario: HarnessScenario
  edgeMode: HarnessEdgeMode
  edgeCount: number
  multiDragCount: number
  autorun: boolean
  initialZoom: number | null
  remoteImageUrl: string | null
}

function parseIntegerParam(
  params: URLSearchParams,
  key: string,
  min: number,
  max: number,
  label: string,
): number | null {
  const rawValue = params.get(key)
  if (rawValue === null) return null
  const parsed = Number(rawValue)
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid performance ${label}: ${rawValue}`)
  }
  return parsed
}

export function isHarnessEdgeMode(value: string | null): value is HarnessEdgeMode {
  return value !== null && (HARNESS_EDGE_MODES as readonly string[]).includes(value)
}

export function defaultEdgeCountForMode(nodeCount: number, edgeMode: HarnessEdgeMode): number {
  if (edgeMode === 'none' || nodeCount < 2) return 0
  return Math.min(5000, Math.max(1, nodeCount - 1))
}

export function parseHarnessConfig(search: string): HarnessConfig {
  const params = new URLSearchParams(search)
  const nodeCount = parseIntegerParam(params, 'nodes', 1, 5000, 'node count') ?? DEFAULT_NODE_COUNT

  const rawScenario = params.get('scenario')
  const scenario: HarnessScenario = (
    rawScenario === 'reference-nodes'
    || rawScenario === 'text-nodes'
    || rawScenario === 'workflow-nodes'
  )
    ? rawScenario
    : 'performance'

  const rawEdgeMode = params.get('edgeMode')
  if (rawEdgeMode !== null && !isHarnessEdgeMode(rawEdgeMode)) {
    throw new Error(`Invalid performance edgeMode: ${rawEdgeMode}`)
  }
  const requestedEdges = parseIntegerParam(params, 'edges', 0, 5000, 'edge count')

  const edgeMode: HarnessEdgeMode = rawEdgeMode
    ?? (requestedEdges !== null && requestedEdges > 0
      ? (scenario === 'workflow-nodes' ? 'workflow' : 'typed')
      : 'none')

  const edgeCount = edgeMode === 'none'
    ? 0
    : (requestedEdges ?? defaultEdgeCountForMode(nodeCount, edgeMode))

  const requestedMultiDrag = parseIntegerParam(params, 'multiDragCount', 1, 200, 'multiDragCount')
  const multiDragCount = Math.min(nodeCount, requestedMultiDrag ?? DEFAULT_MULTI_DRAG_COUNT)

  const rawZoom = params.get('zoom')
  let initialZoom: number | null = null
  if (rawZoom !== null) {
    const parsed = Number(rawZoom)
    if (!Number.isFinite(parsed) || parsed < 0.08 || parsed > 1.8) {
      throw new Error(`Invalid performance zoom: ${rawZoom}`)
    }
    initialZoom = parsed
  }

  const remoteImageUrl = params.get('remoteImage') === '1'
    ? hostedAssetUrl('tapcanvas/lighting-presets/overexposed-film-v1.png')
    : null

  return {
    nodeCount,
    scenario,
    edgeMode,
    edgeCount,
    multiDragCount,
    autorun: params.get('autorun') === '1',
    initialZoom,
    remoteImageUrl,
  }
}

export function resolveUiEdgeRouteForMode(edgeMode: HarnessEdgeMode): 'smooth' | 'orth' {
  return edgeMode === 'orth' ? 'orth' : 'smooth'
}

export function buildPerformanceImageNodes(
  nodeCount: number,
  remoteImageUrl: string | null = null,
): PerformanceNode[] {
  return Array.from({ length: nodeCount }, (_, index) => {
    const column = index % GRID_COLUMNS
    const row = Math.floor(index / GRID_COLUMNS)
    const imageUrl = remoteImageUrl || HARNESS_IMAGES[index % HARNESS_IMAGES.length]
    return {
      id: `performance-image-${index + 1}`,
      type: 'taskNode',
      position: {
        x: column * (NODE_WIDTH + COLUMN_GAP),
        y: row * (NODE_HEIGHT + ROW_GAP),
      },
      draggable: true,
      selectable: true,
      focusable: true,
      data: {
        kind: 'image',
        label: `Performance image ${index + 1}`,
        imageUrl,
        imageResults: [{ url: imageUrl }],
        imagePrimaryIndex: 0,
        nodeWidth: NODE_WIDTH,
        nodeHeight: NODE_HEIGHT,
        status: 'success',
      },
      style: {
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      },
    }
  })
}

export function buildPerformanceTextNodes(nodeCount: number): PerformanceNode[] {
  return Array.from({ length: nodeCount }, (_, index) => {
    const column = index % GRID_COLUMNS
    const row = Math.floor(index / GRID_COLUMNS)
    return {
      id: `performance-text-${index + 1}`,
      type: 'taskNode',
      position: {
        x: column * (NODE_WIDTH + COLUMN_GAP),
        y: row * (NODE_HEIGHT + ROW_GAP),
      },
      draggable: true,
      selectable: true,
      focusable: true,
      data: {
        kind: 'text',
        label: `Performance text ${index + 1}`,
        prompt: 'Large-canvas text-node shell benchmark',
        nodeWidth: NODE_WIDTH,
        nodeHeight: NODE_HEIGHT,
        status: 'idle',
      },
      style: { width: NODE_WIDTH, height: NODE_HEIGHT },
    }
  })
}

export function buildPerformanceWorkflowNodes(nodeCount: number): PerformanceNode[] {
  return Array.from({ length: nodeCount }, (_, index) => {
    const column = index % GRID_COLUMNS
    const row = Math.floor(index / GRID_COLUMNS)
    const workflowStatus = WORKFLOW_STATUSES[index % WORKFLOW_STATUSES.length]
    return {
      id: `performance-workflow-${index + 1}`,
      type: 'taskNode',
      position: {
        x: column * (NODE_WIDTH + COLUMN_GAP),
        y: row * (NODE_HEIGHT + ROW_GAP),
      },
      draggable: true,
      selectable: true,
      focusable: true,
      data: {
        kind: 'workflowStage',
        label: `Workflow stage ${index + 1}`,
        workflowInputPorts: ['input'],
        workflowOutputPorts: ['output'],
        workflowStatus,
        nodeWidth: WORKFLOW_ICON_NODE_SIZE,
        nodeHeight: WORKFLOW_ICON_NODE_SIZE,
        status: workflowStatus === 'succeeded' ? 'success' : workflowStatus === 'running' ? 'running' : 'idle',
      },
      style: {
        width: WORKFLOW_ICON_NODE_SIZE,
        height: WORKFLOW_ICON_NODE_SIZE,
      },
    }
  })
}

export function buildReferenceNodeShowcase(): PerformanceNode[] {
  return [
    {
      id: 'reference-text',
      type: 'taskNode',
      position: { x: 0, y: 0 },
      draggable: true,
      selectable: true,
      focusable: true,
      data: {
        kind: 'text',
        label: '文本节点',
        prompt: '在这里输入或粘贴文本内容',
        nodeWidth: 350,
        nodeHeight: 350,
        status: 'idle',
      },
      style: { width: 350, height: 350 },
    },
    {
      id: 'reference-image',
      type: 'taskNode',
      position: { x: 1210, y: 0 },
      draggable: true,
      selectable: true,
      focusable: true,
      data: {
        kind: 'image',
        label: '图片节点',
        prompt: '',
        aspect: '16:9',
        imageSize: '2K',
        nodeWidth: 622,
        nodeHeight: 350,
        status: 'idle',
      },
      style: { width: 622, height: 350 },
    },
    {
      id: 'reference-video',
      type: 'taskNode',
      position: { x: 470, y: 0 },
      selected: true,
      draggable: true,
      selectable: true,
      focusable: true,
      data: {
        kind: 'video',
        label: '视频节点',
        prompt: '',
        aspect: '16:9',
        videoDuration: 5,
        duration: 5,
        videoResolution: '720p',
        nodeWidth: 622,
        nodeHeight: 350,
        status: 'idle',
      },
      style: { width: 622, height: 350 },
    },
  ]
}

function resolveNodeEdgeHandles(node: PerformanceNode): Readonly<{
  sourceHandle: string
  targetHandle: string
  edgeType: string
}> {
  const kind = node.data.kind
  if (kind === 'workflowStage') {
    return {
      sourceHandle: workflowPortHandleId('output', 'output'),
      targetHandle: workflowPortHandleId('input', 'input'),
      edgeType: 'workflow',
    }
  }
  if (kind === 'text') {
    return {
      sourceHandle: 'out-text',
      targetHandle: 'in-text',
      edgeType: 'text',
    }
  }
  return {
    sourceHandle: 'out-image',
    targetHandle: 'in-image',
    edgeType: 'image',
  }
}

export function buildPerformanceEdges(
  nodes: readonly PerformanceNode[],
  edgeMode: HarnessEdgeMode,
  requestedEdgeCount: number,
): PerformanceEdge[] {
  if (edgeMode === 'none' || requestedEdgeCount <= 0 || nodes.length < 2) {
    return []
  }

  const pairs: Array<readonly [number, number]> = []
  const seen = new Set<string>()
  const pushPair = (sourceIndex: number, targetIndex: number): boolean => {
    if (pairs.length >= requestedEdgeCount) return false
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex >= nodes.length || targetIndex >= nodes.length) {
      return true
    }
    if (sourceIndex === targetIndex) return true
    const key = `${sourceIndex}:${targetIndex}`
    if (seen.has(key)) return true
    seen.add(key)
    pairs.push([sourceIndex, targetIndex])
    return pairs.length < requestedEdgeCount
  }

  // Pass 1: horizontal row links
  for (let index = 0; index < nodes.length && pairs.length < requestedEdgeCount; index += 1) {
    if ((index % GRID_COLUMNS) < GRID_COLUMNS - 1) {
      pushPair(index, index + 1)
    }
  }
  // Pass 2: vertical column links
  for (let index = 0; index < nodes.length && pairs.length < requestedEdgeCount; index += 1) {
    pushPair(index, index + GRID_COLUMNS)
  }
  // Pass 3: diagonal and skip-2 links for denser graphs
  for (let index = 0; index < nodes.length && pairs.length < requestedEdgeCount; index += 1) {
    if ((index % GRID_COLUMNS) < GRID_COLUMNS - 1) {
      pushPair(index, index + GRID_COLUMNS + 1)
    }
    if ((index % GRID_COLUMNS) < GRID_COLUMNS - 2) {
      pushPair(index, index + 2)
    }
  }

  return pairs.map(([sourceIndex, targetIndex], edgeIndex): PerformanceEdge => {
    const sourceNode = nodes[sourceIndex]!
    const targetNode = nodes[targetIndex]!
    const handles = resolveNodeEdgeHandles(sourceNode)
    const id = `performance-edge-${edgeIndex + 1}`

    const asReference = edgeMode === 'reference' || (edgeMode === 'mixed' && edgeIndex % 3 === 0)
    if (asReference) {
      const relationKind = edgeIndex % 2 === 0 ? 'agent_skill_reference' : 'agent_knowledge_reference'
      return {
        id,
        source: sourceNode.id,
        target: targetNode.id,
        sourceHandle: handles.sourceHandle,
        targetHandle: handles.targetHandle,
        type: 'orth',
        data: {
          edgeType: 'reference',
          relationKind,
          executionRole: 'reference_only',
          referenceState: 'available',
          referenceActualReadCount: edgeIndex % 4 === 0 ? 1 : 0,
        },
      }
    }

    if (edgeMode === 'workflow') {
      return {
        id,
        source: sourceNode.id,
        target: targetNode.id,
        sourceHandle: workflowPortHandleId('output', 'output'),
        targetHandle: workflowPortHandleId('input', 'input'),
        type: 'typed',
        data: {
          edgeType: 'workflow',
        },
      }
    }

    const type: 'typed' | 'orth' = edgeMode === 'orth' ? 'orth' : 'typed'
    return {
      id,
      source: sourceNode.id,
      target: targetNode.id,
      sourceHandle: handles.sourceHandle,
      targetHandle: handles.targetHandle,
      type,
      data: {
        edgeType: handles.edgeType,
      },
    }
  })
}

export function buildHarnessGraph(config: HarnessConfig): Readonly<{
  nodes: PerformanceNode[]
  edges: PerformanceEdge[]
}> {
  if (config.scenario === 'reference-nodes') {
    return { nodes: buildReferenceNodeShowcase(), edges: [] }
  }
  const nodes = config.scenario === 'workflow-nodes' || config.edgeMode === 'workflow'
    ? buildPerformanceWorkflowNodes(config.nodeCount)
    : config.scenario === 'text-nodes'
      ? buildPerformanceTextNodes(config.nodeCount)
      : buildPerformanceImageNodes(config.nodeCount, config.remoteImageUrl)
  const edges = buildPerformanceEdges(nodes, config.edgeMode, config.edgeCount)
  return { nodes, edges }
}

export function selectAnchorNodeId(nodes: readonly PerformanceNode[]): string {
  if (nodes.length === 0) {
    throw new Error('Cannot select benchmark anchor node from an empty graph')
  }
  const anchorIndex = Math.min(nodes.length - 1, Math.floor(nodes.length / 2))
  return nodes[anchorIndex]!.id
}

export function selectMultiDragNodeIds(
  nodes: readonly PerformanceNode[],
  anchorNodeId: string,
  requestedCount: number,
): string[] {
  if (nodes.length === 0 || requestedCount <= 0) return []
  const targetCount = Math.min(nodes.length, requestedCount)
  const anchorIndex = Math.max(0, nodes.findIndex((node) => node.id === anchorNodeId))
  const anchorColumn = anchorIndex % GRID_COLUMNS
  const anchorRow = Math.floor(anchorIndex / GRID_COLUMNS)

  const candidates = nodes.map((node, index) => {
    const column = index % GRID_COLUMNS
    const row = Math.floor(index / GRID_COLUMNS)
    const distance = Math.abs(column - anchorColumn) + Math.abs(row - anchorRow)
    return { id: node.id, distance, index }
  })

  candidates.sort((left, right) => (
    left.distance - right.distance || left.index - right.index
  ))

  return candidates.slice(0, targetCount).map((entry) => entry.id)
}

export function calculatePercentile(values: readonly number[], ratio: number): number {
  if (values.length === 0) {
    throw new Error('Cannot calculate a frame percentile without samples')
  }
  const ordered = [...values].sort((a, b) => a - b)
  const index = Math.min(ordered.length - 1, Math.ceil(ordered.length * ratio) - 1)
  return ordered[Math.max(0, index)]!
}

export function buildPhaseMetrics(input: Readonly<{
  intervals: readonly number[]
  updateDurations: readonly number[]
  slowFrames: SlowFrameSample[]
  longTaskDurations: readonly number[] | null
  mountedNodes: number
  mountedEdges: number
  mountedImages: number
}>): PhaseMetrics {
  const averageMs = input.intervals.reduce((sum, value) => sum + value, 0) / input.intervals.length
  return {
    fps: 1000 / averageMs,
    frameCount: input.intervals.length,
    p50Ms: calculatePercentile(input.intervals, 0.5),
    p95Ms: calculatePercentile(input.intervals, 0.95),
    p99Ms: calculatePercentile(input.intervals, 0.99),
    maxMs: Math.max(...input.intervals),
    jankFrames: input.intervals.filter((value) => value > 33).length,
    longTaskCount: input.longTaskDurations ? input.longTaskDurations.length : null,
    longTaskMaxMs: input.longTaskDurations
      ? input.longTaskDurations.reduce((maximum, duration) => Math.max(maximum, duration), 0)
      : null,
    mountedNodes: input.mountedNodes,
    mountedEdges: input.mountedEdges,
    mountedImages: input.mountedImages,
    updateMaxMs: Math.max(...input.updateDurations),
    slowFrames: input.slowFrames,
  }
}
