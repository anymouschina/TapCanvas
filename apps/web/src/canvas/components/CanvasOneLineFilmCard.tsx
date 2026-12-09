import React from 'react'
import {
  IconArrowRight,
  IconChevronDown,
  IconChevronUp,
  IconLoader2,
  IconMovie,
} from '@tabler/icons-react'
import {
  VIDEO_PRODUCTION_WORKFLOW_DEFINITION,
  VIDEO_PRODUCTION_WORKFLOW_KEY,
} from '@tapcanvas/video-orchestrator-protocol'
import { useChatCommandStore } from '../../ui/chat/chatCommandStore'
import { toast } from '../../ui/toast'
import { useUIStore } from '../../ui/uiStore'
import { buildPlainTextFilmChatText } from '../filmChatCommand'
import { useRFStore } from '../store'
import '../film/CanvasOneClickFilm.css'

export type OneLineAspectRatio = '9:16' | '3:4' | '16:9'

export const CANVAS_ONE_LINE_ASPECT_RATIOS: readonly Readonly<{ value: OneLineAspectRatio; label: string }>[] = [
  { value: '9:16', label: '9:16 竖屏' },
  { value: '3:4', label: '3:4 种草竖版' },
  { value: '16:9', label: '16:9 横屏' },
]

export type CanvasOneLineLaunchResult =
  | Readonly<{ ok: true; nodeId: string }>
  | Readonly<{ ok: false; error: string }>

export const CANVAS_ONE_LINE_EXAMPLES: readonly string[] = [
  '雨夜古巷，提灯女子推开木门，门后是霓虹闪烁的未来城。',
  '破庙雷雨中，断剑少年迎风立于石阶，一剑斩开漫天黑云。',
  '末班地铁停在空无一人的站台，女孩在车窗倒影里看见十年前的自己。',
]

const WORKFLOW_STAGES = VIDEO_PRODUCTION_WORKFLOW_DEFINITION.nodes

function createShortNodeSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 8)
  }
  return Math.random().toString(36).slice(2, 10)
}

export function buildCanvasOneLineFilmNodeText(
  idea: string,
  aspectRatio: OneLineAspectRatio,
): string {
  const trimmed = idea.trim()
  if (!trimmed) return ''
  return `【画幅 ${aspectRatio}｜一句话成片】\n${trimmed}`
}

export function buildCanvasOneLineFilmDisplayText(
  idea: string,
  aspectRatio: OneLineAspectRatio,
): string {
  const trimmed = idea.trim()
  return `一句话成片（${aspectRatio}）：${trimmed.slice(0, 48)}`
}

function scheduleCanvasFitView(nodeId: string): void {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const fitView = (window as Window & { __tcFitView?: (ids?: string[]) => void }).__tcFitView
      fitView?.([nodeId])
    })
  })
}

export function launchCanvasOneLineFilm(input: Readonly<{
  idea: string
  aspectRatio: OneLineAspectRatio
}>): CanvasOneLineLaunchResult {
  const trimmed = input.idea.trim()
  if (!trimmed) {
    return { ok: false, error: '请先输入一句话故事或画面描述' }
  }
  const ui = useUIStore.getState()
  if (ui.viewOnly) {
    return { ok: false, error: '当前项目为只读，无法提交成片任务' }
  }
  const nodeId = `one-line-film-${createShortNodeSuffix()}`
  const nodeText = buildCanvasOneLineFilmNodeText(trimmed, input.aspectRatio)
  useRFStore.getState().addNode('taskNode', '一句话剧本', {
    nodeId,
    kind: 'text',
    prompt: nodeText,
    aspectRatio: input.aspectRatio,
    nodeWidth: 380,
    autoLabel: false,
  })
  const created = useRFStore.getState().nodes.some((node) => node.id === nodeId)
  if (!created) {
    return { ok: false, error: '创建画布起点节点失败，请重试' }
  }
  scheduleCanvasFitView(nodeId)
  ui.setAiChatOpen(true)
  useChatCommandStore.getState().dispatchSend({
    text: buildPlainTextFilmChatText(nodeId, nodeText),
    displayText: buildCanvasOneLineFilmDisplayText(trimmed, input.aspectRatio),
    requiredSkills: ['tapcanvas-video-workflow'],
    workflowKey: VIDEO_PRODUCTION_WORKFLOW_KEY,
    canvasNodeId: nodeId,
  })
  toast('已在画布创建剧本节点并启动一键成片，进度见右侧小T', 'info')
  return { ok: true, nodeId }
}

/**
 * 空画布核心主创作区：直接展开可输入，无需二次点开；
 * 遵循 Studio Obsidian 单层圆角边框与黑白高对比主操作规范。
 */
