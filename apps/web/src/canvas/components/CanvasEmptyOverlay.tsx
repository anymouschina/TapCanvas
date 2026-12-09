import React from 'react'
import { Stack, Text, UnstyledButton } from '@mantine/core'
import {
  IconBookUpload,
  IconChevronDown,
  IconChevronUp,
  IconLayoutGrid,
  IconListDetails,
  IconLoader2,
  IconPhoto,
  IconPlayerPlay,
  type IconProps,
} from '@tabler/icons-react'
import { hostedAssetUrl } from '../../config/objectStorageAssets'
import { ManagedImage } from '../../domain/resource-runtime/components/ManagedImage'
import { toast } from '../../ui/toast'
import { getQuickStartSampleFlow, type QuickStartStarterKey } from '../quickStartSample'
import { sanitizeGraphForCanvas, useRFStore } from '../store'
import { useWorkbenchViewStore } from '../workbench/workbenchViewStore'
import { CanvasOneLineFilmCard } from './CanvasOneLineFilmCard'
import '../film/CanvasOneClickFilm.css'

const CARD_COVERS: Partial<Record<StarterCardKey, string>> = {
  'storyboard-guide': hostedAssetUrl('assets/onboarding/cover_storyboard_guide-1778423664834.png'),
  'scene-image': hostedAssetUrl('assets/onboarding/cover_scene_image-1778424163943.png'),
  'image-to-video': hostedAssetUrl('assets/onboarding/cover_image_to_video-1778424168566.png'),
}

type StarterCardKey = QuickStartStarterKey | 'upload-novel' | 'storyboard-guide'

type StarterCard = Readonly<{
  key: StarterCardKey
  title: string
  subtitle: string
  stepBadge: string
  busyLabel: string
  Icon: React.ComponentType<IconProps>
}>

const CORE_CARDS: readonly StarterCard[] = [
  {
    key: 'upload-novel',
    title: '上传小说按章成片',
    subtitle: '原文自动拆章，跨章锁画风与角色',
    stepBadge: '长片推荐',
    busyLabel: '正在打开…',
    Icon: IconBookUpload,
  },
  {
    key: 'storyboard-guide',
    title: '故事板引导',
    subtitle: '故事 → 场景卡 → 分镜',
    stepBadge: '3 步向导',
    busyLabel: '正在打开…',
    Icon: IconLayoutGrid,
  },
  {
    key: 'scene-image',
    title: '一句话出图',
    subtitle: '文本 → 参考图',
    stepBadge: '2 节点',
    busyLabel: '正在创建节点…',
    Icon: IconPhoto,
  },
]

const SAMPLE_CARDS: readonly StarterCard[] = [
  {
    key: 'scene-image',
    title: '一句话出图',
    subtitle: '文本 → 参考图',
    stepBadge: '2 节点',
    busyLabel: '正在创建节点…',
    Icon: IconPhoto,
  },
  {
    key: 'image-to-video',
    title: '首帧转视频',
    subtitle: '关键帧 → 5s 视频',
    stepBadge: '2 节点',
    busyLabel: '正在创建节点…',
    Icon: IconPlayerPlay,
  },
  {
    key: 'storyboard-sequence',
    title: '分镜草案',
    subtitle: '脚本 → 分镜',
    stepBadge: '2 节点',
    busyLabel: '正在创建节点…',
    Icon: IconListDetails,
  },
]

type Props = Readonly<{
  onStartStoryboardWizard: () => void
  onOpenNovelImport: () => void
}>

