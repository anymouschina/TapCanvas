import React from 'react'
import type {
  ResourceKind,
  ResourceOwnerSurface,
  ResourcePriority,
  ResourceRequestedSize,
  ResourceVariantKey,
} from '../model/resourceTypes'
import { useImageResource } from '../hooks/useImageResource'
import {
  isCanvasViewportMoving,
  subscribeCanvasMediaMotion,
  useViewportVisibility,
} from '../hooks/useViewportVisibility'
import {
  resourceManager,
  shouldPauseImageWork,
  type ImagePaintTarget,
} from '../services/resourceManager'
import { enqueueImageDecode, type DecodeTaskHandle } from '../services/imageDecodeQueue'
import { forgetPaintedImage, readPaintedImage, recordPaintedImage } from '../services/paintedImageRegistry'
import { acquireImagePermit, type ImagePermitHandle } from '../scheduler/mediaPriorityScheduler'
import { useResourceRuntimeStore } from '../store/resourceRuntimeStore'
import { useTapCanvasUri } from './useTapCanvasUri'

type Layer = { key: number; url: string; sourceKey: string; rank: number; painted: boolean }

const TRANSPARENT_PIXEL_DATA_URL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='

const SHARED_IMG_STYLE: React.CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'inherit',
  position: 'absolute',
  inset: 0,
}

function resolveViewportMargin(priority: ResourcePriority): string {
  if (priority === 'critical') return '640px'
  if (priority === 'visible') return '360px'
  if (priority === 'prefetch') return '240px'
  return '120px'
}

function isImageLoadPaused(priority: ResourcePriority): boolean {
  const state = useResourceRuntimeStore.getState?.()
  return shouldPauseImageWork(priority, {
    viewportMoving: Boolean(state?.viewportMoving) || isCanvasViewportMoving(),
    nodeDragging: Boolean(state?.nodeDragging),
    backgroundPaused: Boolean(state?.backgroundPaused),
  })
}

function resolveInitialLayer(
  url: string,
  kind: ResourceKind,
  variantKey: ResourceVariantKey | undefined,
  requestedSize: Partial<ResourceRequestedSize> | undefined,
  target: ImagePaintTarget | null,
): Layer | null {
  if (!target || !url) return null
  const id = resourceManager.buildResourceId({ url, kind, variantKey, requestedSize })
  const cachedUrl = id ? (useResourceRuntimeStore.getState().imageEntries[id]?.decoded?.renderUrl ?? '') : ''
  if (cachedUrl) return { key: 0, url: cachedUrl, sourceKey: target.sourceKey, rank: target.rank, painted: false }
  const painted = readPaintedImage(target.sourceKey)
  return painted ? { key: 0, url: painted.renderUrl, sourceKey: target.sourceKey, rank: painted.rank, painted: true } : null
}

function appendLayerIfNeeded(prev: Layer[], next: Layer): Layer[] {
  const tail = prev[prev.length - 1]
  if (tail?.url === next.url) return prev
  if (tail?.painted && tail.sourceKey === next.sourceKey && tail.rank >= next.rank) return prev
  return [...prev, next].slice(-2)
}

export type ManagedImageProps = {
  className: string
  src: string
  alt: string
  kind?: ResourceKind
  variantKey?: ResourceVariantKey
  priority?: ResourcePriority
  ownerNodeId?: string | null
  ownerSurface?: ResourceOwnerSurface
  ownerRequestKey?: string
  requestedSize?: Partial<ResourceRequestedSize>
  loading?: 'eager' | 'lazy'
  decoding?: 'sync' | 'async' | 'auto'
  fetchPriority?: 'high' | 'low' | 'auto'
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>['referrerPolicy']
  crossOrigin?: React.ImgHTMLAttributes<HTMLImageElement>['crossOrigin']
  draggable?: boolean
  style?: React.CSSProperties
  onLoad?: React.ReactEventHandler<HTMLImageElement>
  onError?: React.ReactEventHandler<HTMLImageElement>
  onDragStart?: React.DragEventHandler<HTMLImageElement>
  onMouseDown?: React.MouseEventHandler<HTMLImageElement>
  onPointerDown?: React.PointerEventHandler<HTMLImageElement>
  onClick?: React.MouseEventHandler<HTMLDivElement>
}

