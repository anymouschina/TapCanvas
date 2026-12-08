import { afterEach, describe, expect, it, vi } from 'vitest'

const apiFetchMock = vi.hoisted(() => vi.fn())

vi.mock('./server', () => ({
  API_BASE: 'https://api.example.test',
  apiFetch: apiFetchMock,
  withAuth: (init?: RequestInit) => init ?? {},
  throwApiError: async (_res: Response, fallback: string) => {
    throw new Error(fallback)
  },
}))

import { readPreparedMediaNode } from './preparedWorkflowMedia'

describe('readPreparedMediaNode', () => {
  afterEach(() => {
    apiFetchMock.mockReset()
  })

  it('deduplicates concurrent reads for the same node into one single-node request', async () => {
    apiFetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { status: 'success', imageUrl: 'https://cdn/a.png' } }), { status: 200 }),
    )

    const scope = { projectId: 'proj-1', chapterId: 'ch-1' }
    const [first, second] = await Promise.all([
      readPreparedMediaNode(scope, 'node-1'),
      readPreparedMediaNode(scope, 'node-1'),
    ])

    expect(apiFetchMock).toHaveBeenCalledTimes(1)
    expect(apiFetchMock.mock.calls[0]?.[0]).toBe('https://api.example.test/chapters/ch-1/canvas-nodes/node-1')
    expect(first).toEqual({ status: 'success', imageUrl: 'https://cdn/a.png' })
    expect(second).toBe(first)
  })

  it('coalesces fallback full-flow reads when single-node endpoint returns generic 404', async () => {
    apiFetchMock.mockImplementation(async (url: string) => {
      if (url.includes('/canvas-nodes/')) {
        return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 })
      }
      return new Response(
        JSON.stringify({
          flow: {
            nodes: [
              { id: 'n1', data: { status: 'success', kind: 'image' } },
              { id: 'n2', data: { status: 'running', kind: 'video' } },
            ],
          },
        }),
        { status: 200 },
      )
    })

    const scope = { projectId: 'proj-1', chapterId: 'ch-2' }
    const [d1, d2] = await Promise.all([
      readPreparedMediaNode(scope, 'n1'),
      readPreparedMediaNode(scope, 'n2'),
    ])

    expect(d1).toEqual({ status: 'success', kind: 'image' })
    expect(d2).toEqual({ status: 'running', kind: 'video' })
    const fullFlowCalls = apiFetchMock.mock.calls.filter(([url]) => String(url).endsWith('/canvas-flow'))
    expect(fullFlowCalls).toHaveLength(1)
  })
})
