// @vitest-environment jsdom

import React from 'react'
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Position, ReactFlowProvider, type Edge, type EdgeProps, type Node } from '@xyflow/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CanvasLODContext } from '../CanvasLODContext'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import { EdgeInteractionContext, type EdgeInteractionContextValue } from './EdgeInteractionContext'

const { edgeLabelRendererSpy, baseEdgeSpy } = vi.hoisted(() => ({
  edgeLabelRendererSpy: vi.fn(),
  baseEdgeSpy: vi.fn(),
}))

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>()
  return {
    ...actual,
    EdgeLabelRenderer: ({ children }: { children?: React.ReactNode }) => {
      edgeLabelRendererSpy()
      return <div data-testid="edge-label-renderer">{children}</div>
    },
    BaseEdge: (props: React.ComponentProps<typeof actual.BaseEdge>) => {
      baseEdgeSpy(props)
      return <path data-testid={`base-edge-${props.id}`} className={props.className} d={props.path} />
    },
  }
})

import TypedEdge from './TypedEdge'
import OrthTypedEdge from './OrthTypedEdge'

type TypedCanvasEdge = Edge<Record<string, unknown>, 'typed'>
type OrthTypedCanvasEdge = Edge<Record<string, unknown>, 'orth'>

beforeAll(() => {
  if (typeof window.matchMedia !== 'function') {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    })
  }
})

function buildEdgeProps<T extends TypedCanvasEdge | OrthTypedCanvasEdge>(
  overrides: Partial<EdgeProps<T>> = {},
): EdgeProps<T> {
  return {
    id: 'edge-1',
    source: 'node-a',
    target: 'node-b',
    sourceX: 0,
    sourceY: 0,
    targetX: 200,
    targetY: 0,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    selected: false,
    data: {},
    ...overrides,
  } as EdgeProps<T>
}

