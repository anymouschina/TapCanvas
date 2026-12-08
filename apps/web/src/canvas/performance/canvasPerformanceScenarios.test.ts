import { describe, expect, it } from 'vitest'
import { isWorkflowCanvasEdge } from '../edges/WorkflowEdgeDirectionMarker'
import { isWorkflowAgentReferenceEdge } from '../workflowAgentReferenceProjection'
import {
  BENCHMARK_PHASES,
  buildHarnessGraph,
  buildPerformanceImageNodes,
  buildPhaseMetrics,
  parseHarnessConfig,
  resolveUiEdgeRouteForMode,
  selectAnchorNodeId,
  selectMultiDragNodeIds,
} from './canvasPerformanceScenarios'

describe('canvasPerformanceScenarios', () => {
  it('keeps default query parsing backward-compatible with zero edges', () => {
    const defaultConfig = parseHarnessConfig('')
    expect(defaultConfig).toEqual({
      nodeCount: 1000,
      scenario: 'performance',
      edgeMode: 'none',
      edgeCount: 0,
      multiDragCount: 20,
      autorun: false,
      initialZoom: null,
      remoteImageUrl: null,
    })

    const e2eConfig = parseHarnessConfig('?nodes=1&scenario=text-nodes&zoom=1')
    expect(e2eConfig.nodeCount).toBe(1)
    expect(e2eConfig.scenario).toBe('text-nodes')
    expect(e2eConfig.edgeMode).toBe('none')
    expect(e2eConfig.edgeCount).toBe(0)
    expect(e2eConfig.multiDragCount).toBe(1)
    expect(e2eConfig.initialZoom).toBe(1)
  })

  it('parses edgeMode, edges, multiDragCount, and rejects invalid query params', () => {
    const orthConfig = parseHarnessConfig('?nodes=200&edgeMode=orth&edges=240&multiDragCount=25&autorun=1')
    expect(orthConfig.edgeMode).toBe('orth')
    expect(orthConfig.edgeCount).toBe(240)
    expect(orthConfig.multiDragCount).toBe(25)
    expect(orthConfig.autorun).toBe(true)
    expect(resolveUiEdgeRouteForMode(orthConfig.edgeMode)).toBe('orth')

    const implicitTyped = parseHarnessConfig('?nodes=50&edges=40')
    expect(implicitTyped.edgeMode).toBe('typed')
    expect(implicitTyped.edgeCount).toBe(40)
    expect(resolveUiEdgeRouteForMode(implicitTyped.edgeMode)).toBe('smooth')

    const defaultEdgeCount = parseHarnessConfig('?nodes=50&edgeMode=mixed')
    expect(defaultEdgeCount.edgeCount).toBe(49)

    expect(() => parseHarnessConfig('?edgeMode=invalid')).toThrow('Invalid performance edgeMode')
    expect(() => parseHarnessConfig('?edges=-1')).toThrow('Invalid performance edge count')
    expect(() => parseHarnessConfig('?multiDragCount=0')).toThrow('Invalid performance multiDragCount')
  })

  it('builds real wired graphs for typed, orth, workflow, reference, and mixed edge modes', () => {
    const typedGraph = buildHarnessGraph(parseHarnessConfig('?nodes=80&edgeMode=typed&edges=100'))
    expect(typedGraph.nodes).toHaveLength(80)
    expect(typedGraph.edges).toHaveLength(100)
    expect(typedGraph.edges.every((edge) => edge.type === 'typed')).toBe(true)
    expect(typedGraph.edges.every((edge) => edge.sourceHandle === 'out-image' && edge.targetHandle === 'in-image')).toBe(true)

    const orthGraph = buildHarnessGraph(parseHarnessConfig('?nodes=80&scenario=text-nodes&edgeMode=orth&edges=90'))
    expect(orthGraph.edges).toHaveLength(90)
    expect(orthGraph.edges.every((edge) => edge.type === 'orth')).toBe(true)
    expect(orthGraph.edges.every((edge) => edge.sourceHandle === 'out-text' && edge.targetHandle === 'in-text')).toBe(true)

    const workflowGraph = buildHarnessGraph(parseHarnessConfig('?nodes=60&edgeMode=workflow&edges=70'))
    expect(workflowGraph.nodes.every((node) => node.data.kind === 'workflowStage')).toBe(true)
    expect(workflowGraph.edges).toHaveLength(70)
    expect(workflowGraph.edges.every((edge) => isWorkflowCanvasEdge(edge.sourceHandle, edge.targetHandle))).toBe(true)

    const referenceGraph = buildHarnessGraph(parseHarnessConfig('?nodes=60&edgeMode=reference&edges=50'))
    expect(referenceGraph.edges).toHaveLength(50)
    expect(referenceGraph.edges.every((edge) => edge.type === 'orth' && isWorkflowAgentReferenceEdge(edge))).toBe(true)

    const mixedGraph = buildHarnessGraph(parseHarnessConfig('?nodes=60&edgeMode=mixed&edges=60'))
    expect(mixedGraph.edges).toHaveLength(60)
    expect(mixedGraph.edges.some((edge) => edge.type === 'typed')).toBe(true)
    expect(mixedGraph.edges.some((edge) => edge.type === 'orth' && isWorkflowAgentReferenceEdge(edge))).toBe(true)

    const nodeIds = new Set(mixedGraph.nodes.map((node) => node.id))
    const uniquePairs = new Set(mixedGraph.edges.map((edge) => `${edge.source}->${edge.target}`))
    expect(uniquePairs.size).toBe(60)
    expect(mixedGraph.edges.every((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))).toBe(true)
  })

  it('selects a contiguous 20-node cluster around the anchor for multi-drag and clamps for small graphs', () => {
    const nodes = buildPerformanceImageNodes(200)
    const anchorId = selectAnchorNodeId(nodes)
    const selected = selectMultiDragNodeIds(nodes, anchorId, 20)
    expect(selected).toHaveLength(20)
    expect(selected[0]).toBe(anchorId)
    expect(new Set(selected).size).toBe(20)

    const tinyNodes = buildPerformanceImageNodes(3)
    expect(selectMultiDragNodeIds(tinyNodes, tinyNodes[1]!.id, 20)).toHaveLength(3)
  })

  it('computes structured phase metrics including mountedEdges and all 6 benchmark phases', () => {
    expect(BENCHMARK_PHASES).toEqual([
      'pan',
      'lowZoomPan',
      'zoom',
      'focusedZoom',
      'drag',
      'multiDrag',
    ])

    const metrics = buildPhaseMetrics({
      intervals: [16, 16, 17, 18, 42],
      updateDurations: [1.2, 2.5, 4.1, 1.8, 3.0],
      slowFrames: [{ intervalMs: 42, progress: 0.8, hasFocus: true, visibilityState: 'visible' }],
      longTaskDurations: [55, 72],
      mountedNodes: 48,
      mountedEdges: 64,
      mountedImages: 48,
    })

    expect(metrics.frameCount).toBe(5)
    expect(metrics.fps).toBeCloseTo(1000 / 21.8, 3)
    expect(metrics.p50Ms).toBe(17)
    expect(metrics.p95Ms).toBe(42)
    expect(metrics.p99Ms).toBe(42)
    expect(metrics.maxMs).toBe(42)
    expect(metrics.jankFrames).toBe(1)
    expect(metrics.longTaskCount).toBe(2)
    expect(metrics.longTaskMaxMs).toBe(72)
    expect(metrics.mountedNodes).toBe(48)
    expect(metrics.mountedEdges).toBe(64)
    expect(metrics.mountedImages).toBe(48)
    expect(metrics.updateMaxMs).toBe(4.1)
  })
})
