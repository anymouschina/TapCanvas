// @vitest-environment jsdom
import React from 'react'
import '@testing-library/jest-dom/vitest'
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUIStore } from '../../ui/uiStore'
import { useChatCommandStore } from '../../ui/chat/chatCommandStore'
import { resetVideoRuns } from '../../runner/videoRunStore'
import { useRFStore } from '../store'
import { useWorkbenchViewStore } from '../workbench/workbenchViewStore'
import { CanvasFilmDockControl } from './CanvasFilmDockControl'

vi.mock('../nodes/taskNode/ChapterFilmSpecModal', () => ({
  ChapterFilmSpecModal: ({ opened, onCancel }: { opened: boolean; onCancel: () => void }) =>
    opened ? (
      <div role="dialog" aria-label="本章成片弹窗">
        <button type="button" onClick={onCancel}>关闭弹窗</button>
      </div>
    ) : null,
}))

describe('CanvasFilmDockControl', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({
      matches: false,
      media: '',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    useUIStore.setState({
      viewOnly: false,
      activePanel: null,
      currentProject: { id: 'proj-1', name: '测试项目' },
      currentChapter: null,
      aiChatOpen: false,
    })
    useRFStore.setState({
      nodes: [],
      edges: [],
      graphProvenanceKey: 'flow:flow-1',
    })
    useWorkbenchViewStore.setState({ view: 'canvas' })
    useChatCommandStore.setState({ pending: null, pendingQueue: [], deferredUntilFlow: [], busy: false })
    resetVideoRuns()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('opens the film hub panel on a regular canvas and submits a one-line idea', async () => {
    render(
      <MantineProvider>
        <CanvasFilmDockControl />
      </MantineProvider>,
    )

    const cta = screen.getByRole('button', { name: '一键成片' })
    fireEvent.click(cta)

    expect(useUIStore.getState().activePanel).toBe('one-click-film')
    const dialog = await screen.findByRole('dialog', { name: '一键成片工作台' })
    expect(dialog).toBeInTheDocument()

    const textarea = screen.getByLabelText('输入一句话故事创意')
    fireEvent.change(textarea, { target: { value: '雨夜古巷，提灯女子推开木门' } })
    fireEvent.click(screen.getByRole('button', { name: '立即一键成片' }))

    const command = useChatCommandStore.getState().consume()
    expect(command?.requiredSkills).toEqual(['tapcanvas-video-workflow'])
    expect(command?.text).toContain('雨夜古巷，提灯女子推开木门')
    expect(useUIStore.getState().activePanel).toBeNull()
  })

  it('opens ChapterFilmSpecModal directly when chapter seed is ready and idle', async () => {
    useUIStore.setState({
      currentChapter: {
        projectId: 'proj-1',
        bookId: 'book-1',
        chapterId: 'ch-1',
        chapterTitle: '第一章',
      },
    })
    useRFStore.setState({
      graphProvenanceKey: 'chapter:ch-1',
      nodes: [
        {
          id: 'chapter-seed-ch-1',
          type: 'taskNode',
          position: { x: 0, y: 0 },
          data: { kind: 'text', preset: 'chapter-info', prompt: '本章正文' },
        },
      ],
    })

    render(
      <MantineProvider>
        <CanvasFilmDockControl />
      </MantineProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '一键成片' }))
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: '本章成片弹窗' })).toBeInTheDocument()
    })
    expect(useUIStore.getState().activePanel).toBeNull()
  })

  it('disables the dock CTA in read-only mode', () => {
    useUIStore.setState({ viewOnly: true })
    render(
      <MantineProvider>
        <CanvasFilmDockControl />
      </MantineProvider>,
    )
    expect(screen.getByRole('button', { name: '一键成片' })).toBeDisabled()
  })
})
