export type CanvasViewportSample = Readonly<{
  x: number
  y: number
  zoom: number
}>

/**
 * Returns true only when a viewport gesture has actually moved (>0.5px translation
 * or >0.1% zoom delta). Prevents zero-displacement pointer/touch taps (where d3-zoom
 * still emits moveStart/moveEnd) from activating the viewport-moving pointer shield.
 */
export function viewportMoved(from: CanvasViewportSample, to: CanvasViewportSample): boolean {
  return (
    Math.abs(to.x - from.x) > 0.5
    || Math.abs(to.y - from.y) > 0.5
    || Math.abs(to.zoom - from.zoom) > from.zoom * 0.001
  )
}
