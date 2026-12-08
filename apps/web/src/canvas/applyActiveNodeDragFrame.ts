import { getNodesBounds, type InternalNode, type Node, type NodeChange } from '@xyflow/react'

type SelectionOverlayCacheEntry = {
  layer: HTMLElement
  rectangle: HTMLElement | null
  widthPx: string
  heightPx: string
}

const selectionOverlayCacheByRoot = new WeakMap<HTMLElement, SelectionOverlayCacheEntry>()

function resolveSelectionOverlay(canvasRoot: HTMLElement): SelectionOverlayCacheEntry | null {
  const cached = selectionOverlayCacheByRoot.get(canvasRoot)
  if (cached && cached.layer.isConnected && (!cached.rectangle || cached.rectangle.isConnected)) {
    return cached
  }
  const layer = canvasRoot.querySelector<HTMLElement>('.react-flow__nodesselection')
  if (!layer) {
    selectionOverlayCacheByRoot.delete(canvasRoot)
    return null
  }
  const rectangle = layer.querySelector<HTMLElement>('.react-flow__nodesselection-rect')
  const entry: SelectionOverlayCacheEntry = {
    layer,
    rectangle,
    widthPx: rectangle?.style.width ?? '',
    heightPx: rectangle?.style.height ?? '',
  }
  selectionOverlayCacheByRoot.set(canvasRoot, entry)
  return entry
}

export function applyActiveNodeDragFrame<TNode extends Node>(input: {
  changes: readonly NodeChange<TNode>[]
  nodeLookup: Map<string, InternalNode<TNode>>
  canvasRoot: HTMLElement | null
  elementCache: Map<string, HTMLElement>
  selection?: {
    nodeIds: readonly string[]
    transform: readonly [number, number, number]
  }
}): void {
  const { changes, nodeLookup, canvasRoot, elementCache } = input
  for (const change of changes) {
    if (change.type !== 'position' || !change.position) continue
    const internalNode = nodeLookup.get(change.id)
    if (!internalNode) continue

    const dx = change.position.x - internalNode.position.x
    const dy = change.position.y - internalNode.position.y
    const nextAbsX = change.positionAbsolute?.x ?? (internalNode.internals.positionAbsolute.x + dx)
    const nextAbsY = change.positionAbsolute?.y ?? (internalNode.internals.positionAbsolute.y + dy)

    internalNode.position = { x: change.position.x, y: change.position.y }
    internalNode.internals.positionAbsolute = { x: nextAbsX, y: nextAbsY }
    internalNode.internals.userNode = {
      ...internalNode.internals.userNode,
      position: { x: change.position.x, y: change.position.y },
    }

    let element = elementCache.get(change.id)
    if (!element || !element.isConnected) {
      element = canvasRoot?.querySelector<HTMLElement>(`[data-id="${CSS.escape(change.id)}"]`) ?? undefined
      if (element) elementCache.set(change.id, element)
    }
    if (element) {
      element.style.transform = `translate(${nextAbsX}px, ${nextAbsY}px)`
    }
  }

  // The selection rectangle is a sibling of the node layer. It needs the same
  // visual update while per-frame React Flow store notifications are deferred.
  if (!canvasRoot || !input.selection?.nodeIds.length) return
  const overlay = resolveSelectionOverlay(canvasRoot)
  if (!overlay) return
  const bounds = getNodesBounds([...input.selection.nodeIds], { nodeLookup })
  const [x, y, zoom] = input.selection.transform
  overlay.layer.style.transform = `translate(${x}px, ${y}px) scale(${zoom}) translate(${bounds.x}px, ${bounds.y}px)`
  if (overlay.rectangle) {
    const nextWidthPx = `${bounds.width}px`
    const nextHeightPx = `${bounds.height}px`
    if (overlay.widthPx !== nextWidthPx) {
      overlay.widthPx = nextWidthPx
      overlay.rectangle.style.width = nextWidthPx
    }
    if (overlay.heightPx !== nextHeightPx) {
      overlay.heightPx = nextHeightPx
      overlay.rectangle.style.height = nextHeightPx
    }
  }
}
