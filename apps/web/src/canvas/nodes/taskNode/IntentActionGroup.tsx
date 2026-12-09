import React, { useState } from 'react'
import { Group, Tooltip, ActionIcon, Text, Button } from '@mantine/core'
import { IconMovie } from '@tabler/icons-react'
import { toast } from '../../../ui/toast'
import { INTENT_ACTIONS } from './intentActions'
import type { ChapterCanvasIntent } from '@tapcanvas/chapter-canvas-intents'
import { dispatchIntent } from '../../dispatchIntent'
import { useRFStore } from '../../store'
import { resolveIntentChapterContext } from './intentChapterContext'
import { IntentConfigModal } from './IntentConfigModal'
import { ChapterFilmSpecModal, type ChapterFilmSpec } from './ChapterFilmSpecModal'
import { useChatCommandStore } from '../../../ui/chat/chatCommandStore'
import { useFilmLaunch } from '../../film/useFilmLaunch'
import '../../film/CanvasOneClickFilm.css'

type Props = {
  nodeId: string
  kind: string
  semanticKind?: string
  nodeData?: Record<string, unknown>
  preset?: string
  isLastSegment?: boolean
  /** Pipeline displays the existing film entry without the node's other intent tools. */
  filmOnly?: boolean
}

type PendingConfig = {
  intent: ChapterCanvasIntent
  chapterContext: NonNullable<ReturnType<typeof resolveIntentChapterContext>>
  variantParams?: Record<string, unknown>
}

type IntentGenerationConfig = {
  imageModel: string
  imageSize: string
}

function mergeSceneReferenceVariantParams(
  intent: ChapterCanvasIntent,
  variantParams: Record<string, unknown> | undefined,
  rebuildSceneReferences: boolean | undefined,
): Record<string, unknown> | undefined {
  if (intent !== 'generate_scene_references' || rebuildSceneReferences !== true) return variantParams
  return {
    ...(variantParams ?? {}),
    rebuildSceneReferences: true,
  }
}

function mergeShotPlaceholderVariantParams(
  intent: ChapterCanvasIntent,
  variantParams: Record<string, unknown> | undefined,
  lineArtMode: boolean | undefined,
  shotDuration: number | undefined,
): Record<string, unknown> | undefined {
  if (intent !== 'generate_shot_placeholders') return variantParams
  const extra: Record<string, unknown> = {}
  if (lineArtMode) extra.lineArt = true
  if (typeof shotDuration === 'number') extra.shotDuration = shotDuration
  if (!Object.keys(extra).length) return variantParams
  return { ...(variantParams ?? {}), ...extra }
}

