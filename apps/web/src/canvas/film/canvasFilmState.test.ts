import type { Node } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import { resolveCanvasFilmContext, resolveDefaultFilmHubTab } from './canvasFilmState'

function makeNode(id: string, data: Record<string, unknown>, extra: Partial<Node> = {}): Node {
  return {
    id,
    type: 'taskNode',
    position: { x: 0, y: 0 },
    data,
    ...extra,
  }
}

describe('canvasFilmState', () => {
  it('defaults to idea tab on an empty canvas', () => {
    const ctx = resolveCanvasFilmContext({
      projectId: 'proj-1',
      chapter: null,
      provenanceKey: 'flow:f-1',
      nodes: [],
      activeVideoRuns: [],
    })
    expect(ctx.mode).toBe('canvas')
    expect(ctx.textNodes).toEqual([])
    expect(ctx.liveStatus).toEqual({ kind: 'idle' })
    expect(resolveDefaultFilmHubTab(ctx)).toBe('idea')
  })

  it('defaults to script tab and prioritizes selected text nodes', () => {
    const ctx = resolveCanvasFilmContext({
      projectId: 'proj-1',
      chapter: null,
      provenanceKey: 'flow:f-1',
      nodes: [
        makeNode('txt-1', { kind: 'text', label: '草稿一', prompt: '第一段剧本' }),
        makeNode('txt-2', { kind: 'text', label: '草稿二', prompt: '第二段剧本' }, { selected: true }),
      ],
      activeVideoRuns: [],
    })
    expect(ctx.defaultTextNodeId).toBe('txt-2')
    expect(ctx.textNodes.map((item) => item.id)).toEqual(['txt-2', 'txt-1'])
    expect(resolveDefaultFilmHubTab(ctx)).toBe('script')
  })

  it('recognizes chapter seed node and active execution progress', () => {
    const ctx = resolveCanvasFilmContext({
      projectId: 'proj-1',
      chapter: { projectId: 'proj-1', chapterId: 'ch-1', chapterTitle: '第一章 雨夜' },
      provenanceKey: 'chapter:ch-1',
      nodes: [
        makeNode('chapter-seed-ch-1', { kind: 'text', preset: 'chapter-info', label: '第一章', prompt: '雨夜归来' }),
        makeNode('exec-1', {
          managedProjection: 'workflow_execution',
          workflowExecutionId: 'run-1',
          workflowStatus: 'running',
          workflowCompletedUnits: 2,
          workflowTotalUnits: 5,
          workflowWaitingReasonLabel: '正在生成镜头 3',
        }),
      ],
      activeVideoRuns: [],
    })
    expect(ctx.mode).toBe('chapter')
    expect(ctx.chapterSeedReady).toBe(true)
    expect(ctx.liveStatus).toEqual({
      kind: 'running',
      label: '成片中 2/5',
      detail: '正在生成镜头 3',
      nodeId: 'exec-1',
      stalled: false,
      completedUnits: 2,
      totalUnits: 5,
    })
    expect(resolveDefaultFilmHubTab(ctx)).toBe('chapter')
  })
})