function EmptyOverlayCardButton({
  card,
  isBusy,
  disabled,
  onSelect,
}: Readonly<{
  card: StarterCard
  isBusy: boolean
  disabled: boolean
  onSelect: (key: StarterCardKey) => void
}>): JSX.Element {
  const { key, title, subtitle, stepBadge, busyLabel, Icon } = card
  const cover = CARD_COVERS[key]
  return (
    <UnstyledButton
      className="canvas-empty-overlay__recipe-card"
      disabled={disabled}
      aria-busy={isBusy}
      onClick={() => onSelect(key)}
    >
      <div className="canvas-empty-overlay__recipe-top">
        <span className="canvas-empty-overlay__recipe-title-row">
          {isBusy ? (
            <IconLoader2
              className="canvas-empty-overlay__card-icon canvas-empty-overlay__recipe-spinner"
              size={18}
              stroke={1.7}
            />
          ) : (
            <Icon className="canvas-empty-overlay__card-icon" size={18} stroke={1.6} />
          )}
          <Text className="canvas-empty-overlay__card-title" size="sm" fw={600} truncate>
            {title}
          </Text>
        </span>
        <span className="canvas-empty-overlay__step-badge">
          {isBusy ? busyLabel : stepBadge}
        </span>
      </div>
      <Stack className="canvas-empty-overlay__recipe-subtitle" gap={0}>
        <Text className="canvas-empty-overlay__card-subtitle" size="xs" c="dimmed">
          {subtitle}
        </Text>
      </Stack>
      {cover ? (
        <ManagedImage
          className="canvas-empty-overlay__card-bg"
          src={cover}
          alt={title}
        />
      ) : null}
    </UnstyledButton>
  )
}

export function CanvasEmptyOverlay({ onStartStoryboardWizard, onOpenNovelImport }: Props): JSX.Element | null {
  const importWorkflow = useRFStore((s) => s.importWorkflow)
  const view = useWorkbenchViewStore((s) => s.view)
  const [samplesExpanded, setSamplesExpanded] = React.useState(false)
  const [pendingCardKey, setPendingCardKey] = React.useState<StarterCardKey | null>(null)
  const resetTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current)
      }
    }
  }, [])

  const schedulePendingReset = React.useCallback((delayMs: number) => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current)
    }
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null
      setPendingCardKey(null)
    }, delayMs)
  }, [])

  function handleCardClick(key: StarterCardKey): void {
    if (pendingCardKey !== null) return
    setPendingCardKey(key)

    if (key === 'upload-novel') {
      onOpenNovelImport()
      schedulePendingReset(450)
      return
    }
    if (key === 'storyboard-guide') {
      onStartStoryboardWizard()
      schedulePendingReset(450)
      return
    }

    try {
      const flow = getQuickStartSampleFlow(key)
      importWorkflow(sanitizeGraphForCanvas(flow))
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const fitView = (window as Window & { __tcFitView?: (ids?: string[]) => void }).__tcFitView
          fitView?.()
        })
      })
      schedulePendingReset(450)
    } catch (error) {
      setPendingCardKey(null)
      const message = error instanceof Error ? error.message : '导入示例节点失败，请重试'
      toast(message, 'error')
    }
  }

  if (view !== 'canvas') return null

  return (
    <div className="canvas-empty-overlay canvas-empty-overlay--studio">
      <CanvasOneLineFilmCard />

      <div className="canvas-empty-overlay__recipes" data-tour="empty-quickstart">
        <div className="canvas-empty-overlay__section-bar">
          <span className="canvas-empty-overlay__section-title">更多起步方式 · 右键画布自由新建节点</span>
          <UnstyledButton
            className="canvas-empty-overlay__samples-toggle"
            aria-expanded={samplesExpanded}
            onClick={() => setSamplesExpanded((current) => !current)}
          >
            <span className="canvas-empty-overlay__samples-label">{samplesExpanded ? '收起基础节点模板' : `基础节点模板 (${SAMPLE_CARDS.length})`}</span>
            {samplesExpanded ? <IconChevronUp className="canvas-empty-overlay__samples-icon" size={13} /> : <IconChevronDown className="canvas-empty-overlay__samples-icon" size={13} />}
          </UnstyledButton>
        </div>

        <div className="canvas-empty-overlay__grid">
          {CORE_CARDS.map((card) => (
            <EmptyOverlayCardButton
              key={card.key}
              card={card}
              isBusy={pendingCardKey === card.key}
              disabled={pendingCardKey !== null}
              onSelect={handleCardClick}
            />
          ))}
        </div>

        {samplesExpanded ? (
          <div className="canvas-empty-overlay__grid" role="region" aria-label="基础节点模板">
            {SAMPLE_CARDS.map((card) => (
              <EmptyOverlayCardButton
                key={card.key}
                card={card}
                isBusy={pendingCardKey === card.key}
                disabled={pendingCardKey !== null}
                onSelect={handleCardClick}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