export function ManagedImage(props: ManagedImageProps) {
  const {
    className,
    src,
    alt,
    kind = 'image',
    variantKey,
    priority = 'visible',
    ownerNodeId = null,
    ownerSurface,
    ownerRequestKey,
    requestedSize,
    loading = 'lazy',
    decoding = 'async',
    fetchPriority = 'low',
    referrerPolicy = 'no-referrer',
    // No default crossOrigin: historical transformed URLs may not return CORS
    // headers. Callers that genuinely need CORS (for example canvas drawImage
    // during export) must pass it explicitly.
    crossOrigin,
    draggable = false,
    style,
    onLoad,
    onError,
    onDragStart,
    onMouseDown,
    onPointerDown,
    onClick,
  } = props

  const resolvedSrc = useTapCanvasUri(src) ?? src
  const stableRequestedSize = React.useMemo<Partial<ResourceRequestedSize> | undefined>(() => {
    if (!requestedSize) return undefined
    return {
      width: requestedSize.width,
      height: requestedSize.height,
      dpr: requestedSize.dpr,
      fit: requestedSize.fit,
    }
  }, [requestedSize?.dpr, requestedSize?.fit, requestedSize?.height, requestedSize?.width])

  const resolvedLoading: 'eager' | 'lazy' = priority === 'critical' ? 'eager' : loading
  const resolvedFetchPriority: 'high' | 'low' | 'auto' = priority === 'critical' ? 'high' : fetchPriority

  const visibilityGate = useViewportVisibility<HTMLDivElement>({
    enabled: Boolean(resolvedSrc),
    rootMargin: resolveViewportMargin(priority),
    freezeOnceVisible: true,
  })
  const bindFetchPriority = React.useCallback((node: HTMLImageElement | null) => {
    node?.setAttribute('fetchpriority', resolvedFetchPriority)
  }, [resolvedFetchPriority])

  const resourceEnabled = Boolean(resolvedSrc) && (priority === 'critical' || visibilityGate.isVisible)
  const resource = useImageResource({
    url: resolvedSrc,
    kind,
    variantKey,
    priority,
    enabled: resourceEnabled,
    ownerNodeId,
    ownerSurface,
    ownerRequestKey,
    requestedSize: stableRequestedSize,
  })

  const paintTarget = React.useMemo(
    () => resourceManager.describePaintTarget({
      url: resolvedSrc,
      kind,
      variantKey,
      requestedSize: stableRequestedSize,
    }),
    [kind, resolvedSrc, stableRequestedSize, variantKey],
  )

  const layerKeyRef = React.useRef(1)
  const [layers, setLayers] = React.useState<Layer[]>(() => {
    const initial = resolveInitialLayer(resolvedSrc, kind, variantKey, stableRequestedSize, paintTarget)
    return initial ? [initial] : []
  })
  const layersRef = React.useRef(layers)
  layersRef.current = layers
  const [decodedKeys, setDecodedKeys] = React.useState<Set<number>>(() => new Set())
  const pendingDecodeHandlesRef = React.useRef<Map<number, DecodeTaskHandle>>(new Map())
  const activePermitsByUrlRef = React.useRef<Map<string, ImagePermitHandle>>(new Map())
  const loadedUrlsRef = React.useRef<Set<string>>(new Set())

  const mainRenderUrl = resource.renderUrl || ''

  const releasePermitForUrl = React.useCallback((url: string) => {
    const permit = activePermitsByUrlRef.current.get(url)
    if (!permit) return
    activePermitsByUrlRef.current.delete(url)
    permit.release()
  }, [])

  const appendLayer = React.useCallback((url: string, target: ImagePaintTarget) => {
    const nextLayer: Layer = {
      key: layerKeyRef.current++,
      url,
      sourceKey: target.sourceKey,
      rank: target.rank,
      painted: false,
    }
    setLayers((prev) => appendLayerIfNeeded(prev, nextLayer))
  }, [])

  React.useEffect(() => {
    if (resource.state === 'failed') return
    const nextUrl = mainRenderUrl || (resourceEnabled ? (paintTarget?.deliveryUrl ?? '') : '')
    if (!nextUrl || !paintTarget) return

    const painted = readPaintedImage(paintTarget.sourceKey)
    if (
      loadedUrlsRef.current.has(nextUrl)
      || painted?.renderUrl === nextUrl
      || (painted && painted.rank >= paintTarget.rank)
    ) {
      appendLayer(nextUrl, paintTarget)
      return
    }

    let disposed = false
    let permitRequested = false
    let cancelPermit: (() => void) | null = null
    let unsubscribeMotion: (() => void) | null = null
    let unsubscribeStore: (() => void) | null = null

    const stopMotionWatch = () => {
      unsubscribeMotion?.()
      unsubscribeMotion = null
      unsubscribeStore?.()
      unsubscribeStore = null
    }

    const requestPermitAndMount = () => {
      if (disposed || permitRequested || isImageLoadPaused(priority)) return
      permitRequested = true
      stopMotionWatch()
      cancelPermit = acquireImagePermit(priority, (permitHandle) => {
        if (disposed) {
          permitHandle.release()
          return
        }
        activePermitsByUrlRef.current.get(nextUrl)?.release()
        activePermitsByUrlRef.current.set(nextUrl, permitHandle)
        appendLayer(nextUrl, paintTarget)
      })
    }

    if (!isImageLoadPaused(priority)) {
      requestPermitAndMount()
    } else {
      unsubscribeMotion = subscribeCanvasMediaMotion(requestPermitAndMount)
      if (typeof useResourceRuntimeStore.subscribe === 'function') {
        unsubscribeStore = useResourceRuntimeStore.subscribe(requestPermitAndMount)
      }
      requestPermitAndMount()
    }

    return () => {
      disposed = true
      stopMotionWatch()
      cancelPermit?.()
      activePermitsByUrlRef.current.delete(nextUrl)
    }
  }, [appendLayer, mainRenderUrl, paintTarget, priority, resource.state, resourceEnabled])

  React.useEffect(() => {
    const handles = pendingDecodeHandlesRef.current
    const permits = activePermitsByUrlRef.current
    return () => {
      handles.forEach((handle) => handle.cancel())
      handles.clear()
      permits.forEach((permit) => permit.release())
      permits.clear()
    }
  }, [])

  const markLayerDecoded = React.useCallback(
    (layer: Layer, target: HTMLImageElement | null) => {
      const { key } = layer
      setDecodedKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)))
      setLayers((prev) => {
        const idx = prev.findIndex((l) => l.key === key)
        if (idx < 0) return prev
        return prev.slice(idx).map((l) => (l.key === key ? { ...l, painted: true } : l))
      })
      recordPaintedImage(layer.sourceKey, layer.url, layer.rank)
      if (target && resource.id && target.naturalWidth && target.naturalHeight) {
        resourceManager.recordDecodedSize(resource.id, target.naturalWidth, target.naturalHeight)
      }
    },
    [resource.id],
  )

  const handleLayerLoaded = React.useCallback(
    (layer: Layer, ev: React.SyntheticEvent<HTMLImageElement>) => {
      loadedUrlsRef.current.add(layer.url)
      releasePermitForUrl(layer.url)
      const target = ev.currentTarget
      const handles = pendingDecodeHandlesRef.current
      handles.get(layer.key)?.cancel()
      if (typeof target.decode === 'function') {
        handles.set(layer.key, enqueueImageDecode(target, priority, () => {
          handles.delete(layer.key)
          markLayerDecoded(layer, target)
        }))
      } else {
        markLayerDecoded(layer, target)
      }
      onLoad?.(ev)
    },
    [markLayerDecoded, onLoad, priority, releasePermitForUrl],
  )

  const handleLayerError = React.useCallback(
    (layer: Layer, ev: React.SyntheticEvent<HTMLImageElement>) => {
      loadedUrlsRef.current.delete(layer.url)
      releasePermitForUrl(layer.url)
      const { key, url: failedRenderUrl } = layer
      const handles = pendingDecodeHandlesRef.current
      handles.get(key)?.cancel()
      handles.delete(key)
      forgetPaintedImage(layer.sourceKey, failedRenderUrl)
      if (failedRenderUrl === paintTarget?.deliveryUrl || failedRenderUrl === mainRenderUrl) {
        resourceManager.reportImageElementFailure(resource.id, failedRenderUrl)
      }
      const currentLayers = layersRef.current
      const wasOnlyLayer = currentLayers.length === 1 && currentLayers[0]?.key === key
      setLayers((prev) => prev.filter((l) => l.key !== key))
      if (wasOnlyLayer) onError?.(ev)
    },
    [mainRenderUrl, onError, paintTarget, releasePermitForUrl, resource.id],
  )

  React.useEffect(() => {
    const live = new Set(layers.map((l) => l.key))
    pendingDecodeHandlesRef.current.forEach((handle, key) => {
      if (!live.has(key)) {
        handle.cancel()
        pendingDecodeHandlesRef.current.delete(key)
      }
    })
    setDecodedKeys((prev) => {
      if (prev.size === 0) return prev
      const next = new Set<number>()
      let stale = false
      for (const k of prev) {
        if (live.has(k)) next.add(k)
        else stale = true
      }
      return stale ? next : prev
    })
  }, [layers])

  const isLoading = Boolean(src) && layers.length === 0 && resource.state !== 'failed'
  const wrapperClassName = ['tc-managed-image-wrap', isLoading ? 'tc-managed-image-wrap--loading' : '', className]
    .filter(Boolean)
    .join(' ')
  const topLayerIdx = layers.length - 1

  return (
    // isolation:isolate scopes progressive layer z-indexes inside the wrapper so
    // sibling elements (such as a video shell's <video> overlay) never get occluded.
    <div ref={visibilityGate.ref} className={wrapperClassName} style={{ isolation: 'isolate', ...style }} onClick={onClick}>
      {layers.length === 0 && (
        <img
          ref={bindFetchPriority}
          className="tc-managed-image"
          crossOrigin={crossOrigin}
          src={TRANSPARENT_PIXEL_DATA_URL}
          alt={alt}
          draggable={draggable}
          loading={resolvedLoading}
          decoding={decoding}
          referrerPolicy={referrerPolicy}
          data-src={src || undefined}
          style={{ ...SHARED_IMG_STYLE, opacity: 0 }}
        />
      )}
      {layers.map((layer, idx) => {
        const isTop = idx === topLayerIdx
        const revealed = idx === 0 || decodedKeys.has(layer.key)
        return (
          <img
            key={layer.key}
            ref={isTop ? bindFetchPriority : undefined}
            className="tc-managed-image"
            crossOrigin={crossOrigin}
            src={layer.url}
            alt={isTop ? alt : ''}
            aria-hidden={isTop ? undefined : true}
            draggable={isTop ? draggable : false}
            loading={resolvedLoading}
            decoding={decoding}
            referrerPolicy={referrerPolicy}
            data-src={isTop ? (src || undefined) : undefined}
            style={{
              ...SHARED_IMG_STYLE,
              zIndex: idx + 1,
              opacity: revealed ? 1 : 0,
              pointerEvents: isTop ? 'auto' : 'none',
            }}
            onLoad={(ev) => handleLayerLoaded(layer, ev)}
            onError={(ev) => handleLayerError(layer, ev)}
            onDragStart={isTop ? onDragStart : undefined}
            onMouseDown={isTop ? onMouseDown : undefined}
            onPointerDown={isTop ? onPointerDown : undefined}
          />
        )
      })}
    </div>
  )
}
