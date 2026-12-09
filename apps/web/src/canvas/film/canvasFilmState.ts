import type { Node } from '@xyflow/react'
import { resolveTextNodePlainText, type TextNodeDisplaySource } from '../nodes/taskNode/textNodeContent'
import {
  buildVideoRunChipLabel,
  isVideoRunDisplayStalled,
  type VideoRunStatus,
} from '../../runner/videoRunStore'

export type PipelineExecutionCard = Readonly<{
  nodeId: string
  executionId: string
  executionFamilyId: string | null
  status: string
  completedUnits: number
  totalUnits: number
  waitingLabel: string
  errorDetail: string
  createdAt: string
}>

const ACTIVE_STATUSES: ReadonlySet<string> = new Set(['queued', 'running', 'waiting_external', 'partial'])

export function isActiveExecutionStatus(status: string): boolean {
  return ACTIVE_STATUSES.has(status)
}

function isHiddenOrDetached(node: Node): boolean {
  if (node.hidden) return true
  const data = node.data as Record<string, unknown> | undefined
  return Boolean(data?.detached || data?.canvasDetached)
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

export function readPipelineExecutionCard(nodes: readonly Node[]): PipelineExecutionCard | null {
  const node = nodes.find(
    (candidate) => !isHiddenOrDetached(candidate) && candidate.data?.managedProjection === 'workflow_execution',
  )
  const data = node?.data as Record<string, unknown> | undefined
  const executionId = readString(data?.workflowExecutionId)
  if (!node || !data || !executionId) return null
  return {
    nodeId: node.id,
    executionId,
    executionFamilyId: readString(data.workflowExecutionFamilyId) || null,
    status: readString(data.workflowStatus),
    completedUnits: readCount(data.workflowCompletedUnits),
    totalUnits: readCount(data.workflowTotalUnits),
    waitingLabel: readString(data.workflowWaitingReasonLabel),
    errorDetail: readString(data.workflowErrorDetail),
    createdAt: readString(data.workflowExecutionCreatedAt),
  }
}

export type CanvasFilmTextCandidate = Readonly<{
  id: string
  label: string
  preview: string
  charCount: number
  selected: boolean
  isChapterSeed: boolean
}>

export type CanvasFilmLiveStatus =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{
      kind: 'running'
      label: string
      detail: string
      nodeId: string | null
      stalled: boolean
      completedUnits: number
      totalUnits: number
    }>
  | Readonly<{
      kind: 'failed'
      label: string
      detail: string
      nodeId: string | null
    }>
  | Readonly<{
      kind: 'succeeded'
      label: string
      detail: string
      nodeId: string | null
    }>

export type CanvasFilmScopeInput = Readonly<{
  projectId: string | null
  chapter: Readonly<{
    projectId: string
    chapterId: string
    chapterTitle?: string | null
  }> | null
  provenanceKey: string | null
  nodes: readonly Node[]
  activeVideoRuns: readonly VideoRunStatus[]
  nowMs?: number
}>

export type CanvasFilmContext = Readonly<{
  mode: 'chapter' | 'canvas'
  projectId: string | null
  chapterId: string | null
  chapterTitle: string
  chapterSeedNodeId: string | null
  chapterSeedReady: boolean
  textNodes: readonly CanvasFilmTextCandidate[]
  defaultTextNodeId: string | null
  hasCanvasNodes: boolean
  liveStatus: CanvasFilmLiveStatus
  pipelineCard: PipelineExecutionCard | null
}>

function readNodePlainText(node: Node): string {
  const data = (node.data ?? {}) as Record<string, unknown>
  const results = Array.isArray(data.textResults) ? data.textResults : []
  const last: unknown = results[results.length - 1]
  const latestTextResult =
    last && typeof last === 'object' && 'text' in last && typeof last.text === 'string'
      ? last.text
      : ''
  const resolved = resolveTextNodePlainText({
    data: data as TextNodeDisplaySource,
    latestTextResult,
  }).trim()
  if (resolved) return resolved
  if (typeof data.textHtml === 'string') {
    return data.textHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  }
  return ''
}

function readNodeLabel(node: Node, isChapterSeed: boolean): string {
  const raw = typeof node.data?.label === 'string' ? node.data.label.trim() : ''
  if (raw) return raw
  return isChapterSeed ? '本章正文' : '文本剧本'
}

function resolveLiveStatus(
  pipelineCard: PipelineExecutionCard | null,
  activeVideoRuns: readonly VideoRunStatus[],
  chapterId: string | null,
  nowMs: number,
): CanvasFilmLiveStatus {
  if (pipelineCard) {
    if (isActiveExecutionStatus(pipelineCard.status)) {
      const hasUnits = pipelineCard.totalUnits > 0
      const label = hasUnits
        ? `成片中 ${pipelineCard.completedUnits}/${pipelineCard.totalUnits}`
        : '成片中'
      return {
        kind: 'running',
        label,
        detail: pipelineCard.waitingLabel || '正在后台按阶段推进成片工作流',
        nodeId: pipelineCard.nodeId,
        stalled: false,
        completedUnits: pipelineCard.completedUnits,
        totalUnits: pipelineCard.totalUnits,
      }
    }
    if (pipelineCard.status === 'failed' || pipelineCard.status === 'error') {
      return {
        kind: 'failed',
        label: '成片中断',
        detail: pipelineCard.errorDetail || '上次成片未完成，可定位节点排查或重新发起',
        nodeId: pipelineCard.nodeId,
      }
    }
    if (pipelineCard.status === 'success' || pipelineCard.status === 'succeeded') {
      return {
        kind: 'succeeded',
        label: '成片已完成',
        detail: '当前章节已完成成片，可定位查看或再次生成新版本',
        nodeId: pipelineCard.nodeId,
      }
    }
  }

  if (activeVideoRuns.length > 0) {
    const stalled = activeVideoRuns.some((run) => isVideoRunDisplayStalled(run, nowMs))
    const chipLabel = buildVideoRunChipLabel([...activeVideoRuns], chapterId, nowMs)
    return {
      kind: 'running',
      label: stalled ? '成片待排查' : '成片中',
      detail: chipLabel,
      nodeId: null,
      stalled,
      completedUnits: 0,
      totalUnits: 0,
    }
  }

  return { kind: 'idle' }
}

/**
 * 推导当前画布的一键成片上下文：统一章节画布、普通画布文本节点与真实后台执行态。
 */
export function resolveCanvasFilmContext(input: CanvasFilmScopeInput): CanvasFilmContext {
  const activeNodes = input.nodes.filter((node) => !isHiddenOrDetached(node))
  const chapter = input.chapter
  const mode: 'chapter' | 'canvas' = chapter ? 'chapter' : 'canvas'
  const chapterSeedIdExpected = chapter ? `chapter-seed-${chapter.chapterId}` : null
  const provenanceMatchesChapter = Boolean(chapter && input.provenanceKey === `chapter:${chapter.chapterId}`)

  const textNodes: CanvasFilmTextCandidate[] = []
  let chapterSeedNodeId: string | null = null

  for (const node of activeNodes) {
    if (node.data?.kind !== 'text') continue
    const isChapterSeed = Boolean(
      provenanceMatchesChapter
        && chapterSeedIdExpected
        && node.id === chapterSeedIdExpected
        && node.data?.preset === 'chapter-info',
    )
    if (isChapterSeed) chapterSeedNodeId = node.id
    const plain = readNodePlainText(node)
    textNodes.push({
      id: node.id,
      label: readNodeLabel(node, isChapterSeed),
      preview: plain.replace(/\s+/g, ' ').slice(0, 120),
      charCount: plain.length,
      selected: Boolean(node.selected),
      isChapterSeed,
    })
  }

  // 排序：当前选中的文本节点优先，其次章节种子，其次非空文本节点
  const orderedTextNodes = [...textNodes].sort((a, b) => {
    if (a.selected !== b.selected) return a.selected ? -1 : 1
    if (a.isChapterSeed !== b.isChapterSeed) return a.isChapterSeed ? -1 : 1
    const aHasContent = a.charCount > 0 ? 1 : 0
    const bHasContent = b.charCount > 0 ? 1 : 0
    if (aHasContent !== bHasContent) return bHasContent - aHasContent
    return 0
  })

  const defaultTextNodeId = orderedTextNodes[0]?.id ?? null
  const pipelineCard = readPipelineExecutionCard(activeNodes)
  const liveStatus = resolveLiveStatus(
    pipelineCard,
    input.activeVideoRuns,
    chapter?.chapterId ?? null,
    input.nowMs ?? Date.now(),
  )

  return {
    mode,
    projectId: chapter?.projectId ?? input.projectId ?? null,
    chapterId: chapter?.chapterId ?? null,
    chapterTitle: chapter?.chapterTitle?.trim() || (chapter ? '当前章节' : ''),
    chapterSeedNodeId,
    chapterSeedReady: Boolean(chapter && chapterSeedNodeId),
    textNodes: orderedTextNodes,
    defaultTextNodeId,
    hasCanvasNodes: activeNodes.length > 0,
    liveStatus,
    pipelineCard,
  }
}

export type CanvasFilmHubTab = 'chapter' | 'script' | 'idea' | 'novel'

/**
 * 为一键成片面板自动挑选最符合当前画布上下文的默认模式，减少用户切换成本。
 */
export function resolveDefaultFilmHubTab(ctx: CanvasFilmContext): CanvasFilmHubTab {
  if (ctx.mode === 'chapter') return 'chapter'
  if (ctx.textNodes.some((item) => item.charCount > 0)) return 'script'
  return 'idea'
}
