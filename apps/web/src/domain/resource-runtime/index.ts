export { useImageResource } from './hooks/useImageResource'
export { ManagedImage, type ManagedImageProps } from './components/ManagedImage'
export { resourceManager, shouldPauseImageWork, type ImagePaintTarget } from './services/resourceManager'
export { useResourceRuntimeStore } from './store/resourceRuntimeStore'
export { buildImageDeliveryUrl } from './services/imageUrlTransform'
export {
  acquireTrackedObjectUrl,
  releaseTrackedObjectUrl,
  releaseTrackedObjectUrlsForOwner,
} from './services/objectUrlRegistry'
export {
  abortVideoElement,
  acquireImagePermit,
  acquireVideoLease,
  getMediaSchedulerStats,
  isVideoTierPreempted,
  requestImagePermit,
  resetMediaSchedulerForTest,
  subscribeVideoPreemption,
  type ImagePermitHandle,
  type MediaSchedulerStats,
  type MediaVideoLeaseCallbacks,
  type MediaVideoLeaseHandle,
  type MediaVideoTier,
} from './scheduler/mediaPriorityScheduler'
export {
  ensureNodePreviewReady,
  invalidateResource,
  pauseBackgroundLoading,
  prefetchViewportResources,
  releaseNodeResources,
  resumeBackgroundLoading,
  trimToBudget,
} from './services/resourceUseCases'
export type {
  AcquireImageResourceInput,
  ImageResourceSnapshot,
  ImageResourceEntry,
  ImageResourceId,
  ImageTransportKind,
  ResourceKind,
  ResourceLifecycleState,
  ResourceOwnerSurface,
  ResourcePriority,
  ResourceVariantKey,
} from './model/resourceTypes'
export { useViewportVisibility } from './hooks/useViewportVisibility'
