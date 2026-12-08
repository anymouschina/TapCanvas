import { describe, expect, it, vi } from 'vitest'
import type { InternalNode, Node } from '@xyflow/react'
import { applyActiveNodeDragFrame } from './applyActiveNodeDragFrame'

function buildInternalNode(): InternalNode<Node> {
  return {
    id: 'image-1',
    position: { x: 10, y: 20 },
    data: {},
    measured: { width: 320, height: 180 },
    internals: {
      positionAbsolute: { x: 110, y: 220 },
      z: 0,
      userNode: {
        id: 'image-1',
        position: { x: 10, y: 20 },
        data: {},
      },
    },
  }
}

describe('applyActiveNodeDragFrame', () => {
  it('updates only the dragged node and its mounted element', () => {
    const node = buildInternalNode()
    const sibling = { ...buildInternalNode(), id: 'image-2' }
    const element = document.createElement('div')
    element.dataset.id = node.id
    const root = document.createElement('div')
    root.append(element)
    const lookup = new Map<string, InternalNode<Node>>([
      [node.id, node],
      [sibling.id, sibling],
    ])

    applyActiveNodeDragFrame({
      changes: [{ id: node.id, type: 'position', position: { x: 35, y: 50 }, dragging: true }],
      nodeLookup: lookup,
      canvasRoot: root,
      elementCache: new Map(),
    })

    expect(node.position).toEqual({ x: 35, y: 50 })
    expect(node.internals.positionAbsolute).toEqual({ x: 135, y: 250 })
    expect(element.style.transform).toBe('translate(135px, 250px)')
    expect(sibling.position).toEqual({ x: 10, y: 20 })
  })

  it('honors an absolute position supplied by React Flow', () => {
    const node = buildInternalNode()
    applyActiveNodeDragFrame({
      changes: [{
        id: node.id,
        type: 'position',
        position: { x: 40, y: 60 },
        positionAbsolute: { x: 440, y: 560 },
        dragging: true,
      }],
      nodeLookup: new Map([[node.id, node]]),
      canvasRoot: null,
      elementCache: new Map(),
    })
    expect(node.internals.positionAbsolute).toEqual({ x: 440, y: 560 })
  })

  it('moves the selection outline with node frames at the current pan and zoom', () => {
    const node = { ...buildInternalNode(), selected: true }
    const root = document.createElement('div')
    root.innerHTML = '<div class="react-flow__nodesselection"><div class="react-flow__nodesselection-rect"></div></div>'
    applyActiveNodeDragFrame({
      changes: [{ id: node.id, type: 'position', position: { x: 35, y: 50 }, dragging: true }],
      nodeLookup: new Map([[node.id, node]]),
      canvasRoot: root,
      elementCache: new Map(),
      selection: { nodeIds: [node.id], transform: [25, 40, 0.8] },
    })
    const layer = root.querySelector<HTMLElement>('.react-flow__nodesselection')
    const rectangle = root.querySelector<HTMLElement>('.react-flow__nodesselection-rect')
    expect(layer?.style.transform).toBe('translate(25px, 40px) scale(0.8) translate(135px, 250px)')
    expect(rectangle?.style.width).toBe('320px')
    expect(rectangle?.style.height).toBe('180px')
  })

  it('caches selection overlay queries and avoids width/height layout writes during rigid multi-node drag', () => {
    const nodeA = { ...buildInternalNode(), id: 'a', selected: true }
    const nodeB: InternalNode<Node> = {
      ...buildInternalNode(),
      id: 'b',
      selected: true,
      position: { x: 400, y: 20 },
      internals: {
        positionAbsolute: { x: 500, y: 220 },
        z: 0,
        userNode: { id: 'b', position: { x: 400, y: 20 }, data: {} },
      },
    }
    const root = document.createElement('div')
    document.body.append(root)
    root.innerHTML =
      '<div class="react-flow__nodesselection">'
      + '<div class="react-flow__nodesselection-rect" style="width: 710px; height: 180px;"></div>'
      + '</div>'
    const layer = root.querySelector<HTMLElement>('.react-flow__nodesselection')!
    const rectangle = root.querySelector<HTMLElement>('.react-flow__nodesselection-rect')!

    const rootQuerySpy = vi.spyOn(root, 'querySelector')
    const widthSetter = vi.spyOn(rectangle.style, 'width', 'set')
    const heightSetter = vi.spyOn(rectangle.style, 'height', 'set')
    const lookup = new Map<string, InternalNode<Node>>([
      [nodeA.id, nodeA],
      [nodeB.id, nodeB],
    ])
    const elementCache = new Map<string, HTMLElement>()

    applyActiveNodeDragFrame({
      changes: [
        { id: nodeA.id, type: 'position', position: { x: 30, y: 40 }, dragging: true },
        { id: nodeB.id, type: 'position', position: { x: 420, y: 40 }, dragging: true },
      ],
      nodeLookup: lookup,
      canvasRoot: root,
      elementCache,
      selection: { nodeIds: [nodeA.id, nodeB.id], transform: [10, 20, 1] },
    })

    const queriesAfterFrame1 = rootQuerySpy.mock.calls.filter(
      ([selector]) => selector === '.react-flow__nodesselection',
    ).length
    expect(queriesAfterFrame1).toBe(1)
    expect(layer.style.transform).toBe('translate(10px, 20px) scale(1) translate(130px, 240px)')

    applyActiveNodeDragFrame({
      changes: [
        { id: nodeA.id, type: 'position', position: { x: 60, y: 80 }, dragging: true },
        { id: nodeB.id, type: 'position', position: { x: 450, y: 80 }, dragging: true },
      ],
      nodeLookup: lookup,
      canvasRoot: root,
      elementCache,
      selection: { nodeIds: [nodeA.id, nodeB.id], transform: [10, 20, 1] },
    })

    const queriesAfterFrame2 = rootQuerySpy.mock.calls.filter(
      ([selector]) => selector === '.react-flow__nodesselection',
    ).length
    expect(queriesAfterFrame2).toBe(1)
    expect(layer.style.transform).toBe('translate(10px, 20px) scale(1) translate(160px, 280px)')
    expect(widthSetter).not.toHaveBeenCalled()
    expect(heightSetter).not.toHaveBeenCalled()

    root.remove()
  })
})
