import React from 'react'
import type { NodeChange, XYPosition } from '@xyflow/react'
import { IconPlayerPlay } from '@tabler/icons-react'
import Canvas from '../Canvas'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import type { CanvasPerformanceApi } from './canvasPerformanceApi'
import {
  BENCHMARK_PHASES,
  HARNESS_EDGE_MODES,
  LOW_ZOOM_MAX,
  LOW_ZOOM_MIN,
  NODE_HEIGHT,
  NODE_WIDTH,
  buildHarnessGraph,
  buildPerformanceEdges,
  buildPerformanceImageNodes,
  buildPerformanceTextNodes,
  buildPerformanceWorkflowNodes,
  buildPhaseMetrics,
  buildReferenceNodeShowcase,
  defaultEdgeCountForMode,
  isHarnessEdgeMode,
  parseHarnessConfig,
  resolveUiEdgeRouteForMode,
  selectAnchorNodeId,
  selectMultiDragNodeIds,
  type BenchmarkPhase,
  type BenchmarkReport,
  type HarnessEdgeMode,
  type PerformanceNode,
  type PhaseMetrics,
  type SlowFrameSample,
} from './canvasPerformanceScenarios'
import './CanvasPerformanceHarness.css'

export {
  buildPerformanceEdges,
  buildPerformanceImageNodes,
  buildPerformanceTextNodes,
  buildPerformanceWorkflowNodes,
  buildReferenceNodeShowcase,
}

const PHASE_DURATION_MS = 2400
const PHASE_SETTLE_MS = 500

const PHASE_LABELS: Readonly<Record<BenchmarkPhase, string>> = {
  pan: 'pan',
  lowZoomPan: 'low-zoom pan',
  zoom: 'zoom',
  focusedZoom: 'focused zoom',
  drag: 'drag',
  multiDrag: 'multi-drag',
}

function delay(durationMs: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, durationMs))
}

function setCanvasNodeSelection(selectedIds: ReadonlySet<string>): void {
  const { nodes, onNodesChange } = useRFStore.getState()
  const changes: NodeChange[] = []
  for (const node of nodes) {
    const shouldBeSelected = selectedIds.has(node.id)
    if (Boolean(node.selected) !== shouldBeSelected) {
      changes.push({ id: node.id, type: 'select', selected: shouldBeSelected })
    }
  }
  if (changes.length > 0) {
    onNodesChange(changes)
  }
}