export function CanvasOneLineFilmCard(): JSX.Element {
  const [idea, setIdea] = React.useState('')
  const [aspectRatio, setAspectRatio] = React.useState<OneLineAspectRatio>('9:16')
  const [detailsOpen, setDetailsOpen] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState('')
  const submittingRef = React.useRef(false)

  const handleSubmit = (): void => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setError('')
    try {
      const result = launchCanvasOneLineFilm({ idea, aspectRatio })
      if (!result.ok) {
        setError(result.error)
        toast(result.error, 'error')
        return
      }
      setIdea('')
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <section
      className="canvas-one-line-hero"
      data-tour="empty-one-line-film"
      aria-label="画布一键成片"
    >
      <div className="canvas-one-line-hero__head">
        <div className="canvas-one-line-hero__title-row">
          <IconMovie className="canvas-one-line-hero__icon" size={20} stroke={1.8} aria-hidden="true" />
          <h2 className="canvas-one-line-hero__title">一键成片</h2>
          <span className="canvas-one-line-hero__badge">剧本 → 资产 → 镜头 → 成片</span>
        </div>
        <button
          type="button"
          className="canvas-one-line-hero__preflight-toggle"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((current) => !current)}
        >
          <span className="canvas-one-line-hero__preflight-label">{detailsOpen ? '收起流程' : '查看流程'}</span>
          {detailsOpen ? <IconChevronUp className="canvas-one-line-hero__preflight-icon" size={14} /> : <IconChevronDown className="canvas-one-line-hero__preflight-icon" size={14} />}
        </button>
      </div>

      <p className="canvas-one-line-hero__subtitle">
        输入一句故事或画面描述，自动在画布生成剧本、角色场景卡与连续视频，每一步可单独微调。
      </p>

      <textarea
        className="tc-film-textarea"
        rows={2}
        value={idea}
        disabled={submitting}
        aria-label="输入一句话创意"
        onChange={(event) => {
          setIdea(event.currentTarget.value)
          if (error) setError('')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            handleSubmit()
          }
        }}
        placeholder="例如：雨夜古巷，提灯女子推开木门，门后是霓虹闪烁的未来城"
      />

      <div className="tc-film-samples" aria-label="示例创意">
        {CANVAS_ONE_LINE_EXAMPLES.map((sample, index) => (
          <button
            key={sample}
            type="button"
            className="tc-film-sample-chip"
            disabled={submitting}
            onClick={() => {
              setIdea(sample)
              setError('')
            }}
          >
            示例 {index + 1}：{sample}
          </button>
        ))}
      </div>

      {detailsOpen ? (
        <div className="tc-film-info-block" aria-label="一键成片流程">
          <div className="tc-film-steps" role="list" aria-label="工作流执行阶段">
            {WORKFLOW_STAGES.map((stage, index) => (
              <React.Fragment key={stage.nodeId}>
                <span className="tc-film-steps__item" role="listitem">
                  <span className="tc-film-steps__num">{index + 1}</span>
                  <span className="tc-film-steps__label">{stage.label}</span>
                </span>
                {index < WORKFLOW_STAGES.length - 1 ? (
                  <span className="tc-film-steps__sep" aria-hidden="true">→</span>
                ) : null}
              </React.Fragment>
            ))}
          </div>
        </div>
      ) : null}

      <div className="canvas-one-line-hero__footer">
        <div className="canvas-one-line-hero__footer-left">
          <div className="tc-film-segmented" role="group" aria-label="画幅比例">
            {CANVAS_ONE_LINE_ASPECT_RATIOS.map((ratio) => (
              <button
                key={ratio.value}
                type="button"
                disabled={submitting}
                className="tc-film-segmented__btn"
                aria-pressed={aspectRatio === ratio.value}
                onClick={() => setAspectRatio(ratio.value)}
              >
                {ratio.label}
              </button>
            ))}
          </div>
          <span className="tc-film-hint">按实际步骤消耗积分 · 可随时单步重生成</span>
        </div>

        <button
          type="button"
          className="tc-film-btn-primary"
          disabled={submitting || !idea.trim()}
          aria-busy={submitting}
          onClick={handleSubmit}
        >
          {submitting ? (
            <>
              <IconLoader2 size={15} className="tc-film-spinner" />
              正在启动…
            </>
          ) : (
            <>
              立即一键成片
              <IconArrowRight className="tc-film-btn-icon" size={15} stroke={1.9} />
            </>
          )}
        </button>
      </div>

      {error ? (
        <div className="tc-film-error" role="alert">
          {error}
        </div>
      ) : null}
    </section>
  )
}