export function IntentActionGroup(props: Props) {
  const { preparing: filmPreparing, launchTextFilm, launchChapterFilm } = useFilmLaunch(props.nodeId)
  const chatPreparing = useChatCommandStore((state) => Boolean(state.pending) || state.busy)

  const [pendingConfig, setPendingConfig] = useState<PendingConfig | null>(null)
  const [filmSpecOpened, setFilmSpecOpened] = useState(false)

  const actions = INTENT_ACTIONS.filter((a) => !props.filmOnly &&
    a.applicableTo({
      kind: props.kind,
      semanticKind: props.semanticKind,
      nodeData: props.nodeData,
      preset: props.preset,
      isLastSegment: props.isLastSegment,
    }),
  )
  // 文本节点「做成视频」：经主对话面板派发给小T，走完整角色流水线
  // （分镜师→生成师→剪辑师→后期），无需用户手写长提示词。
  // - chapter-info 预设 → 按整章剧情成片；
  // - 普通文本节点 → 按该节点自身正文成片（编排相同，作用域=本节点文本）。
  const isChapterScriptNode = props.kind === 'text' && props.preset === 'chapter-info'
  const isTextFilmNode = props.kind === 'text'
  if (actions.length === 0 && !isTextFilmNode) return null

  function handleMakeVideoClick() {
    if (isChapterScriptNode) {
      // 这里只确认章级交付范围与改编模式；模型/比例/分辨率继承 AI 对话生成偏好。
      setFilmSpecOpened(true)
      return
    }
    launchTextFilm(props.nodeData)
  }

  function handleFilmSpecConfirm(spec: ChapterFilmSpec) {
    setFilmSpecOpened(false)
    void launchChapterFilm(spec)
  }

  function resolveContext() {
    const state = useRFStore.getState()
    return resolveIntentChapterContext({
      sourceNodeId: props.nodeId,
      nodes: state.nodes,
      edges: state.edges,
    })
  }

  function doDispatch(
    intent: ChapterCanvasIntent,
    chapterContext: NonNullable<ReturnType<typeof resolveIntentChapterContext>>,
    variantParams?: Record<string, unknown>,
    generationConfig?: IntentGenerationConfig,
    userHints?: string,
  ) {
    void dispatchIntent(intent, props.nodeId, { chapterContext, variantParams, generationConfig, userHints })
  }

  function renderActionButton(a: (typeof actions)[number]) {
    const Icon = a.icon
    const actionLabel = a.resolveLabel?.({
      kind: props.kind,
      semanticKind: props.semanticKind,
      nodeData: props.nodeData,
      preset: props.preset,
      isLastSegment: props.isLastSegment,
    }) ?? a.label
    return (
      <Tooltip className="tc-intent-action-tooltip" key={a.key} label={actionLabel} withArrow>
        <ActionIcon
          className="tc-intent-action-button"
          aria-label={actionLabel}
          variant="subtle"
          onClick={() => {
            const chapterContext = resolveContext()
            if (!chapterContext) {
              console.warn('[IntentActionGroup] no current chapter context', { nodeId: props.nodeId })
              toast('当前画布上下文未就绪，请稍后重试', 'error')
              return
            }
            if (a.defaultGenerationConfig) {
              doDispatch(a.intent, chapterContext, a.variantParams, a.defaultGenerationConfig)
            } else if (a.requiresConfig) {
              setPendingConfig({ intent: a.intent, chapterContext, variantParams: a.variantParams })
            } else {
              doDispatch(a.intent, chapterContext, a.variantParams)
            }
          }}
        >
          <Icon size={14} />
        </ActionIcon>
      </Tooltip>
    )
  }

  // Split actions into uncategorized (flat) and categorized groups
  const uncategorized = actions.filter((a) => !a.category)
  const categoryMap = new Map<string, typeof actions>()
  for (const a of actions) {
    if (!a.category) continue
    const group = categoryMap.get(a.category) ?? []
    group.push(a)
    categoryMap.set(a.category, group)
  }

  return (
    <>
      {/* 工具统一贴在节点上方一行、不换行：成片按钮 + 各 intent 图标横向排列 */}
      <Group className="tc-intent-action-group" gap={6} wrap="nowrap" align="center">
        {isTextFilmNode ? (
          // 一键成片按钮只提交当前真实作用域，由已装配 Workflow IR 决定可观察的分段、资产、
          // 生成与合成节点；chapter-info 以整章为源，普通文本节点以本节点正文为源。
          <Button
            className="tc-node-film-cta"
            size="compact-xs"
            leftSection={<IconMovie className="tc-intent-film-icon" size={13} />}
            loading={filmPreparing}
            disabled={chatPreparing}
            onClick={handleMakeVideoClick}
          >
            {props.filmOnly ? '一键成片' : isChapterScriptNode ? '本章一键成片' : '一键成片'}
          </Button>
        ) : null}
        {uncategorized.map(renderActionButton)}
        {Array.from(categoryMap.entries()).map(([category, categoryActions]) => (
          <React.Fragment key={category}>
            <Text size="xs" c="dimmed" style={{ userSelect: 'none', pointerEvents: 'none', lineHeight: 1 }}>
              {category}
            </Text>
            {categoryActions.map(renderActionButton)}
          </React.Fragment>
        ))}
      </Group>

      <ChapterFilmSpecModal
        opened={filmSpecOpened}
        onCancel={() => setFilmSpecOpened(false)}
        onConfirm={handleFilmSpecConfirm}
      />

      <IntentConfigModal
        intent={pendingConfig?.intent}
        opened={pendingConfig !== null}
        onCancel={() => setPendingConfig(null)}
        onConfirm={({ imageModel, imageSize, rebuildSceneReferences, userHints, lineArtMode, shotDuration }) => {
          if (!pendingConfig) return
          const variantParams = mergeShotPlaceholderVariantParams(
            pendingConfig.intent,
            mergeSceneReferenceVariantParams(pendingConfig.intent, pendingConfig.variantParams, rebuildSceneReferences),
            lineArtMode,
            shotDuration,
          )
          doDispatch(
            pendingConfig.intent,
            pendingConfig.chapterContext,
            variantParams,
            { imageModel, imageSize },
            userHints,
          )
          setPendingConfig(null)
        }}
      />
    </>
  )
}