async function runAnimation(
  durationMs: number,
  update: (progress: number) => void,
): Promise<{
  intervals: number[]
  startTime: number
  endTime: number
  updateDurations: number[]
  slowFrames: SlowFrameSample[]
}> {
  if (document.visibilityState !== 'visible') {
    throw new Error('Canvas benchmark requires a foreground browser tab')
  }

  return new Promise((resolve, reject) => {
    const intervals: number[] = []
    const updateDurations: number[] = []
    const slowFrames: SlowFrameSample[] = []
    let firstTimestamp: number | null = null
    let previousTimestamp: number | null = null
    let frameId = 0
    let completed = false

    const finishWithError = (error: Error) => {
      if (completed) return
      completed = true
      window.cancelAnimationFrame(frameId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.clearTimeout(timeoutId)
      reject(error)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        finishWithError(new Error('Canvas benchmark tab lost foreground visibility'))
      }
    }
    const timeoutId = window.setTimeout(() => {
      finishWithError(new Error(`Canvas benchmark phase exceeded ${durationMs + 5000}ms`))
    }, durationMs + 5000)

    const frame = (timestamp: number) => {
      if (completed) return
      if (firstTimestamp === null) firstTimestamp = timestamp
      if (previousTimestamp !== null) {
        const interval = timestamp - previousTimestamp
        intervals.push(interval)
        if (interval > 33) {
          slowFrames.push({
            intervalMs: interval,
            progress: Math.min(1, (timestamp - firstTimestamp) / durationMs),
            hasFocus: document.hasFocus(),
            visibilityState: document.visibilityState,
          })
        }
      }
      previousTimestamp = timestamp
      const progress = Math.min(1, (timestamp - firstTimestamp) / durationMs)
      const updateStartedAt = performance.now()
      update(progress)
      updateDurations.push(performance.now() - updateStartedAt)
      if (progress < 1) {
        frameId = window.requestAnimationFrame(frame)
        return
      }
      completed = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.clearTimeout(timeoutId)
      if (intervals.length < 30) {
        reject(new Error(`Canvas benchmark captured too few frames: ${intervals.length}`))
        return
      }
      resolve({
        intervals,
        startTime: firstTimestamp,
        endTime: timestamp,
        updateDurations,
        slowFrames,
      })
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    frameId = window.requestAnimationFrame(frame)
  })
}

async function measurePhase(
  update: (progress: number) => void,
): Promise<PhaseMetrics> {
  const longTasks: PerformanceEntry[] = []
  let observer: PerformanceObserver | null = null
  try {
    observer = new PerformanceObserver((list) => longTasks.push(...list.getEntries()))
    observer.observe({ type: 'longtask', buffered: false })
  } catch {
    observer = null
  }

  try {
    const { intervals, startTime, endTime, updateDurations, slowFrames } = await runAnimation(PHASE_DURATION_MS, update)
    await delay(0)
    const phaseLongTasks = longTasks.filter((entry) => (
      entry.startTime >= startTime && entry.startTime <= endTime
    ))
    return buildPhaseMetrics({
      intervals,
      updateDurations,
      slowFrames,
      longTaskDurations: observer ? phaseLongTasks.map((entry) => entry.duration) : null,
      mountedNodes: document.querySelectorAll('.react-flow__node').length,
      mountedEdges: document.querySelectorAll('.react-flow__edge').length,
      mountedImages: document.querySelectorAll('.react-flow img').length,
    })
  } finally {
    observer?.disconnect()
  }
}

function viewportCenteredOn(
  viewportSize: { width: number; height: number },
  point: { x: number; y: number },
  zoom: number,
  offset: { x: number; y: number } = { x: 0, y: 0 },
) {
  return {
    x: viewportSize.width / 2 - point.x * zoom + offset.x,
    y: viewportSize.height / 2 - point.y * zoom + offset.y,
    zoom,
  }
}

async function runBenchmark(
  api: CanvasPerformanceApi,
  nodes: readonly PerformanceNode[],
  edgeCount: number,
  edgeMode: HarnessEdgeMode,
  requestedMultiDragCount: number,
  onPhase: (phase: BenchmarkPhase) => void,
): Promise<BenchmarkReport> {
  const benchmarkNodeId = selectAnchorNodeId(nodes)
  const originalPosition = api.getNodePosition(benchmarkNodeId)
  if (!originalPosition) throw new Error(`Benchmark node is unavailable: ${benchmarkNodeId}`)
  const center = { x: originalPosition.x + NODE_WIDTH / 2, y: originalPosition.y + NODE_HEIGHT / 2 }
  const viewportSize = api.getViewportSize()

  setCanvasNodeSelection(new Set())

  // 1. Standard pan at 0.5x zoom
  api.setViewport(viewportCenteredOn(viewportSize, center, 0.5))
  await delay(PHASE_SETTLE_MS)
  onPhase('pan')
  api.beginViewportMove()
  let lastViewport = api.getViewport()
  const pan = await (async () => {
    try {
      return await measurePhase((progress) => {
        lastViewport = viewportCenteredOn(viewportSize, center, 0.5, {
          x: (progress - 0.5) * 1200,
          y: Math.sin(progress * Math.PI * 4) * 180,
        })
        api.setViewport(lastViewport)
      })
    } finally {
      api.endViewportMove(lastViewport)
    }
  })()

  // 2. Low-zoom (0.15-0.30) overview pan
  const lowZoomMid = (LOW_ZOOM_MIN + LOW_ZOOM_MAX) / 2
  const lowZoomAmp = (LOW_ZOOM_MAX - LOW_ZOOM_MIN) / 2
  api.setViewport(viewportCenteredOn(viewportSize, center, lowZoomMid))
  await delay(PHASE_SETTLE_MS)
  onPhase('lowZoomPan')
  api.beginViewportMove()
  lastViewport = api.getViewport()
  const lowZoomPan = await (async () => {
    try {
      return await measurePhase((progress) => {
        const scale = lowZoomMid + Math.sin(progress * Math.PI * 2) * lowZoomAmp
        lastViewport = viewportCenteredOn(viewportSize, center, scale, {
          x: (progress - 0.5) * 1600,
          y: Math.sin(progress * Math.PI * 4) * 240,
        })
        api.setViewport(lastViewport)
      })
    } finally {
      api.endViewportMove(lastViewport)
    }
  })()

  // 3. Unfocused zoom (0.35-0.75)
  api.setViewport(viewportCenteredOn(viewportSize, center, 0.55))
  await delay(PHASE_SETTLE_MS)
  onPhase('zoom')
  api.beginViewportMove()
  lastViewport = api.getViewport()
  const zoom = await (async () => {
    try {
      return await measurePhase((progress) => {
        const scale = 0.55 + Math.sin(progress * Math.PI * 2) * 0.2
        lastViewport = viewportCenteredOn(viewportSize, center, scale)
        api.setViewport(lastViewport)
      })
    } finally {
      api.endViewportMove(lastViewport)
    }
  })()

  // 4. Focused-node zoom (1 selected TaskNode while zooming 0.35-0.75)
  setCanvasNodeSelection(new Set([benchmarkNodeId]))
  api.setViewport(viewportCenteredOn(viewportSize, center, 0.55))
  await delay(PHASE_SETTLE_MS)
  onPhase('focusedZoom')
  api.beginViewportMove()
  lastViewport = api.getViewport()
  const focusedZoom = await (async () => {
    try {
      return await measurePhase((progress) => {
        const scale = 0.55 + Math.sin(progress * Math.PI * 2) * 0.2
        lastViewport = viewportCenteredOn(viewportSize, center, scale)
        api.setViewport(lastViewport)
      })
    } finally {
      api.endViewportMove(lastViewport)
      setCanvasNodeSelection(new Set())
    }
  })()

  // 5. Single-node drag
  api.setViewport(viewportCenteredOn(viewportSize, center, 1))
  await delay(PHASE_SETTLE_MS)
  onPhase('drag')
  if (!api.beginNodeDrag(benchmarkNodeId)) {
    throw new Error(`Cannot begin benchmark drag for missing node: ${benchmarkNodeId}`)
  }
  const drag = await (async () => {
    try {
      return await measurePhase((progress) => {
        api.setNodeDragPosition(benchmarkNodeId, {
          x: originalPosition.x + Math.sin(progress * Math.PI) * 320,
          y: originalPosition.y + Math.sin(progress * Math.PI * 2) * 80,
        })
      })
    } finally {
      api.endNodeDrag(benchmarkNodeId, originalPosition)
    }
  })()

  // 6. Multi-node drag (up to 20 selected nodes moved together)
  const multiDragIds = selectMultiDragNodeIds(nodes, benchmarkNodeId, requestedMultiDragCount)
  const multiDragOrigins: Array<Readonly<{ id: string; position: XYPosition }>> = []
  for (const id of multiDragIds) {
    const position = api.getNodePosition(id)
    if (position) {
      multiDragOrigins.push({ id, position })
    }
  }
  if (multiDragOrigins.length === 0) {
    throw new Error('Cannot begin multi-node benchmark drag without valid node positions')
  }
  const multiDragAnchor = multiDragOrigins[0]!
  api.setViewport(viewportCenteredOn(viewportSize, center, 0.55))
  setCanvasNodeSelection(new Set(multiDragOrigins.map((entry) => entry.id)))
  await delay(PHASE_SETTLE_MS)
  onPhase('multiDrag')
  if (!api.beginNodeDrag(multiDragAnchor.id)) {
    setCanvasNodeSelection(new Set())
    throw new Error(`Cannot begin multi-node benchmark drag for missing node: ${multiDragAnchor.id}`)
  }
  const multiDrag = await (async () => {
    try {
      return await measurePhase((progress) => {
        const dx = Math.sin(progress * Math.PI) * 260
        const dy = Math.sin(progress * Math.PI * 2) * 90
        for (const entry of multiDragOrigins) {
          api.setNodeDragPosition(entry.id, {
            x: entry.position.x + dx,
            y: entry.position.y + dy,
          })
        }
      })
    } finally {
      for (const entry of multiDragOrigins) {
        api.setNodeDragPosition(entry.id, entry.position)
      }
      api.endNodeDrag(multiDragAnchor.id, multiDragAnchor.position)
      setCanvasNodeSelection(new Set())
    }
  })()

  return {
    nodeCount: nodes.length,
    edgeCount,
    edgeMode,
    multiDragCount: multiDragOrigins.length,
    phases: { pan, lowZoomPan, zoom, focusedZoom, drag, multiDrag },
  }
}

export default function CanvasPerformanceHarness(): JSX.Element {
  const originalStateRef = React.useRef(useRFStore.getState())
  const originalUiEdgeRouteRef = React.useRef(useUIStore.getState().edgeRoute)
  const initialConfig = React.useMemo(() => parseHarnessConfig(window.location.search), [])
  const [edgeMode, setEdgeMode] = React.useState<HarnessEdgeMode>(initialConfig.edgeMode)
  const [edgeCount, setEdgeCount] = React.useState<number>(initialConfig.edgeCount)
  const [ready, setReady] = React.useState(false)
  const [performanceApi, setPerformanceApi] = React.useState<CanvasPerformanceApi | null>(null)
  const [benchmarkStatus, setBenchmarkStatus] = React.useState<'idle' | 'running' | 'complete' | 'error'>('idle')
  const [activePhase, setActivePhase] = React.useState<BenchmarkPhase | null>(null)
  const [report, setReport] = React.useState<BenchmarkReport | null>(null)
  const [benchmarkError, setBenchmarkError] = React.useState<string | null>(null)
  const startedRef = React.useRef(false)
  const runningRef = React.useRef(false)
  const initialZoomTimerRef = React.useRef<number | null>(null)

  const activeConfig = React.useMemo(() => ({
    ...initialConfig,
    edgeMode,
    edgeCount: edgeMode === 'none' ? 0 : edgeCount,
  }), [edgeCount, edgeMode, initialConfig])

  const graph = React.useMemo(() => buildHarnessGraph(activeConfig), [activeConfig])

  const handlePerformanceApiReady = React.useCallback((api: CanvasPerformanceApi | null) => {
    setPerformanceApi(api)
    if (!api || initialConfig.initialZoom === null || initialZoomTimerRef.current !== null) return
    initialZoomTimerRef.current = window.setTimeout(() => {
      initialZoomTimerRef.current = null
      const viewport = { ...api.getViewport(), zoom: initialConfig.initialZoom! }
      api.beginViewportMove()
      api.setViewport(viewport)
      api.endViewportMove(viewport)
    }, 750)
  }, [initialConfig.initialZoom])

  React.useLayoutEffect(() => {
    if (activeConfig.edgeMode !== 'none') {
      useUIStore.setState({ edgeRoute: resolveUiEdgeRouteForMode(activeConfig.edgeMode) })
    }
    useRFStore.setState({
      nodes: graph.nodes,
      edges: graph.edges,
      graphProvenanceKey: null,
      historyPast: [],
      historyFuture: [],
    })
    setReady(true)

    return () => {
      if (initialZoomTimerRef.current !== null) {
        window.clearTimeout(initialZoomTimerRef.current)
        initialZoomTimerRef.current = null
      }
      useUIStore.setState({ edgeRoute: originalUiEdgeRouteRef.current })
      useRFStore.setState(originalStateRef.current, true)
    }
  }, [activeConfig.edgeMode, graph])

  const runCurrentBenchmark = React.useCallback(() => {
    if (!performanceApi || runningRef.current) return
    runningRef.current = true
    setReport(null)
    setBenchmarkError(null)
    setBenchmarkStatus('running')
    void runBenchmark(
      performanceApi,
      graph.nodes,
      graph.edges.length,
      activeConfig.edgeMode,
      activeConfig.multiDragCount,
      setActivePhase,
    )
      .then((nextReport) => {
        setReport(nextReport)
        setActivePhase(null)
        setBenchmarkStatus('complete')
      })
      .catch((error: unknown) => {
        setBenchmarkError(error instanceof Error ? error.message : String(error))
        setActivePhase(null)
        setBenchmarkStatus('error')
      })
      .finally(() => {
        runningRef.current = false
      })
  }, [activeConfig.edgeMode, activeConfig.multiDragCount, graph, performanceApi])

  React.useEffect(() => {
    if (!initialConfig.autorun || !performanceApi || startedRef.current) return
    startedRef.current = true
    runCurrentBenchmark()
  }, [initialConfig.autorun, performanceApi, runCurrentBenchmark])

  const handleEdgeModeChange = React.useCallback((event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextValue = event.target.value
    if (!isHarnessEdgeMode(nextValue)) return
    setEdgeMode(nextValue)
    if (nextValue === 'none') {
      setEdgeCount(0)
    } else if (edgeCount === 0) {
      setEdgeCount(defaultEdgeCountForMode(initialConfig.nodeCount, nextValue))
    }
  }, [edgeCount, initialConfig.nodeCount])

  const handleEdgeCountChange = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = Number(event.target.value)
    if (!Number.isFinite(parsed)) return
    const clamped = Math.max(0, Math.min(5000, Math.trunc(parsed)))
    setEdgeCount(clamped)
    if (clamped > 0 && edgeMode === 'none') {
      setEdgeMode(initialConfig.scenario === 'workflow-nodes' ? 'workflow' : 'typed')
    } else if (clamped === 0 && edgeMode !== 'none') {
      setEdgeMode('none')
    }
  }, [edgeMode, initialConfig.scenario])

  const reportJson = report ? JSON.stringify(report) : ''
  const nodeKindSummary = initialConfig.scenario === 'reference-nodes'
    ? 'Text · image · video'
    : `${graph.nodes.length} ${
      initialConfig.scenario === 'workflow-nodes' || activeConfig.edgeMode === 'workflow'
        ? 'workflow'
        : initialConfig.scenario === 'text-nodes'
          ? 'text'
          : 'image'
    } nodes`
  const edgeSummary = graph.edges.length > 0 ? ` · ${graph.edges.length} ${activeConfig.edgeMode} edges` : ''

  return (
    <main
      className="tc-canvas-performance-harness"
      data-performance-node-count={graph.nodes.length}
      data-performance-edge-count={graph.edges.length}
      data-performance-edge-mode={activeConfig.edgeMode}
      data-harness-scenario={initialConfig.scenario}
    >
      {ready ? (
        <Canvas
          className="tc-canvas-performance-harness__canvas"
          onPerformanceApiReady={handlePerformanceApiReady}
        />
      ) : (
        <div className="tc-canvas-performance-harness__loading">Preparing canvas benchmark</div>
      )}
      <output
        className="tc-canvas-performance-harness__status"
        aria-live="polite"
        data-testid="canvas-performance-benchmark"
        data-benchmark-status={benchmarkStatus}
        data-active-phase={activePhase ?? ''}
        data-benchmark-results={reportJson}
        data-benchmark-error={benchmarkError ?? ''}
      >
        <span className="tc-canvas-performance-harness__status-label">
          {nodeKindSummary}{edgeSummary} ·{' '}
          {benchmarkStatus === 'running' ? (activePhase ? PHASE_LABELS[activePhase] : 'preparing') : benchmarkStatus}
        </span>
        {report ? (
          <span className="tc-canvas-performance-harness__metrics">
            {BENCHMARK_PHASES.map((phase) => (
              <span className="tc-canvas-performance-harness__metric" key={phase}>
                {PHASE_LABELS[phase]} {report.phases[phase].fps.toFixed(1)} fps · p95 {report.phases[phase].p95Ms.toFixed(1)}ms
              </span>
            ))}
          </span>
        ) : null}
        {benchmarkError ? (
          <span className="tc-canvas-performance-harness__error">{benchmarkError}</span>
        ) : null}
      </output>
      <div className="tc-canvas-performance-harness__controls" data-testid="canvas-performance-controls">
        {initialConfig.scenario !== 'reference-nodes' ? (
          <>
            <label className="tc-canvas-performance-harness__control">
              <span className="tc-canvas-performance-harness__control-label">edges</span>
              <select
                className="tc-canvas-performance-harness__select"
                aria-label="连线模式"
                data-testid="canvas-performance-edge-mode"
                value={edgeMode}
                disabled={benchmarkStatus === 'running'}
                onChange={handleEdgeModeChange}
              >
                {HARNESS_EDGE_MODES.map((mode) => (
                  <option className="tc-canvas-performance-harness__option" key={mode} value={mode}>{mode}</option>
                ))}
              </select>
            </label>
            <input
              className="tc-canvas-performance-harness__input"
              type="number"
              min={0}
              max={5000}
              step={50}
              aria-label="连线数量"
              data-testid="canvas-performance-edge-count"
              value={edgeCount}
              disabled={benchmarkStatus === 'running'}
              onChange={handleEdgeCountChange}
            />
          </>
        ) : null}
        <button
          className="tc-canvas-performance-harness__run"
          type="button"
          data-testid="canvas-performance-run"
          aria-label="运行画布性能基准"
          title="运行画布性能基准"
          disabled={!performanceApi || benchmarkStatus === 'running'}
          onClick={runCurrentBenchmark}
        >
          <IconPlayerPlay className="tc-canvas-performance-harness__run-icon" size={16} stroke={1.8} />
        </button>
      </div>
    </main>
  )
}
