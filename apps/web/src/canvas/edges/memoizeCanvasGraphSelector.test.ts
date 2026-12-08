import type { ReactFlowState } from '@xyflow/react'
import { describe, expect, it, vi } from 'vitest'
import { memoizeCanvasGraphSelector } from './memoizeCanvasGraphSelector'

describe('canvas graph projection', () => {
  it('reuses a projection across viewport frames and invalidates on geometry or topology changes', () => {
    const graph: Pick<ReactFlowState, 'nodes' | 'edges'> = {
      nodes: [{ id: 'a', position: { x: 0, y: 0 }, data: {} }],
      edges: [],
    }
    const project = vi.fn((input: typeof graph) => ({
      x: input.nodes[0].position.x,
      targets: input.edges.map((edge) => edge.target),
    }))
    const select = memoizeCanvasGraphSelector(project)
    const initial = select(graph)
    for (let frame = 0; frame < 120; frame += 1) {
      const state = { ...graph, transform: [frame, 0, 1] }
      expect(select(state)).toBe(initial)
    }
    expect(project).toHaveBeenCalledTimes(1)
    const moved = { ...graph, nodes: [{ ...graph.nodes[0], position: { x: 20, y: 0 } }] }
    expect(select(moved).x).toBe(20)
    expect(select({ ...moved, edges: [{ id: 'ab', source: 'a', target: 'b' }] }).targets).toEqual(['b'])
    expect(project).toHaveBeenCalledTimes(3)
  })

  it('does not share cached graph state between canvas providers', () => {
    const select = memoizeCanvasGraphSelector((graph) => graph.nodes.map((node) => node.id))
    const first = { nodes: [{ id: 'a', position: { x: 0, y: 0 }, data: {} }], edges: [] }
    const second = { nodes: [{ id: 'b', position: { x: 0, y: 0 }, data: {} }], edges: [] }
    expect(select(first)).toEqual(['a'])
    expect(select(second)).toEqual(['b'])
    expect(select(first)).toEqual(['a'])
  })
})
