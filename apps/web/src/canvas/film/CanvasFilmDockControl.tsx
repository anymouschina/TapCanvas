import React from 'react'
import { Tooltip } from '@mantine/core'
import { IconLoader2, IconMovie } from '@tabler/icons-react'
import { selectActiveRuns, useVideoRunStore } from '../../runner/videoRunStore'
import { useUIStore } from '../../ui/uiStore'
import { useChatCommandStore } from '../../ui/chat/chatCommandStore'
import { useRFStore } from '../store'
import { useWorkbenchViewStore } from '../workbench/workbenchViewStore'
import type { ChapterFilmSpec } from '../nodes/taskNode/ChapterFilmSpecModal'
import { isActiveExecutionStatus, readPipelineExecutionCard, resolveCanvasFilmContext } from './canvasFilmState'
import { useFilmLaunch } from './useFilmLaunch'
import './CanvasOneClickFilm.css'

const CanvasFilmHubPanel = React.lazy(async () => {
  const module = await import('./CanvasFilmHubPanel')
  return { default: module.CanvasFilmHubPanel }
})

const ChapterFilmSpecModal = React.lazy(async () => {
  const module = await import('../nodes/taskNode/ChapterFilmSpecModal')
  return { default: module.ChapterFilmSpecModal }
})

type DockSnapshot = Readonly<{
  seedNodeId: string | null
  cardStatus: string
  cardCompleted: number
  cardTotal: number
}>

/**
 * 极轻量签名 selector：拖动节点只改 position，绝不触发底栏重渲染。
 */
function selectDockSnapshotSignature(
  nodes: ReturnType<typeof useRFStore.getState>['nodes'],
  chapterId: string | null,
  provenanceKey: string | null,
): string {
  const expectedSeedId = chapterId && provenanceKey === `chapter:${chapterId}`
    ? `chapter-seed-${chapterId}`
    : null
  let seedNodeId = ''
  if (expectedSeedId) {
    const found = nodes.find(
      (node) => node.id === expectedSeedId && node.data?.kind === 'text' && node.data?.preset === 'chapter-info',
    )
    if (found) seedNodeId = found.id
  }
  const card = readPipelineExecutionCard(nodes)
  return `${seedNodeId}|${card?.status ?? ''}|${card?.completedUnits ?? 0}|${card?.totalUnits ?? 0}`
}

function parseDockSnapshot(sig: string): DockSnapshot {
  const [seedNodeId = '', cardStatus = '', completedRaw = '0', totalRaw = '0'] = sig.split('|')
  return {
    seedNodeId: seedNodeId || null,
    cardStatus,
    cardCompleted: Number(completedRaw) || 0,
    cardTotal: Number(totalRaw) || 0,
  }
}

function resolveDockButtonMeta(args: Readonly<{
  viewOnly: boolean
  isBusy: boolean
  isRunning: boolean
  isFailed: boolean
  cardCompleted: number
  cardTotal: number
  chapterTitle: string | null
}>): { buttonLabel: string; tooltipLabel: string; status: 'running' | 'failed' | 'idle' } {
  const buttonLabel = args.isBusy
    ? '正在准备…'
    : args.isRunning
      ? (args.cardTotal > 0 ? `成片中 ${args.cardCompleted}/${args.cardTotal}` : '成片中')
      : '一键成片'
  const tooltipLabel = args.viewOnly
    ? '只读模式不可发起一键成片'
    : args.isRunning
      ? '一键成片进行中 · 点击查看实时进度或定位节点'
      : args.isFailed
        ? '上次成片中断 · 点击排查原因或重新发起'
        : args.chapterTitle
          ? `一键成片 · 当前章节「${args.chapterTitle}」`
          : '一键成片 · 输入一句话、选用画布剧本或导入小说按章制作'
  const status = args.isRunning ? 'running' : args.isFailed ? 'failed' : 'idle'
  return { buttonLabel, tooltipLabel, status }
}

function DockButtonIcon({ isBusy, isRunning }: Readonly<{ isBusy: boolean; isRunning: boolean }>): JSX.Element {
  if (isBusy) return <IconLoader2 size={15} stroke={2} className="tc-film-spinner" aria-hidden="true" />
  if (isRunning) return <span className="floating-nav-film-cta__dot" data-pulse="true" aria-hidden="true" />
  return <IconMovie className="floating-nav-film-cta__icon" size={16} stroke={1.9} aria-hidden="true" />
}