describe('TypedEdge and OrthTypedEdge subscription & portal isolation', () => {
  const initialUIViewOnly = useUIStore.getState().viewOnly
  const initialDeleteEdge = useRFStore.getState().deleteEdge

  beforeEach(() => {
    edgeLabelRendererSpy.mockClear()
    baseEdgeSpy.mockClear()
    useUIStore.setState({ viewOnly: false })
  })

  afterEach(() => {
    cleanup()
    useUIStore.setState({ viewOnly: initialUIViewOnly })
    useRFStore.setState({ deleteEdge: initialDeleteEdge })
  })

  it('does not mount EdgeLabelRenderer or re-render unselected TypedEdge when EdgeInteractionContext changes', () => {
    const nodes: Node[] = [
      { id: 'node-a', position: { x: 0, y: 0 }, data: {} },
      { id: 'node-b', position: { x: 200, y: 0 }, data: {} },
    ]
    const edgeProps = buildEdgeProps<TypedCanvasEdge>({ id: 'typed-unselected', selected: false })
    const StaticEdge = React.memo(() => (
      <svg>
        <TypedEdge {...edgeProps} />
      </svg>
    ))

    function Harness() {
      const [interaction, setInteraction] = React.useState<EdgeInteractionContextValue>({
        selectedNodeCount: 0,
        selectedEdgeCount: 0,
        isBoxSelecting: false,
      })
      return (
        <EdgeInteractionContext.Provider value={interaction}>
          <button
            type="button"
            onClick={() =>
              setInteraction({ selectedNodeCount: 3, selectedEdgeCount: 1, isBoxSelecting: true })
            }
          >
            update-interaction
          </button>
          <StaticEdge />
        </EdgeInteractionContext.Provider>
      )
    }

    render(
      <MantineProvider>
        <ReactFlowProvider initialNodes={nodes} initialEdges={[]}>
          <Harness />
        </ReactFlowProvider>
      </MantineProvider>,
    )

    expect(edgeLabelRendererSpy).not.toHaveBeenCalled()
    expect(baseEdgeSpy).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'update-interaction' }))

    expect(edgeLabelRendererSpy).not.toHaveBeenCalled()
    expect(baseEdgeSpy).toHaveBeenCalledTimes(1)
  })

  it('does not mount EdgeLabelRenderer or re-render unselected OrthTypedEdge when EdgeInteractionContext changes', () => {
    const nodes: Node[] = [
      { id: 'node-a', position: { x: 0, y: 0 }, data: {} },
      { id: 'node-b', position: { x: 200, y: 0 }, data: {} },
    ]
    const edgeProps = buildEdgeProps<OrthTypedCanvasEdge>({ id: 'orth-unselected', selected: false })
    const StaticEdge = React.memo(() => (
      <svg>
        <OrthTypedEdge {...edgeProps} />
      </svg>
    ))

    function Harness() {
      const [interaction, setInteraction] = React.useState<EdgeInteractionContextValue>({
        selectedNodeCount: 0,
        selectedEdgeCount: 0,
        isBoxSelecting: false,
      })
      return (
        <EdgeInteractionContext.Provider value={interaction}>
          <button
            type="button"
            onClick={() =>
              setInteraction({ selectedNodeCount: 2, selectedEdgeCount: 2, isBoxSelecting: true })
            }
          >
            update-interaction
          </button>
          <StaticEdge />
        </EdgeInteractionContext.Provider>
      )
    }

    render(
      <MantineProvider>
        <ReactFlowProvider initialNodes={nodes} initialEdges={[]}>
          <Harness />
        </ReactFlowProvider>
      </MantineProvider>,
    )

    expect(edgeLabelRendererSpy).not.toHaveBeenCalled()
    expect(baseEdgeSpy).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'update-interaction' }))

    expect(edgeLabelRendererSpy).not.toHaveBeenCalled()
    expect(baseEdgeSpy).toHaveBeenCalledTimes(1)
  })

  it('mounts EdgeLabelRenderer and delete button for sole selected TypedEdge and hides when blocked', () => {
    const deleteEdge = vi.fn()
    useRFStore.setState({ deleteEdge })

    const nodes: Node[] = [
      { id: 'node-a', position: { x: 0, y: 0 }, data: {} },
      { id: 'node-b', position: { x: 200, y: 0 }, data: {} },
    ]
    const edgeProps = buildEdgeProps<TypedCanvasEdge>({ id: 'typed-selected', selected: true })

    const renderTree = (interaction: EdgeInteractionContextValue, degraded = false) => (
      <MantineProvider>
        <ReactFlowProvider initialNodes={nodes} initialEdges={[]}>
          <CanvasLODContext.Provider value={degraded}>
            <EdgeInteractionContext.Provider value={interaction}>
              <svg>
                <TypedEdge {...edgeProps} />
              </svg>
            </EdgeInteractionContext.Provider>
          </CanvasLODContext.Provider>
        </ReactFlowProvider>
      </MantineProvider>
    )

    const { rerender } = render(
      renderTree({ selectedNodeCount: 0, selectedEdgeCount: 1, isBoxSelecting: false }),
    )

    expect(edgeLabelRendererSpy).toHaveBeenCalledTimes(1)
    const deleteButton = screen.getByRole('button', { name: '删除连线' })
    fireEvent.click(deleteButton)
    expect(deleteEdge).toHaveBeenCalledWith('typed-selected')

    // Multi-selection hides both delete button and EdgeLabelRenderer portal
    edgeLabelRendererSpy.mockClear()
    rerender(renderTree({ selectedNodeCount: 1, selectedEdgeCount: 1, isBoxSelecting: false }))
    expect(screen.queryByRole('button', { name: '删除连线' })).toBeNull()
    expect(edgeLabelRendererSpy).not.toHaveBeenCalled()

    // Degraded LOD hides both delete button and EdgeLabelRenderer portal
    rerender(renderTree({ selectedNodeCount: 0, selectedEdgeCount: 1, isBoxSelecting: false }, true))
    expect(screen.queryByRole('button', { name: '删除连线' })).toBeNull()
    expect(edgeLabelRendererSpy).not.toHaveBeenCalled()
  })

  it('mounts delete button for sole selected OrthTypedEdge and suppresses it on reference edges', () => {
    const deleteEdge = vi.fn()
    useRFStore.setState({ deleteEdge })

    const nodes: Node[] = [
      { id: 'node-a', position: { x: 0, y: 0 }, data: {} },
      { id: 'node-b', position: { x: 200, y: 0 }, data: {} },
    ]
    const normalEdgeProps = buildEdgeProps<OrthTypedCanvasEdge>({ id: 'orth-selected', selected: true })
    const refEdgeProps = buildEdgeProps<OrthTypedCanvasEdge>({
      id: 'orth-ref-selected',
      selected: true,
      data: { executionRole: 'reference_only', relationKind: 'agent_skill_reference' },
    })

    const { rerender } = render(
      <MantineProvider>
        <ReactFlowProvider initialNodes={nodes} initialEdges={[]}>
          <EdgeInteractionContext.Provider
            value={{ selectedNodeCount: 0, selectedEdgeCount: 1, isBoxSelecting: false }}
          >
            <svg>
              <OrthTypedEdge {...normalEdgeProps} />
            </svg>
          </EdgeInteractionContext.Provider>
        </ReactFlowProvider>
      </MantineProvider>,
    )

    expect(edgeLabelRendererSpy).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: '删除连线' }))
    expect(deleteEdge).toHaveBeenCalledWith('orth-selected')

    edgeLabelRendererSpy.mockClear()
    rerender(
      <MantineProvider>
        <ReactFlowProvider initialNodes={nodes} initialEdges={[]}>
          <EdgeInteractionContext.Provider
            value={{ selectedNodeCount: 0, selectedEdgeCount: 1, isBoxSelecting: false }}
          >
            <svg>
              <OrthTypedEdge {...refEdgeProps} />
            </svg>
          </EdgeInteractionContext.Provider>
        </ReactFlowProvider>
      </MantineProvider>,
    )

    expect(screen.queryByRole('button', { name: '删除连线' })).toBeNull()
    expect(edgeLabelRendererSpy).not.toHaveBeenCalled()
  })

  it('resolves workflow executionState and reference targetExecutionState via nodeLookup', () => {
    const nodes: Node[] = [
      {
        id: 'wf-src',
        position: { x: 0, y: 0 },
        data: { kind: 'workflowStage', workflowStatus: 'succeeded' },
      },
      {
        id: 'wf-dst',
        position: { x: 200, y: 0 },
        data: { kind: 'workflowStage', workflowStatus: 'running' },
      },
      {
        id: 'skill-src',
        position: { x: 0, y: 120 },
        data: { kind: 'workflowSkill' },
      },
    ]

    const typedWorkflowProps = buildEdgeProps<TypedCanvasEdge>({
      id: 'wf-typed',
      source: 'wf-src',
      target: 'wf-dst',
      sourceHandleId: 'out-workflow:result',
      targetHandleId: 'in-workflow:result',
    })
    const orthWorkflowProps = buildEdgeProps<OrthTypedCanvasEdge>({
      id: 'wf-orth',
      source: 'wf-src',
      target: 'wf-dst',
      sourceHandleId: 'out-workflow:result',
      targetHandleId: 'in-workflow:result',
    })
    const orthReferenceProps = buildEdgeProps<OrthTypedCanvasEdge>({
      id: 'ref-orth',
      source: 'skill-src',
      target: 'wf-dst',
      data: {
        executionRole: 'reference_only',
        relationKind: 'agent_skill_reference',
        referenceActualReadCount: 0,
      },
    })

    render(
      <MantineProvider>
        <ReactFlowProvider initialNodes={nodes} initialEdges={[]}>
          <svg>
            <TypedEdge {...typedWorkflowProps} />
            <OrthTypedEdge {...orthWorkflowProps} />
            <OrthTypedEdge {...orthReferenceProps} />
          </svg>
        </ReactFlowProvider>
      </MantineProvider>,
    )

    expect(screen.getByTestId('base-edge-wf-typed').getAttribute('class')).toContain(
      'typed-edge-path--running',
    )
    expect(screen.getByTestId('base-edge-wf-orth').getAttribute('class')).toContain(
      'orth-typed-edge-path--running',
    )
    expect(screen.getByTestId('base-edge-ref-orth').getAttribute('class')).toContain(
      'orth-typed-edge-path--reference-running',
    )
  })
})
