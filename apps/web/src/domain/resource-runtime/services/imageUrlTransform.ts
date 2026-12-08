import { OBJECT_STORAGE_HOSTS, OBJECT_STORAGE_PUBLIC_BASES } from '../../../config/objectStorageAssets'

// Both configured provider origins are managed so URLs already persisted by the
// inactive provider remain readable after an explicit provider switch.

export const HOSTED_IMAGE_HOSTS: Set<string> = new Set(
  [...OBJECT_STORAGE_HOSTS, ...(import.meta.env.VITE_HOSTED_IMAGE_HOSTS ?? '')
    .split(',')
    .map((h: string) => h.trim().toLowerCase())
    .filter(Boolean)],
)

export type ImageDeliveryTransformOptions = {
  width?: number | null
  height?: number | null
  quality?: number
  fit?: 'cover' | 'contain' | 'fill' | 'scale-down' | 'crop'
}

const TOS_IMAGE_HOST = new URL(OBJECT_STORAGE_PUBLIC_BASES.tos).hostname.toLowerCase()
const TOS_TRANSFORMABLE_IMAGE_PATH = /\.(?:png|jpe?g|webp|bmp|tiff?)$/i
// Aliyun OSS endpoint hosts (`<bucket>.oss-<region|accelerate>.aliyuncs.com`).
// Without a bounded WebP variant, overview shells decode full multi-MB originals.
const OSS_IMAGE_HOST = /^[a-z0-9-]+\.oss(?:-[a-z0-9-]+)?\.aliyuncs\.com$/
// A signed OSS URL covers its query: appending x-oss-process would 403.
const OSS_SIGNATURE_PARAMS = ['Signature', 'x-oss-signature', 'x-oss-credential']
const MIN_TRANSFORM_WIDTH = 64
const MAX_TRANSFORM_WIDTH = 4096

function normalizeTransformWidth(width: number | null | undefined): number | null {
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) return null
  return Math.max(MIN_TRANSFORM_WIDTH, Math.min(MAX_TRANSFORM_WIDTH, Math.round(width)))
}

function unwrapHistoricalCloudflareUrl(parsed: URL): URL {
  const match = parsed.pathname.match(/^\/cdn-cgi\/image\/[^/]+(\/.*)$/)
  if (match?.[1]) parsed.pathname = match[1]
  return parsed
}

// Canvas shells request fixed-size, WebP TOS/OSS variants so browser decode memory
// follows the displayed LOD instead of the persisted original dimensions.
// Originals stay untouched for focused editors. TOS and Aliyun OSS share the
// same verified processing grammar; other providers (R2, third-party) remain
// unchanged because no equivalent transform contract exists there.
export function buildImageDeliveryUrl(url: string, opts?: ImageDeliveryTransformOptions): string {
  if (!url || !/^https?:\/\//i.test(url)) return url
  let parsed: URL
  try { parsed = new URL(url) } catch { return url }
  const normalized = unwrapHistoricalCloudflareUrl(parsed)
  const width = normalizeTransformWidth(opts?.width)
  if (width === null || !TOS_TRANSFORMABLE_IMAGE_PATH.test(normalized.pathname)) {
    return normalized.toString()
  }
  const host = normalized.hostname.toLowerCase()
  // Apply EXIF orientation before resizing/re-encoding: WebP variants must
  // have the same displayed direction and aspect ratio as browser originals.
  const process = `image/auto-orient,1/resize,w_${width},m_lfit/format,webp`
  if (host === TOS_IMAGE_HOST) {
    if (!normalized.searchParams.has('x-tos-process')) {
      normalized.searchParams.set('x-tos-process', process)
    }
  } else if (OSS_IMAGE_HOST.test(host)) {
    const signed = OSS_SIGNATURE_PARAMS.some((key) => normalized.searchParams.has(key))
    if (!signed && !normalized.searchParams.has('x-oss-process')) {
      normalized.searchParams.set('x-oss-process', process)
    }
  }
  return normalized.toString()
}