export function CanvasFilmDockControl(): JSX.Element {
  const viewOnly = useUIStore((state) => state.viewOnly)
  const activePanel = useUIStore((state) => state.activePanel)
  const setActivePanel = useUIStore((state) => state.setActivePanel)
  const currentProjectId = useUIStore((state) => state.currentProject?.id ?? null)
  const currentChapter = useUIStore((state) => state.currentChapter)
  const view = useWorkbenchViewStore((state) => state.view)
  const chatPending = useChatCommandStore((state) => Boolean(state.pending))
  const activeVideoRuns = useVideoRunStore(selectActiveRuns)
  const provenanceKey = useRFStore((state) => state.graphProvenanceKey)

  const chapterId = currentChapter?.chapterId ?? null
  const dockSig = useRFStore((state) => selectDockSnapshotSignature(state.nodes, chapterId, state.graphProvenanceKey))
  const snapshot = React.useMemo(() => parseDockSnapshot(dockSig), [dockSig])

  const [chapterSpecOpened, setChapterSpecOpened] = React.useState(false)
  const hubOpened = activePanel === 'one-click-film' && view === 'canvas' && !viewOnly

  // Close dock hub / chapter spec if user switches to workbench or read-only mode.
  React.useEffect(() => {
    if (view !== 'canvas' || viewOnly) {
      setChapterSpecOpened(false)
      if (useUIStore.getState().activePanel === 'one-click-film') {
        setActivePanel(null)
      }
    }
  }, [setActivePanel, view, viewOnly])

  // Close chapter modal if chapter context changes.
  React.useEffect(() => {
    setChapterSpecOpened(false)
  }, [currentProjectId, chapterId])

  const { preparing: chapterPreparing, launchChapterFilm } = useFilmLaunch(snapshot.seedNodeId)

  const isRunning = isActiveExecutionStatus(snapshot.cardStatus) || activeVideoRuns.length > 0
  const isFailed = !isRunning && (snapshot.cardStatus === 'failed' || snapshot.cardStatus === 'error')
  const isBusy = chapterPreparing || chatPending
  const { buttonLabel, tooltipLabel, status } = resolveDockButtonMeta({
    viewOnly,
    isBusy,
    isRunning,
    isFailed,
    cardCompleted: snapshot.cardCompleted,
    cardTotal: snapshot.cardTotal,
    chapterTitle: currentChapter ? (currentChapter.chapterTitle || '当前章节') : null,
  })
  const isExpanded = hubOpened || chapterSpecOpened
  const chapterModalActive = chapterSpecOpened && Boolean(currentChapter) && !viewOnly

  const handleDockClick = (): void => {
    if (viewOnly) return
    if (hubOpened) {
      setActivePanel(null)
      return
    }
    // 章节画布就绪且空闲时，1 次点击直达本章成片配置，省去中间面板跳转。
    if (currentChapter && snapshot.seedNodeId && !isRunning && !isFailed) {
      setActivePanel(null)
      setChapterSpecOpened(true)
      return
    }
    setActivePanel('one-click-film')
  }

  return (
    <>
      <div className="floating-nav-item-wrap" data-ux-floating>
        <Tooltip
          className="floating-nav-item-tooltip"
          label={tooltipLabel}
          position="top"
          withArrow
          disabled={hubOpened}
        >
          <button
            type="button"
            className="floating-nav-film-cta"
            data-tour="one-click-film"
            data-active={isExpanded ? 'true' : 'false'}
            data-status={status}
            aria-label={buttonLabel}
            aria-expanded={isExpanded}
            aria-haspopup="dialog"
            disabled={viewOnly || isBusy}
            onClick={handleDockClick}
          >
            <DockButtonIcon isBusy={isBusy} isRunning={isRunning} />
            <span className="floating-nav-film-cta__label">{buttonLabel}</span>
            {isFailed ? (
              <span className="floating-nav-film-cta__dot" data-tone="danger" aria-hidden="true" />
            ) : null}
          </button>
        </Tooltip>
      </div>

      {hubOpened ? (
        <CanvasFilmHubHost
          projectId={currentProjectId}
          chapter={currentChapter}
          provenanceKey={provenanceKey}
          activeVideoRuns={activeVideoRuns}
          onClose={() => setActivePanel(null)}
          onOpenChapterSpec={() => setChapterSpecOpened(true)}
        />
      ) : null}

      {chapterModalActive ? (
        <React.Suspense fallback={null}>
          <ChapterFilmSpecModal
            opened={chapterModalActive}
            onCancel={() => setChapterSpecOpened(false)}
            onConfirm={(spec: ChapterFilmSpec) => {
              setChapterSpecOpened(false)
              void launchChapterFilm(spec)
            }}
          />
        </React.Suspense>
      ) : null}
    </>
  )
}

/**
 * 仅在面板打开时才订阅完整 nodes，彻底避免面板关闭期间画布拖拽引发重计算。
 */
function CanvasFilmHubHost({
  projectId,
  chapter,
  provenanceKey,
  activeVideoRuns,
  onClose,
  onOpenChapterSpec,
}: Readonly<{
  projectId: string | null
  chapter: ReturnType<typeof useUIStore.getState>['currentChapter']
  provenanceKey: string | null
  activeVideoRuns: ReturnType<typeof selectActiveRuns>
  onClose: () => void
  onOpenChapterSpec: () => void
}>): JSX.Element {
  const nodes = useRFStore((state) => state.nodes)
  const context = React.useMemo(
    () =>
      resolveCanvasFilmContext({
        projectId,
        chapter,
        provenanceKey,
        nodes,
        activeVideoRuns,
      }),
    [activeVideoRuns, chapter, nodes, projectId, provenanceKey],
  )

  return (
    <React.Suspense fallback={null}>
      <CanvasFilmHubPanel
        opened
        context={context}
        onClose={onClose}
        onOpenChapterSpec={onOpenChapterSpec}
      />
    </React.Suspense>
  )
}
