import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Node, NodeChange } from '@xyflow/react'
import { stripNodePositionInternals, useRFStore } from './store'

function makeTaskNode(
  id: string,
  kind: 'text' | 'image' | 'video' | 'storyboard' = 'text',
  extra: Partial<Node> = {},
): Node {
  return {
    id,
    type: 'taskNode',
    position: { x: 0, y: 0 },
    data: { kind, label: id },
    ...extra,
  }
}

describe('stripNodePositionInternals', () => {
  it('returns the exact same object reference when no internal keys are present', () => {
    const clean = makeTaskNode('clean-1')
    expect(stripNodePositionInternals(clean)).toBe(clean)
  })

  it('strips positionAbsolute, dragging, and resizing without mutating the input', () => {
    const dirty: Node & { positionAbsolute?: { x: number; y: number } } = {
      ...makeTaskNode('dirty-1'),
      positionAbsolute: { x: 10, y: 20 },
      dragging: true,
      resizing: false,
    }
    const stripped = stripNodePositionInternals(dirty)
    expect(stripped).not.toBe(dirty)
    expect('positionAbsolute' in stripped).toBe(false)
    expect('dragging' in stripped).toBe(false)
    expect('resizing' in stripped).toBe(false)
    expect(stripped.id).toBe('dirty-1')
    expect(dirty.dragging).toBe(true)
  })
})

describe('onNodesChange dimensions fast path', () => {
  beforeEach(() => {
    const pastSnapshot = { nodes: [makeTaskNode('past-1')], edges: [] }
    const futureSnapshot = { nodes: [makeTaskNode('future-1')], edges: [] }
    useRFStore.setState({
      nodes: [
        makeTaskNode('a', 'text', { measured: { width: 200, height: 100 } }),
        makeTaskNode('b', 'image', {
          measured: { width: 320, height: 180 },
          data: { kind: 'image', label: 'b', nodeWidth: 320, nodeHeight: 180 },
        }),
        makeTaskNode('c', 'text'),
      ],
      edges: [],
      historyPast: [pastSnapshot],
      historyFuture: [futureSnapshot],
    })
  })

  it('updates only the measured node and preserves object identity of untouched nodes', () => {
    const before = useRFStore.getState().nodes
    const beforePast = useRFStore.getState().historyPast
    const beforeFuture = useRFStore.getState().historyFuture

    const changes: NodeChange[] = [
      { id: 'c', type: 'dimensions', dimensions: { width: 280, height: 140 } },
    ]
    useRFStore.getState().onNodesChange(changes)

    const state = useRFStore.getState()
    expect(state.nodes).not.toBe(before)
    expect(state.nodes[0]).toBe(before[0])
    expect(state.nodes[1]).toBe(before[1])
    expect(state.nodes[2]).not.toBe(before[2])
    expect(state.nodes[2]?.measured).toEqual({ width: 280, height: 140 })
    // Never pushes ResizeObserver measurements into undo history or clears redo stack.
    expect(state.historyPast).toBe(beforePast)
    expect(state.historyFuture).toBe(beforeFuture)
  })

  it('syncs rounded nodeWidth/nodeHeight for media nodes without cloning untouched nodes', () => {
    const before = useRFStore.getState().nodes
    const beforePast = useRFStore.getState().historyPast

    useRFStore.getState().onNodesChange([
      { id: 'b', type: 'dimensions', dimensions: { width: 410.4, height: 230.6 } },
    ])

    const state = useRFStore.getState()
    expect(state.nodes[0]).toBe(before[0])
    expect(state.nodes[2]).toBe(before[2])
    expect(state.nodes[1]?.measured).toEqual({ width: 410.4, height: 230.6 })
    expect((state.nodes[1]?.data as Record<string, unknown>).nodeWidth).toBe(410)
    expect((state.nodes[1]?.data as Record<string, unknown>).nodeHeight).toBe(231)
    expect(state.historyPast).toBe(beforePast)
  })

  it('applies setAttributes width/height when requested', () => {
    const before = useRFStore.getState().nodes
    useRFStore.getState().onNodesChange([
      {
        id: 'c',
        type: 'dimensions',
        dimensions: { width: 300, height: 160 },
        setAttributes: true,
      },
    ])

    const after = useRFStore.getState().nodes
    expect(after[0]).toBe(before[0])
    expect(after[1]).toBe(before[1])
    expect(after[2]?.width).toBe(300)
    expect(after[2]?.height).toBe(160)
    expect(after[2]?.measured).toEqual({ width: 300, height: 160 })
  })

  it('is a complete no-op when dimensions are unchanged (same array ref, zero subscriber calls)', () => {
    const before = useRFStore.getState().nodes
    const listener = vi.fn()
    const unsubscribe = useRFStore.subscribe(listener)

    useRFStore.getState().onNodesChange([
      { id: 'a', type: 'dimensions', dimensions: { width: 200, height: 100 } },
      { id: 'b', type: 'dimensions', dimensions: { width: 320, height: 180 } },
    ])
    unsubscribe()

    expect(useRFStore.getState().nodes).toBe(before)
    expect(listener).not.toHaveBeenCalled()
  })

  it('falls through to full pipeline and captures history for explicit user resizes (resizing flag)', () => {
    const before = useRFStore.getState().nodes
    useRFStore.getState().onNodesChange([
      {
        id: 'a',
        type: 'dimensions',
        dimensions: { width: 260, height: 150 },
        resizing: true,
      },
    ])

    const state = useRFStore.getState()
    expect(state.nodes[0]?.measured).toEqual({ width: 260, height: 150 })
    // Untouched clean nodes still preserve object identity via stripNodePositionInternals.
    expect(state.nodes[1]).toBe(before[1])
    expect(state.nodes[2]).toBe(before[2])
    expect(state.historyPast).toHaveLength(2)
    expect(state.historyFuture).toHaveLength(0)
  })
})
