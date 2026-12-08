export type PaintedImage = { renderUrl: string; rank: number }

const MAX_PAINTED_SOURCES = 4000
const painted = new Map<string, PaintedImage>()

export function recordPaintedImage(sourceKey: string, renderUrl: string, rank: number): void {
  if (!sourceKey || !renderUrl) return
  const current = painted.get(sourceKey)
  if (current && current.rank > rank) return
  painted.delete(sourceKey)
  painted.set(sourceKey, { renderUrl, rank })
  if (painted.size <= MAX_PAINTED_SOURCES) return
  const oldest = painted.keys().next().value
  if (oldest !== undefined) painted.delete(oldest)
}

export function readPaintedImage(sourceKey: string): PaintedImage | null {
  if (!sourceKey) return null
  return painted.get(sourceKey) ?? null
}

export function forgetPaintedImage(sourceKey: string, renderUrl?: string): void {
  const current = painted.get(sourceKey)
  if (!current) return
  if (renderUrl && current.renderUrl !== renderUrl) return
  painted.delete(sourceKey)
}

export function resetPaintedImagesForTest(): void {
  painted.clear()
}
