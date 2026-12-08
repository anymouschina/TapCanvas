const activeUrlsByOwner = new Map<string, Set<string>>()
const ownerByUrl = new Map<string, string>()

export function acquireTrackedObjectUrl(ownerKey: string, blob: Blob): string {
  const url = URL.createObjectURL(blob)
  let urls = activeUrlsByOwner.get(ownerKey)
  if (!urls) {
    urls = new Set<string>()
    activeUrlsByOwner.set(ownerKey, urls)
  }
  urls.add(url)
  ownerByUrl.set(url, ownerKey)
  return url
}

export function releaseTrackedObjectUrl(url: string | null | undefined): void {
  if (!url) return
  const ownerKey = ownerByUrl.get(url)
  if (ownerKey) {
    ownerByUrl.delete(url)
    const urls = activeUrlsByOwner.get(ownerKey)
    if (urls) {
      urls.delete(url)
      if (urls.size === 0) activeUrlsByOwner.delete(ownerKey)
    }
  }
  if (url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url)
    } catch {
      // Ignore already-revoked or test-environment stubs without URL.revokeObjectURL
    }
  }
}

export function releaseTrackedObjectUrlsForOwner(ownerKey: string): void {
  const urls = activeUrlsByOwner.get(ownerKey)
  if (!urls) return
  activeUrlsByOwner.delete(ownerKey)
  for (const url of urls) {
    ownerByUrl.delete(url)
    if (url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url)
      } catch {
        // Ignore already-revoked or unsupported stubs
      }
    }
  }
}
